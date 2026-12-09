import fs from 'node:fs/promises';
import path from 'node:path';
import { writeFileAtomic } from './lib/fsUtils.mjs';

const TOKEN_URL = 'https://open.tiktokapis.com/v2/oauth/token/';
const VIDEO_INIT_URL = 'https://open.tiktokapis.com/v2/post/publish/video/init/';
const PUBLISH_STATUS_URL = 'https://open.tiktokapis.com/v2/post/publish/status/fetch/';
const EXPIRY_SKEW_MS = 60 * 1000;

const PRIVACY_LEVELS = new Set([
  'PUBLIC_TO_EVERYONE',
  'MUTUAL_FOLLOW_FRIENDS',
  'FOLLOWER_OF_CREATOR',
  'SELF_ONLY',
]);

/** TikTok 只接受固定四種 privacy_level；未知值一律退回 SELF_ONLY（最安全）。 */
export function normalizeTikTokPrivacy(value) {
  return PRIVACY_LEVELS.has(value) ? value : 'SELF_ONLY';
}

/** token 檔可能是 { token: {...} }，也可能是直接存放 token 欄位。 */
function pickToken(file) {
  if (file && typeof file === 'object' && file.token && typeof file.token === 'object') return file.token;
  return file;
}

function authHeaders(token) {
  return { Authorization: `Bearer ${token.access_token}` };
}

function apiError(payload, fallback = '') {
  const error = payload?.error;
  if (error && error.code && error.code !== 'ok') {
    return error.message || error.code;
  }
  return fallback;
}

/** 讀取 tiktok_client_secret.json（clientKey / clientSecret / redirectUrl / scope）。 */
export async function readTikTokClientSecret(config) {
  let raw;
  try {
    raw = JSON.parse(await fs.readFile(config.tiktok.clientSecretPath, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(`找不到 TikTok OAuth 設定檔：${config.tiktok.clientSecretPath}`);
    }
    throw new Error(`無法解析 TikTok OAuth 設定檔：${error.message}`);
  }
  const clientKey = raw.clientKey || raw.client_key;
  const clientSecret = raw.clientSecret || raw.client_secret;
  if (!clientKey || !clientSecret) {
    throw new Error('TikTok OAuth 設定檔缺少 clientKey / clientSecret');
  }
  return {
    clientKey,
    clientSecret,
    authUrl: raw.authUrl || 'https://www.tiktok.com/v2/auth/authorize/',
    redirectUrl: raw.redirectUrl || raw.redirect_uri || null,
    scopes: Array.isArray(raw.scope) ? raw.scope.map(String) : [],
  };
}

async function readTokenFile(config) {
  try {
    return JSON.parse(await fs.readFile(config.tiktok.tokenPath, 'utf8'));
  } catch {
    return null;
  }
}

async function writeTokenFile(config, file) {
  await writeFileAtomic(config.tiktok.tokenPath, `${JSON.stringify(file, null, 2)}\n`);
  return file;
}

function tokenExpiryMs(file) {
  const token = pickToken(file);
  const base = Date.parse(file?.refreshedAt || file?.exchangedAt || token?.obtainedAt || '');
  const expiresIn = Number(token?.expires_in);
  if (Number.isFinite(base) && Number.isFinite(expiresIn) && expiresIn > 0) {
    return base + expiresIn * 1000;
  }
  return null;
}

function isExpired(file) {
  const expiry = tokenExpiryMs(file);
  return expiry !== null && Date.now() >= expiry - EXPIRY_SKEW_MS;
}

/** 用 refresh_token 換新的 access token，並寫回 token 檔。 */
export async function refreshTikTokToken(config) {
  const file = await readTokenFile(config);
  const token = pickToken(file);
  if (!token?.refresh_token) throw new Error('找不到 TikTok refresh_token，請重新授權');

  const { clientKey, clientSecret } = await readTikTokClientSecret(config);
  const body = new URLSearchParams({
    client_key: clientKey,
    client_secret: clientSecret,
    grant_type: 'refresh_token',
    refresh_token: token.refresh_token,
  });
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cache-Control': 'no-cache',
    },
    body,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) {
    const detail = payload.error_description || payload.error || response.statusText;
    throw new Error(`TikTok token 刷新失敗：${detail}`);
  }

  const nextToken = {
    ...token,
    ...payload,
    // TikTok 不一定每次回傳新的 refresh_token；沒有就保留舊的。
    refresh_token: payload.refresh_token || token.refresh_token,
  };
  const nextFile = {
    ...(file && typeof file === 'object' ? file : {}),
    refreshedAt: new Date().toISOString(),
    ok: true,
    httpStatus: response.status,
    token: nextToken,
  };
  return writeTokenFile(config, nextFile);
}

async function ensureFreshToken(config) {
  const file = await readTokenFile(config);
  const token = pickToken(file);
  if (!token?.access_token) return { file, token: null, refreshed: false, refreshError: null };
  if (!isExpired(file)) return { file, token, refreshed: false, refreshError: null };
  if (!token.refresh_token) return { file, token, refreshed: false, refreshError: null };
  try {
    const nextFile = await refreshTikTokToken(config);
    return { file: nextFile, token: pickToken(nextFile), refreshed: true, refreshError: null };
  } catch (error) {
    return { file, token, refreshed: false, refreshError: error.message || String(error) };
  }
}

/** 供 UI 顯示的 TikTok 登入狀態；access token 過期時會先嘗試 refresh。 */
export async function getTikTokAuthStatus(config) {
  const { file, token, refreshed, refreshError } = await ensureFreshToken(config);
  if (!token?.access_token) {
    return {
      authenticated: false,
      expired: false,
      refreshed: false,
      hasRefreshToken: false,
      expiresAt: null,
      scope: null,
      openId: null,
      message: '尚未登入 TikTok（找不到 tiktok-token.json）',
    };
  }
  const expired = isExpired(file);
  const expiryMs = tokenExpiryMs(file);
  const granted = new Set(String(token.scope || '').split(/[,\s]+/).filter(Boolean));
  const missingScopes = ['video.publish'].filter((scope) => !granted.has(scope));
  const scopeOk = missingScopes.length === 0;
  return {
    authenticated: !expired,
    expired,
    refreshed,
    hasRefreshToken: Boolean(token.refresh_token),
    scopeOk,
    missingScopes,
    expiresAt: expiryMs !== null ? new Date(expiryMs).toISOString() : null,
    scope: token.scope || null,
    openId: token.open_id || null,
    message: expired
      ? (refreshError
        ? `TikTok token 已過期且自動刷新失敗，請重新授權：${refreshError}`
        : 'TikTok token 已過期，請重新授權')
      : scopeOk
        ? 'TikTok 已登入'
        : `TikTok 已登入，但缺少 ${missingScopes.join('、')} 權限，請重新授權`,
  };
}

/** 上傳前檢查；access token 過期時優先用 refresh token 自動換新。 */
export async function requireValidTikTokToken(config) {
  const { file, token, refreshError } = await ensureFreshToken(config);
  if (!token?.access_token) {
    throw new Error('尚未登入 TikTok（找不到 token），請先完成 TikTok 授權');
  }
  if (isExpired(file)) {
    throw new Error(refreshError
      ? `TikTok token 已過期且自動刷新失敗，請重新授權：${refreshError}`
      : 'TikTok token 已過期，請重新授權');
  }
  return token;
}

/**
 * 直接發布影片到 TikTok（Content Posting API，FILE_UPLOAD 單一 chunk）。
 * 回傳 publishId；實際處理狀態需再輪詢 fetchTikTokPublishStatus()。
 */
export async function publishVideoToTikTok({
  token,
  filePath,
  title = '',
  privacyLevel = 'SELF_ONLY',
  disableComment = false,
  disableDuet = false,
  disableStitch = false,
}) {
  const stat = await fs.stat(filePath);
  if (!stat.isFile() || stat.size === 0) throw new Error('影片檔不存在或為空');
  const size = stat.size;
  const safePrivacy = normalizeTikTokPrivacy(privacyLevel);
  const mimeType = path.extname(filePath).toLowerCase() === '.mov' ? 'video/quicktime' : 'video/mp4';

  // TikTok 單一 chunk 上限 64MB；小於 5MB 的影片直接一個 chunk。
  const MAX_CHUNK = 64 * 1024 * 1024;
  const PREFERRED_CHUNK = 10 * 1024 * 1024;
  const chunkSize = size <= MAX_CHUNK ? size : PREFERRED_CHUNK;
  const totalChunks = Math.max(1, Math.ceil(size / chunkSize));

  const initBody = {
    post_info: {
      title: String(title || '').slice(0, 2200),
      privacy_level: safePrivacy,
      disable_comment: Boolean(disableComment),
      disable_duet: Boolean(disableDuet),
      disable_stitch: Boolean(disableStitch),
    },
    source_info: {
      source: 'FILE_UPLOAD',
      video_size: size,
      chunk_size: chunkSize,
      total_chunk_count: totalChunks,
    },
  };

  const initResponse = await fetch(VIDEO_INIT_URL, {
    method: 'POST',
    headers: {
      ...authHeaders(token),
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify(initBody),
  });
  const initPayload = await initResponse.json().catch(() => ({}));
  const initData = initPayload?.data || {};
  if (!initResponse.ok || !initData.publish_id || !initData.upload_url) {
    const detail = apiError(initPayload, initResponse.statusText);
    throw new Error(`TikTok 發布初始化失敗：${detail}`);
  }

  const bytes = await fs.readFile(filePath);
  for (let index = 0; index < totalChunks; index += 1) {
    const start = index * chunkSize;
    const end = Math.min(size, start + chunkSize) - 1;
    const chunk = bytes.subarray(start, end + 1);
    const uploadResponse = await fetch(initData.upload_url, {
      method: 'PUT',
      headers: {
        'Content-Type': mimeType,
        'Content-Length': String(chunk.length),
        'Content-Range': `bytes ${start}-${end}/${size}`,
      },
      body: chunk,
    });
    if (!uploadResponse.ok) {
      const detail = await uploadResponse.text().catch(() => '');
      throw new Error(`TikTok 影片上傳失敗（chunk ${index + 1}/${totalChunks}，HTTP ${uploadResponse.status}）：${(detail || uploadResponse.statusText).slice(0, 300)}`);
    }
  }

  return {
    publishId: initData.publish_id,
    privacyLevel: safePrivacy,
    size,
    chunkCount: totalChunks,
  };
}

/** 查詢發布狀態：PROCESSING_UPLOAD / PROCESSING_DOWNLOAD / PUBLISH_COMPLETE / FAILED。 */
export async function fetchTikTokPublishStatus(token, publishId) {
  const response = await fetch(PUBLISH_STATUS_URL, {
    method: 'POST',
    headers: {
      ...authHeaders(token),
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify({ publish_id: publishId }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`查詢 TikTok 發布狀態失敗：${apiError(payload, response.statusText)}`);
  }
  const data = payload?.data || {};
  return {
    status: data.status || 'UNKNOWN',
    failReason: data.fail_reason || null,
    postIds: data.publicaly_available_post_id || data.publicly_available_post_id || [],
    uploadedBytes: data.uploaded_bytes ?? null,
  };
}
