import fs from 'node:fs/promises';
import path from 'node:path';
import { resolveAssetPath, resolveProjectKey } from './config.mjs';
import { invalidateProjectCache, loadProject, normalizeProjectData } from './scanner.mjs';
import { writeFileAtomic } from './lib/fsUtils.mjs';

/**
 * 直接改寫劇本 JSON 的單一欄位。
 *
 * 這裡刻意讀「原始檔案」而不是 scanner 正規化後的資料，避免把 refs / render 等
 * 未定義欄位洗掉；寫回時維持 2 空白縮排與結尾換行，和 workspace/tools 的輸出一致。
 */
async function readRaw(project) {
  let text;
  try {
    text = await fs.readFile(project.filePath, 'utf8');
  } catch (error) {
    throw new Error(`無法讀取劇本 ${project.fileName}：${error.message}`);
  }

  let raw;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    throw new Error(`劇本 ${project.fileName} 不是合法 JSON：${error.message}`);
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`劇本 ${project.fileName} 最外層必須是 JSON 物件`);
  }
  return raw;
}

async function writeRaw(project, raw) {
  await writeFileAtomic(project.filePath, `${JSON.stringify(raw, null, 2)}\n`);
  invalidateProjectCache(project.filePath);
}

function requireArray(raw, name, project) {
  if (!Array.isArray(raw[name])) {
    throw new Error(`劇本 ${project.fileName} 缺少 ${name} 陣列`);
  }
  return raw[name];
}

function findItem(list, id, label, project) {
  const item = list.find((entry) => entry && entry.id === id);
  if (!item) throw new Error(`劇本 ${project.key} 沒有 ${label}：${id}`);
  return item;
}

function normalizePrompt(prompt) {
  if (prompt === undefined || prompt === null) return undefined;
  if (typeof prompt !== 'string') throw new Error('prompt 必須是字串');
  return prompt;
}

function normalizeDuration(duration) {
  if (duration === undefined || duration === null) return undefined;
  if (!Number.isInteger(duration) || duration < 0) {
    throw new Error(`duration 必須是 >= 0 的整數，收到：${duration}`);
  }
  return duration;
}

function normalizeMusicDuration(duration) {
  if (duration === undefined || duration === null) return undefined;
  const value = typeof duration === 'string' && duration.trim() !== '' ? Number(duration) : duration;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`music_duration 必須是 >= 0 的數字，收到：${duration}`);
  }
  return value;
}

function normalizeMusicVolume(volume) {
  if (volume === undefined || volume === null) return undefined;
  const value = typeof volume === 'string' && volume.trim() !== '' ? Number(volume) : volume;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 2) {
    throw new Error(`music_volume 必須是 0 到 2 的數字（1 = 跟隨全域音量，0 = 靜音），收到：${volume}`);
  }
  return value;
}

function normalizePreview(preview) {
  if (preview === undefined || preview === null) return undefined;
  if (typeof preview !== 'boolean') throw new Error(`preview 必須是布林值，收到：${preview}`);
  return preview;
}

/**
 * 讀回劇本原始文字（給 UI 的 raw JSON 編輯器／下載用）。
 * 這裡回傳磁碟上的原樣內容，不做任何正規化或重新縮排。
 */
export async function readRawJson(project) {
  let text;
  let stat;
  try {
    [text, stat] = await Promise.all([
      fs.readFile(project.filePath, 'utf8'),
      fs.stat(project.filePath),
    ]);
  } catch (error) {
    throw new Error(`無法讀取劇本 ${project.fileName}：${error.message}`);
  }
  return {
    key: project.key,
    fileName: project.fileName,
    byteSize: Buffer.byteLength(text, 'utf8'),
    updatedAt: stat.mtime.toISOString(),
    content: text,
  };
}

/**
 * 以整份 raw JSON 覆蓋劇本檔。
 *
 * 寫入前先跑 normalizeProjectData：JSON 語法正確但不符劇本格式（缺 references /
 * shots、id 重複、duration 非整數…）一律拒絕，避免把專案改成 UI 讀不動的樣子。
 */
export async function writeRawJson(project, content) {
  if (typeof content !== 'string') throw new Error('content 必須是字串');
  if (content.trim() === '') throw new Error('內容是空的，已取消儲存');

  let raw;
  try {
    raw = JSON.parse(content);
  } catch (error) {
    throw new Error(`JSON 解析失敗：${error.message}`);
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`劇本 ${project.fileName} 最外層必須是 JSON 物件`);
  }

  // 格式驗證失敗會丟 ProjectValidationError，訊息已包含是哪個欄位出錯。
  const normalized = normalizeProjectData(raw, project.fileName);

  const text = `${JSON.stringify(raw, null, 2)}\n`;
  await writeFileAtomic(project.filePath, text);
  invalidateProjectCache(project.filePath);

  return {
    byteSize: Buffer.byteLength(text, 'utf8'),
    refCount: normalized.data.references.length,
    shotCount: normalized.data.shots.length,
    warnings: normalized.warnings,
  };
}

/* ---------- 單一項目（reference / shot）的 raw JSON ---------- */

const ITEM_KINDS = {
  ref: { array: 'references', label: 'reference' },
  shot: { array: 'shots', label: 'shot' },
};

/** 接受 ref / reference / references / shot / shots，回傳統一 kind 與對應陣列名稱。 */
function resolveItemKind(kind) {
  const key = typeof kind === 'string' ? kind.trim().toLowerCase() : '';
  const normalized = key === 'reference' || key === 'references'
    ? 'ref'
    : key === 'shots'
      ? 'shot'
      : key;
  const spec = ITEM_KINDS[normalized];
  if (!spec) throw new Error(`不支援的項目類型：${kind}（只接受 ref 或 shot）`);
  return { kind: normalized, ...spec };
}

/**
 * 讀取單一 reference / shot 在劇本檔內的原始物件（2 空白縮排）。
 * 只讀「原始檔案」的該筆物件，不經 scanner 正規化，未知欄位原樣呈現。
 */
export async function readItemRawJson(project, kind, id) {
  const spec = resolveItemKind(kind);
  const raw = await readRaw(project);
  const list = requireArray(raw, spec.array, project);
  const item = findItem(list, id, spec.label, project);
  const content = JSON.stringify(item, null, 2);
  let stat;
  try {
    stat = await fs.stat(project.filePath);
  } catch (error) {
    throw new Error(`無法讀取劇本 ${project.fileName}：${error.message}`);
  }
  return {
    projectKey: project.key,
    kind: spec.kind,
    targetId: id,
    byteSize: Buffer.byteLength(content, 'utf8'),
    updatedAt: stat.mtime.toISOString(),
    content,
  };
}

/**
 * 以單一 reference / shot 的 raw JSON 覆蓋該項目。
 *
 * - 只替換目標項目，其他項目與頂層未知欄位（meta、refs、render…）原樣保留。
 * - id 不可修改：metadata 的選用紀錄、refs/<refId>/ 目錄與 shot.ref_ids 都以 id 為鍵，
 *   要改名請改用整份 Raw JSON 編輯器。
 * - 寫入前用 normalizeProjectData 驗證整份劇本，格式不符一律拒絕。
 */
export async function writeItemRawJson(project, kind, id, content) {
  const spec = resolveItemKind(kind);
  if (typeof content !== 'string') throw new Error('content 必須是字串');
  if (content.trim() === '') throw new Error('內容是空的，已取消儲存');

  let item;
  try {
    item = JSON.parse(content);
  } catch (error) {
    throw new Error(`JSON 解析失敗：${error.message}`);
  }
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    throw new Error(`${spec.label} 的 RAW JSON 最外層必須是 JSON 物件`);
  }
  if (typeof item.id !== 'string' || item.id.trim() === '') {
    throw new Error(`${spec.label}.id 必須是非空字串`);
  }
  if (item.id !== id) {
    throw new Error(`不可修改 id（目前 ${id}，收到 ${item.id}）；要改名請使用整份 Raw JSON 編輯器`);
  }

  const raw = await readRaw(project);
  const list = requireArray(raw, spec.array, project);
  const index = list.findIndex((entry) => entry && entry.id === id);
  if (index === -1) throw new Error(`劇本 ${project.key} 沒有 ${spec.label}：${id}`);
  list[index] = item;

  // 整份驗證：duration 非整數、prompt 非字串、id 重複、ref_ids 非陣列等都會在這裡被擋下。
  const normalized = normalizeProjectData(raw, project.fileName);
  const text = `${JSON.stringify(raw, null, 2)}\n`;
  await writeFileAtomic(project.filePath, text);
  invalidateProjectCache(project.filePath);

  return {
    kind: spec.kind,
    targetId: id,
    byteSize: Buffer.byteLength(text, 'utf8'),
    refCount: normalized.data.references.length,
    shotCount: normalized.data.shots.length,
    warnings: normalized.warnings,
  };
}

/** 修改某個 reference 的 prompt。 */
export async function updateReference(project, refId, { prompt } = {}) {
  const nextPrompt = normalizePrompt(prompt);
  if (nextPrompt === undefined) throw new Error('沒有要修改的欄位（prompt）');

  const raw = await readRaw(project);
  const references = requireArray(raw, 'references', project);
  const reference = findItem(references, refId, 'reference', project);

  reference.prompt = nextPrompt;
  await writeRaw(project, raw);
  return { refId, prompt: nextPrompt };
}

/** 修改某個 shot 的 prompt / duration / music_prompt / music_duration / music_volume / preview（可只傳其中幾個）。 */
export async function updateShot(project, shotId, { prompt, duration, musicPrompt, musicDuration, musicVolume, preview } = {}) {
  const nextPrompt = normalizePrompt(prompt);
  const nextDuration = normalizeDuration(duration);
  const nextMusicPrompt = normalizePrompt(musicPrompt);
  const nextMusicDuration = normalizeMusicDuration(musicDuration);
  const nextMusicVolume = normalizeMusicVolume(musicVolume);
  const nextPreview = normalizePreview(preview);
  if (
    nextPrompt === undefined
    && nextDuration === undefined
    && nextMusicPrompt === undefined
    && nextMusicDuration === undefined
    && nextMusicVolume === undefined
    && nextPreview === undefined
  ) {
    throw new Error('沒有要修改的欄位（prompt / duration / music_prompt / music_duration / music_volume / preview）');
  }

  const raw = await readRaw(project);
  const shots = requireArray(raw, 'shots', project);
  const shot = findItem(shots, shotId, 'shot', project);

  if (nextPrompt !== undefined) shot.prompt = nextPrompt;
  if (nextDuration !== undefined) shot.duration = nextDuration;
  if (nextMusicPrompt !== undefined) shot.music_prompt = nextMusicPrompt;
  if (nextMusicDuration !== undefined) shot.music_duration = nextMusicDuration;
  if (nextMusicVolume !== undefined) shot.music_volume = nextMusicVolume;
  if (nextPreview !== undefined) shot.preview = nextPreview;
  await writeRaw(project, raw);
  return {
    shotId,
    prompt: shot.prompt,
    duration: shot.duration,
    music_prompt: shot.music_prompt ?? '',
    music_duration: shot.music_duration ?? 0,
    music_volume: shot.music_volume ?? 1,
    preview: shot.preview === true,
  };
}

/**
 * 把某個 shot 在 shots[] 中的順序前移或後移一格（direction: up / down）。
 *
 * 只交換陣列中的位置，其他欄位、其他分鏡與頂層未知欄位原樣保留；
 * 第一個分鏡再前移或最後一個分鏡再後移會丟出錯誤，不會改動檔案。
 */
export async function moveShot(project, shotId, direction) {
  const dir = typeof direction === 'string' ? direction.trim().toLowerCase() : '';
  if (dir !== 'up' && dir !== 'down') {
    throw new Error(`direction 只能是 up 或 down，收到：${direction}`);
  }

  const raw = await readRaw(project);
  const shots = requireArray(raw, 'shots', project);
  const from = shots.findIndex((entry) => entry && entry.id === shotId);
  if (from === -1) throw new Error(`劇本 ${project.key} 沒有 shot：${shotId}`);

  const to = dir === 'up' ? from - 1 : from + 1;
  if (to < 0) throw new Error(`分鏡 ${shotId} 已經在最前面，無法前移`);
  if (to >= shots.length) throw new Error(`分鏡 ${shotId} 已經在最後面，無法後移`);

  const [moved] = shots.splice(from, 1);
  shots.splice(to, 0, moved);
  await writeRaw(project, raw);
  return { shotId, direction: dir, from, to };
}

/* ---------- 新增專案 / 專案連結同步 ---------- */

const EMPTY_PROJECT = { references: [], shots: [] };
const INVALID_FILE_CHARS = /[<>:"/\\|?*\u0000-\u001f]/;

/**
 * 在 config.newProjectDir（預設 default_story）建立一份符合劇本結構的空 JSON。
 * 檔名可省略 .json；已存在時拒絕，不會覆蓋任何現有專案。
 */
export async function createEmptyProject(config, fileName) {
  if (typeof fileName !== 'string') throw new Error('檔名必須是字串');
  let name = fileName.trim();
  if (!name) throw new Error('檔名不能是空的');
  if (!/\.json$/i.test(name)) name = `${name}.json`;

  const base = name.slice(0, -'.json'.length);
  if (!base || base === '.' || base === '..' || base.startsWith('.')) {
    throw new Error(`不合法的檔名：${fileName}`);
  }
  if (INVALID_FILE_CHARS.test(base) || /[. ]$/.test(base)) {
    throw new Error(`不合法的檔名：${fileName}（不可包含路徑或 Windows 保留字元）`);
  }
  if (base.length > 80) throw new Error('檔名最多 80 字');
  if (/(^|\.)metadata$/i.test(base)) throw new Error('metadata.json 不是專案檔名');

  const key = `${config.newProjectDir}/${base}.json`;
  const project = resolveProjectKey(config, key);
  await fs.mkdir(path.dirname(project.filePath), { recursive: true });

  try {
    await fs.writeFile(project.filePath, `${JSON.stringify(EMPTY_PROJECT, null, 2)}\n`, {
      encoding: 'utf8',
      flag: 'wx',
    });
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error(`專案已存在：${key}`);
    throw new Error(`建立專案失敗：${error.message}`);
  }
  invalidateProjectCache(project.filePath);

  return {
    key,
    folderName: project.folderName,
    fileName: project.fileName,
    filePath: project.filePath,
  };
}

/**
 * 專案連結同步：把來源專案的整份劇本 JSON 覆蓋到 targetKey。
 * 只動目標的劇本檔；目標的 metadata（名稱、生成尺寸、選用版本）與既有影片都不受影響。
 */
export async function copyProjectJson(config, sourceProject, targetKey) {
  if (typeof targetKey !== 'string' || !targetKey.trim()) {
    throw new Error('沒有指定要同步的目標專案');
  }
  const targetProject = resolveProjectKey(config, targetKey.trim());
  if (targetProject.filePath === sourceProject.filePath) {
    throw new Error('來源與目標是同一個專案，已取消同步');
  }

  let stat;
  try {
    stat = await fs.stat(targetProject.filePath);
  } catch {
    throw new Error(`連結的目標專案不存在：${targetProject.key}`);
  }
  if (!stat.isFile()) throw new Error(`連結的目標不是檔案：${targetProject.key}`);

  const source = await readRawJson(sourceProject);
  const result = await writeRawJson(targetProject, source.content);
  return { targetKey: targetProject.key, ...result };
}

/**
 * 遞迴複製目錄內容到目標目錄（合併，不刪除目標既有檔案；同名檔案覆蓋）。
 * 來源目錄不存在時回傳 missing: true，不視為錯誤。
 */
async function copyDirMerge(srcDir, destDir) {
  let stat;
  try {
    stat = await fs.stat(srcDir);
  } catch (error) {
    if (error.code === 'ENOENT') return { files: 0, bytes: 0, missing: true };
    throw new Error(`無法讀取來源資料夾 ${srcDir}：${error.message}`);
  }
  if (!stat.isDirectory()) throw new Error(`來源不是資料夾：${srcDir}`);

  const stats = { files: 0, bytes: 0, missing: false };
  await fs.mkdir(destDir, { recursive: true });
  const entries = await fs.readdir(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      const sub = await copyDirMerge(srcPath, destPath);
      stats.files += sub.files;
      stats.bytes += sub.bytes;
    } else if (entry.isFile()) {
      const info = await fs.stat(srcPath);
      await fs.copyFile(srcPath, destPath);
      stats.files += 1;
      stats.bytes += info.size;
    }
  }
  return stats;
}

/**
 * 把來源專案的某個 reference 元素 upsert 到目標專案的 references[]，
 * 並把 refs/<refId>/ 內所有已生成檔案（含子目錄）一併複製到目標專案。
 *
 * - 目標已有同 id 的 reference 時覆蓋該筆（action: 'updated'），否則附加到最後（'inserted'）。
 * - 只動目標劇本的該筆 reference，其他內容與未知欄位原樣保留；寫入前驗證整份劇本。
 * - 不寫入目標的 metadata；目標若已選用同名檔案會直接沿用。
 */
export async function copyReferenceToProject(config, sourceProject, refId, targetKey) {
  if (typeof refId !== 'string' || refId.trim() === '') throw new Error('沒有指定要複製的 reference');
  if (typeof targetKey !== 'string' || targetKey.trim() === '') throw new Error('沒有指定目標專案');
  const targetProject = await loadProject(config, targetKey.trim());
  if (targetProject.key === sourceProject.key) {
    throw new Error('來源與目標是同一個專案，已取消複製');
  }

  const sourceRaw = await readRaw(sourceProject);
  const sourceRefs = requireArray(sourceRaw, 'references', sourceProject);
  const sourceItem = findItem(sourceRefs, refId, 'reference', sourceProject);
  // 用 JSON 複製一份，避免後續操作影響讀到的物件。
  const copiedItem = JSON.parse(JSON.stringify(sourceItem));

  const targetRaw = await readRaw(targetProject);
  const targetRefs = requireArray(targetRaw, 'references', targetProject);
  const existingIndex = targetRefs.findIndex((entry) => entry && entry.id === refId);
  const action = existingIndex === -1 ? 'inserted' : 'updated';
  if (existingIndex === -1) targetRefs.push(copiedItem);
  else targetRefs[existingIndex] = copiedItem;

  // 先驗證再動檔案，格式不符時不複製任何東西。
  const normalized = normalizeProjectData(targetRaw, targetProject.fileName);

  const sourceDir = resolveAssetPath(sourceProject, 'refs', refId);
  const targetDir = resolveAssetPath(targetProject, 'refs', refId);
  const copied = await copyDirMerge(sourceDir, targetDir);

  const text = `${JSON.stringify(targetRaw, null, 2)}\n`;
  await writeFileAtomic(targetProject.filePath, text);
  invalidateProjectCache(targetProject.filePath);

  return {
    targetKey: targetProject.key,
    refId,
    action,
    copiedFiles: copied.files,
    copiedBytes: copied.bytes,
    folderExists: !copied.missing,
    refCount: normalized.data.references.length,
    shotCount: normalized.data.shots.length,
    warnings: normalized.warnings,
  };
}
