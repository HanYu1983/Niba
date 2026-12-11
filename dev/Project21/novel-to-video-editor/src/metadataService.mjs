import fs from 'node:fs/promises';
import path from 'node:path';
import { resolveAssetPath, resolveVideoDir } from './config.mjs';
import { buildAssetUrl, listAssetFiles } from './assetService.mjs';
import { pathExists, writeFileAtomic } from './lib/fsUtils.mjs';

const corruptWarned = new Set();

const YT_PRIVACY = new Set(['private', 'unlisted', 'public']);

function normalizeYoutubePrivacy(value) {
  return YT_PRIVACY.has(value) ? value : 'public';
}

const TIKTOK_PRIVACY = new Set([
  'PUBLIC_TO_EVERYONE',
  'MUTUAL_FOLLOW_FRIENDS',
  'FOLLOWER_OF_CREATOR',
  'SELF_ONLY',
]);

function normalizeTiktokPrivacy(value) {
  return TIKTOK_PRIVACY.has(value) ? value : 'SELF_ONLY';
}

export function emptyMetadata(projectKey) {
  return {
    projectKey,
    // 專案顯示名稱（可留空）；同時作為上傳社群平台的影片標題。
    name: '',
    // 視頻簡介；上傳 YouTube 時自動帶入說明。
    description: '',
    updatedAt: null,
    selectedRefs: {},
    selectedVideos: {},
    ignoredVideos: [],
    // 使用者標記「有瑕疵、待重做」的 shot_id；純註記，不影響合併與生成。
    flaggedShots: [],
    youtube: {
      title: '',
      description: '',
      playlist: '',
      privacy: 'public',
    },
    tiktok: {
      title: '',
      privacy: 'SELF_ONLY',
      disableComment: false,
      disableDuet: false,
      disableStitch: false,
    },
  };
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeMetadata(raw, projectKey) {
  const metadata = emptyMetadata(projectKey);
  if (!isPlainObject(raw)) return metadata;

  metadata.updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : null;
  if (typeof raw.name === 'string') metadata.name = raw.name.trim();
  if (typeof raw.description === 'string') metadata.description = raw.description;
  if (isPlainObject(raw.selectedRefs)) {
    for (const [key, value] of Object.entries(raw.selectedRefs)) {
      if (typeof value === 'string' && value) metadata.selectedRefs[key] = value;
    }
  }
  if (isPlainObject(raw.selectedVideos)) {
    for (const [key, value] of Object.entries(raw.selectedVideos)) {
      if (typeof value === 'string' && value) metadata.selectedVideos[key] = value;
    }
  }
  if (Array.isArray(raw.ignoredVideos)) {
    metadata.ignoredVideos = [...new Set(raw.ignoredVideos.filter((value) => typeof value === 'string' && value))];
  }
  if (Array.isArray(raw.flaggedShots)) {
    metadata.flaggedShots = [...new Set(raw.flaggedShots.filter((value) => typeof value === 'string' && value))];
  }
  if (isPlainObject(raw.youtube)) {
    if (typeof raw.youtube.title === 'string') metadata.youtube.title = raw.youtube.title;
    if (typeof raw.youtube.description === 'string') metadata.youtube.description = raw.youtube.description;
    if (typeof raw.youtube.playlist === 'string') metadata.youtube.playlist = raw.youtube.playlist;
    if (typeof raw.youtube.privacy === 'string') metadata.youtube.privacy = normalizeYoutubePrivacy(raw.youtube.privacy);
  }
  if (isPlainObject(raw.tiktok)) {
    if (typeof raw.tiktok.title === 'string') metadata.tiktok.title = raw.tiktok.title;
    if (typeof raw.tiktok.privacy === 'string') metadata.tiktok.privacy = normalizeTiktokPrivacy(raw.tiktok.privacy);
    if (typeof raw.tiktok.disableComment === 'boolean') metadata.tiktok.disableComment = raw.tiktok.disableComment;
    if (typeof raw.tiktok.disableDuet === 'boolean') metadata.tiktok.disableDuet = raw.tiktok.disableDuet;
    if (typeof raw.tiktok.disableStitch === 'boolean') metadata.tiktok.disableStitch = raw.tiktok.disableStitch;
  }
  return metadata;
}

/**
 * 讀取 <檔名>.metadata.json；不存在時回傳空狀態。
 * 若檔案損毀，會先改名為 .corrupt-*.bak 再回傳空狀態，避免覆蓋掉原內容。
 */
export async function readMetadata(project) {
  let raw;
  try {
    raw = await fs.readFile(project.metadataPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return emptyMetadata(project.key);
    throw new Error(`無法讀取 metadata：${error.message}`);
  }

  try {
    return normalizeMetadata(JSON.parse(raw), project.key);
  } catch (error) {
    if (!corruptWarned.has(project.metadataPath)) {
      corruptWarned.add(project.metadataPath);
      const backup = `${project.metadataPath}.corrupt-${Date.now()}.bak`;
      try {
        await fs.rename(project.metadataPath, backup);
        console.warn(`[metadata] ${path.basename(project.metadataPath)} 解析失敗，已備份為 ${path.basename(backup)}：${error.message}`);
      } catch {
        console.warn(`[metadata] ${path.basename(project.metadataPath)} 解析失敗：${error.message}`);
      }
    }
    return emptyMetadata(project.key);
  }
}

export async function writeMetadata(project, metadata) {
  const youtube = metadata.youtube && typeof metadata.youtube === 'object' ? metadata.youtube : {};
  const tiktok = metadata.tiktok && typeof metadata.tiktok === 'object' ? metadata.tiktok : {};
  const payload = {
    projectKey: project.key,
    name: typeof metadata.name === 'string' ? metadata.name.trim() : '',
    description: typeof metadata.description === 'string' ? metadata.description : '',
    updatedAt: metadata.updatedAt || new Date().toISOString(),
    selectedRefs: metadata.selectedRefs,
    selectedVideos: metadata.selectedVideos,
    ignoredVideos: metadata.ignoredVideos,
    flaggedShots: Array.isArray(metadata.flaggedShots) ? metadata.flaggedShots : [],
    youtube: {
      title: typeof youtube.title === 'string' ? youtube.title : '',
      description: typeof youtube.description === 'string' ? youtube.description : '',
      playlist: typeof youtube.playlist === 'string' ? youtube.playlist : '',
      privacy: normalizeYoutubePrivacy(youtube.privacy),
    },
    tiktok: {
      title: typeof tiktok.title === 'string' ? tiktok.title : '',
      privacy: normalizeTiktokPrivacy(tiktok.privacy),
      disableComment: Boolean(tiktok.disableComment),
      disableDuet: Boolean(tiktok.disableDuet),
      disableStitch: Boolean(tiktok.disableStitch),
    },
  };
  await writeFileAtomic(project.metadataPath, `${JSON.stringify(payload, null, 2)}\n`);
  return payload;
}

function findReference(project, refId) {
  const reference = project.data.references.find((item) => item.id === refId);
  if (!reference) throw new Error(`專案 ${project.key} 沒有 reference：${refId}`);
  return reference;
}

function findShot(project, shotId) {
  const shot = project.data.shots.find((item) => item.id === shotId);
  if (!shot) throw new Error(`專案 ${project.key} 沒有 shot：${shotId}`);
  return shot;
}

/** metadata.selectedVideos 的鍵：每個尺寸各自記錄選用版本。 */
export function selectionKey(shotId, sizeKey) {
  return `${shotId}@${sizeKey}`;
}

/** 取某尺寸的選用檔名；舊資料（無尺寸鍵）只在預設尺寸時沿用。 */
export function selectedVideoFor(metadata, shotId, sizeKey, flatSizeKey = null) {
  const exact = metadata.selectedVideos?.[selectionKey(shotId, sizeKey)];
  if (exact) return exact;
  if (flatSizeKey && sizeKey === flatSizeKey) return metadata.selectedVideos?.[shotId] || null;
  return null;
}

async function assertAssetExists(project, kind, targetId, fileName, videoBaseDir = null) {
  const filePath = resolveAssetPath(project, kind, targetId, fileName, videoBaseDir);
  if (!(await pathExists(filePath))) {
    throw new Error(`找不到檔案：${path.relative(project.folderPath, filePath)}`);
  }
  return filePath;
}

export async function selectRefImage(project, refId, fileName) {
  findReference(project, refId);
  await assertAssetExists(project, 'refs', refId, fileName);
  const metadata = await readMetadata(project);
  metadata.selectedRefs[refId] = fileName;
  metadata.updatedAt = new Date().toISOString();
  return writeMetadata(project, metadata);
}

export async function selectShotVideo(config, project, shotId, fileName, sizeKey) {
  findShot(project, shotId);
  await assertAssetExists(project, 'video', shotId, fileName, resolveVideoDir(config, project, sizeKey));
  const metadata = await readMetadata(project);
  metadata.selectedVideos[selectionKey(shotId, sizeKey)] = fileName;
  metadata.updatedAt = new Date().toISOString();
  return writeMetadata(project, metadata);
}

/**
 * 重新生成分鏡時清掉手動選用版本，讓合併/工具回到「取最新檔」行為。
 * 只移除指定 shot（該尺寸，以及舊的無尺寸鍵），不影響其他 shot 或 ignored 狀態。
 */
export async function clearShotVideoSelection(project, shotId, sizeKey) {
  findShot(project, shotId);
  const metadata = await readMetadata(project);
  const keys = [selectionKey(shotId, sizeKey), shotId].filter((key) => Object.prototype.hasOwnProperty.call(metadata.selectedVideos, key));
  if (!keys.length) return metadata;
  for (const key of keys) delete metadata.selectedVideos[key];
  metadata.updatedAt = new Date().toISOString();
  return writeMetadata(project, metadata);
}

export async function setShotVideoIgnored(project, shotId, ignored) {
  findShot(project, shotId);
  const metadata = await readMetadata(project);
  const next = new Set(metadata.ignoredVideos);
  if (ignored) next.add(shotId);
  else next.delete(shotId);
  metadata.ignoredVideos = [...next];
  metadata.updatedAt = new Date().toISOString();
  return writeMetadata(project, metadata);
}

/**
 * 標記／取消標記某個分鏡「有瑕疵」。
 * 這只是給人看的註記，不會改變合併、生成或選用行為。
 */
export async function setShotFlagged(project, shotId, flagged) {
  findShot(project, shotId);
  const metadata = await readMetadata(project);
  const next = new Set(metadata.flaggedShots);
  if (flagged) next.add(shotId);
  else next.delete(shotId);
  metadata.flaggedShots = [...next];
  metadata.updatedAt = new Date().toISOString();
  return writeMetadata(project, metadata);
}

/**
 * 更新專案顯示名稱與視頻簡介。
 * 名稱同時是左側列表大標與上傳社群平台的影片標題；留空時列表回退顯示 key。
 */
export async function updateProjectInfo(project, { name, description }) {
  const metadata = await readMetadata(project);
  if (typeof name === 'string') {
    const trimmed = name.trim();
    // 名稱同時作為 YouTube 標題，先在此擋掉超過上限的輸入。
    if (trimmed.length > 100) throw new Error('專案名稱最多 100 字（會作為影片標題）');
    metadata.name = trimmed;
  }
  if (typeof description === 'string') metadata.description = description;
  metadata.updatedAt = new Date().toISOString();
  return writeMetadata(project, metadata);
}

export async function updateYoutubeMeta(project, { title, description, playlist, privacy }) {
  const metadata = await readMetadata(project);
  metadata.youtube = {
    title: typeof title === 'string' ? title : (metadata.youtube?.title || ''),
    description: typeof description === 'string' ? description : (metadata.youtube?.description || ''),
    playlist: typeof playlist === 'string' ? playlist : (metadata.youtube?.playlist || ''),
    privacy: typeof privacy === 'string' ? normalizeYoutubePrivacy(privacy) : normalizeYoutubePrivacy(metadata.youtube?.privacy),
  };
  metadata.updatedAt = new Date().toISOString();
  return writeMetadata(project, metadata);
}

export async function updateTiktokMeta(project, { title, privacy, disableComment, disableDuet, disableStitch }) {
  const metadata = await readMetadata(project);
  const current = metadata.tiktok || {};
  metadata.tiktok = {
    title: typeof title === 'string' ? title : (current.title || ''),
    privacy: typeof privacy === 'string' ? normalizeTiktokPrivacy(privacy) : normalizeTiktokPrivacy(current.privacy),
    disableComment: typeof disableComment === 'boolean' ? disableComment : Boolean(current.disableComment),
    disableDuet: typeof disableDuet === 'boolean' ? disableDuet : Boolean(current.disableDuet),
    disableStitch: typeof disableStitch === 'boolean' ? disableStitch : Boolean(current.disableStitch),
  };
  metadata.updatedAt = new Date().toISOString();
  return writeMetadata(project, metadata);
}

/**
 * 自動選用：僅在尚未指定時寫入，之後重新生成新版本不會擅自改掉使用者的選擇。
 */
export async function autoSelectRef(project, refId, fileName) {
  findReference(project, refId);
  await assertAssetExists(project, 'refs', refId, fileName);
  const metadata = await readMetadata(project);
  if (metadata.selectedRefs[refId]) return metadata;
  metadata.selectedRefs[refId] = fileName;
  metadata.updatedAt = new Date().toISOString();
  return writeMetadata(project, metadata);
}

export async function autoSelectShotVideo(config, project, shotId, fileName, sizeKey) {
  findShot(project, shotId);
  await assertAssetExists(project, 'video', shotId, fileName, resolveVideoDir(config, project, sizeKey));
  const metadata = await readMetadata(project);
  if (selectedVideoFor(metadata, shotId, sizeKey, config.generation.video.flatSizeKey)) return metadata;
  metadata.selectedVideos[selectionKey(shotId, sizeKey)] = fileName;
  metadata.updatedAt = new Date().toISOString();
  return writeMetadata(project, metadata);
}

/**
 * 一鍵選用：把「尚未指定、但目錄裡已經有檔案」的 ref / shot 補選為最新版本。
 * 外部流程（例如 ComfyUI 批次生成）直接寫入 output/<劇本檔名>/refs|video 時，
 * metadata 仍是空的，這裡讓那些既有素材一次補齊；已選用的不會被改動。
 */
export async function autoSelectLatest(config, project, metadata, sizeKey) {
  const size = sizeKey || config.generation.video.defaultSize;
  const videoDir = resolveVideoDir(config, project, size);
  let changed = false;

  for (const reference of project.data.references) {
    if (metadata.selectedRefs[reference.id]) continue;
    const files = await listAssetFiles(path.join(project.refsDir, reference.id), 'refs');
    if (!files.length) continue;
    metadata.selectedRefs[reference.id] = files[0].name;
    changed = true;
  }

  for (const shot of project.data.shots) {
    if (selectedVideoFor(metadata, shot.id, size, config.generation.video.flatSizeKey)) continue;
    const files = await listAssetFiles(path.join(videoDir, shot.id), 'video');
    if (!files.length) continue;
    metadata.selectedVideos[selectionKey(shot.id, size)] = files[0].name;
    changed = true;
  }

  if (!changed) return { metadata, changed: false };
  metadata.updatedAt = new Date().toISOString();
  return { metadata: await writeMetadata(project, metadata), changed: true };
}

/**
 * 取得 shot 的 R2V 參考圖實體路徑（供真實生成器使用）。
 *
 * metadata 只記錄「使用者手動選過的版本」；沒有手動選用時，直接取 refs/<refId>/
 * 內最新的圖，與 workspace/tools 的挑檔規則一致。這個函式不寫任何 metadata。
 */
export async function resolveShotReferences(project, shot, metadata) {
  const resolved = [];
  for (const refId of shot.ref_ids) {
    let fileName = metadata.selectedRefs[refId];
    let fromDisk = false;

    if (!fileName) {
      try {
        const dir = resolveAssetPath(project, 'refs', refId);
        const files = await listAssetFiles(dir, 'refs');
        fileName = files[0]?.name ?? null;
        fromDisk = true;
      } catch {
        resolved.push({ refId, fileName: null, filePath: null, missing: 'invalid' });
        continue;
      }
    }

    if (!fileName) {
      resolved.push({ refId, fileName: null, filePath: null, missing: 'unselected' });
      continue;
    }

    let filePath;
    try {
      filePath = resolveAssetPath(project, 'refs', refId, fileName);
    } catch {
      resolved.push({ refId, fileName, filePath: null, missing: 'invalid' });
      continue;
    }
    if (!(await pathExists(filePath))) {
      // 手動選的檔案被刪掉時不要偷偷改用別的圖，明確回報讓使用者重新選。
      resolved.push({ refId, fileName, filePath: null, missing: 'missing-file' });
      continue;
    }
    resolved.push({ refId, fileName, filePath, missing: null, fromDisk });
  }
  return resolved;
}

/** 轉成 GraphQL 的 ProjectMetadata（只列出實際存在的檔案；影片只列指定尺寸）。 */
export async function toGraphQLMetadata(config, project, metadata, sizeKey) {
  const size = sizeKey || config.generation.video.defaultSize;
  const flatSize = config.generation.video.flatSizeKey;
  const videoDir = resolveVideoDir(config, project, size);
  const refIds = new Set(project.data.references.map((item) => item.id));
  const shotIds = new Set(project.data.shots.map((item) => item.id));

  const buildEntries = async (map, kind, validIds, { baseDir = null, keyFor = (id) => id } = {}) => {
    const entries = [];
    for (const [key, fileName] of Object.entries(map)) {
      const targetId = keyFor(key);
      if (!validIds.has(targetId)) continue;
      let filePath;
      try {
        filePath = resolveAssetPath(project, kind, targetId, fileName, baseDir);
      } catch {
        continue;
      }
      if (!(await pathExists(filePath))) continue;
      entries.push({
        targetId,
        fileName,
        url: buildAssetUrl(config, project, kind, targetId, fileName, kind === 'video' ? size : null),
      });
    }
    return entries;
  };

  return {
    name: metadata.name || '',
    description: metadata.description || '',
    updatedAt: metadata.updatedAt,
    size,
    selectedRefs: await buildEntries(metadata.selectedRefs, 'refs', refIds),
    selectedVideos: await buildEntries(
      metadata.selectedVideos,
      'video',
      shotIds,
      {
        baseDir: videoDir,
        // 舊的無尺寸鍵只在預設尺寸時視為該尺寸的選用。
        keyFor: (key) => (key.includes('@') ? key.slice(0, key.lastIndexOf('@')) : (size === flatSize ? key : '')),
      },
    ),
    ignoredVideos: metadata.ignoredVideos.filter((shotId) => shotIds.has(shotId)),
    flaggedShots: (metadata.flaggedShots || []).filter((shotId) => shotIds.has(shotId)),
    youtube: {
      title: metadata.youtube?.title || '',
      description: metadata.youtube?.description || '',
      playlist: metadata.youtube?.playlist || '',
      privacy: normalizeYoutubePrivacy(metadata.youtube?.privacy),
    },
    tiktok: {
      title: metadata.tiktok?.title || '',
      privacy: normalizeTiktokPrivacy(metadata.tiktok?.privacy),
      disableComment: Boolean(metadata.tiktok?.disableComment),
      disableDuet: Boolean(metadata.tiktok?.disableDuet),
      disableStitch: Boolean(metadata.tiktok?.disableStitch),
    },
  };
}
