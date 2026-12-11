import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_SIZE_KEY, normalizeSize } from './sizes.mjs';

export const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const configPath = path.join(packageRoot, 'config.json');

const DEFAULTS = {
  host: '127.0.0.1',
  port: 4000,
  staticPrefix: '/assets',
  useMock: true,
  outputDirName: 'output',
  // 編輯器全域狀態（我的最愛等）預設放在 editor 套件目錄，不進專案資料夾。
  editorStatePath: 'editor-state.json',
  // 整個 app 共用的 metadata（已完成的專案清單）也放在套件目錄。
  appMetadataPath: 'app-metadata.json',
  auth: {
    clientSecretPath: 'client_secret_36532962877-scnnag8ah7fk13j13ui19j7hngm0cqkk.apps.googleusercontent.com.json',
    tokenPath: 'google-token.json',
    redirectUri: null,
    scopes: [
      'openid',
      'email',
      'profile',
      'https://www.googleapis.com/auth/youtube.upload',
      // captions.insert / captions.list 只接受 youtube.force-ssl（或 youtubepartner）。
      'https://www.googleapis.com/auth/youtube.force-ssl',
      'https://www.googleapis.com/auth/youtube',
      'https://www.googleapis.com/auth/youtube.readonly',
    ],
  },
  // TikTok Content Posting API；憑證與 token 檔預設放在套件目錄（皆已 gitignore）。
  tiktok: {
    clientSecretPath: 'tiktok_client_secret.json',
    tokenPath: 'tiktok-token.json',
  },
  ffmpegPath: 'ffmpeg',
  ffprobePath: 'ffprobe',
  tools: {
    nodePath: 'node',
    dir: path.join('..', 'workspace', 'tools'),
  },
  generation: {
    refs: {
      force: true,
      width: 832,
      height: 1024,
      timeoutSec: 900,
    },
    video: {
      mode: 'r2v',
      seed: 100,
      seedStep: 1,
      width: 416,
      height: 736,
      turbo: false,
      force: true,
      submitTimeoutSec: 900,
      downloadTimeoutSec: 3600,
      // 背景輪詢：每隔幾秒用 --no-wait 抓一次已完成的影片。
      downloadPollSec: 15,
      // 超過這個時數的投稿視為陳舊（ComfyUI history 可能已清除），不再背景重試。
      staleJobHours: 24,
      // 預設尺寸（每個尺寸一套輸出環境）。省略時由 width/height 推算。
      defaultSize: null,
      // 哪個尺寸沿用舊的平鋪 video/ 路徑：
      //   'auto'（預設）＝ 預設尺寸，讓既有專案不必搬檔就能繼續運作
      //   null         ＝ 不使用平鋪路徑（一次性搬移完成後設成 null）
      //   '<WxH>'      ＝ 指定某個尺寸沿用平鋪路徑
      flatSizeKey: 'auto',
    },
    durations: {
      rate: 5,
      minDuration: 2,
    },
  },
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
    timeoutSec: 3600,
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
    tools: { ...DEFAULTS.tools, ...(fileConfig.tools || {}), ...(overrides.tools || {}) },
    generation: {
      ...DEFAULTS.generation,
      ...(fileConfig.generation || {}),
      ...(overrides.generation || {}),
      refs: {
        ...DEFAULTS.generation.refs,
        ...(fileConfig.generation?.refs || {}),
        ...(overrides.generation?.refs || {}),
      },
      video: {
        ...DEFAULTS.generation.video,
        ...(fileConfig.generation?.video || {}),
        ...(overrides.generation?.video || {}),
      },
      durations: {
        ...DEFAULTS.generation.durations,
        ...(fileConfig.generation?.durations || {}),
        ...(overrides.generation?.durations || {}),
      },
    },
    mock: { ...DEFAULTS.mock, ...(fileConfig.mock || {}), ...(overrides.mock || {}) },
    merge: { ...DEFAULTS.merge, ...(fileConfig.merge || {}), ...(overrides.merge || {}) },
    auth: { ...DEFAULTS.auth, ...(fileConfig.auth || {}), ...(overrides.auth || {}) },
    tiktok: { ...DEFAULTS.tiktok, ...(fileConfig.tiktok || {}), ...(overrides.tiktok || {}) },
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
  const editorStatePath = path.resolve(packageRoot, String(merged.editorStatePath || DEFAULTS.editorStatePath));
  const appMetadataPath = path.resolve(packageRoot, String(merged.appMetadataPath || DEFAULTS.appMetadataPath));

  const authSetting = merged.auth || {};
  const clientSecretPath = path.resolve(packageRoot, String(authSetting.clientSecretPath || DEFAULTS.auth.clientSecretPath));
  const googleTokenPath = path.resolve(packageRoot, String(authSetting.tokenPath || DEFAULTS.auth.tokenPath));
  const scopes = Array.isArray(authSetting.scopes) && authSetting.scopes.length
    ? authSetting.scopes.map(String)
    : [...DEFAULTS.auth.scopes];
  // Google 後台必須登錄完全相同的 callback URL；預設用 localhost（與 client_secret 既有設定一致）。
  const redirectUri = String(authSetting.redirectUri || `http://localhost:${port}/auth/google/callback`);

  const tiktokSetting = merged.tiktok || {};
  const tiktokClientSecretPath = path.resolve(
    packageRoot,
    String(tiktokSetting.clientSecretPath || DEFAULTS.tiktok.clientSecretPath),
  );
  const tiktokTokenPath = path.resolve(
    packageRoot,
    String(tiktokSetting.tokenPath || DEFAULTS.tiktok.tokenPath),
  );

  const toolsDir = path.resolve(packageRoot, String(merged.tools.dir || DEFAULTS.tools.dir));
  const videoMode = String(merged.generation.video.mode || DEFAULTS.generation.video.mode).toLowerCase();
  if (videoMode !== 'r2v' && videoMode !== 't2v') {
    throw new Error(`config.generation.video.mode 必須是 r2v 或 t2v，收到：${merged.generation.video.mode}`);
  }
  const seedValue = merged.generation.video.seed;
  const seed = seedValue === null || seedValue === undefined || seedValue === ''
    ? null
    : Number(seedValue);
  if (seed !== null && !Number.isFinite(seed)) {
    throw new Error(`config.generation.video.seed 必須是數字或 null，收到：${seedValue}`);
  }

  const videoWidth = Number(merged.generation.video.width) || DEFAULTS.generation.video.width;
  const videoHeight = Number(merged.generation.video.height) || DEFAULTS.generation.video.height;
  // 預設尺寸：沒設定時由 width/height 推算，讓既有 config.json 不必改。
  const defaultSize = normalizeSize(
    merged.generation.video.defaultSize || `${videoWidth}x${videoHeight}`,
    DEFAULT_SIZE_KEY,
  ).key;
  // flatSizeKey：沿用舊平鋪 video/ 路徑的尺寸。
  // 'auto'（或省略）代表預設尺寸，維持既有專案可用；null 代表全部改用 video/<WxH>/。
  const flatSetting = merged.generation.video.flatSizeKey;
  const flatSizeKey = flatSetting === null || flatSetting === false
    ? null
    : (flatSetting === undefined || flatSetting === '' || flatSetting === 'auto'
      ? defaultSize
      : normalizeSize(flatSetting, defaultSize).key);

  return Object.freeze({
    rootDir,
    host,
    port,
    staticPrefix,
    useMock: asBoolean(process.env.NVE_USE_MOCK, asBoolean(merged.useMock, true)),
    outputDirName,
    editorStatePath,
    appMetadataPath,
    auth: Object.freeze({
      clientSecretPath,
      tokenPath: googleTokenPath,
      redirectUri,
      scopes: Object.freeze(scopes),
    }),
    tiktok: Object.freeze({
      clientSecretPath: tiktokClientSecretPath,
      tokenPath: tiktokTokenPath,
    }),
    ffmpegPath: String(merged.ffmpegPath || DEFAULTS.ffmpegPath),
    ffprobePath: String(merged.ffprobePath || DEFAULTS.ffprobePath),
    toolsDir,
    workspaceDir: path.dirname(toolsDir),
    nodePath: String(merged.tools.nodePath || DEFAULTS.tools.nodePath),
    generation: Object.freeze({
      refs: Object.freeze({
        force: asBoolean(merged.generation.refs.force, DEFAULTS.generation.refs.force),
        width: Number(merged.generation.refs.width) || DEFAULTS.generation.refs.width,
        height: Number(merged.generation.refs.height) || DEFAULTS.generation.refs.height,
        timeoutSec: Number(merged.generation.refs.timeoutSec) || DEFAULTS.generation.refs.timeoutSec,
      }),
      video: Object.freeze({
        mode: videoMode,
        seed,
        seedStep: Number(merged.generation.video.seedStep ?? DEFAULTS.generation.video.seedStep) || 0,
        width: videoWidth,
        height: videoHeight,
        turbo: asBoolean(merged.generation.video.turbo, DEFAULTS.generation.video.turbo),
        force: asBoolean(merged.generation.video.force, DEFAULTS.generation.video.force),
        submitTimeoutSec: Number(merged.generation.video.submitTimeoutSec) || DEFAULTS.generation.video.submitTimeoutSec,
        downloadTimeoutSec: Number(merged.generation.video.downloadTimeoutSec) || DEFAULTS.generation.video.downloadTimeoutSec,
        downloadPollSec: Number(merged.generation.video.downloadPollSec) || DEFAULTS.generation.video.downloadPollSec,
        staleJobHours: Number(merged.generation.video.staleJobHours) || DEFAULTS.generation.video.staleJobHours,
        defaultSize,
        flatSizeKey,
      }),
      durations: Object.freeze({
        rate: Number(merged.generation.durations.rate) || DEFAULTS.generation.durations.rate,
        minDuration: Number(merged.generation.durations.minDuration) || DEFAULTS.generation.durations.minDuration,
      }),
    }),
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
      timeoutSec: Number(merged.merge.timeoutSec) || DEFAULTS.merge.timeoutSec,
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

/**
 * 某個尺寸的影片輸出根目錄。
 *
 * - 一般情況：output/<劇本>/video/<WxH>/
 * - flatSizeKey 指定的尺寸（預設尺寸）：沿用舊的 output/<劇本>/video/
 *   讓既有專案不必搬檔就能繼續運作；搬移完成後把 flatSizeKey 設為 null 即可統一。
 */
export function resolveVideoDir(config, project, sizeKey) {
  const size = normalizeSize(sizeKey, config.generation.video.defaultSize);
  const flat = config.generation.video.flatSizeKey;
  if (flat && size.key === flat) return project.videoDir;
  return assertInside(project.videoDir, path.join(project.videoDir, size.key), '尺寸輸出資料夾');
}

/** 由 output 目錄與目標 id 組出安全路徑；videoBaseDir 可指定某個尺寸的根目錄。 */
export function resolveAssetPath(project, kind, targetId, fileName = null, videoBaseDir = null) {
  assertSafeSegment(targetId, '資產 id');
  const base = kind === 'refs' ? project.refsDir : (videoBaseDir || project.videoDir);
  const dir = assertInside(base, path.join(base, targetId), '資產資料夾');
  if (fileName === null) return dir;
  assertSafeSegment(fileName, '資產檔名');
  return assertInside(dir, path.join(dir, fileName), '資產檔');
}
