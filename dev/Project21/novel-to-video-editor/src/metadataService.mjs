import fs from 'node:fs/promises';
import path from 'node:path';
import { resolveAssetPath, resolveProjectKey } from './config.mjs';
import { buildAssetUrl, isAudioReference, listAssetFiles, listReferenceFiles } from './assetService.mjs';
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

/**
 * 分鏡生成尺寸。UI 只提供這幾組；預設 352×608（直式）。
 * 之後要加尺寸只要往這裡加。
 */
export const VIDEO_SIZE_PRESETS = [
  { width: 352, height: 608 },
  { width: 416, height: 736 },
  { width: 480, height: 864 },
  { width: 544, height: 960 },
  { width: 608, height: 352 },
  { width: 736, height: 416 },
  { width: 864, height: 480 },
  { width: 960, height: 544 },
];

export const DEFAULT_VIDEO_SIZE = { width: 352, height: 608 };

export function isSupportedVideoSize(width, height) {
  return VIDEO_SIZE_PRESETS.some((item) => item.width === width && item.height === height);
}

/**
 * 預覽模式使用的尺寸：沿用目前選擇的直式／橫式（寬 > 高為橫式），
 * 取該方向面積最小的 preset（直式 352×608、橫式 608×352）。
 * 預覽一律使用 turbo（見 resolvers 的 generationConfigFor）。
 */
export function previewVideoSize(generation) {
  const current = normalizeVideoSize(generation?.width, generation?.height);
  const landscape = current.width > current.height;
  const candidates = VIDEO_SIZE_PRESETS.filter((item) => (item.width > item.height) === landscape);
  const pool = candidates.length ? candidates : VIDEO_SIZE_PRESETS;
  return pool.reduce((best, item) => (
    item.width * item.height < best.width * best.height ? item : best
  ), pool[0]);
}

function normalizeVideoSize(width, height) {
  const w = Math.round(Number(width));
  const h = Math.round(Number(height));
  return isSupportedVideoSize(w, h) ? { width: w, height: h } : { ...DEFAULT_VIDEO_SIZE };
}

/** 參考圖 UNET 模型檔名：不含路徑，長度上限避免 metadata 被塞爆。 */
const REF_MODEL_RE = /^[^/\\\u0000]{1,200}$/;

function normalizeRefModel(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return trimmed && REF_MODEL_RE.test(trimmed) ? trimmed : '';
}

/** 音樂混音預設（全域 master 音量、人聲 ducking、淡入淡出秒數）。 */
export const DEFAULT_MUSIC_META = { volume: 0.35, duck: true, fade: 1.2 };

/** 分鏡影片生成（r2v）可勾選的引用類型（對應 references[].type，小寫；之後可再擴充）。 */
export const REF_TYPE_OPTIONS = ['character', 'env', 'audio'];
/** 預設只引用角色與音訊，環境（env）等其他類型要先勾選才會送進生成。 */
export const DEFAULT_REF_TYPES = ['character', 'audio'];

/** 把 raw 轉成去重、小寫、非空的類型清單；非陣列或沒有有效值時回空陣列。 */
function normalizeRefTypeList(raw) {
  if (!Array.isArray(raw)) return [];
  const types = [];
  for (const value of raw) {
    if (typeof value !== 'string') continue;
    const type = value.trim().toLowerCase();
    if (!type || types.includes(type)) continue;
    types.push(type);
  }
  return types;
}

/** metadata 內的 refTypes：缺少或空陣列時退回預設（character + audio）。 */
function normalizeRefTypes(raw) {
  const types = normalizeRefTypeList(raw);
  return types.length ? types : [...DEFAULT_REF_TYPES];
}

function normalizeMusicMeta(raw) {
  const settings = isPlainObject(raw) ? raw : {};
  const volume = Number(settings.volume);
  const fade = Number(settings.fade);
  return {
    volume: Number.isFinite(volume) && volume >= 0 && volume <= 2 ? volume : DEFAULT_MUSIC_META.volume,
    duck: typeof settings.duck === 'boolean' ? settings.duck : DEFAULT_MUSIC_META.duck,
    fade: Number.isFinite(fade) && fade >= 0 && fade <= 30 ? fade : DEFAULT_MUSIC_META.fade,
  };
}

export function normalizeGenerationSettings(raw) {
  const settings = isPlainObject(raw) ? raw : {};
  const size = normalizeVideoSize(settings.width, settings.height);
  return {
    width: size.width,
    height: size.height,
    // 預設使用 turbo。
    turbo: typeof settings.turbo === 'boolean' ? settings.turbo : true,
    // 參考圖生成模型；空字串代表沿用 config.generation.refs.model。
    refModel: normalizeRefModel(settings.refModel),
    // 影片生成允許引用的參考類型（白名單，對應 --ref-types）。
    refTypes: normalizeRefTypes(settings.refTypes),
  };
}

const PROJECT_KEY_SHAPE = /^[^/\\]+\/[^/\\]+\.json$/i;
/** 一個專案最多可連結的目標數；避免 metadata 無上限膨脹。 */
export const MAX_PROJECT_LINKS = 20;

/** 單筆連結只記 targetKey；格式不符或連到自己時視為無效。 */
function normalizeProjectLink(raw, projectKey) {
  if (!isPlainObject(raw) || typeof raw.targetKey !== 'string') return null;
  const targetKey = raw.targetKey.trim();
  if (!targetKey || targetKey === projectKey || !PROJECT_KEY_SHAPE.test(targetKey)) return null;
  return { targetKey };
}

/**
 * 正規化連結清單（1 對多）。
 * 兼容舊版單一 `link: { targetKey }` 物件；重複與連到自己的項目會被忽略。
 */
function normalizeProjectLinks(raw, projectKey) {
  const entries = Array.isArray(raw) ? raw : (isPlainObject(raw) ? [raw] : []);
  const links = [];
  for (const entry of entries) {
    const link = normalizeProjectLink(entry, projectKey);
    if (!link) continue;
    if (links.some((item) => item.targetKey === link.targetKey)) continue;
    if (links.length >= MAX_PROJECT_LINKS) break;
    links.push(link);
  }
  return links;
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
    // 專案連結（A → B，1 對多）：只記在來源專案的 metadata，目標不會自動連回。
    links: [],
    // 分鏡生成設定：尺寸與是否使用 turbo（預設 352×608、使用 turbo）。
    generation: {
      width: DEFAULT_VIDEO_SIZE.width,
      height: DEFAULT_VIDEO_SIZE.height,
      turbo: true,
      // 參考圖模型；空字串 = 沿用 config.generation.refs.model。
      refModel: '',
      // 影片生成（r2v）引用的參考類型白名單；預設只勾 character + audio。
      refTypes: [...DEFAULT_REF_TYPES],
    },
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
    // 音樂燒錄的混音設定（全域 master 音量；實際音量再乘上分鏡 music_volume）。
    music: { ...DEFAULT_MUSIC_META },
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
  if (isPlainObject(raw.generation)) {
    metadata.generation = normalizeGenerationSettings(raw.generation);
  }
  metadata.links = Array.isArray(raw.links)
    ? normalizeProjectLinks(raw.links, projectKey)
    : normalizeProjectLinks(raw.link, projectKey);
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
  metadata.music = normalizeMusicMeta(raw.music);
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
  const generation = normalizeGenerationSettings(metadata.generation);
  const payload = {
    projectKey: project.key,
    name: typeof metadata.name === 'string' ? metadata.name.trim() : '',
    description: typeof metadata.description === 'string' ? metadata.description : '',
    updatedAt: metadata.updatedAt || new Date().toISOString(),
    selectedRefs: metadata.selectedRefs,
    selectedVideos: metadata.selectedVideos,
    ignoredVideos: metadata.ignoredVideos,
    flaggedShots: Array.isArray(metadata.flaggedShots) ? metadata.flaggedShots : [],
    generation,
    links: normalizeProjectLinks(metadata.links, project.key),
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
    music: normalizeMusicMeta(metadata.music),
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

async function assertAssetExists(project, kind, targetId, fileName) {
  const filePath = resolveAssetPath(project, kind, targetId, fileName);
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

export async function selectShotVideo(project, shotId, fileName) {
  findShot(project, shotId);
  await assertAssetExists(project, 'video', shotId, fileName);
  const metadata = await readMetadata(project);
  metadata.selectedVideos[shotId] = fileName;
  metadata.updatedAt = new Date().toISOString();
  return writeMetadata(project, metadata);
}

/**
 * 重新生成分鏡時清掉手動選用版本，讓合併/工具回到「取最新檔」行為。
 * 只移除指定 shot，不影響其他 shot 或 ignored 狀態。
 */
export async function clearShotVideoSelection(project, shotId) {
  findShot(project, shotId);
  const metadata = await readMetadata(project);
  if (!Object.prototype.hasOwnProperty.call(metadata.selectedVideos, shotId)) return metadata;
  delete metadata.selectedVideos[shotId];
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

/**
 * 更新專案的分鏡生成設定（尺寸／turbo／引用類型）與參考圖模型。
 * 只傳其中一項時，其他項維持目前值；尺寸必須是支援的組合。
 * refModel 傳空字串代表回到 config 預設模型。
 * refTypes 必須是至少含一種類型的字串陣列（例如 ["character", "audio"]）。
 */
export async function updateGenerationSettings(project, { width, height, turbo, refModel, refTypes }) {
  const metadata = await readMetadata(project);
  const current = normalizeGenerationSettings(metadata.generation);

  let size = { width: current.width, height: current.height };
  if (width !== undefined || height !== undefined) {
    const nextWidth = Math.round(Number(width ?? current.width));
    const nextHeight = Math.round(Number(height ?? current.height));
    if (!isSupportedVideoSize(nextWidth, nextHeight)) {
      throw new Error(`不支援的分鏡尺寸：${nextWidth}x${nextHeight}`);
    }
    size = { width: nextWidth, height: nextHeight };
  }

  let nextRefModel = current.refModel;
  if (refModel !== undefined) {
    if (refModel !== null && typeof refModel !== 'string') {
      throw new Error('refModel 必須是模型檔名字串');
    }
    const trimmed = String(refModel ?? '').trim();
    if (trimmed && !REF_MODEL_RE.test(trimmed)) {
      throw new Error(`參考圖模型名稱不合法：${trimmed}`);
    }
    nextRefModel = trimmed;
  }

  let nextRefTypes = current.refTypes;
  if (refTypes !== undefined) {
    if (!Array.isArray(refTypes)) {
      throw new Error('引用類型必須是字串陣列');
    }
    if (refTypes.some((value) => typeof value !== 'string' || !value.trim())) {
      throw new Error('引用類型的每一項都必須是非空字串');
    }
    const normalized = normalizeRefTypeList(refTypes);
    if (!normalized.length) {
      throw new Error(`至少要勾選一種引用類型（${REF_TYPE_OPTIONS.join(' / ')}）`);
    }
    nextRefTypes = normalized;
  }

  metadata.generation = {
    width: size.width,
    height: size.height,
    turbo: typeof turbo === 'boolean' ? turbo : current.turbo,
    refModel: nextRefModel,
    refTypes: nextRefTypes,
  };
  metadata.updatedAt = new Date().toISOString();
  return writeMetadata(project, metadata);
}

/**
 * 新增一個專案連結（A → B）。只寫入 A 的 metadata；B 不會因此反向連結。
 * 目標是否存在由 resolver 先驗證，這裡只檢查 key 格式；重複連結視為成功且不重寫。
 */
export async function setProjectLink(project, targetKey) {
  if (typeof targetKey !== 'string') throw new Error('targetKey 必須是字串');
  const normalized = targetKey.trim();
  if (!normalized) throw new Error('沒有指定要連結的專案');
  if (!PROJECT_KEY_SHAPE.test(normalized)) throw new Error(`專案 key 格式不正確：${targetKey}`);
  if (normalized === project.key) throw new Error('不能連結到自己的專案');

  const metadata = await readMetadata(project);
  if (metadata.links.some((link) => link.targetKey === normalized)) return metadata;
  if (metadata.links.length >= MAX_PROJECT_LINKS) {
    throw new Error(`最多只能連結 ${MAX_PROJECT_LINKS} 個專案`);
  }

  metadata.links = [...metadata.links, { targetKey: normalized }];
  metadata.updatedAt = new Date().toISOString();
  return writeMetadata(project, metadata);
}

/** 移除單一連結；不存在的目標視為已移除，不會刪除任何劇本或素材。 */
export async function removeProjectLink(project, targetKey) {
  if (typeof targetKey !== 'string') throw new Error('targetKey 必須是字串');
  const normalized = targetKey.trim();
  if (!normalized) throw new Error('沒有指定要移除的連結');

  const metadata = await readMetadata(project);
  const next = metadata.links.filter((link) => link.targetKey !== normalized);
  if (next.length === metadata.links.length) return metadata;

  metadata.links = next;
  metadata.updatedAt = new Date().toISOString();
  return writeMetadata(project, metadata);
}

/** 解除全部連結；不會刪除任何劇本或素材。 */
export async function clearProjectLinks(project) {
  const metadata = await readMetadata(project);
  if (!metadata.links.length) return metadata;
  metadata.links = [];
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
 * 更新音樂燒錄的全域混音設定（存於專案 metadata，不寫進劇本 JSON）。
 * volume 為線性倍率 0–2（1 = 100%）；fade 為秒數 0–30；只傳其中一項時其他維持目前值。
 */
export async function updateMusicMeta(project, { volume, duck, fade } = {}) {
  const metadata = await readMetadata(project);
  const current = normalizeMusicMeta(metadata.music);

  let nextVolume = current.volume;
  if (volume !== undefined && volume !== null) {
    const value = Number(volume);
    if (!Number.isFinite(value) || value < 0 || value > 2) {
      throw new Error('音樂音量必須是 0 到 2 的數字（1 = 100%）');
    }
    nextVolume = value;
  }

  let nextFade = current.fade;
  if (fade !== undefined && fade !== null) {
    const value = Number(fade);
    if (!Number.isFinite(value) || value < 0 || value > 30) {
      throw new Error('淡入淡出秒數必須是 0 到 30 的數字');
    }
    nextFade = value;
  }

  metadata.music = {
    volume: nextVolume,
    duck: typeof duck === 'boolean' ? duck : current.duck,
    fade: nextFade,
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

export async function autoSelectShotVideo(project, shotId, fileName) {
  findShot(project, shotId);
  await assertAssetExists(project, 'video', shotId, fileName);
  const metadata = await readMetadata(project);
  if (metadata.selectedVideos[shotId]) return metadata;
  metadata.selectedVideos[shotId] = fileName;
  metadata.updatedAt = new Date().toISOString();
  return writeMetadata(project, metadata);
}

/**
 * 一鍵選用：把「尚未指定、但目錄裡已經有檔案」的 ref / shot 補選為最新版本。
 * 外部流程（例如 ComfyUI 批次生成）直接寫入 output/<劇本檔名>/refs|video 時，
 * metadata 仍是空的，這裡讓那些既有素材一次補齊；已選用的不會被改動。
 */
export async function autoSelectLatest(project, metadata) {
  let changed = false;

  for (const reference of project.data.references) {
    if (metadata.selectedRefs[reference.id]) continue;
    const files = await listReferenceFiles(path.join(project.refsDir, reference.id), reference);
    if (!files.length) continue;
    metadata.selectedRefs[reference.id] = files[0].name;
    changed = true;
  }

  for (const shot of project.data.shots) {
    if (metadata.selectedVideos[shot.id]) continue;
    const files = await listAssetFiles(path.join(project.videoDir, shot.id), 'video');
    if (!files.length) continue;
    metadata.selectedVideos[shot.id] = files[0].name;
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
  // 只解析 metadata.generation.refTypes 勾選的類型（與工具 --ref-types 同一套白名單）；
  // 未勾選的參考直接略過，不 stage、也不列入「缺少參考」檢查。
  const allowedTypes = new Set(normalizeGenerationSettings(metadata?.generation).refTypes);
  for (const refId of shot.ref_ids) {
    const reference = project.data.references.find((item) => item.id === refId);
    if (reference && !allowedTypes.has(String(reference.type ?? '').toLowerCase())) continue;
    const kind = isAudioReference(reference) ? 'audio' : 'image';
    let fileName = metadata.selectedRefs[refId];
    let fromDisk = false;

    if (!fileName) {
      try {
        const dir = resolveAssetPath(project, 'refs', refId);
        const files = await listReferenceFiles(dir, reference);
        fileName = files[0]?.name ?? null;
        fromDisk = true;
      } catch {
        resolved.push({ refId, kind, fileName: null, filePath: null, missing: 'invalid' });
        continue;
      }
    }

    if (!fileName) {
      resolved.push({ refId, kind, fileName: null, filePath: null, missing: 'unselected' });
      continue;
    }

    let filePath;
    try {
      filePath = resolveAssetPath(project, 'refs', refId, fileName);
    } catch {
      resolved.push({ refId, kind, fileName, filePath: null, missing: 'invalid' });
      continue;
    }
    if (!(await pathExists(filePath))) {
      // 手動選的檔案被刪掉時不要偷偷改用別的檔，明確回報讓使用者重新選。
      resolved.push({ refId, kind, fileName, filePath: null, missing: 'missing-file' });
      continue;
    }
    resolved.push({ refId, kind, fileName, filePath, missing: null, fromDisk });
  }
  return resolved;
}

/** 轉成 GraphQL 的連結清單（只列出 key 合法的項目；目標名稱與存在性即時查詢）。 */
async function toGraphQLProjectLinks(config, links) {
  const list = Array.isArray(links) ? links : [];
  return Promise.all(list.map(async (link) => {
    const targetKey = link?.targetKey;
    if (typeof targetKey !== 'string' || !targetKey) return null;

    let targetExists = false;
    let targetName = '';
    try {
      const target = resolveProjectKey(config, targetKey);
      const stat = await fs.stat(target.filePath);
      targetExists = stat.isFile();
      if (targetExists) targetName = (await readMetadata(target)).name || '';
    } catch {
      targetExists = false;
      targetName = '';
    }

    return { targetKey, targetName, targetExists };
  })).then((items) => items.filter(Boolean));
}

export async function toGraphQLMetadata(config, project, metadata) {
  const refIds = new Set(project.data.references.map((item) => item.id));
  const shotIds = new Set(project.data.shots.map((item) => item.id));

  const buildEntries = async (map, kind, validIds) => {
    const entries = [];
    for (const [targetId, fileName] of Object.entries(map)) {
      if (!validIds.has(targetId)) continue;
      let filePath;
      try {
        filePath = resolveAssetPath(project, kind, targetId, fileName);
      } catch {
        continue;
      }
      if (!(await pathExists(filePath))) continue;
      entries.push({
        targetId,
        fileName,
        url: buildAssetUrl(config, project, kind, targetId, fileName),
      });
    }
    return entries;
  };

  const generation = normalizeGenerationSettings(metadata.generation);

  return {
    name: metadata.name || '',
    description: metadata.description || '',
    updatedAt: metadata.updatedAt,
    selectedRefs: await buildEntries(metadata.selectedRefs, 'refs', refIds),
    selectedVideos: await buildEntries(metadata.selectedVideos, 'video', shotIds),
    ignoredVideos: metadata.ignoredVideos.filter((shotId) => shotIds.has(shotId)),
    flaggedShots: (metadata.flaggedShots || []).filter((shotId) => shotIds.has(shotId)),
    generation: {
      width: generation.width,
      height: generation.height,
      turbo: generation.turbo,
      refModel: generation.refModel,
      refTypes: [...generation.refTypes],
    },
    links: await toGraphQLProjectLinks(config, metadata.links),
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
    music: normalizeMusicMeta(metadata.music),
  };
}
