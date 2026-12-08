import fs from 'node:fs/promises';
import { invalidateProjectCache, normalizeProjectData } from './scanner.mjs';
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

/** 修改某個 shot 的 prompt / duration（可只傳其中一個）。 */
export async function updateShot(project, shotId, { prompt, duration } = {}) {
  const nextPrompt = normalizePrompt(prompt);
  const nextDuration = normalizeDuration(duration);
  if (nextPrompt === undefined && nextDuration === undefined) {
    throw new Error('沒有要修改的欄位（prompt / duration）');
  }

  const raw = await readRaw(project);
  const shots = requireArray(raw, 'shots', project);
  const shot = findItem(shots, shotId, 'shot', project);

  if (nextPrompt !== undefined) shot.prompt = nextPrompt;
  if (nextDuration !== undefined) shot.duration = nextDuration;
  await writeRaw(project, raw);
  return { shotId, prompt: shot.prompt, duration: shot.duration };
}
