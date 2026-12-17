import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../src/config.mjs';
import { readClientSecret } from '../src/googleAuth.mjs';
import { writeFileAtomic } from '../src/lib/fsUtils.mjs';

/**
 * 手動續期 Google OAuth access token。
 *
 * 後端（src/googleAuth.mjs）在 access token 過期時會自動用 refresh_token 換新；
 * 這支腳本給「伺服器沒開著、或想事先確認 refresh_token 還有效」時使用：
 *   - 成功：把新 access_token / expiresAt / refreshedAt 寫回 google-token.json
 *     （欄位形狀與 googleAuth.refreshAccessToken 一致，後端可直接讀）
 *   - 失敗：不改動原 token 檔，印出 Google 回傳的 error / error_description
 *   - access token 尚未過期時預設跳過，加 --force 可強制刷新
 *
 * 用法：
 *   node scripts/refresh_google_token.mjs [--force] [--dry-run]
 *   node scripts/refresh_google_token.mjs --secret <client_secret.json> --token <in.json> --out <out.json>
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(__dirname, '..');
const EXPIRY_SKEW_MS = 60 * 1000;
const DEFAULT_TIMEOUT_SEC = 30;

function argValue(name, fallback = null) {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  if (hit) return hit.slice(prefix.length);
  const idx = process.argv.indexOf(`--${name}`);
  if (idx >= 0 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith('--')) {
    return process.argv[idx + 1];
  }
  return fallback;
}

function hasFlag(name) {
  return process.argv.includes(`--${name}`) || process.argv.some((a) => a === `-${name}`);
}

function resolvePath(value) {
  return path.isAbsolute(value) ? value : path.resolve(projectDir, value);
}

function printHelp() {
  console.log(`用法：node scripts/refresh_google_token.mjs [選項]

用 google-token.json 內的 refresh_token 向 Google 換新的 access token。

選項：
  --secret <path>    Google OAuth client_secret JSON（預設讀 config.json 的 auth.clientSecretPath）
  --token <path>     讀取 refresh_token 的 token 檔（預設 config.json 的 auth.tokenPath）
  --out <path>       刷新後寫出的檔案（預設與 --token 相同）
  --force            access token 尚未過期也強制刷新
  --dry-run          只印出摘要，不寫檔
  --timeout <sec>    請求逾時秒數（預設 ${DEFAULT_TIMEOUT_SEC}）
  --help, -h         顯示這份說明

相對路徑一律以 ${projectDir} 為基準。`);
}

function isExpired(expiresAt, now = Date.now()) {
  const expiresAtMs = Date.parse(expiresAt);
  return !Number.isFinite(expiresAtMs) || now >= expiresAtMs - EXPIRY_SKEW_MS;
}

async function main() {
  if (hasFlag('help') || process.argv.includes('-h')) {
    printHelp();
    return;
  }

  const config = await loadConfig();
  const secretPath = resolvePath(argValue('secret', config.auth.clientSecretPath));
  const tokenPath = resolvePath(argValue('token', argValue('in', config.auth.tokenPath)));
  const outPath = resolvePath(argValue('out', tokenPath));
  const force = hasFlag('force');
  const dryRun = hasFlag('dry-run');
  const timeoutSec = Math.max(1, Number(argValue('timeout', DEFAULT_TIMEOUT_SEC)) || DEFAULT_TIMEOUT_SEC);

  const { clientId, clientSecret, tokenUri } = await readClientSecret({
    auth: { clientSecretPath: secretPath },
  });

  let tokenFile;
  try {
    tokenFile = JSON.parse(await fs.readFile(tokenPath, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(`找不到 Google token 檔：${tokenPath}（請先在網頁上登入 Google）`);
    }
    throw new Error(`無法解析 Google token 檔（${tokenPath}）：${error.message}`);
  }

  const refreshToken = tokenFile.refresh_token;
  if (!refreshToken) {
    throw new Error(`token 檔沒有 refresh_token：${tokenPath}（請重新登入 Google 以取得離線授權）`);
  }

  if (!force && tokenFile.access_token && !isExpired(tokenFile.expiresAt)) {
    console.log(JSON.stringify({
      ok: true,
      skipped: true,
      reason: 'access_token 尚未過期，未刷新（需要時可加 --force）',
      tokenPath,
      expiresAt: tokenFile.expiresAt,
      refreshedAt: tokenFile.refreshedAt || null,
    }, null, 2));
    return;
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });

  let response;
  try {
    response = await fetch(tokenUri, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(timeoutSec * 1000),
    });
  } catch (error) {
    const reason = error.name === 'TimeoutError'
      ? `請求逾時（${timeoutSec}s）`
      : (error.cause?.message || error.message || String(error));
    throw new Error(`無法連線 Google token endpoint（${tokenUri}）：${reason}`);
  }

  const text = await response.text();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    payload = { raw: text.slice(0, 500) };
  }

  if (!response.ok || !payload.access_token) {
    const summary = {
      ok: false,
      refreshed: false,
      httpStatus: response.status,
      tokenUri,
      tokenPath,
      savedTo: null,
      error: payload.error || null,
      error_description: payload.error_description || payload.message || payload.raw || response.statusText || null,
    };
    console.log(JSON.stringify(summary, null, 2));
    process.exitCode = 1;
    return;
  }

  const now = Date.now();
  const expiresIn = Number(payload.expires_in) > 0 ? Number(payload.expires_in) : 3600;
  const next = {
    ...tokenFile,
    access_token: payload.access_token,
    // Google 通常不輪換 refresh_token；有回傳新的才覆蓋，否則保留舊的。
    refresh_token: payload.refresh_token || tokenFile.refresh_token || null,
    token_type: payload.token_type || tokenFile.token_type || 'Bearer',
    scope: payload.scope || tokenFile.scope || (config.auth.scopes || []).join(' '),
    refreshedAt: new Date(now).toISOString(),
    expiresIn,
    expiresAt: new Date(now + expiresIn * 1000).toISOString(),
  };
  if (!next.obtainedAt) next.obtainedAt = next.refreshedAt;

  let savedTo = null;
  if (!dryRun) {
    await writeFileAtomic(outPath, `${JSON.stringify(next, null, 2)}\n`);
    savedTo = outPath;
  }

  const summary = {
    ok: true,
    refreshed: true,
    dryRun,
    httpStatus: response.status,
    tokenUri,
    tokenPath,
    savedTo,
    previousExpiresAt: tokenFile.expiresAt || null,
    refreshedAt: next.refreshedAt,
    expiresIn,
    expiresAt: next.expiresAt,
    tokenType: next.token_type,
    scope: next.scope || null,
    refreshTokenRotated: Boolean(payload.refresh_token && payload.refresh_token !== refreshToken),
    refreshTokenPreserved: !payload.refresh_token,
  };
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((error) => {
  console.error(error.message || String(error));
  process.exitCode = 1;
});
