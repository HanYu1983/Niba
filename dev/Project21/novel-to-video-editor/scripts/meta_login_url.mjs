import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(__dirname, '..');

// meta_client_secret.json 沒有 authUrl 時使用的預設 OAuth 對話框端點。
const DEFAULT_AUTH_URL = 'https://www.facebook.com/v27.0/dialog/oauth';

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

/** scope 可以是陣列（設定檔格式）或逗號／空白分隔字串（--scope 參數）。 */
function normalizeScopes(value) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return [...new Set(value.flatMap((item) => String(item).split(/[,\s]+/)).map((s) => s.trim()).filter(Boolean))];
  }
  return [...new Set(String(value).split(/[,\s]+/).map((s) => s.trim()).filter(Boolean))];
}

async function main() {
  const secretPath = path.resolve(projectDir, argValue('secret', 'meta_client_secret.json'));
  const raw = JSON.parse(await fs.readFile(secretPath, 'utf8'));

  const clientId = raw.client_id || raw.clientId;
  const authUrl = raw.authUrl || DEFAULT_AUTH_URL;
  const redirectUri = argValue('redirect', raw.redirectUrl || raw.redirect_uri || raw.redirectUri);
  if (!clientId) throw new Error(`${path.basename(secretPath)} 缺少 client_id`);
  if (!redirectUri) throw new Error(`${path.basename(secretPath)} 缺少 redirectUrl（或用 --redirect 指定）`);

  const url = new URL(authUrl);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');

  // Facebook Login for Business 用 config_id 取代 scope。
  const configId = argValue('config-id', null);
  let scopes = [];
  if (configId) {
    url.searchParams.set('config_id', configId);
  } else {
    // 優先序：--scope 參數 > 設定檔的 scope 欄位 > 最小預設。
    const scopeArg = argValue('scope', null);
    scopes = scopeArg ? normalizeScopes(scopeArg) : normalizeScopes(raw.scope ?? raw.scopes);
    if (!scopes.length) scopes = ['public_profile'];
    url.searchParams.set('scope', scopes.join(','));
  }

  // CSRF state：預設隨機產生並存檔，callback 時可與 ?state= 比對。
  let state = null;
  if (!hasFlag('no-state')) {
    state = argValue('state', null) || randomBytes(24).toString('hex');
    url.searchParams.set('state', state);
  }

  if (hasFlag('auth-type')) url.searchParams.set('auth_type', argValue('auth-type', 'rerequest'));
  if (hasFlag('return-scopes')) url.searchParams.set('return_scopes', 'true');
  if (hasFlag('display')) url.searchParams.set('display', argValue('display', 'page'));

  const loginUrl = url.toString();
  console.log(loginUrl);

  if (!hasFlag('no-save-state') && state) {
    const statePath = path.resolve(projectDir, argValue('state-file', 'meta-login-state.json'));
    const record = {
      createdAt: new Date().toISOString(),
      state,
      redirectUri,
      configId: configId || null,
      scopes,
      loginUrl,
    };
    await fs.writeFile(statePath, `${JSON.stringify(record, null, 2)}\n`, 'utf8');
    console.error(`state 已存到 ${statePath}（callback 回來時比對 ?state=）`);
  }

  if (/abcd\.com/i.test(redirectUri)) {
    console.error('注意：redirect_uri 看起來是佔位值，需與 Meta App 後台「有效 OAuth 重新導向 URI」一致才能通過。');
  }

  if (hasFlag('open')) {
    try {
      const { spawn } = await import('node:child_process');
      const cmd = process.platform === 'win32' ? 'cmd' : process.platform === 'darwin' ? 'open' : 'xdg-open';
      const args = process.platform === 'win32' ? ['/c', 'start', '', loginUrl] : [loginUrl];
      spawn(cmd, args, { detached: true, stdio: 'ignore' }).unref();
    } catch (error) {
      console.error(`無法自動開啟瀏覽器：${error.message}`);
    }
  }
}

main().catch((error) => {
  console.error(error.message || String(error));
  process.exitCode = 1;
});
