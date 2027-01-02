import path from 'node:path';
import { GraphQLError } from 'graphql';
import { listMergedArtifacts } from '../artifactService.mjs';
import { buildAssetUrl, buildOutputUrl, buildProjectAssets, isAudioReference, listAssetFiles } from '../assetService.mjs';
import { resolveAssetPath, resolveProjectKey } from '../config.mjs';
import { readEditorState, setProjectFavorite as writeFavorite } from '../editorState.mjs';
import {
  appMetadataPath,
  readAppMetadata,
  setProjectCompleted as writeCompleted,
} from '../appMetadata.mjs';
import { syncDurations as runSyncDurations } from '../durationService.mjs';
import { generateMockRefAudio, generateMockRefImage, generateMockShotMusic, generateMockShotVideo } from './mocks.mjs';
import { generateRefImage as realGenerateRefImage } from '../generators/refGenerator.mjs';
import { generateShotMusic as realGenerateShotMusic } from '../generators/musicGenerator.mjs';
import { generateAllRefImages } from '../generators/refBatchGenerator.mjs';
import {
  generateShotVideo as realGenerateShotVideo,
  submitShotVideo,
  downloadVideoJobs,
} from '../generators/videoGenerator.mjs';
import { readVideoStatus, resetVideoJobs as resetVideoJobsStatus } from '../videoJobService.mjs';
import { mergeProjectVideos as mergeVideos } from '../generators/videoMerger.mjs';
import { mergeWithTool } from '../generators/toolMerge.mjs';
import { listMergeTransitions, resolveMergeTransition } from '../generators/transitions.mjs';
import {
  autoSelectLatest as autoSelectLatestAssets,
  clearProjectLinks as clearProjectLinksMeta,
  clearShotVideoSelection,
  normalizeGenerationSettings,
  previewVideoSize,
  readMetadata,
  removeProjectLink as removeProjectLinkMeta,
  resolveShotReferences,
  selectRefImage,
  selectShotVideo,
  setProjectLink as setProjectLinkMeta,
  setShotFlagged as setShotFlag,
  setShotVideoIgnored,
  toGraphQLMetadata,
  updateGenerationSettings as writeGenerationSettings,
  updateProjectInfo as writeProjectInfo,
  updateTiktokMeta,
  updateYoutubeMeta,
} from '../metadataService.mjs';
import {
  loadProject,
  ProjectNotFoundError,
  projectSummary,
  scanProjectCatalog,
} from '../scanner.mjs';
import {
  copyProjectJson,
  copyReferenceToProject as copyRefToProject,
  createEmptyProject,
  moveShot as moveShotInFile,
  readItemRawJson,
  readRawJson,
  updateReference as writeReference,
  updateShot as writeShot,
  writeItemRawJson,
  writeRawJson,
} from '../projectEditor.mjs';
import { buildMergePreview, mergeProjects as runMergeProjects } from '../projectMerger.mjs';
import { pathExists } from '../lib/fsUtils.mjs';
import { runToolScript } from '../lib/tools.mjs';

function toGraphQLError(error) {
  if (error instanceof GraphQLError) return error;
  return new GraphQLError(error?.message || String(error));
}

function safe(fn) {
  return async (...args) => {
    try {
      return await fn(...args);
    } catch (error) {
      throw toGraphQLError(error);
    }
  };
}

async function buildProjectDetail(config, project) {
  const metadata = await readMetadata(project);
  const [assets, graphqlMetadata] = await Promise.all([
    buildProjectAssets(config, project, metadata),
    toGraphQLMetadata(config, project, metadata),
  ]);
  return {
    key: project.key,
    data: {
      references: project.data.references,
      shots: project.data.shots,
      metadata: graphqlMetadata,
    },
    assets,
  };
}

function findReference(project, refId) {
  const reference = project.data.references.find((item) => item.id === refId);
  if (!reference) throw new GraphQLError(`專案 ${project.key} 沒有 reference：${refId}`);
  return reference;
}

function findShot(project, shotId) {
  const shot = project.data.shots.find((item) => item.id === shotId);
  if (!shot) throw new GraphQLError(`專案 ${project.key} 沒有 shot：${shotId}`);
  return shot;
}

/** 缺少參考時給人看的細節：音訊與圖片分開講，才不會誤導。 */
function missingRefDetail(item) {
  if (item.missing === 'missing-file') return `${item.refId}（選用檔案不存在：${item.fileName}）`;
  if (item.missing === 'invalid') return `${item.refId}（選用檔名不合法：${item.fileName}）`;
  return `${item.refId}（資料夾內沒有可用${item.kind === 'audio' ? '音訊' : '圖片'}）`;
}

/**
 * 分鏡生成尺寸與 turbo 屬於「每個專案」的設定（存在 metadata）；
 * 參考圖模型同樣存 metadata，空字串時沿用 config 預設。
 * 生成時用專案設定覆寫 config 的預設值，其餘（seed、timeout…）仍沿用 config。
 */
/**
 * 依專案 metadata 產生實際生成用的 config。
 * preview=true（分鏡勾了「預覽」）時忽略尺寸與 turbo 設定：
 * 沿用目前選擇的直式／橫式，取該方向最小尺寸並一律加 turbo。
 */
function generationConfigFor(config, metadata, { preview = false } = {}) {
  const generation = metadata?.generation || {};
  let width = Number(generation.width) || config.generation.video.width;
  let height = Number(generation.height) || config.generation.video.height;
  let turbo = typeof generation.turbo === 'boolean' ? generation.turbo : config.generation.video.turbo;
  if (preview) {
    const size = previewVideoSize(generation);
    width = size.width;
    height = size.height;
    turbo = true;
  }
  const refModel = typeof generation.refModel === 'string' && generation.refModel.trim()
    ? generation.refModel.trim()
    : config.generation.refs.model;
  // 引用類型白名單（character / env / audio…）；未設定時由 normalize 退回預設 character + audio。
  const refTypes = normalizeGenerationSettings(generation).refTypes;
  return {
    ...config,
    generation: {
      ...config.generation,
      refs: { ...config.generation.refs, model: refModel },
      video: { ...config.generation.video, width, height, turbo, refTypes },
    },
    mock: { ...config.mock, videoWidth: width, videoHeight: height },
  };
}

/**
 * 把 app-metadata.json 的已完成 key 展開成管理頁需要的資訊。
 * 檔案不存在或格式不符時仍保留該筆，讓使用者可以取消標記。
 */
async function buildAppMetadata(config) {
  const metadata = await readAppMetadata(config);
  const completedProjects = [];

  for (const key of metadata.completedProjects) {
    const entry = {
      key,
      folderName: null,
      fileName: null,
      exists: false,
      refCount: null,
      shotCount: null,
    };
    try {
      const project = resolveProjectKey(config, key);
      entry.folderName = project.folderName;
      entry.fileName = project.fileName;
      if (await pathExists(project.filePath)) {
        entry.exists = true;
        try {
          const loaded = await loadProject(config, key);
          entry.refCount = loaded.data.references.length;
          entry.shotCount = loaded.data.shots.length;
        } catch {
          // 檔案存在但格式不符：保留在清單中，讓使用者自行決定是否取消標記。
        }
      }
    } catch {
      // 無效 key（例如手動編輯過 app-metadata.json）：保留顯示以便取消。
    }
    completedProjects.push(entry);
  }

  completedProjects.sort((a, b) => a.key.localeCompare(b.key, 'zh-Hant'));
  return { path: appMetadataPath(config), completedProjects };
}

export function createResolvers(config, videoJobs = null) {
  return {
    Query: {
      projects: safe(async () => {
        const [{ projects }, state, appMetadata] = await Promise.all([
          scanProjectCatalog(config),
          readEditorState(config),
          readAppMetadata(config),
        ]);
        const favorites = new Set(state.favorites);
        const completed = new Set(appMetadata.completedProjects);
        const summaries = await Promise.all(
          [...projects.values()]
            .filter((project) => !completed.has(project.key))
            .map(async (project) => {
              // 專案名稱存在各自的 <劇本>.metadata.json；讀不到時視為未命名。
              let name = '';
              try {
                name = (await readMetadata(project)).name || '';
              } catch {
                name = '';
              }
              return {
                ...projectSummary(project),
                name,
                displayName: name || project.key,
                isFavorite: favorites.has(project.key),
              };
            }),
        );
        return summaries.sort((a, b) => {
          if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
          return a.key.localeCompare(b.key, 'zh-Hant');
        });
      }),

      appMetadata: safe(async () => buildAppMetadata(config)),

      project: safe(async (_parent, { key }) => {
        try {
          const project = await loadProject(config, key);
          return await buildProjectDetail(config, project);
        } catch (error) {
          if (error instanceof ProjectNotFoundError) return null;
          throw error;
        }
      }),

      refModels: safe(async () => {
        const defaultModel = config.generation.refs.model || '';
        try {
          // 只讀 ComfyUI /object_info；不會送出任何生成工作。
          const result = await runToolScript(config, 'list_zit_models.mjs', ['--json'], { timeoutMs: 30_000 });
          const models = Array.isArray(result.summary?.models)
            ? result.summary.models.filter((model) => typeof model === 'string' && model.trim())
            : [];
          return {
            models,
            defaultModel,
            error: null,
            url: typeof result.summary?.url === 'string' ? result.summary.url : null,
          };
        } catch (error) {
          return {
            // 查不到就至少讓目前專案能選到預設模型。
            models: defaultModel ? [defaultModel] : [],
            defaultModel,
            error: error?.message || String(error),
            url: null,
          };
        }
      }),

      // UI 的轉場選單來源；清單本身由 workspace/lib/transitions.mjs 決定。
      mergeTransitions: safe(async () => {
        const { transitions } = await listMergeTransitions(config);
        return transitions;
      }),

      projectRawJson: safe(async (_parent, { key }) => {
        try {
          const project = await loadProject(config, key);
          return await readRawJson(project);
        } catch (error) {
          if (error instanceof ProjectNotFoundError) return null;
          throw error;
        }
      }),

      itemRawJson: safe(async (_parent, { projectKey, kind, id }) => {
        try {
          const project = await loadProject(config, projectKey);
          return await readItemRawJson(project, kind, id);
        } catch (error) {
          if (error instanceof ProjectNotFoundError) return null;
          throw error;
        }
      }),

      projectArtifacts: safe(async (_parent, { projectKey }) => {
        const project = await loadProject(config, projectKey);
        return listMergedArtifacts(config, project);
      }),

      videoBatchStatus: safe(async (_parent, { projectKey }) => readVideoStatus(config, projectKey)),

      mergeProjectsPreview: safe(async (_parent, { projectKeys }) => buildMergePreview(config, projectKeys)),
    },

    Mutation: {
      setProjectFavorite: safe(async (_parent, { projectKey, favorite }) => {
        const key = resolveProjectKey(config, projectKey).key;
        const { state, changed } = await writeFavorite(config, key, favorite);
        const isFavorite = state.favorites.includes(key);
        return {
          success: true,
          projectKey: key,
          isFavorite,
          message: changed
            ? (isFavorite ? '已加入我的最愛' : '已取消我的最愛')
            : (isFavorite ? '原本已是我的最愛' : '原本不是我的最愛'),
        };
      }),

      setProjectCompleted: safe(async (_parent, { projectKey, completed }) => {
        const key = resolveProjectKey(config, projectKey).key;
        const { metadata, changed } = await writeCompleted(config, key, completed);
        const isCompleted = metadata.completedProjects.includes(key);
        return {
          success: true,
          projectKey: key,
          isCompleted,
          message: changed
            ? (isCompleted ? '已標記為已完成，會從專案列表移除' : '已取消已完成標記，會重新出現在專案列表')
            : (isCompleted ? '原本就是已完成' : '原本就不是已完成'),
        };
      }),

      updateProjectInfo: safe(async (_parent, { projectKey, name, description }) => {
        const project = await loadProject(config, projectKey);
        const metadata = await writeProjectInfo(project, { name, description });
        return {
          success: true,
          projectKey: project.key,
          name: metadata.name || '',
          description: metadata.description || '',
          message: metadata.name ? `已更新專案名稱：${metadata.name}` : '已清除專案名稱',
        };
      }),

      generateRefImage: safe(async (_parent, { projectKey, refId }) => {
        const project = await loadProject(config, projectKey);
        const reference = findReference(project, refId);
        const metadata = await readMetadata(project);
        // 參考圖模型存在 metadata（空字串時沿用 config 預設）。
        const generationConfig = generationConfigFor(config, metadata);

        const audio = isAudioReference(reference);
        const generated = config.useMock
          ? (audio
            ? await generateMockRefAudio({ project, reference, config: generationConfig })
            : await generateMockRefImage({ project, reference, config: generationConfig }))
          : await realGenerateRefImage({ project, reference, config: generationConfig });

        // 生成不寫 metadata：工具本來就會挑最新的檔案，選用版本只由使用者手動點選記錄。
        const detail = await buildProjectDetail(config, project);
        const mode = config.useMock ? 'Mock ' : '';
        return {
          success: true,
          projectKey: project.key,
          targetId: refId,
          message: `已生成${mode}${audio ? '參考音訊' : '參考圖'}：${generated.fileName}`,
          generatedFile: generated.fileName,
          generatedUrl: buildAssetUrl(config, project, 'refs', refId, generated.fileName),
          assets: detail.assets,
          metadata: detail.data.metadata,
        };
      }),

      generateAllRefs: safe(async (_parent, { projectKey }) => {
        const project = await loadProject(config, projectKey);
        const references = project.data.references;
        const metadata = await readMetadata(project);
        const generationConfig = generationConfigFor(config, metadata);
        let items;

        if (config.useMock) {
          items = [];
          for (const reference of references) {
            try {
              const generated = isAudioReference(reference)
                ? await generateMockRefAudio({ project, reference, config: generationConfig })
                : await generateMockRefImage({ project, reference, config: generationConfig });
              items.push({ id: reference.id, fileName: generated.fileName, error: null });
            } catch (error) {
              items.push({ id: reference.id, fileName: null, error: error.message || String(error) });
            }
          }
        } else {
          const result = await generateAllRefImages({ project, config: generationConfig });
          items = result.items;
        }

        const detail = await buildProjectDetail(config, project);
        const generatedCount = items.filter((item) => item.fileName).length;
        const failedCount = items.length - generatedCount;
        return {
          success: failedCount === 0,
          projectKey: project.key,
          message: failedCount
            ? `已生成 ${generatedCount} 個參考，${failedCount} 個失敗`
            : `已生成全部 ${generatedCount} 個參考`,
          generatedCount,
          failedCount,
          items,
          assets: detail.assets,
        };
      }),

      generateShotVideo: safe(async (_parent, { projectKey, shotId }) => {
        const project = await loadProject(config, projectKey);
        const shot = findShot(project, shotId);
        const metadata = await readMetadata(project);

        // 沒有手動選用時，resolveShotReferences 會取資料夾最新的圖（不寫 metadata）。
        const references = await resolveShotReferences(project, shot, metadata);

        if (!config.useMock) {
          const missing = references.filter((item) => item.missing);
          if (missing.length) {
            const detail = missing.map(missingRefDetail).join('、');
            throw new GraphQLError(
              `分鏡 ${shot.id} 缺少參考：${detail}。請先生成參考圖／音訊；`
              + '若檔案已存在但選用路徑失效，請重新選用版本。',
            );
          }
        }

        // 重新生成時清掉手動選用，避免舊選用擋住新結果；完成後由「工具取最新」接手。
        await clearShotVideoSelection(project, shotId);

        const generationConfig = generationConfigFor(config, metadata, { preview: Boolean(shot.preview) });
        const generated = config.useMock
          ? await generateMockShotVideo({ project, shot, config: generationConfig })
          : await realGenerateShotVideo({ project, shot, references, config: generationConfig });

        // 合併工具會抓 video/<shotId>/ 內最新的影片，所以生成後不需要寫 metadata。
        const detail = await buildProjectDetail(config, project);
        const mode = config.useMock ? 'Mock ' : '';
        return {
          success: true,
          projectKey: project.key,
          targetId: shotId,
          message: `已生成${mode}影片：${generated.fileName}`,
          generatedFile: generated.fileName,
          generatedUrl: buildAssetUrl(config, project, 'video', shotId, generated.fileName),
          assets: detail.assets,
          metadata: detail.data.metadata,
        };
      }),

      generateShotMusic: safe(async (_parent, { projectKey, shotId }) => {
        const project = await loadProject(config, projectKey);
        const shot = findShot(project, shotId);
        const prompt = String(shot.music_prompt ?? '').trim();
        if (!prompt) {
          throw new GraphQLError(`分鏡 ${shot.id} 沒有音樂提示詞（music_prompt），請先填寫再生成`);
        }
        const musicDuration = Number(shot.music_duration);
        const durationSec = musicDuration > 0 ? musicDuration : Number(shot.duration);
        if (!Number.isFinite(durationSec) || durationSec <= 0) {
          throw new GraphQLError(`分鏡 ${shot.id} 沒有有效的音樂長度（music_duration）`);
        }

        const generated = config.useMock
          ? await generateMockShotMusic({ project, shot })
          : await realGenerateShotMusic({ project, shot, config });

        const detail = await buildProjectDetail(config, project);
        const mode = config.useMock ? 'Mock ' : '';
        return {
          success: true,
          projectKey: project.key,
          shotId,
          message: `已生成${mode}音樂：${generated.fileName}`,
          generatedFile: generated.fileName,
          generatedUrl: buildAssetUrl(config, project, 'music', shotId, generated.fileName),
          assets: detail.assets,
        };
      }),

      submitVideoBatch: safe(async (_parent, { projectKey, shotIds }) => {
        const project = await loadProject(config, projectKey);
        const metadata = await readMetadata(project);
        const ignored = new Set(metadata.ignoredVideos || []);
        const requested = Array.isArray(shotIds) ? new Set(shotIds.map(String)) : null;
        const targets = project.data.shots.filter((shot) => (
          !ignored.has(shot.id) && (!requested || requested.has(shot.id))
        ));

        // 重新投稿（含單鏡重生）時先清掉手動選用版本，避免舊選用擋住新結果。
        // 只清本次目標分鏡；其他分鏡與 ignored 狀態不動。
        for (const shot of targets) {
          await clearShotVideoSelection(project, shot.id);
        }

        const items = [];
        for (const shot of targets) {
          try {
            // 每個分鏡可各自勾「預覽」：勾了就忽略全域尺寸／turbo，用該方向最小尺寸＋ turbo。
            const shotConfig = generationConfigFor(config, metadata, { preview: Boolean(shot.preview) });
            if (config.useMock) {
              await generateMockShotVideo({ project, shot, config: shotConfig });
              items.push({ shotId: shot.id, promptId: null, seed: null, status: 'ready', error: null });
              continue;
            }

            const references = config.generation.video.mode === 'r2v'
              ? await resolveShotReferences(project, shot, metadata)
              : [];
            const missing = references.filter((item) => item.missing);
            if (missing.length) {
              const detail = missing.map(missingRefDetail).join('、');
              throw new Error(`分鏡 ${shot.id} 缺少參考：${detail}`);
            }
            const submitted = await submitShotVideo({ project, shot, references, config: shotConfig });
            items.push({
              shotId: shot.id,
              promptId: submitted.promptId,
              seed: submitted.seed,
              status: submitted.promptId ? 'queued' : 'failed',
              error: submitted.promptId ? null : (submitted.job?.error || 'ComfyUI 未接受工作'),
            });
          } catch (error) {
            items.push({ shotId: shot.id, promptId: null, seed: null, status: 'failed', error: error.message || String(error) });
          }
        }

        if (videoJobs && !config.useMock && items.some((item) => item.status === 'queued')) {
          await videoJobs.markActive(project.key);
        }
        const submitted = items.filter((item) => item.status === 'queued' || item.status === 'ready').length;
        const failed = items.length - submitted;
        return {
          success: items.length > 0 && failed === 0,
          projectKey: project.key,
          message: failed
            ? `已投稿 ${submitted} 個分鏡，${failed} 個失敗`
            : `已投稿 ${submitted} 個分鏡，背景將自動下載結果`,
          submitted,
          failed,
          items,
        };
      }),

      downloadAllVideos: safe(async (_parent, { projectKey }) => {
        const project = await loadProject(config, projectKey);
        if (config.useMock) {
          const metadata = await readMetadata(project);
          for (const shot of project.data.shots) {
            await generateMockShotVideo({
              project,
              shot,
              config: generationConfigFor(config, metadata, { preview: Boolean(shot.preview) }),
            });
          }
          return {
            success: true,
            projectKey: project.key,
            message: `已強制產生 ${project.data.shots.length} 個 Mock 影片`,
            downloaded: project.data.shots.length,
            pending: 0,
            failed: 0,
          };
        }

        const jobsFile = path.join(project.videoDir, 'render_jobs.json');
        if (!(await pathExists(jobsFile))) {
          throw new GraphQLError('尚無 render_jobs.json，請先投稿分鏡');
        }
        const result = await downloadVideoJobs({ project, config, wait: false, allowNonZero: true });
        if (videoJobs) await videoJobs.markActive(project.key);
        const summary = result.summary || {};
        const downloaded = Number(summary.downloaded) || 0;
        const pending = Array.isArray(summary.pending) ? summary.pending.length : 0;
        const failed = Array.isArray(summary.failed) ? summary.failed.length : 0;
        return {
          success: failed === 0,
          projectKey: project.key,
          message: failed
            ? `強制下載完成：${downloaded} 個成功，${pending} 個待處理，${failed} 個失敗`
            : `強制下載完成：${downloaded} 個成功，${pending} 個待處理`,
          downloaded,
          pending,
          failed,
        };
      }),

      resetVideoJobs: safe(async (_parent, { projectKey }) => {
        const project = await loadProject(config, projectKey);
        if (config.useMock) {
          return {
            success: true,
            projectKey: project.key,
            message: 'Mock 模式沒有背景下載狀態需要清除',
            resetCount: 0,
            reportCleared: 0,
          };
        }
        const result = await resetVideoJobsStatus(project);
        if (videoJobs) videoJobs.deactivate(project.key);
        let message;
        if (!result.fileExists) message = '尚無 render_jobs.json，無需清除';
        else if (!result.resetCount && !result.reportCleared) message = 'render_jobs.json 內沒有需要清除的投稿狀態';
        else {
          message = `已將 ${result.resetCount} 個分鏡標記為 ready 並停止追蹤`
            + (result.reportCleared ? `（清除 ${result.reportCleared} 筆下載紀錄）` : '');
        }
        return {
          success: true,
          projectKey: project.key,
          message,
          resetCount: result.resetCount,
          reportCleared: result.reportCleared,
        };
      }),

      selectRefImage: safe(async (_parent, { projectKey, refId, fileName }) => {
        const project = await loadProject(config, projectKey);
        findReference(project, refId);
        const metadata = await selectRefImage(project, refId, fileName);
        return {
          success: true,
          projectKey: project.key,
          targetId: refId,
          selectedFile: fileName,
          selectedUrl: buildAssetUrl(config, project, 'refs', refId, fileName),
          metadata: await toGraphQLMetadata(config, project, metadata),
        };
      }),

      updateReference: safe(async (_parent, { projectKey, refId, prompt }) => {
        const project = await loadProject(config, projectKey);
        await writeReference(project, refId, { prompt });
        const refreshed = await loadProject(config, projectKey);
        return {
          success: true,
          projectKey: project.key,
          targetId: refId,
          message: `已更新 ${refId} 的 prompt`,
          shots: refreshed.data.shots,
          references: refreshed.data.references,
        };
      }),

      updateShot: safe(async (_parent, { projectKey, shotId, prompt, duration, musicPrompt, musicDuration, musicVolume, preview }) => {
        const project = await loadProject(config, projectKey);
        const result = await writeShot(project, shotId, { prompt, duration, musicPrompt, musicDuration, musicVolume, preview });
        const refreshed = await loadProject(config, projectKey);
        const parts = [];
        if (prompt !== undefined && prompt !== null) parts.push('prompt');
        if (duration !== undefined && duration !== null) parts.push(`duration=${result.duration}s`);
        if (musicPrompt !== undefined && musicPrompt !== null) parts.push('music_prompt');
        if (musicDuration !== undefined && musicDuration !== null) parts.push(`music_duration=${result.music_duration}s`);
        if (musicVolume !== undefined && musicVolume !== null) parts.push(`music_volume=${result.music_volume}`);
        if (preview !== undefined && preview !== null) parts.push(`預覽=${result.preview ? '開啟' : '關閉'}`);
        return {
          success: true,
          projectKey: project.key,
          targetId: shotId,
          message: `已更新 ${shotId} 的 ${parts.join('、') || '欄位'}`,
          shots: refreshed.data.shots,
          references: refreshed.data.references,
        };
      }),

      moveShot: safe(async (_parent, { projectKey, shotId, direction }) => {
        const project = await loadProject(config, projectKey);
        const result = await moveShotInFile(project, shotId, direction);
        const refreshed = await loadProject(config, projectKey);
        const label = result.direction === 'up' ? '前移' : '後移';
        return {
          success: true,
          projectKey: project.key,
          targetId: shotId,
          direction: result.direction,
          message: `已將 ${shotId} ${label}（第 ${result.from + 1} → 第 ${result.to + 1} 個分鏡）`,
          shots: refreshed.data.shots,
          references: refreshed.data.references,
        };
      }),

      updateRawJson: safe(async (_parent, { projectKey, content }) => {
        const project = await loadProject(config, projectKey);
        const result = await writeRawJson(project, content);
        const parts = [`已覆蓋 ${project.fileName}（${result.refCount} 參考圖、${result.shotCount} 分鏡）`];
        if (result.warnings.length) parts.push(`提醒：${result.warnings.join('；')}`);
        return {
          success: true,
          projectKey: project.key,
          message: parts.join('，'),
          byteSize: result.byteSize,
          refCount: result.refCount,
          shotCount: result.shotCount,
          warnings: result.warnings,
        };
      }),

      updateItemRawJson: safe(async (_parent, { projectKey, kind, id, content }) => {
        const project = await loadProject(config, projectKey);
        const result = await writeItemRawJson(project, kind, id, content);
        const label = result.kind === 'ref' ? '參考' : '分鏡';
        const parts = [`已更新${label} ${id} 的 RAW JSON（${result.refCount} 參考、${result.shotCount} 分鏡）`];
        if (result.warnings.length) parts.push(`提醒：${result.warnings.join('；')}`);
        return {
          success: true,
          projectKey: project.key,
          kind: result.kind,
          targetId: id,
          message: parts.join('，'),
          byteSize: result.byteSize,
          refCount: result.refCount,
          shotCount: result.shotCount,
          warnings: result.warnings,
        };
      }),

      updateGenerationSettings: safe(async (_parent, { projectKey, width, height, turbo, refModel, refTypes }) => {
        const project = await loadProject(config, projectKey);
        const metadata = await writeGenerationSettings(project, { width, height, turbo, refModel, refTypes });
        const graphqlMetadata = await toGraphQLMetadata(config, project, metadata);
        const { generation } = graphqlMetadata;
        const model = generation.refModel || config.generation.refs.model;
        return {
          success: true,
          projectKey: project.key,
          message: `已儲存生成設定：${generation.width}×${generation.height}，${generation.turbo ? '使用' : '不使用'} turbo，`
            + `參考圖模型 ${model}，引用類型 ${generation.refTypes.join('、')}`,
          generation,
        };
      }),

      copyReferenceToProject: safe(async (_parent, { projectKey, refId, targetKey }) => {
        const project = await loadProject(config, projectKey);
        const result = await copyRefToProject(config, project, refId, targetKey);
        const parts = [
          `已將參考 ${refId} ${result.action === 'inserted' ? '新增' : '覆蓋'}到 ${result.targetKey}`
          + `（${result.refCount} 參考、${result.shotCount} 分鏡）`,
          result.copiedFiles
            ? `複製 ${result.copiedFiles} 個檔案（${result.copiedBytes} bytes）`
            : '來源沒有已生成的檔案，只複製了 JSON 元素',
        ];
        if (result.warnings.length) parts.push(`提醒：${result.warnings.join('；')}`);
        return {
          success: true,
          projectKey: project.key,
          ...result,
          message: parts.join('，'),
        };
      }),

      createProject: safe(async (_parent, { fileName }) => {
        const created = await createEmptyProject(config, fileName);
        return {
          success: true,
          projectKey: created.key,
          folderName: created.folderName,
          fileName: created.fileName,
          message: `已在 ${created.folderName}/ 建立 ${created.fileName}`,
        };
      }),

      mergeProjects: safe(async (_parent, { projectKeys, targetFolder, fileName, choices }) => (
        runMergeProjects(config, { projectKeys, targetFolder, fileName, choices })
      )),

      setProjectLink: safe(async (_parent, { projectKey, targetKey }) => {
        const project = await loadProject(config, projectKey);
        if (targetKey === project.key) throw new GraphQLError('不能連結到自己的專案');
        // 先確認目標存在且格式正確，避免建立指向不存在檔案的連結。
        const target = await loadProject(config, targetKey);
        const before = await readMetadata(project);
        const existed = before.links.some((link) => link.targetKey === target.key);
        const metadata = await setProjectLinkMeta(project, target.key);
        const graphqlMetadata = await toGraphQLMetadata(config, project, metadata);
        return {
          success: true,
          projectKey: project.key,
          message: existed
            ? `已在連結清單中：${target.key}`
            : `已建立連結：${project.key} → ${target.key}（共 ${metadata.links.length} 個目標）`,
          links: graphqlMetadata.links,
        };
      }),

      removeProjectLink: safe(async (_parent, { projectKey, targetKey }) => {
        const project = await loadProject(config, projectKey);
        const normalized = typeof targetKey === 'string' ? targetKey.trim() : '';
        if (!normalized) throw new GraphQLError('沒有指定要移除的連結');
        const before = await readMetadata(project);
        const existed = before.links.some((link) => link.targetKey === normalized);
        const metadata = await removeProjectLinkMeta(project, normalized);
        const graphqlMetadata = await toGraphQLMetadata(config, project, metadata);
        return {
          success: true,
          projectKey: project.key,
          message: existed
            ? `已移除連結：${project.key} → ${normalized}（剩 ${metadata.links.length} 個）`
            : `原本就沒有這個連結：${normalized}`,
          links: graphqlMetadata.links,
        };
      }),

      clearProjectLinks: safe(async (_parent, { projectKey }) => {
        const project = await loadProject(config, projectKey);
        const before = await readMetadata(project);
        const metadata = await clearProjectLinksMeta(project);
        const graphqlMetadata = await toGraphQLMetadata(config, project, metadata);
        return {
          success: true,
          projectKey: project.key,
          message: before.links.length
            ? `已解除全部連結（${before.links.length} 個目標）`
            : '原本就沒有設定專案連結',
          links: graphqlMetadata.links,
        };
      }),

      syncProjectLink: safe(async (_parent, { projectKey, targetKey }) => {
        const project = await loadProject(config, projectKey);
        const metadata = await readMetadata(project);
        if (!metadata.links.length) throw new GraphQLError('尚未建立專案連結，請先選擇目標專案');

        // 指定 targetKey 時只同步該目標（UI 每個目標各有一顆同步按鈕）。
        const only = typeof targetKey === 'string' ? targetKey.trim() : '';
        const links = only
          ? metadata.links.filter((link) => link.targetKey === only)
          : metadata.links;
        if (only && !links.length) {
          throw new GraphQLError(`這個目標不在連結清單中：${only}`);
        }

        // 逐一同步：單一目標失敗（例如檔案被刪）不會中止其他目標。
        const targets = [];
        for (const link of links) {
          const targetKey = link.targetKey;
          try {
            const result = await copyProjectJson(config, project, targetKey);
            const parts = [`已同步 ${targetKey}`, `${result.refCount} 參考圖、${result.shotCount} 分鏡`];
            if (result.warnings.length) parts.push(`提醒：${result.warnings.join('；')}`);
            targets.push({
              targetKey,
              ok: true,
              message: parts.join('，'),
              refCount: result.refCount,
              shotCount: result.shotCount,
              byteSize: result.byteSize,
              warnings: result.warnings,
            });
          } catch (error) {
            targets.push({
              targetKey,
              ok: false,
              message: error.message,
              refCount: 0,
              shotCount: 0,
              byteSize: 0,
              warnings: [],
            });
          }
        }

        const syncedCount = targets.filter((item) => item.ok).length;
        const failedCount = targets.length - syncedCount;
        const failed = targets.filter((item) => !item.ok);
        let message = failedCount
          ? `同步完成：成功 ${syncedCount} 個、失敗 ${failedCount} 個（${failed.map((item) => item.targetKey).join('、')}）`
          : `已同步提示詞到 ${syncedCount} 個專案`;
        if (failed.length) {
          message += `；${failed.map((item) => `${item.targetKey}：${item.message}`).join('；')}`;
        }
        return {
          success: syncedCount > 0,
          projectKey: project.key,
          message,
          syncedCount,
          failedCount,
          targets,
        };
      }),

      updateYoutubeMeta: safe(async (_parent, { projectKey, title, description, playlist, privacy }) => {
        const project = await loadProject(config, projectKey);
        const metadata = await updateYoutubeMeta(project, { title, description, playlist, privacy });
        const graphqlMetadata = await toGraphQLMetadata(config, project, metadata);
        return {
          success: true,
          projectKey: project.key,
          message: '已儲存 YouTube 上傳設定',
          youtube: graphqlMetadata.youtube,
        };
      }),

      updateTiktokMeta: safe(async (_parent, { projectKey, title, privacy, disableComment, disableDuet, disableStitch }) => {
        const project = await loadProject(config, projectKey);
        const metadata = await updateTiktokMeta(project, { title, privacy, disableComment, disableDuet, disableStitch });
        const graphqlMetadata = await toGraphQLMetadata(config, project, metadata);
        return {
          success: true,
          projectKey: project.key,
          message: '已儲存 TikTok 上傳設定',
          tiktok: graphqlMetadata.tiktok,
        };
      }),

      selectShotVideo: safe(async (_parent, { projectKey, shotId, fileName }) => {
        const project = await loadProject(config, projectKey);
        findShot(project, shotId);
        const metadata = await selectShotVideo(project, shotId, fileName);
        return {
          success: true,
          projectKey: project.key,
          targetId: shotId,
          selectedFile: fileName,
          selectedUrl: buildAssetUrl(config, project, 'video', shotId, fileName),
          metadata: await toGraphQLMetadata(config, project, metadata),
        };
      }),

      setShotVideoIgnored: safe(async (_parent, { projectKey, shotId, ignored }) => {
        const project = await loadProject(config, projectKey);
        findShot(project, shotId);
        const metadata = await setShotVideoIgnored(project, shotId, ignored);
        return {
          success: true,
          projectKey: project.key,
          shotId,
          isIgnored: ignored,
          metadata: await toGraphQLMetadata(config, project, metadata),
        };
      }),

      setShotFlagged: safe(async (_parent, { projectKey, shotId, flagged }) => {
        const project = await loadProject(config, projectKey);
        findShot(project, shotId);
        const metadata = await setShotFlag(project, shotId, flagged);
        return {
          success: true,
          projectKey: project.key,
          shotId,
          isFlagged: flagged,
          metadata: await toGraphQLMetadata(config, project, metadata),
        };
      }),

      autoSelectLatest: safe(async (_parent, { projectKey }) => {
        const project = await loadProject(config, projectKey);
        const metadata = await readMetadata(project);
        await autoSelectLatestAssets(project, metadata);

        const detail = await buildProjectDetail(config, project);
        const refCount = detail.data.metadata.selectedRefs.length;
        const videoCount = detail.data.metadata.selectedVideos.length;
        const message = refCount + videoCount === 0
          ? '沒有找到可選用的檔案，請先生成或放入 output/<劇本檔名>/refs、video'
          : `已補選最新版本：參考圖 ${refCount} 張、影片 ${videoCount} 個`;

        return {
          success: true,
          projectKey: project.key,
          message,
          selectedRefCount: refCount,
          selectedVideoCount: videoCount,
          assets: detail.assets,
          metadata: detail.data.metadata,
        };
      }),

      syncDurations: safe(async (_parent, { projectKey, rate, minDuration, dryRun = false, shotIds = [] }) => {
        const project = await loadProject(config, projectKey);
        const targetIds = (Array.isArray(shotIds) ? shotIds : [])
          .map((id) => String(id ?? '').trim())
          .filter(Boolean);
        const result = await runSyncDurations(project, config, { rate, minDuration, dryRun, shotIds: targetIds });
        const summary = result.summary ?? {};
        const changed = Number(summary.changed ?? 0);

        const asShot = (shot) => ({
          id: String(shot.id),
          prompt: String(shot.prompt ?? ''),
          duration: Number(shot.duration) || 0,
          dialog: String(shot.dialog ?? ''),
          ref_ids: Array.isArray(shot.ref_ids) ? shot.ref_ids.map(String) : [],
          music_prompt: String(shot.music_prompt ?? ''),
          music_duration: Number(shot.music_duration) || 0,
          music_volume: Number.isFinite(Number(shot.music_volume)) ? Number(shot.music_volume) : 1,
        });

        // dryRun 不改原檔，用工具寫出的暫存結果回報；否則重讀劇本拿實際寫入值。
        const shots = dryRun
          ? (result.shots ?? project.data.shots).map(asShot)
          : (await loadProject(config, projectKey)).data.shots;

        const total = Number(summary.new_total_sec);
        const prefix = targetIds.length ? `分鏡 ${targetIds.join('、')}：` : '';
        const message = dryRun
          ? `${prefix}試算完成：${changed} 個分鏡需要調整${Number.isFinite(total) ? `，總時長 ${total}s` : ''}（未寫檔）`
          : `${prefix}已依台詞校正 ${changed} 個分鏡時長${Number.isFinite(total) ? `，總時長 ${total}s` : ''}`;

        return {
          success: true,
          projectKey: project.key,
          message,
          changed,
          totalSeconds: Number.isFinite(total) ? total : null,
          shots,
          dryRun: Boolean(dryRun),
        };
      }),

      mergeProjectVideos: safe(async (_parent, { projectKey, transition, transitionSeconds }) => {
        const project = await loadProject(config, projectKey);
        // 先驗證轉場再挑片：名稱打錯時不必等到合併階段才失敗。
        // 沒指定就用 config.merge 的預設值；null 代表「用該效果的預設長度」。
        const chosen = await resolveMergeTransition(
          config,
          transition ?? config.merge.transition,
          transitionSeconds ?? config.merge.transitionSeconds,
        );
        const metadata = await readMetadata(project);
        const ignored = new Set(metadata.ignoredVideos);

        const skippedShotIds = [];
        const candidates = [];
        const missingShotIds = [];

        // metadata 只記錄「使用者手動選過的版本」與忽略清單；沒手動選過時取資料夾最新影片。
        for (const shot of project.data.shots) {
          if (ignored.has(shot.id)) {
            skippedShotIds.push(shot.id);
            continue;
          }

          let filePath = null;
          const selectedFile = metadata.selectedVideos[shot.id];
          if (selectedFile) {
            try {
              const selectedPath = resolveAssetPath(project, 'video', shot.id, selectedFile);
              if (await pathExists(selectedPath)) filePath = selectedPath;
            } catch {
              // 選用檔名不合法時退回取最新檔案。
            }
          }
          if (!filePath) {
            try {
              const dir = resolveAssetPath(project, 'video', shot.id);
              const files = await listAssetFiles(dir, 'video');
              if (files.length) filePath = path.join(dir, files[0].name);
            } catch {
              // id 不合法，視為找不到影片。
            }
          }
          if (!filePath) {
            missingShotIds.push(shot.id);
            continue;
          }
          candidates.push({ shotId: shot.id, filePath });
        }

        if (missingShotIds.length) {
          return {
            success: false,
            projectKey: project.key,
            message: `尚有未忽略的分鏡找不到影片：${missingShotIds.join('、')}`,
            outputUrl: null,
            mergedShotIds: [],
            skippedShotIds,
            subtitleFile: null,
            musicTimeline: null,
            transition: chosen.id,
            transitionSeconds: chosen.seconds,
          };
        }

        if (candidates.length === 0) {
          return {
            success: false,
            projectKey: project.key,
            message: '沒有可合併的分鏡（所有分鏡都被忽略，或劇本沒有任何 shots）',
            outputUrl: null,
            mergedShotIds: [],
            skippedShotIds,
            subtitleFile: null,
            musicTimeline: null,
            transition: chosen.id,
            transitionSeconds: chosen.seconds,
          };
        }

        // 真實模式走 workspace/tools/concat_videos_from_report.mjs（同時產生字幕），
        // 失敗時退回內建 ffmpeg 合併，確保使用者的選用與忽略不會白做。
        // 內建合併沒有轉場，退回去時會在訊息裡說明。
        let merged;
        let mergeWarning = null;
        let transitionDropped = false;
        if (config.useMock) {
          merged = await mergeVideos({ project, files: candidates.map((item) => item.filePath), config });
          transitionDropped = chosen.id !== 'none';
        } else {
          try {
            merged = await mergeWithTool({ project, candidates, config, transition: chosen });
          } catch (error) {
            mergeWarning = error.message;
            transitionDropped = chosen.id !== 'none';
            console.warn(`[merge] 工具合併失敗，改用內建 ffmpeg 合併：${error.message}`);
            merged = await mergeVideos({ project, files: candidates.map((item) => item.filePath), config });
          }
        }

        const parts = [`已合併 ${candidates.length} 個分鏡`];
        if (skippedShotIds.length) parts.push(`跳過 ${skippedShotIds.length} 個`);
        if (chosen.id !== 'none' && !transitionDropped) {
          parts.push(`轉場 ${chosen.id} ${chosen.seconds}s`);
        }
        parts.push(merged.fileName);
        if (merged.subtitle) parts.push(`字幕 ${merged.subtitle}`);
        if (merged.musicTimeline) parts.push(`音樂時間段 ${merged.musicTimeline}`);
        if (mergeWarning) parts.push('（工具合併失敗，已改用內建合併）');
        if (transitionDropped) parts.push(`（內建合併不支援轉場，這次是硬切）`);

        return {
          success: true,
          projectKey: project.key,
          message: parts.join('，'),
          outputUrl: buildOutputUrl(config, project, merged.fileName),
          mergedShotIds: candidates.map((item) => item.shotId),
          skippedShotIds,
          subtitleFile: merged.subtitle ?? null,
          musicTimeline: merged.musicTimeline ?? null,
          transition: transitionDropped ? 'none' : chosen.id,
          transitionSeconds: transitionDropped ? 0 : chosen.seconds,
        };
      }),
    },

    ProjectDetail: {
      data: (parent) => parent.data,
      assets: (parent) => parent.assets,
    },
  };
}
