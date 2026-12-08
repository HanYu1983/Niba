import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(__dirname, '..');

function argValue(name, fallback = null) {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  if (hit) return hit.slice(prefix.length);
  const idx = process.argv.indexOf(`--${name}`);
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1];
  return fallback;
}

function pickRefreshToken(data) {
  return (
    data?.refresh_token ||
    data?.token?.refresh_token ||
    data?.data?.refresh_token ||
    null
  );
}

async function main() {
  const secretPath = path.resolve(projectDir, argValue('secret', 'tiktok_client_secret.json'));
  const tokenPath = path.resolve(projectDir, argValue('token', argValue('in', 'tiktok-token.json')));
  const outPath = path.resolve(projectDir, argValue('out', 'tiktok-token.json'));

  const secret = JSON.parse(await fs.readFile(secretPath, 'utf8'));
  const tokenFile = JSON.parse(await fs.readFile(tokenPath, 'utf8'));

  const clientKey = secret.clientKey || secret.client_key;
  const clientSecret = secret.clientSecret || secret.client_secret;
  const refreshToken = pickRefreshToken(tokenFile);
  if (!clientKey || !clientSecret) {
    throw new Error('tiktok_client_secret.json 缺少 clientKey / clientSecret');
  }
  if (!refreshToken) {
    throw new Error(`找不到 refresh_token：${tokenPath}`);
  }

  const body = new URLSearchParams({
    client_key: clientKey,
    client_secret: clientSecret,
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  });

  const response = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cache-Control': 'no-cache',
    },
    body,
  });

  const text = await response.text();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    payload = { raw: text };
  }

  // TikTok 有時會輪換 refresh_token；若沒回傳就保留舊的。
  if (!payload.refresh_token && refreshToken) {
    payload.refresh_token = refreshToken;
    payload.refresh_token_preserved = true;
  }

  const now = new Date().toISOString();
  const result = {
    ...tokenFile,
    refreshedAt: now,
    ok: response.ok && !payload.error && !!payload.access_token,
    httpStatus: response.status,
    refreshTokenPreview: `${String(refreshToken).slice(0, 8)}...${String(refreshToken).slice(-6)}`,
    token: payload,
  };
  // 保留第一次交換時間（若有）
  if (!result.exchangedAt) result.exchangedAt = now;

  await fs.writeFile(outPath, `${JSON.stringify(result, null, 2)}\n`, 'utf8');

  const summary = {
    ok: result.ok,
    httpStatus: result.httpStatus,
    savedTo: outPath,
    error: payload.error || null,
    error_description: payload.error_description || payload.message || payload.log_id || null,
    open_id: payload.open_id || null,
    scope: payload.scope || null,
    expires_in: payload.expires_in ?? null,
    refresh_expires_in: payload.refresh_expires_in ?? null,
    token_type: payload.token_type || null,
    refresh_token_rotated: Boolean(payload.refresh_token && payload.refresh_token !== refreshToken),
  };
  console.log(JSON.stringify(summary, null, 2));

  if (!result.ok) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message || String(error));
  process.exitCode = 1;
});
