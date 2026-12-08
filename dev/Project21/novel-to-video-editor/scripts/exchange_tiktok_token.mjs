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

async function main() {
  const secretPath = path.resolve(projectDir, argValue('secret', 'tiktok_client_secret.json'));
  const outPath = path.resolve(projectDir, argValue('out', 'tiktok-token.json'));
  const raw = JSON.parse(await fs.readFile(secretPath, 'utf8'));

  const callback = argValue('callback', raw.authCallback || '');
  if (!callback) {
    throw new Error('缺少 callback URL。請用 --callback="..." 或在 tiktok_client_secret.json 設定 authCallback');
  }

  const url = new URL(callback);
  const code = url.searchParams.get('code');
  if (!code) {
    throw new Error(`callback URL 沒有 code 參數：${callback}`);
  }

  const redirectUri = raw.redirectUrl || raw.redirect_uri;
  const clientKey = raw.clientKey || raw.client_key;
  const clientSecret = raw.clientSecret || raw.client_secret;
  if (!clientKey || !clientSecret || !redirectUri) {
    throw new Error('tiktok_client_secret.json 缺少 clientKey / clientSecret / redirectUrl');
  }

  const body = new URLSearchParams({
    client_key: clientKey,
    client_secret: clientSecret,
    code,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri,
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

  const result = {
    exchangedAt: new Date().toISOString(),
    ok: response.ok && !payload.error && !!payload.access_token,
    httpStatus: response.status,
    redirectUri,
    codePreview: `${code.slice(0, 12)}...${code.slice(-8)}`,
    token: payload,
  };

  await fs.writeFile(outPath, `${JSON.stringify(result, null, 2)}\n`, 'utf8');

  // 印出摘要（不印完整 secret；token 會寫入檔案）
  const summary = {
    ok: result.ok,
    httpStatus: result.httpStatus,
    savedTo: outPath,
    error: payload.error || null,
    error_description: payload.error_description || payload.message || null,
    open_id: payload.open_id || null,
    scope: payload.scope || null,
    expires_in: payload.expires_in ?? null,
    refresh_expires_in: payload.refresh_expires_in ?? null,
    token_type: payload.token_type || null,
  };
  console.log(JSON.stringify(summary, null, 2));

  if (!result.ok) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error.message || String(error));
  process.exitCode = 1;
});
