import fs from 'node:fs/promises';
import path from 'node:path';
import { packageRoot, resolveProjectKey } from './config.mjs';
import { writeFileAtomic } from './lib/fsUtils.mjs';

const STATE_VERSION = 1;

/** editor-state.json 的實際路徑（可用 config.editorStatePath 覆寫）。 */
export function editorStatePath(config) {
  const configured = config?.editorStatePath;
  return path.resolve(packageRoot, String(configured || 'editor-state.json'));
}

function normalizeState(raw) {
  const state = { version: STATE_VERSION, favorites: [] };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return state;
  if (Array.isArray(raw.favorites)) {
    state.favorites = [...new Set(raw.favorites.filter((value) => typeof value === 'string' && value))];
  }
  return state;
}

/**
 * 讀取編輯器全域狀態；檔案不存在時視為空狀態。
 * 內容損毀時先備份為 .corrupt-*.bak，避免直接覆掉使用者資料。
 */
export async function readEditorState(config) {
  const filePath = editorStatePath(config);
  let text;
  try {
    text = await fs.readFile(filePath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return normalizeState(null);
    throw new Error(`無法讀取 editor state：${error.message}`);
  }

  try {
    return normalizeState(JSON.parse(text));
  } catch (error) {
    const backup = `${filePath}.corrupt-${Date.now()}.bak`;
    try {
      await fs.rename(filePath, backup);
      console.warn(`[editor-state] 解析失敗，已備份為 ${path.basename(backup)}：${error.message}`);
    } catch {
      console.warn(`[editor-state] 解析失敗：${error.message}`);
    }
    return normalizeState(null);
  }
}

export async function writeEditorState(config, state) {
  const payload = {
    version: STATE_VERSION,
    favorites: normalizeState(state).favorites,
  };
  await writeFileAtomic(editorStatePath(config), `${JSON.stringify(payload, null, 2)}\n`);
  return payload;
}

/**
 * 設定／取消某專案的最愛。projectKey 會先經過格式驗證（但專案檔不一定要存在），
 * 失效的 key 也不會被自動清除，日後專案回來仍保留最愛狀態。
 */
export async function setProjectFavorite(config, projectKey, favorite) {
  const key = resolveProjectKey(config, projectKey).key;
  const state = await readEditorState(config);
  const isFavorite = state.favorites.includes(key);
  const desired = Boolean(favorite);
  if (isFavorite === desired) return { state, changed: false };

  const favorites = desired
    ? [...state.favorites, key]
    : state.favorites.filter((item) => item !== key);
  const saved = await writeEditorState(config, { ...state, favorites });
  return { state: saved, changed: true };
}
