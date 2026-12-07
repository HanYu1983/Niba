import fs from 'node:fs/promises';
import { invalidateProjectCache } from './scanner.mjs';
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
