import fs from 'node:fs/promises';
import path from 'node:path';
import { packageRoot, resolveProjectKey } from './config.mjs';
import { DEFAULT_SIZE_KEY, normalizeSizeList, parseSizeKey } from './sizes.mjs';
import { writeFileAtomic } from './lib/fsUtils.mjs';

const METADATA_VERSION = 1;

/**
 * app-metadata.json 的實際路徑（可用 config.appMetadataPath 覆寫）。
 * 這是整個編輯器共用的一份狀態，不放在任何專案資料夾內。
 */
export function appMetadataPath(config) {
  const configured = config?.appMetadataPath;
  return path.resolve(packageRoot, String(configured || 'app-metadata.json'));
}

function normalizeList(values) {
  return [
    ...new Set(
      (Array.isArray(values) ? values : []).filter(
        (value) => typeof value === 'string' && value.trim() !== '',
      ),
    ),
  ];
}

function defaultSizeOf(config) {
  return config?.generation?.video?.defaultSize || DEFAULT_SIZE_KEY;
}

function normalizeMetadata(raw, defaultSize = DEFAULT_SIZE_KEY) {
  const metadata = {
    version: METADATA_VERSION,
    completedProjects: [],
    // 尺寸下拉選單只列出這裡啟用的尺寸；預設只開預設尺寸，其他由使用者自行勾選。
    enabledSizes: [defaultSize],
  };
  // 也接受最外層直接是陣列（["a/b.json", ...]），方便手動編輯。
  if (Array.isArray(raw)) {
    metadata.completedProjects = normalizeList(raw);
    return metadata;
  }
  if (!raw || typeof raw !== 'object') return metadata;
  metadata.completedProjects = normalizeList(raw.completedProjects);
  metadata.enabledSizes = normalizeSizeList(raw.enabledSizes, [defaultSize]);
  return metadata;
}

/**
 * 讀取 app metadata；檔案不存在時視為空清單。
 * 內容損毀時先備份為 .corrupt-*.bak，避免直接覆掉使用者資料。
 */
export async function readAppMetadata(config) {
  const filePath = appMetadataPath(config);
  const defaultSize = defaultSizeOf(config);
  let text;
  try {
    text = await fs.readFile(filePath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return normalizeMetadata(null, defaultSize);
    throw new Error(`無法讀取 app metadata：${error.message}`);
  }

  try {
    return normalizeMetadata(JSON.parse(text), defaultSize);
  } catch (error) {
    const backup = `${filePath}.corrupt-${Date.now()}.bak`;
    try {
      await fs.rename(filePath, backup);
      console.warn(`[app-metadata] 解析失敗，已備份為 ${path.basename(backup)}：${error.message}`);
    } catch {
      console.warn(`[app-metadata] 解析失敗：${error.message}`);
    }
    return normalizeMetadata(null, defaultSize);
  }
}

export async function writeAppMetadata(config, metadata) {
  const normalized = normalizeMetadata(metadata, defaultSizeOf(config));
  const payload = {
    version: METADATA_VERSION,
    completedProjects: normalized.completedProjects,
    enabledSizes: normalized.enabledSizes,
  };
  await writeFileAtomic(appMetadataPath(config), `${JSON.stringify(payload, null, 2)}\n`);
  return payload;
}

/**
 * 標記／取消標記某專案為「已完成」。
 * 被標記的專案不會出現在 projects 查詢結果（左側列表），但仍可用 project(key) 直接開啟。
 * key 只驗證格式，不要求專案檔存在；檔案被刪除後仍可從管理頁取消標記。
 */
export async function setProjectCompleted(config, projectKey, completed) {
  const key = resolveProjectKey(config, projectKey).key;
  const metadata = await readAppMetadata(config);
  const isCompleted = metadata.completedProjects.includes(key);
  const desired = Boolean(completed);
  if (isCompleted === desired) return { metadata, changed: false };

  const completedProjects = desired
    ? [...metadata.completedProjects, key]
    : metadata.completedProjects.filter((item) => item !== key);
  const saved = await writeAppMetadata(config, { ...metadata, completedProjects });
  return { metadata: saved, changed: true };
}

/**
 * 設定啟用的生成尺寸清單。
 * 無效值會被忽略；全部無效（等於使用者想全部取消）時擋下來，至少保留一個尺寸。
 */
export async function setEnabledSizes(config, sizes) {
  const list = Array.isArray(sizes) ? sizes : [];
  const parsed = [];
  for (const value of list) {
    try {
      const size = parseSizeKey(value);
      if (!parsed.includes(size.key)) parsed.push(size.key);
    } catch {
      // 忽略格式不合法的值，避免手動編輯或舊前端把整份清單弄壞。
    }
  }
  if (!parsed.length) throw new Error('至少要啟用一個生成尺寸');

  const metadata = await readAppMetadata(config);
  const saved = await writeAppMetadata(config, { ...metadata, enabledSizes: parsed });
  return { metadata: saved, enabled: saved.enabledSizes };
}
