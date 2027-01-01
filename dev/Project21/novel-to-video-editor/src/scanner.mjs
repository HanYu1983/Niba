import fs from 'node:fs/promises';
import path from 'node:path';
import { resolveProjectKey } from './config.mjs';

export class ProjectValidationError extends Error {
  constructor(messages) {
    const list = Array.isArray(messages) ? messages : [messages];
    super(list.join('；'));
    this.name = 'ProjectValidationError';
    this.messages = list;
  }
}

export class ProjectNotFoundError extends ProjectValidationError {
  constructor(key) {
    super(`找不到專案：${key}`);
    this.name = 'ProjectNotFoundError';
    this.key = key;
  }
}

/** 檔案內容的解析快取：mtime + size 不變就重用。 */
const projectCache = new Map();
let lastWarningSummary = '';

/** 改寫劇本後主動清掉快取，避免同一毫秒內寫入時 mtime/size 判斷不到變更。 */
export function invalidateProjectCache(filePath) {
  if (filePath) projectCache.delete(filePath);
  else projectCache.clear();
}

function isMetadataFile(fileName) {
  return /(^|\.)metadata\.json$/i.test(fileName);
}

function requireString(value, label, { allowEmpty = false } = {}) {
  if (typeof value !== 'string') throw new ProjectValidationError(`${label} 必須是字串`);
  if (!allowEmpty && value.trim() === '') throw new ProjectValidationError(`${label} 不能是空字串`);
  return value;
}

/**
 * 驗證並正規化劇本 JSON。
 * 為了相容現有資料：reference.type 可省略（預設 character_with_env），
 * shot.dialog / shot.ref_ids 可省略（預設空字串 / 空陣列）。
 */
export function normalizeProjectData(raw, label = '專案') {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ProjectValidationError(`${label} 最外層必須是 JSON 物件`);
  }
  if (!Array.isArray(raw.references)) {
    throw new ProjectValidationError(`${label} 缺少 references 陣列`);
  }
  if (!Array.isArray(raw.shots)) {
    throw new ProjectValidationError(`${label} 缺少 shots 陣列`);
  }

  const refIds = new Set();
  const references = raw.references.map((item, index) => {
    const where = `references[${index}]`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new ProjectValidationError(`${where} 必須是物件`);
    }
    const id = requireString(item.id, `${where}.id`);
    if (refIds.has(id)) throw new ProjectValidationError(`references 出現重複 id：${id}`);
    refIds.add(id);
    const type = item.type === undefined || item.type === null
      ? 'character_with_env'
      : requireString(item.type, `${where}.type`);
    return {
      id,
      type,
      prompt: requireString(item.prompt, `${where}.prompt`, { allowEmpty: true }),
    };
  });

  const shotIds = new Set();
  const shots = raw.shots.map((item, index) => {
    const where = `shots[${index}]`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new ProjectValidationError(`${where} 必須是物件`);
    }
    const id = requireString(item.id, `${where}.id`);
    if (shotIds.has(id)) throw new ProjectValidationError(`shots 出現重複 id：${id}`);
    shotIds.add(id);

    if (!Number.isInteger(item.duration) || item.duration < 0) {
      throw new ProjectValidationError(`${where}.duration 必須是 >= 0 的整數`);
    }
    const dialog = item.dialog === undefined || item.dialog === null
      ? ''
      : requireString(item.dialog, `${where}.dialog`, { allowEmpty: true });

    if (item.ref_ids !== undefined && !Array.isArray(item.ref_ids)) {
      throw new ProjectValidationError(`${where}.ref_ids 必須是字串陣列`);
    }
    const shotRefIds = [];
    for (const [refIndex, refId] of (item.ref_ids || []).entries()) {
      requireString(refId, `${where}.ref_ids[${refIndex}]`);
      if (!shotRefIds.includes(refId)) shotRefIds.push(refId);
    }

    // v2 劇本：每個分鏡可帶自己的配樂提示詞與長度（可省略，預設空字串 / 0）。
    const musicPrompt = item.music_prompt === undefined || item.music_prompt === null
      ? ''
      : requireString(item.music_prompt, `${where}.music_prompt`, { allowEmpty: true });
    let musicDuration = 0;
    if (item.music_duration !== undefined && item.music_duration !== null) {
      if (typeof item.music_duration !== 'number' || !Number.isFinite(item.music_duration) || item.music_duration < 0) {
        throw new ProjectValidationError(`${where}.music_duration 必須是 >= 0 的數字`);
      }
      musicDuration = item.music_duration;
    }
    // 分鏡音樂相對音量：省略時預設 1（跟隨全域 master 音量），0 代表靜音。
    let musicVolume = 1;
    if (item.music_volume !== undefined && item.music_volume !== null) {
      if (typeof item.music_volume !== 'number' || !Number.isFinite(item.music_volume) || item.music_volume < 0 || item.music_volume > 2) {
        throw new ProjectValidationError(`${where}.music_volume 必須是 0 到 2 的數字`);
      }
      musicVolume = item.music_volume;
    }
    // 預覽模式：true 時生成影片忽略尺寸／turbo 設定，改用目前方向的最小尺寸＋ turbo。
    if (item.preview !== undefined && item.preview !== null && typeof item.preview !== 'boolean') {
      throw new ProjectValidationError(`${where}.preview 必須是布林值`);
    }
    const preview = item.preview === true;

    return {
      id,
      prompt: requireString(item.prompt, `${where}.prompt`, { allowEmpty: true }),
      duration: item.duration,
      dialog,
      ref_ids: shotRefIds,
      music_prompt: musicPrompt,
      music_duration: musicDuration,
      music_volume: musicVolume,
      preview,
    };
  });

  const unknownRefs = new Set();
  for (const shot of shots) {
    for (const refId of shot.ref_ids) {
      if (!refIds.has(refId)) unknownRefs.add(`${shot.id} -> ${refId}`);
    }
  }

  return {
    data: { references, shots },
    warnings: unknownRefs.size
      ? [`shots 引用了不存在的 reference：${[...unknownRefs].join('、')}`]
      : [],
  };
}

async function readNormalizedProject(filePath) {
  let stat;
  try {
    stat = await fs.stat(filePath);
  } catch (error) {
    throw new ProjectValidationError(`無法讀取檔案：${error.message}`);
  }

  const cached = projectCache.get(filePath);
  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
    return cached;
  }

  let raw;
  try {
    raw = JSON.parse(await fs.readFile(filePath, 'utf8'));
  } catch (error) {
    throw new ProjectValidationError(`JSON 解析失敗：${error.message}`);
  }

  const normalized = normalizeProjectData(raw, path.basename(filePath));
  const result = {
    ...normalized,
    mtimeMs: stat.mtimeMs,
    size: stat.size,
    // 建立時間：部分檔案系統不支援 birthtime（回傳 0），退回 ctime。
    createdMs: stat.birthtimeMs > 0 ? stat.birthtimeMs : stat.ctimeMs,
  };
  projectCache.set(filePath, result);
  return result;
}

/**
 * 掃描 rootDir 第一層子資料夾中的 *.json，回傳符合劇本格式的專案 Map。
 * 不符格式的檔案只記錄 warning，不中斷整體列表。
 */
export async function scanProjectCatalog(config, { logWarnings = true } = {}) {
  const projects = new Map();
  const warnings = [];
  const notes = [];

  let rootEntries;
  try {
    rootEntries = await fs.readdir(config.rootDir, { withFileTypes: true });
  } catch (error) {
    throw new Error(`無法讀取 rootDir：${error.message}`);
  }

  const folders = rootEntries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));

  for (const folder of folders) {
    const folderPath = path.join(config.rootDir, folder.name);
    let files;
    try {
      files = await fs.readdir(folderPath, { withFileTypes: true });
    } catch {
      continue;
    }

    const jsonFiles = files
      .filter((entry) => entry.isFile() && /\.json$/i.test(entry.name) && !isMetadataFile(entry.name))
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));

    for (const file of jsonFiles) {
      const key = `${folder.name}/${file.name}`;
      let project;
      try {
        project = resolveProjectKey(config, key);
      } catch (error) {
        warnings.push(`${key}: ${error.message}`);
        continue;
      }

      try {
        const result = await readNormalizedProject(project.filePath);
        projects.set(key, {
          ...project,
          data: result.data,
          mtimeMs: result.mtimeMs,
          size: result.size,
          createdMs: result.createdMs,
        });
        for (const note of result.warnings) notes.push(`${key}: ${note}`);
      } catch (error) {
        warnings.push(`${key}: ${error.message}`);
      }
    }
  }

  if (logWarnings && (warnings.length || notes.length)) {
    const summary = `${warnings.length}:${notes.length}:${warnings.slice(0, 5).join('|')}:${notes.slice(0, 5).join('|')}`;
    if (summary !== lastWarningSummary) {
      lastWarningSummary = summary;
      if (warnings.length) {
        console.warn(`[scanner] 略過 ${warnings.length} 個不符格式的 JSON（前 5 筆）：${warnings.slice(0, 5).join('；')}`);
      }
      if (notes.length) {
        console.warn(`[scanner] ${notes.length} 筆資料提醒（前 5 筆）：${notes.slice(0, 5).join('；')}`);
      }
    }
  } else if (!warnings.length && !notes.length) {
    lastWarningSummary = '';
  }

  return { projects, warnings, notes };
}

/** 依 key 讀取單一專案（供 Mutation 使用，找不到／格式錯誤會拋錯）。 */
export async function loadProject(config, key) {
  const project = resolveProjectKey(config, key);
  let stat;
  try {
    stat = await fs.stat(project.filePath);
  } catch {
    throw new ProjectNotFoundError(key);
  }
  if (!stat.isFile()) throw new ProjectNotFoundError(key);

  const result = await readNormalizedProject(project.filePath);
  return {
    ...project,
    data: result.data,
    mtimeMs: result.mtimeMs,
    size: result.size,
    createdMs: result.createdMs,
  };
}

export function projectSummary(project) {
  return {
    key: project.key,
    folderName: project.folderName,
    fileName: project.fileName,
    refCount: project.data.references.length,
    shotCount: project.data.shots.length,
    createdAt: Number.isFinite(project.createdMs) ? new Date(project.createdMs).toISOString() : null,
    createdMs: Number.isFinite(project.createdMs) ? project.createdMs : 0,
  };
}
