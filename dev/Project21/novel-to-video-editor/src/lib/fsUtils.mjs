import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

export async function pathExists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

export async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

export function formatStamp(date = new Date()) {
  const pad = (value, length = 2) => String(value).padStart(length, '0');
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    '-',
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
    '-',
    pad(date.getMilliseconds(), 3),
  ].join('');
}

/** 在指定資料夾中找出尚未使用的檔名，例如 mock_20261207-143500-123.svg。 */
export async function uniqueFileName(dir, baseName, extension) {
  const safeBase = String(baseName).replace(/[^\w.-]+/g, '_');
  let candidate = `${safeBase}${extension}`;
  let counter = 1;
  while (await pathExists(path.join(dir, candidate))) {
    candidate = `${safeBase}_${counter}${extension}`;
    counter += 1;
    if (counter > 9999) {
      candidate = `${safeBase}_${randomBytes(4).toString('hex')}${extension}`;
      break;
    }
  }
  return candidate;
}

/** 原子寫入：先寫暫存檔再 rename，避免讀到半個 JSON。 */
export async function writeFileAtomic(filePath, content) {
  await ensureDir(path.dirname(filePath));
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tempPath, content, 'utf8');
  try {
    await fs.rename(tempPath, filePath);
  } catch (error) {
    if (error.code === 'EEXIST' || error.code === 'EPERM') {
      await fs.rm(filePath, { force: true });
      await fs.rename(tempPath, filePath);
    } else {
      await fs.rm(tempPath, { force: true });
      throw error;
    }
  }
}
