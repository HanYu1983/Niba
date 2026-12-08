import fs from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { writeFileAtomic } from './lib/fsUtils.mjs';

const STATE_TTL_MS = 10 * 60 * 1000;
const EXPIRY_SKEW_MS = 60 * 1000;
const pendingStates = new Map();
const refreshInflight = new Map();

// Google 在 token.scope 回傳完整 URL；設定檔可用 OpenID 簡寫，比對時先正規化。
const SCOPE_ALIASES = {
  email: 'https://www.googleapis.com/auth/userinfo.email',
  profile: 'https://www.googleapis.com/auth/userinfo.profile',
};
function normalizeScope(scope) {
  return SCOPE_ALIASES[scope] || scope;
}

function pruneStates() {
  const now = Date.now();
  for (const [state, expiresAt] of pendingStates) {
    if (expiresAt <= now) pendingStates.delete(state);
  }
}

/** 建立一次性 CSRF state（10 分鐘有效），callback 時消費。 */
export function createOAuthState() {
  pruneStates();
  const state = randomBytes(24).toString('hex');
  pendingStates.set(state, Date.now() + STATE_TTL_MS);
  return state;
}

export function consumeOAuthState(state) {
  if (typeof state !== 'string' || !state) return false;
  pruneStates();
  const expiresAt = pendingStates.get(state);
  if (!expiresAt) return false;
  pendingStates.delete(state);
  return expiresAt > Date.now();
}

/** 讀取 client_secret_*.json（web 或 installed 格式皆可）。 */
export async function readClientSecret(config) {
  let raw;
  try {
    raw = JSON.parse(await fs.readFile(config.auth.clientSecretPath, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(`找不到 Google OAuth 設定檔：${config.auth.clientSecretPath}`);
    }
    throw new Error(`無法解析 Google OAuth 設定檔：${error.message}`);
  }
  const oauth = raw.web || raw.installed;
  if (!oauth?.client_id || !oauth?.client_secret) {
    throw new Error('Google OAuth 設定檔缺少 client_id / client_secret');
  }
  return {
    clientId: oauth.client_id,
    clientSecret: oauth.client_secret,
    authUri: oauth.auth_uri || 'https://accounts.google.com/o/oauth2/auth',
    tokenUri: oauth.token_uri || 'https://oauth2.googleapis.com/token',
  };
}

/** 產生 Google 授權頁網址；offline + consent 用來取得 refresh token。 */
export async function buildAuthorizationUrl(config, state) {
  const { clientId, authUri } = await readClientSecret(config);
  const url = new URL(authUri);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', config.auth.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', config.auth.scopes.join(' '));
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');
  url.searchParams.set('include_granted_scopes', 'true');
  if (state) url.searchParams.set('state', state);
  return url.toString();
}

async function readTokenFile(config) {
  try {
    return JSON.parse(await fs.readFile(config.auth.tokenPath, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    return null;
  }
}

async function writeTokenFile(config, token) {
  await writeFileAtomic(config.auth.tokenPath, `${JSON.stringify(token, null, 2)}\n`);
  return token;
}

function isExpiredToken(token) {
  const expiresAtMs = Date.parse(token?.expiresAt);
  return !Number.isFinite(expiresAtMs) || Date.now() >= expiresAtMs - EXPIRY_SKEW_MS;
}

/** 用 refresh token 換新的 access token；成功後保留原 refresh token。 */
async function refreshAccessToken(config, token) {
  const key = config.auth.tokenPath;
  if (refreshInflight.has(key)) return refreshInflight.get(key);
  const promise = (async () => {
    const { clientId, clientSecret, tokenUri } = await readClientSecret(config);
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: token.refresh_token,
      grant_type: 'refresh_token',
    });
    const response = await fetch(tokenUri, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.access_token) {
      const detail = payload.error_description || payload.error || response.statusText;
      const err = new Error(`Google token 刷新失敗：${detail}`);
      err.code = payload.error || null;
      throw err;
    }
    const now = Date.now();
    const expiresIn = Number(payload.expires_in) > 0 ? Number(payload.expires_in) : 3600;
    const next = {
      ...token,
      access_token: payload.access_token,
      refresh_token: payload.refresh_token || token.refresh_token || null,
      token_type: payload.token_type || token.token_type || 'Bearer',
      scope: payload.scope || token.scope || config.auth.scopes.join(' '),
      refreshedAt: new Date(now).toISOString(),
      expiresIn,
      expiresAt: new Date(now + expiresIn * 1000).toISOString(),
    };
    return writeTokenFile(config, next);
  })();
  refreshInflight.set(key, promise);
  try {
    return await promise;
  } finally {
    refreshInflight.delete(key);
  }
}

async function ensureFreshToken(config) {
  const token = await readTokenFile(config);
  if (!token?.access_token) return { token: null, refreshed: false, refreshError: null };
  if (!isExpiredToken(token)) return { token, refreshed: false, refreshError: null };
  if (!token.refresh_token) return { token, refreshed: false, refreshError: null };
  try {
    const next = await refreshAccessToken(config, token);
    return { token: next, refreshed: true, refreshError: null };
  } catch (error) {
    return { token, refreshed: false, refreshError: error.message || String(error) };
  }
}

/** 用授權碼換取 access token，並原子寫入本機。 */
export async function exchangeCodeForToken(config, code) {
  const { clientId, clientSecret, tokenUri } = await readClientSecret(config);
  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: config.auth.redirectUri,
    grant_type: 'authorization_code',
  });
  const response = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) {
    const detail = payload.error_description || payload.error || response.statusText;
    throw new Error(`Google OAuth 換取 token 失敗：${detail}`);
  }

  // Google 重新授權時不一定每次都回 refresh_token；若已有就保留，避免之後無法自動續期。
  const existing = await readTokenFile(config);
  const now = Date.now();
  const expiresIn = Number(payload.expires_in) > 0 ? Number(payload.expires_in) : 3600;
  const token = {
    access_token: payload.access_token,
    refresh_token: payload.refresh_token || existing?.refresh_token || null,
    token_type: payload.token_type || 'Bearer',
    scope: payload.scope || config.auth.scopes.join(' '),
    obtainedAt: new Date(now).toISOString(),
    expiresIn,
    expiresAt: new Date(now + expiresIn * 1000).toISOString(),
  };
  return writeTokenFile(config, token);
}

export async function clearTokens(config) {
  await fs.rm(config.auth.tokenPath, { force: true });
}

/** 供 UI 顯示的登入狀態；access token 過期時若有 refresh token 會先自動刷新。 */
export async function getAuthStatus(config) {
  const { token, refreshError } = await ensureFreshToken(config);
  if (!token?.access_token) {
    return {
      authenticated: false,
      expired: false,
      scopeOk: false,
      missingScopes: [],
      expiresAt: null,
      scope: null,
      redirectUri: config.auth.redirectUri,
      message: '尚未登入 Google',
    };
  }
  const expired = isExpiredToken(token);
  const granted = new Set(String(token.scope || '').split(/\s+/).filter(Boolean).map(normalizeScope));
  const missingScopes = (config.auth.scopes || []).filter((scope) => !granted.has(normalizeScope(scope)));
  const scopeOk = missingScopes.length === 0;
  const expiresAtMs = Date.parse(token.expiresAt);
  return {
    authenticated: !expired,
    expired,
    scopeOk,
    missingScopes,
    expiresAt: Number.isFinite(expiresAtMs) ? token.expiresAt : null,
    scope: token.scope || null,
    redirectUri: config.auth.redirectUri,
    message: expired
      ? (refreshError
        ? `Google 登入已過期且自動刷新失敗，請重新登入：${refreshError}`
        : 'Google 登入已過期，請重新登入')
      : scopeOk
        ? 'Google 已登入'
        : 'Google 已登入，但缺少 YouTube 字幕權限，請重新登入',
  };
}

/** 上傳前檢查；access token 過期時優先用 refresh token 自動換新。 */
export async function requireValidToken(config) {
  const { token, refreshError } = await ensureFreshToken(config);
  if (!token?.access_token) {
    throw new Error('尚未登入 Google');
  }
  if (isExpiredToken(token)) {
    throw new Error(refreshError
      ? `Google 登入已過期且自動刷新失敗，請重新登入：${refreshError}`
      : 'Google 登入已過期，請重新登入');
  }
  const granted = new Set(String(token.scope || '').split(/\s+/).filter(Boolean).map(normalizeScope));
  const missingScopes = (config.auth.scopes || []).filter((scope) => !granted.has(normalizeScope(scope)));
  if (missingScopes.length) {
    throw new Error(`Google 帳號缺少所需權限（${missingScopes.join('、')}），請重新登入`);
  }
  return token;
}
