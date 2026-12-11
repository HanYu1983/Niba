import path from 'node:path';
import { GraphQLError } from 'graphql';
import { listMergedArtifacts } from '../artifactService.mjs';
import { buildAssetUrl, buildOutputUrl, buildProjectAssets, listAssetFiles } from '../assetService.mjs';
import { resolveAssetPath, resolveProjectKey, resolveVideoDir } from '../config.mjs';
import { readEditorState, setProjectFavorite as writeFavorite } from '../editorState.mjs';
import {
  appMetadataPath,
  readAppMetadata,
  setEnabledSizes as writeEnabledSizes,
  setProjectCompleted as writeCompleted,
} from '../appMetadata.mjs';
import { syncDurations as runSyncDurations } from '../durationService.mjs';
import { generateMockRefImage, generateMockShotVideo } from './mocks.mjs';
import { generateRefImage as realGenerateRefImage } from '../generators/refGenerator.mjs';
import { generateAllRefImages } from '../generators/refBatchGenerator.mjs';
import {
  generateShotVideo as realGenerateShotVideo,
  submitShotVideo,
  downloadVideoJobs,
} from '../generators/videoGenerator.mjs';
import { readVideoStatus } from '../videoJobService.mjs';
import { mergeProjectVideos as mergeVideos } from '../generators/videoMerger.mjs';
import { mergeWithTool } from '../generators/toolMerge.mjs';
import {
  autoSelectLatest as autoSelectLatestAssets,
  clearShotVideoSelection,
  readMetadata,
  resolveShotReferences,
  selectRefImage,
  selectShotVideo,
  selectedVideoFor,
  setShotFlagged as setShotFlag,
  setShotVideoIgnored,
  toGraphQLMetadata,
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
  readRawJson,
  updateReference as writeReference,
  updateShot as writeShot,
  writeRawJson,
} from '../projectEditor.mjs';
import { SIZE_PRESETS, normalizeSize, sizeLabel } from '../sizes.mjs';
import { pathExists } from '../lib/fsUtils.mjs';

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

/** 把請求的尺寸字串正規化；省略時用 config 的預設尺寸。 */
function sizeOf(config, value) {
  return normalizeSize(value, config.generation.video.defaultSize).key;
}

async function buildProjectDetail(config, project, sizeKey) {
  const size = sizeOf(config, sizeKey);
  const metadata = await readMetadata(project);
  const [assets, graphqlMetadata] = await Promise.all([
    buildProjectAssets(config, project, metadata, size),
    toGraphQLMetadata(config, project, metadata, size),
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
  return {
    path: appMetadataPath(config),
    completedProjects,
    enabledSizes: metadata.enabledSizes,
  };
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

      sizeProfiles: safe(async () => {
        const appMetadata = await readAppMetadata(config);
        const enabled = new Set(appMetadata.enabledSizes);
        const defaultSize = config.generation.video.defaultSize;
        return {
          presets: SIZE_PRESETS.map((size) => ({
            key: size.key,
            width: size.width,
            height: size.height,
            orientation: size.orientation,
            isDefault: size.key === defaultSize,
            enabled: enabled.has(size.key),
          })),
          enabled: appMetadata.enabledSizes,
          defaultSize,
        };
      }),

      project: safe(async (_parent, { key, size }) => {
        try {
          const project = await loadProject(config, key);
          return await buildProjectDetail(config, project, size);
        } catch (error) {
          if (error instanceof ProjectNotFoundError) return null;
          throw error;
        }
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

      projectArtifacts: safe(async (_parent, { projectKey }) => {
        const project = await loadProject(config, projectKey);
        return listMergedArtifacts(config, project);
      }),

      videoBatchStatus: safe(async (_parent, { projectKey, size }) => (
        readVideoStatus(config, projectKey, size)
      )),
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

      setEnabledSizes: safe(async (_parent, { sizes }) => {
        const { enabled } = await writeEnabledSizes(config, sizes);
        return {
          success: true,
          enabled,
          message: `已啟用 ${enabled.length} 個生成尺寸：${enabled.map((key) => sizeLabel(key)).join('、')}`,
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

      generateRefImage: safe(async (_parent, { projectKey, refId, size }) => {
        const project = await loadProject(config, projectKey);
        const reference = findReference(project, refId);

        const generated = config.useMock
          ? await generateMockRefImage({ project, reference, config })
          : await realGenerateRefImage({ project, reference, config });

        // 生成不寫 metadata：工具本來就會挑最新的圖，選用版本只由使用者手動點選記錄。
        const detail = await buildProjectDetail(config, project, size);
        const mode = config.useMock ? 'Mock ' : '';
        return {
          success: true,
          projectKey: project.key,
          targetId: refId,
          message: `已生成${mode}參考圖：${generated.fileName}`,
          generatedFile: generated.fileName,
          generatedUrl: buildAssetUrl(config, project, 'refs', refId, generated.fileName),
          assets: detail.assets,
          metadata: detail.data.metadata,
        };
      }),

      generateAllRefs: safe(async (_parent, { projectKey, size }) => {
        const project = await loadProject(config, projectKey);
        const references = project.data.references;
        let items;

        if (config.useMock) {
          items = [];
          for (const reference of references) {
            try {
              const generated = await generateMockRefImage({ project, reference, config });
              items.push({ id: reference.id, fileName: generated.fileName, error: null });
            } catch (error) {
              items.push({ id: reference.id, fileName: null, error: error.message || String(error) });
            }
          }
        } else {
          const result = await generateAllRefImages({ project, config });
          items = result.items;
        }

        const detail = await buildProjectDetail(config, project, size);
        const generatedCount = items.filter((item) => item.fileName).length;
        const failedCount = items.length - generatedCount;
        return {
          success: failedCount === 0,
          projectKey: project.key,
          message: failedCount
            ? `已生成 ${generatedCount} 個參考圖，${failedCount} 個失敗`
            : `已生成全部 ${generatedCount} 個參考圖`,
          generatedCount,
          failedCount,
          items,
          assets: detail.assets,
        };
      }),

      generateShotVideo: safe(async (_parent, { projectKey, shotId, size: sizeArg }) => {
        const project = await loadProject(config, projectKey);
        const shot = findShot(project, shotId);
        const size = sizeOf(config, sizeArg);
        const metadata = await readMetadata(project);

        // 沒有手動選用時，resolveShotReferences 會取資料夾最新的圖（不寫 metadata）。
        const references = await resolveShotReferences(project, shot, metadata);

        if (!config.useMock) {
          const missing = references.filter((item) => item.missing);
          if (missing.length) {
            const detail = missing
              .map((item) => {
                if (item.missing === 'missing-file') return `${item.refId}（選用檔案不存在：${item.fileName}）`;
                if (item.missing === 'invalid') return `${item.refId}（選用檔名不合法：${item.fileName}）`;
                return `${item.refId}（資料夾內沒有可用圖片）`;
              })
              .join('、');
            throw new GraphQLError(
              `分鏡 ${shot.id} 缺少參考圖：${detail}。請先生成參考圖；`
              + '若檔案已存在但選用路徑失效，請重新選用版本。',
            );
          }
        }

        // 重新生成時清掉手動選用，避免舊選用擋住新結果；完成後由「工具取最新」接手。
        await clearShotVideoSelection(project, shotId, size);

        const generated = config.useMock
          ? await generateMockShotVideo({ project, shot, config, sizeKey: size })
          : await realGenerateShotVideo({ project, shot, references, config, sizeKey: size });

        // 合併工具會抓 video[/<尺寸>]/<shotId>/ 內最新的影片，所以生成後不需要寫 metadata。
        const detail = await buildProjectDetail(config, project, size);
        const mode = config.useMock ? 'Mock ' : '';
        return {
          success: true,
          projectKey: project.key,
          targetId: shotId,
          message: `已生成${mode}影片：${generated.fileName}（${size}）`,
          generatedFile: generated.fileName,
          generatedUrl: buildAssetUrl(config, project, 'video', shotId, generated.fileName, size),
          assets: detail.assets,
          metadata: detail.data.metadata,
        };
      }),

      submitVideoBatch: safe(async (_parent, { projectKey, shotIds, size: sizeArg }) => {
        const project = await loadProject(config, projectKey);
        const size = sizeOf(config, sizeArg);
        const metadata = await readMetadata(project);
        const ignored = new Set(metadata.ignoredVideos || []);
        const requested = Array.isArray(shotIds) ? new Set(shotIds.map(String)) : null;
        const targets = project.data.shots.filter((shot) => (
          !ignored.has(shot.id) && (!requested || requested.has(shot.id))
        ));

        // 重新投稿（含單鏡重生）時先清掉手動選用版本，避免舊選用擋住新結果。
        // 只清本次目標分鏡的這個尺寸；其他分鏡與 ignored 狀態不動。
        for (const shot of targets) {
          await clearShotVideoSelection(project, shot.id, size);
        }

        const items = [];
        for (const shot of targets) {
          try {
            if (config.useMock) {
              await generateMockShotVideo({ project, shot, config, sizeKey: size });
              items.push({ shotId: shot.id, promptId: null, seed: null, status: 'ready', error: null });
              continue;
            }

            const references = config.generation.video.mode === 'r2v'
              ? await resolveShotReferences(project, shot, metadata)
              : [];
            const missing = references.filter((item) => item.missing);
            if (missing.length) {
              const detail = missing.map((item) => `${item.refId}（資料夾內沒有可用圖片）`).join('、');
              throw new Error(`分鏡 ${shot.id} 缺少參考圖：${detail}`);
            }
            const submitted = await submitShotVideo({
              project, shot, references, config, sizeKey: size,
            });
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
          await videoJobs.markActive(project.key, size);
        }
        const submitted = items.filter((item) => item.status === 'queued' || item.status === 'ready').length;
        const failed = items.length - submitted;
        return {
          success: items.length > 0 && failed === 0,
          projectKey: project.key,
          message: failed
            ? `已投稿 ${submitted} 個分鏡（${size}），${failed} 個失敗`
            : `已投稿 ${submitted} 個分鏡（${size}），背景將自動下載結果`,
          submitted,
          failed,
          items,
        };
      }),

      downloadAllVideos: safe(async (_parent, { projectKey, size: sizeArg }) => {
        const project = await loadProject(config, projectKey);
        const size = sizeOf(config, sizeArg);
        if (config.useMock) {
          for (const shot of project.data.shots) {
            await generateMockShotVideo({ project, shot, config, sizeKey: size });
          }
          return {
            success: true,
            projectKey: project.key,
            message: `已強制產生 ${project.data.shots.length} 個 Mock 影片（${size}）`,
            downloaded: project.data.shots.length,
            pending: 0,
            failed: 0,
          };
        }

        const jobsFile = path.join(resolveVideoDir(config, project, size), 'render_jobs.json');
        if (!(await pathExists(jobsFile))) {
          throw new GraphQLError(`尺寸 ${size} 尚無 render_jobs.json，請先投稿分鏡`);
        }
        const result = await downloadVideoJobs({
          project, config, wait: false, allowNonZero: true, sizeKey: size,
        });
        if (videoJobs) await videoJobs.markActive(project.key, size);
        const summary = result.summary || {};
        const downloaded = Number(summary.downloaded) || 0;
        const pending = Array.isArray(summary.pending) ? summary.pending.length : 0;
        const failed = Array.isArray(summary.failed) ? summary.failed.length : 0;
        return {
          success: failed === 0,
          projectKey: project.key,
          message: failed
            ? `強制下載完成（${size}）：${downloaded} 個成功，${pending} 個待處理，${failed} 個失敗`
            : `強制下載完成（${size}）：${downloaded} 個成功，${pending} 個待處理`,
          downloaded,
          pending,
          failed,
        };
      }),

      selectRefImage: safe(async (_parent, { projectKey, refId, fileName, size }) => {
        const project = await loadProject(config, projectKey);
        findReference(project, refId);
        const metadata = await selectRefImage(project, refId, fileName);
        return {
          success: true,
          projectKey: project.key,
          targetId: refId,
          selectedFile: fileName,
          selectedUrl: buildAssetUrl(config, project, 'refs', refId, fileName),
          metadata: await toGraphQLMetadata(config, project, metadata, sizeOf(config, size)),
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

      updateShot: safe(async (_parent, { projectKey, shotId, prompt, duration }) => {
        const project = await loadProject(config, projectKey);
        const result = await writeShot(project, shotId, { prompt, duration });
        const refreshed = await loadProject(config, projectKey);
        const parts = [];
        if (prompt !== undefined && prompt !== null) parts.push('prompt');
        if (duration !== undefined && duration !== null) parts.push(`duration=${result.duration}s`);
        return {
          success: true,
          projectKey: project.key,
          targetId: shotId,
          message: `已更新 ${shotId} 的 ${parts.join('、') || '欄位'}`,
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

      updateYoutubeMeta: safe(async (_parent, { projectKey, title, description, playlist, privacy, size }) => {
        const project = await loadProject(config, projectKey);
        const metadata = await updateYoutubeMeta(project, { title, description, playlist, privacy });
        const graphqlMetadata = await toGraphQLMetadata(config, project, metadata, sizeOf(config, size));
        return {
          success: true,
          projectKey: project.key,
          message: '已儲存 YouTube 上傳設定',
          youtube: graphqlMetadata.youtube,
        };
      }),

      updateTiktokMeta: safe(async (_parent, { projectKey, title, privacy, disableComment, disableDuet, disableStitch, size }) => {
        const project = await loadProject(config, projectKey);
        const metadata = await updateTiktokMeta(project, { title, privacy, disableComment, disableDuet, disableStitch });
        const graphqlMetadata = await toGraphQLMetadata(config, project, metadata, sizeOf(config, size));
        return {
          success: true,
          projectKey: project.key,
          message: '已儲存 TikTok 上傳設定',
          tiktok: graphqlMetadata.tiktok,
        };
      }),

      selectShotVideo: safe(async (_parent, { projectKey, shotId, fileName, size: sizeArg }) => {
        const project = await loadProject(config, projectKey);
        const size = sizeOf(config, sizeArg);
        findShot(project, shotId);
        const metadata = await selectShotVideo(config, project, shotId, fileName, size);
        return {
          success: true,
          projectKey: project.key,
          targetId: shotId,
          selectedFile: fileName,
          selectedUrl: buildAssetUrl(config, project, 'video', shotId, fileName, size),
          metadata: await toGraphQLMetadata(config, project, metadata, size),
        };
      }),

      setShotVideoIgnored: safe(async (_parent, { projectKey, shotId, ignored, size }) => {
        const project = await loadProject(config, projectKey);
        findShot(project, shotId);
        const metadata = await setShotVideoIgnored(project, shotId, ignored);
        return {
          success: true,
          projectKey: project.key,
          shotId,
          isIgnored: ignored,
          metadata: await toGraphQLMetadata(config, project, metadata, sizeOf(config, size)),
        };
      }),

      setShotFlagged: safe(async (_parent, { projectKey, shotId, flagged, size }) => {
        const project = await loadProject(config, projectKey);
        findShot(project, shotId);
        const metadata = await setShotFlag(project, shotId, flagged);
        return {
          success: true,
          projectKey: project.key,
          shotId,
          isFlagged: flagged,
          metadata: await toGraphQLMetadata(config, project, metadata, sizeOf(config, size)),
        };
      }),

      autoSelectLatest: safe(async (_parent, { projectKey, size: sizeArg }) => {
        const project = await loadProject(config, projectKey);
        const size = sizeOf(config, sizeArg);
        const metadata = await readMetadata(project);
        await autoSelectLatestAssets(config, project, metadata, size);

        const detail = await buildProjectDetail(config, project, size);
        const refCount = detail.data.metadata.selectedRefs.length;
        const videoCount = detail.data.metadata.selectedVideos.length;
        const message = refCount + videoCount === 0
          ? `沒有找到可選用的檔案，請先生成或放入 output/<劇本檔名>/refs、video/${size}`
          : `已補選最新版本（${size}）：參考圖 ${refCount} 張、影片 ${videoCount} 個`;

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

      syncDurations: safe(async (_parent, { projectKey, rate, minDuration, dryRun = false }) => {
        const project = await loadProject(config, projectKey);
        const result = await runSyncDurations(project, config, { rate, minDuration, dryRun });
        const summary = result.summary ?? {};
        const changed = Number(summary.changed ?? 0);

        const asShot = (shot) => ({
          id: String(shot.id),
          prompt: String(shot.prompt ?? ''),
          duration: Number(shot.duration) || 0,
          dialog: String(shot.dialog ?? ''),
          ref_ids: Array.isArray(shot.ref_ids) ? shot.ref_ids.map(String) : [],
        });

        // dryRun 不改原檔，用工具寫出的暫存結果回報；否則重讀劇本拿實際寫入值。
        const shots = dryRun
          ? (result.shots ?? project.data.shots).map(asShot)
          : (await loadProject(config, projectKey)).data.shots;

        const total = Number(summary.new_total_sec);
        const message = dryRun
          ? `試算完成：${changed} 個分鏡需要調整${Number.isFinite(total) ? `，總時長 ${total}s` : ''}（未寫檔）`
          : `已依台詞校正 ${changed} 個分鏡時長${Number.isFinite(total) ? `，總時長 ${total}s` : ''}`;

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

      mergeProjectVideos: safe(async (_parent, { projectKey, size: sizeArg }) => {
        const project = await loadProject(config, projectKey);
        const size = sizeOf(config, sizeArg);
        const flatSize = config.generation.video.flatSizeKey;
        const videoDir = resolveVideoDir(config, project, size);
        const metadata = await readMetadata(project);
        const ignored = new Set(metadata.ignoredVideos);

        const skippedShotIds = [];
        const candidates = [];
        const missingShotIds = [];

        // metadata 只記錄「使用者手動選過的版本」與忽略清單；沒手動選過時取該尺寸資料夾最新影片。
        for (const shot of project.data.shots) {
          if (ignored.has(shot.id)) {
            skippedShotIds.push(shot.id);
            continue;
          }

          let filePath = null;
          const selectedFile = selectedVideoFor(metadata, shot.id, size, flatSize);
          if (selectedFile) {
            try {
              const selectedPath = resolveAssetPath(project, 'video', shot.id, selectedFile, videoDir);
              if (await pathExists(selectedPath)) filePath = selectedPath;
            } catch {
              // 選用檔名不合法時退回取最新檔案。
            }
          }
          if (!filePath) {
            try {
              const dir = resolveAssetPath(project, 'video', shot.id, null, videoDir);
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
            message: `尺寸 ${size} 尚有未忽略的分鏡找不到影片：${missingShotIds.join('、')}`,
            outputUrl: null,
            mergedShotIds: [],
            skippedShotIds,
            subtitleFile: null,
          };
        }

        if (candidates.length === 0) {
          return {
            success: false,
            projectKey: project.key,
            message: `尺寸 ${size} 沒有可合併的分鏡（所有分鏡都被忽略，或劇本沒有任何 shots）`,
            outputUrl: null,
            mergedShotIds: [],
            skippedShotIds,
            subtitleFile: null,
          };
        }

        // 真實模式走 workspace/tools/concat_videos_from_report.mjs（同時產生字幕），
        // 失敗時退回內建 ffmpeg 合併，確保使用者的選用與忽略不會白做。
        let merged;
        let mergeWarning = null;
        if (config.useMock) {
          merged = await mergeVideos({
            project, files: candidates.map((item) => item.filePath), config, sizeKey: size,
          });
        } else {
          try {
            merged = await mergeWithTool({ project, candidates, config, sizeKey: size });
          } catch (error) {
            mergeWarning = error.message;
            console.warn(`[merge] 工具合併失敗，改用內建 ffmpeg 合併：${error.message}`);
            merged = await mergeVideos({
              project, files: candidates.map((item) => item.filePath), config, sizeKey: size,
            });
          }
        }

        const parts = [`已合併 ${candidates.length} 個分鏡（${size}）`];
        if (skippedShotIds.length) parts.push(`跳過 ${skippedShotIds.length} 個`);
        parts.push(merged.fileName);
        if (merged.subtitle) parts.push(`字幕 ${merged.subtitle}`);
        if (mergeWarning) parts.push('（工具合併失敗，已改用內建合併）');

        return {
          success: true,
          projectKey: project.key,
          message: parts.join('，'),
          outputUrl: buildOutputUrl(config, project, merged.fileName),
          mergedShotIds: candidates.map((item) => item.shotId),
          skippedShotIds,
          subtitleFile: merged.subtitle ?? null,
        };
      }),
    },

    ProjectDetail: {
      data: (parent) => parent.data,
      assets: (parent) => parent.assets,
    },
  };
}
