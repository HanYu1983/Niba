import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const configPath = path.join(packageRoot, 'config.json');

const DEFAULTS = {
  host: '127.0.0.1',
  port: 4000,
  staticPrefix: '/assets',
  useMock: true,
  outputDirName: 'output',
  ffmpegPath: 'ffmpeg',
  ffprobePath: 'ffprobe',
  mock: {
    imageWidth: 1024,
    imageHeight: 1024,
    videoWidth: 416,
    videoHeight: 736,
  },
  merge: {
    width: 416,
    height: 736,
    fps: 24,
  },
};

function asBoolean(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

function asPort(value) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`config.port 必須是 0-65535 的整數，收到：${value}`);
  }
  return port;
}

function normalizeStaticPrefix(value) {
  let prefix = String(value || DEFAULTS.staticPrefix).trim();
  if (!prefix.startsWith('/')) prefix = `/${prefix}`;
  prefix = prefix.replace(/\/+$/, '');
  if (!prefix || prefix === '/') {
    throw new Error('config.staticPrefix 不能是根路徑 "/"，請使用例如 "/assets"');
  }
  return prefix;
}

async function assertDirectory(dir, label) {
  let stat;
  try {
    stat = await fs.stat(dir);
  } catch {
    throw new Error(`${label} 不存在：${dir}`);
  }
  if (!stat.isDirectory()) throw new Error(`${label} 不是資料夾：${dir}`);
}

/**
 * 載入 config.json，並套用環境變數與呼叫端覆寫。
 * 環境變數：NVE_ROOT_DIR、NVE_PORT、NVE_HOST、NVE_USE_MOCK
 */
export async function loadConfig(overrides = {}) {
  let fileConfig = {};
  try {
    fileConfig = JSON.parse(await fs.readFile(configPath, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(`找不到設定檔：${configPath}`);
    }
    throw new Error(`無法解析 ${configPath}：${error.message}`);
  }

  const merged = {
    ...DEFAULTS,
    ...fileConfig,
    ...overrides,
    mock: { ...DEFAULTS.mock, ...(fileConfig.mock || {}), ...(overrides.mock || {}) },
    merge: { ...DEFAULTS.merge, ...(fileConfig.merge || {}), ...(overrides.merge || {}) },
  };

  const rootSetting = process.env.NVE_ROOT_DIR || merged.rootDir;
  if (!rootSetting || typeof rootSetting !== 'string') {
    throw new Error('config.rootDir 必須是字串路徑');
  }
  const rootDir = path.resolve(packageRoot, rootSetting);
  await assertDirectory(rootDir, 'rootDir');

  const port = asPort(process.env.NVE_PORT ?? merged.port);
  const host = String(process.env.NVE_HOST || merged.host || DEFAULTS.host);
  const staticPrefix = normalizeStaticPrefix(merged.staticPrefix);
  const outputDirName = String(merged.outputDirName || DEFAULTS.outputDirName);
  if (!/^[^/\\]+$/.test(outputDirName) || outputDirName === '.' || outputDirName === '..') {
    throw new Error(`config.outputDirName 不是合法資料夾名稱：${outputDirName}`);
  }

  return Object.freeze({
    rootDir,
    host,
    port,
    staticPrefix,
    useMock: asBoolean(process.env.NVE_USE_MOCK, asBoolean(merged.useMock, true)),
    outputDirName,
    ffmpegPath: String(merged.ffmpegPath || DEFAULTS.ffmpegPath),
    ffprobePath: String(merged.ffprobePath || DEFAULTS.ffprobePath),
    mock: {
      imageWidth: Number(merged.mock.imageWidth) || DEFAULTS.mock.imageWidth,
      imageHeight: Number(merged.mock.imageHeight) || DEFAULTS.mock.imageHeight,
      videoWidth: Number(merged.mock.videoWidth) || DEFAULTS.mock.videoWidth,
      videoHeight: Number(merged.mock.videoHeight) || DEFAULTS.mock.videoHeight,
    },
    merge: {
      width: Number(merged.merge.width) || DEFAULTS.merge.width,
      height: Number(merged.merge.height) || DEFAULTS.merge.height,
      fps: Number(merged.merge.fps) || DEFAULTS.merge.fps,
    },
    publicDir: path.join(packageRoot, 'public'),
  });
}

/** targetPath 是否位於 baseDir 之內（含 baseDir 本身）。 */
export function isInside(baseDir, targetPath) {
  const base = path.resolve(baseDir);
  const target = path.resolve(targetPath);
  const relative = path.relative(base, target);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

export function assertInside(baseDir, targetPath, label = '路徑') {
  if (!isInside(baseDir, targetPath)) {
    throw new Error(`${label} 超出允許範圍：${targetPath}`);
  }
  return targetPath;
}

/** 只允許單純的資料夾/檔名片段，避免路徑穿越。 */
export function assertSafeSegment(value, label = '識別碼') {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`${label} 必須是非空字串`);
  }
  if (value === '.' || value === '..' || /[/\\\0]/.test(value)) {
    throw new Error(`${label} 含有不合法字元：${value}`);
  }
  return value;
}

/**
 * 將 project key（格式：<第一層子資料夾>/<檔名>.json）解析為實體路徑。
 * 輸出固定為 output/<檔名去掉副檔名>/refs 與 output/<檔名去掉副檔名>/video，
 * 讓同一資料夾中的多個劇本各自擁有獨立素材。
 */
export function resolveProjectKey(config, key) {
  if (typeof key !== 'string') throw new Error('projectKey 必須是字串');
  const normalized = key.trim().replace(/\\/g, '/').replace(/^\.\//, '');
  const segments = normalized.split('/');
  if (segments.length !== 2) {
    throw new Error(`projectKey 格式必須是 "<資料夾>/<檔名>.json"，收到：${key}`);
  }
  const [folderName, fileName] = segments;
  assertSafeSegment(folderName, 'projectKey 的資料夾名稱');
  assertSafeSegment(fileName, 'projectKey 的檔名');
  if (!/\.json$/i.test(fileName)) throw new Error(`projectKey 的檔名必須以 .json 結尾：${key}`);
  if (/(^|\.)metadata\.json$/i.test(fileName)) {
    throw new Error(`metadata.json 不是專案檔：${key}`);
  }

  const folderPath = assertInside(config.rootDir, path.join(config.rootDir, folderName), '專案資料夾');
  const filePath = assertInside(folderPath, path.join(folderPath, fileName), '專案檔');
  const baseName = fileName.replace(/\.json$/i, '');
  const outputDir = assertInside(
    folderPath,
    path.join(folderPath, config.outputDirName, baseName),
    '專案輸出資料夾',
  );

  return {
    key: `${folderName}/${fileName}`,
    folderName,
    fileName,
    outputKey: baseName,
    folderPath,
    filePath,
    outputDir,
    refsDir: path.join(outputDir, 'refs'),
    videoDir: path.join(outputDir, 'video'),
    metadataPath: path.join(folderPath, `${baseName}.metadata.json`),
  };
}

/** 由 output 目錄與目標 id 組出安全路徑。 */
export function resolveAssetPath(project, kind, targetId, fileName = null) {
  assertSafeSegment(targetId, '資產 id');
  const base = kind === 'refs' ? project.refsDir : project.videoDir;
  const dir = assertInside(base, path.join(base, targetId), '資產資料夾');
  if (fileName === null) return dir;
  assertSafeSegment(fileName, '資產檔名');
  return assertInside(dir, path.join(dir, fileName), '資產檔');
}
