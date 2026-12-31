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
  if (idx >= 0 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith('--')) return process.argv[idx + 1];
  return fallback;
}

function hasFlag(name) {
  return process.argv.includes(`--${name}`);
}

/** 從 authUrl（https://www.facebook.com/v27.0/dialog/oauth）取出 Graph API 版本，預設 v27.0。 */
function graphVersionOf(authUrl) {
  const match = String(authUrl || '').match(/\/v(\d+\.\d+)\//);
  return match ? `v${match[1]}` : 'v27.0';
}

async function readJson(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

async function main() {
  const secretPath = path.resolve(projectDir, argValue('secret', 'meta_client_secret.json'));
  const outPath = path.resolve(projectDir, argValue('out', 'meta-token.json'));
  const raw = JSON.parse(await fs.readFile(secretPath, 'utf8'));

  const clientId = raw.client_id || raw.clientId;
  const clientSecret = raw.client_secret || raw.clientSecret;
  const redirectUri = argValue('redirect', raw.redirectUrl || raw.redirect_uri || raw.redirectUri);
  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error(`${path.basename(secretPath)} 缺少 client_id / client_secret / redirectUrl`);
  }

  // 接受完整 callback URL（含 ?code=...&state=...），也接受直接給 code。
  let code = argValue('code', null);
  let state = null;
  const callback = argValue('callback', null);
  if (!code && callback) {
    const url = new URL(callback);
    if (url.searchParams.get('error')) {
      const reason = url.searchParams.get('error_reason') || '';
      const desc = url.searchParams.get('error_description') || '';
      throw new Error(`callback 回傳錯誤：${url.searchParams.get('error')} ${reason} ${desc}`.trim());
    }
    code = url.searchParams.get('code');
    state = url.searchParams.get('state');
    if (!code) {
      throw new Error(`callback URL 沒有 code 參數：${callback}`);
    }
  }
  if (!code) {
    throw new Error('缺少 code。請用 --callback="<完整 callback URL>" 或 --code=<code>');
  }

  const version = graphVersionOf(raw.authUrl);
  const graphBase = `https://graph.facebook.com/${version}`;

  // 1) code -> 短期 access token（約 1 小時）
  const shortUrl = new URL(`${graphBase}/oauth/access_token`);
  shortUrl.searchParams.set('client_id', clientId);
  shortUrl.searchParams.set('client_secret', clientSecret);
  shortUrl.searchParams.set('redirect_uri', redirectUri);
  shortUrl.searchParams.set('code', code);

  const shortRes = await fetch(shortUrl);
  const shortPayload = await readJson(shortRes);
  const shortOk = shortRes.ok && !!shortPayload.access_token && !shortPayload.error;

  if (!shortOk) {
    const result = {
      exchangedAt: new Date().toISOString(),
      ok: false,
      httpStatus: shortRes.status,
      graphVersion: version,
      redirectUri,
      codePreview: `${code.slice(0, 10)}...${code.slice(-6)}`,
      state,
      error: shortPayload.error || null,
      error_message: shortPayload.error_message
        || shortPayload.error?.message
        || shortPayload.message
        || shortPayload.raw
        || null,
    };
    await fs.writeFile(outPath, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
    console.log(JSON.stringify({
      ok: false,
      httpStatus: result.httpStatus,
      savedTo: outPath,
      error: result.error,
      error_message: result.error_message,
    }, null, 2));
    process.exitCode = 1;
    return;
  }

  // 2) 短期 token -> 長期 token（約 60 天）；可用 --no-long-lived 跳過
  const wantLong = !hasFlag('no-long-lived');
  let finalPayload = shortPayload;
  let longLived = false;
  let longLivedError = null;
  if (wantLong) {
    try {
      const longUrl = new URL(`${graphBase}/oauth/access_token`);
      longUrl.searchParams.set('grant_type', 'fb_exchange_token');
      longUrl.searchParams.set('client_id', clientId);
      longUrl.searchParams.set('client_secret', clientSecret);
      longUrl.searchParams.set('fb_exchange_token', shortPayload.access_token);
      const longRes = await fetch(longUrl);
      const longPayload = await readJson(longRes);
      if (longRes.ok && longPayload.access_token && !longPayload.error) {
        finalPayload = longPayload;
        longLived = true;
      } else {
        longLivedError = longPayload.error_message || longPayload.error?.message || longPayload.error || `HTTP ${longRes.status}`;
      }
    } catch (error) {
      longLivedError = error.message || String(error);
    }
  }

  // 3) 用 token 呼叫 /me 確認身分（失敗不影響 token 保存）
  let user = null;
  let userError = null;
  try {
    const meUrl = new URL(`${graphBase}/me`);
    meUrl.searchParams.set('fields', 'id,name');
    meUrl.searchParams.set('access_token', finalPayload.access_token);
    const meRes = await fetch(meUrl);
    const mePayload = await readJson(meRes);
    if (meRes.ok && mePayload.id) {
      user = { id: mePayload.id, name: mePayload.name || null };
    } else {
      userError = mePayload.error?.message || `HTTP ${meRes.status}`;
    }
  } catch (error) {
    userError = error.message || String(error);
  }

  const obtainedAt = new Date();
  const expiresIn = Number(finalPayload.expires_in) > 0 ? Number(finalPayload.expires_in) : null;
  const expiresAt = expiresIn ? new Date(obtainedAt.getTime() + expiresIn * 1000).toISOString() : null;

  const result = {
    exchangedAt: obtainedAt.toISOString(),
    ok: true,
    httpStatus: shortRes.status,
    graphVersion: version,
    redirectUri,
    codePreview: `${code.slice(0, 10)}...${code.slice(-6)}`,
    state,
    longLived,
    longLivedError,
    tokenType: finalPayload.token_type || 'bearer',
    expiresIn,
    expiresAt,
    accessToken: finalPayload.access_token,
    token: finalPayload,
    user,
    userError,
  };

  await fs.writeFile(outPath, `${JSON.stringify(result, null, 2)}\n`, 'utf8');

  // 摘要不印完整 token（已寫入 outPath）。
  const summary = {
    ok: true,
    httpStatus: shortRes.status,
    savedTo: outPath,
    longLived,
    longLivedError,
    tokenType: result.tokenType,
    expiresIn: result.expiresIn,
    expiresAt: result.expiresAt,
    accessTokenPreview: `${String(result.accessToken).slice(0, 10)}...${String(result.accessToken).slice(-6)}`,
    user: result.user,
    userError: result.userError,
  };
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((error) => {
  console.error(error.message || String(error));
  process.exitCode = 1;
});
