import path from 'node:path';
import { GraphQLError } from 'graphql';
import { listMergedArtifacts } from '../artifactService.mjs';
import { buildAssetUrl, buildOutputUrl, buildProjectAssets, listAssetFiles } from '../assetService.mjs';
import { resolveAssetPath, resolveProjectKey } from '../config.mjs';
import { readEditorState, setProjectFavorite as writeFavorite } from '../editorState.mjs';
import { syncDurations as runSyncDurations } from '../durationService.mjs';
import { generateMockRefImage, generateMockShotVideo } from './mocks.mjs';
import { generateRefImage as realGenerateRefImage } from '../generators/refGenerator.mjs';
import { generateAllRefImages } from '../generators/refBatchGenerator.mjs';
import { generateShotVideo as realGenerateShotVideo } from '../generators/videoGenerator.mjs';
import { mergeProjectVideos as mergeVideos } from '../generators/videoMerger.mjs';
import { mergeWithTool } from '../generators/toolMerge.mjs';
import {
  autoSelectLatest as autoSelectLatestAssets,
  readMetadata,
  resolveShotReferences,
  selectRefImage,
  selectShotVideo,
  setShotVideoIgnored,
  toGraphQLMetadata,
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

export function createResolvers(config) {
  return {
    Query: {
      projects: safe(async () => {
        const [{ projects }, state] = await Promise.all([
          scanProjectCatalog(config),
          readEditorState(config),
        ]);
        const favorites = new Set(state.favorites);
        return [...projects.values()]
          .map((project) => ({
            ...projectSummary(project),
            isFavorite: favorites.has(project.key),
          }))
          .sort((a, b) => {
            if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
            return a.key.localeCompare(b.key, 'zh-Hant');
          });
      }),

      project: safe(async (_parent, { key }) => {
        try {
          const project = await loadProject(config, key);
          return await buildProjectDetail(config, project);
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

      generateRefImage: safe(async (_parent, { projectKey, refId }) => {
        const project = await loadProject(config, projectKey);
        const reference = findReference(project, refId);

        const generated = config.useMock
          ? await generateMockRefImage({ project, reference, config })
          : await realGenerateRefImage({ project, reference, config });

        // 生成不寫 metadata：工具本來就會挑最新的圖，選用版本只由使用者手動點選記錄。
        const detail = await buildProjectDetail(config, project);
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

      generateAllRefs: safe(async (_parent, { projectKey }) => {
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

        const detail = await buildProjectDetail(config, project);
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

      generateShotVideo: safe(async (_parent, { projectKey, shotId }) => {
        const project = await loadProject(config, projectKey);
        const shot = findShot(project, shotId);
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

        const generated = config.useMock
          ? await generateMockShotVideo({ project, shot, config })
          : await realGenerateShotVideo({ project, shot, references, config });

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

      mergeProjectVideos: safe(async (_parent, { projectKey }) => {
        const project = await loadProject(config, projectKey);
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
          };
        }

        // 真實模式走 workspace/tools/concat_videos_from_report.mjs（同時產生字幕），
        // 失敗時退回內建 ffmpeg 合併，確保使用者的選用與忽略不會白做。
        let merged;
        let mergeWarning = null;
        if (config.useMock) {
          merged = await mergeVideos({ project, files: candidates.map((item) => item.filePath), config });
        } else {
          try {
            merged = await mergeWithTool({ project, candidates, config });
          } catch (error) {
            mergeWarning = error.message;
            console.warn(`[merge] 工具合併失敗，改用內建 ffmpeg 合併：${error.message}`);
            merged = await mergeVideos({ project, files: candidates.map((item) => item.filePath), config });
          }
        }

        const parts = [`已合併 ${candidates.length} 個分鏡`];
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
