import fs from 'node:fs/promises';
import path from 'node:path';
import { writeFileAtomic } from './lib/fsUtils.mjs';

const TOKEN_URL = 'https://open.tiktokapis.com/v2/oauth/token/';
const VIDEO_INIT_URL = 'https://open.tiktokapis.com/v2/post/publish/video/init/';
// 未審核（unaudited）的 App 不能用 Direct Post，但可以上傳到使用者收件匣（草稿）。
const INBOX_INIT_URL = 'https://open.tiktokapis.com/v2/post/publish/inbox/video/init/';
const CREATOR_INFO_URL = 'https://open.tiktokapis.com/v2/post/publish/creator_info/query/';
const PUBLISH_STATUS_URL = 'https://open.tiktokapis.com/v2/post/publish/status/fetch/';
const EXPIRY_SKEW_MS = 60 * 1000;

/**
 * TikTok 錯誤碼 → 中文說明與解法。
 * 未審核 App 的 Direct Post 限制是實務上最常見的失敗原因。
 */
const ERROR_HINTS = {
  unaudited_client_can_only_post_to_private_accounts:
    'TikTok 應用程式還沒通過內容審核（unaudited）。未審核的 App 只能把 Direct Post 發到「私人帳號」，就算選 SELF_ONLY 也一樣。請改用下面任一方式：① 到 TikTok App 把帳號隱私改成「私人」後重試；② 把發布模式改成「存成草稿」，影片會送到 TikTok 收件匣，再由你在 App 內完成發布；③ 到 developers.tiktok.com 申請 Direct Post 審核。',
  reached_active_user_cap:
    '未審核的 App 24 小時內最多只能讓 5 個使用者發布，額度已用完。請等 24 小時或申請審核。',
  spam_risk_too_many_posts:
    '這個帳號 24 小時內透過 API 發文的次數已達上限。請改用 TikTok App 發布，或等 24 小時後再試。',
  spam_risk_too_many_pending_share:
    '這個帳號 24 小時內已有 5 個未處理的 API 草稿。請先到 TikTok App 完成或刪除草稿再上傳。',
  spam_risk_user_banned_from_posting: 'TikTok 已限制這個帳號發文，請聯絡 TikTok 客服。',
  privacy_level_option_mismatch: '這個隱私選項不被帳號允許，請改用「私人（僅自己）」。',
  scope_not_authorized: 'TikTok token 缺少所需權限，請重新授權（Direct Post 需要 video.publish、草稿需要 video.upload）。',
  access_token_invalid: 'TikTok access token 無效或已過期，請重新授權。',
  token_not_authorized_for_specified_publish_id: '這個 token 無權查詢該 publish_id，請重新上傳。',
  rate_limit_exceeded: '已超過 TikTok API 呼叫頻率上限，請稍候再試。',
  invalid_param: 'TikTok 認為請求參數不合法，請確認影片格式與大小。',
  file_format_check_failed: 'TikTok 不支援這個影片格式，請輸出 H.264 / MP4。',
  duration_check_failed: '影片長度不符合 TikTok 限制。',
  frame_rate_check_failed: '影片幀率不符合 TikTok 限制。',
  picture_size_check_failed: '影片解析度不符合 TikTok 限制。',
  internal_error: 'TikTok 伺服器暫時異常，請稍後重試。',
};

/** 發布狀態 FAILED 的 fail_reason → 中文說明。 */
const FAIL_REASON_HINTS = {
  file_format_check_failed: 'TikTok 不支援這個影片格式，請輸出 H.264 / MP4。',
  duration_check_failed: '影片長度不符合 TikTok 限制。',
  frame_rate_check_failed: '影片幀率不符合 TikTok 限制。',
  picture_size_check_failed: '影片解析度不符合 TikTok 限制。',
  internal: 'TikTok 伺服器暫時異常，可以重試。',
  video_pull_failed: 'TikTok 下載影片失敗，可以重試。',
  photo_pull_failed: 'TikTok 下載圖片失敗，可以重試。',
  publish_cancelled: '發布已取消。',
  auth_removed: '使用者已取消授權，請重新登入 TikTok。',
  spam_risk_too_many_posts: '這個帳號 24 小時內 API 發文次數已達上限，請改用 TikTok App 發布或隔天再試。',
  spam_risk_user_banned_from_posting: 'TikTok 已限制這個帳號發文。',
  spam_risk_text: 'TikTok 判定標題／說明含垃圾訊息或風險內容，請改寫文案後重試。',
  spam_risk: 'TikTok 判定這次發布有風險，請調整內容後重試。',
};

/** 已知錯誤碼的中文解法；未知碼回傳空字串。 */
export function describeTikTokError(code) {
  return ERROR_HINTS[code] || '';
}

/** FAILED 狀態的中文說明。 */
export function describeTikTokFailReason(reason) {
  return FAIL_REASON_HINTS[reason] || '';
}

/** Direct Post 需要 video.publish；草稿（收件匣）需要 video.upload。 */
export function tiktokRequiredScope(mode = 'direct') {
  return mode === 'draft' ? 'video.upload' : 'video.publish';
}

export function tokenHasTikTokScope(token, scope) {
  return String(token?.scope || '').split(/[,\s]+/).filter(Boolean).includes(scope);
}

/** 上傳前先檢查 token 是否有該模式需要的 scope，避免白忙一場燒字幕。 */
export function assertTikTokScope(token, mode = 'direct') {
  const scope = tiktokRequiredScope(mode);
  const granted = String(token?.scope || '').split(/[,\s]+/).filter(Boolean);
  // 有些 token 不回報 scope，交給 API 判斷，不要誤擋。
  if (!granted.length || granted.includes(scope)) return;
  throw new Error(`TikTok token 缺少 ${scope} 權限（目前：${token.scope}），請重新授權`);
}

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

/** TikTok 回應可能是 JSON，也可能是 HTML（例如 CDN/WAF 擋掉）；兩種都要能顯示。 */
async function readTikTokResponse(response) {
  const text = await response.text().catch(() => '');
  let payload = null;
  if (text && /^\s*[{[]/.test(text)) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }
  return { text, payload };
}

function htmlToText(text) {
  return String(text || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 把 error.code / error.message / log_id 組成可讀的中文錯誤。 */
function tiktokFailure(prefix, response, { text, payload }) {
  const error = payload?.error || {};
  const code = error.code && error.code !== 'ok' ? String(error.code) : '';
  const message = error.message ? String(error.message) : '';
  const logId = error.log_id || error.logId || '';
  const hint = code ? describeTikTokError(code) : '';
  const head = `${prefix}（HTTP ${response.status}${code ? `，${code}` : ''}）`;
  const lines = [head];
  if (message) lines.push(`TikTok 回應：${message}`);
  if (!payload) {
    const snippet = htmlToText(text).slice(0, 300);
    lines.push(`TikTok 沒有回傳 JSON${snippet ? `，內容開頭：${snippet}` : '（回應為空）'}`);
  }
  if (hint) lines.push(`建議：${hint}`);
  if (logId) lines.push(`log_id：${logId}`);
  return new Error(lines.join('\n'));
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
  const publishScopeOk = tokenHasTikTokScope(token, 'video.publish');
  const uploadScopeOk = tokenHasTikTokScope(token, 'video.upload');
  const missingScopes = [publishScopeOk ? null : 'video.publish'].filter(Boolean);
  const missingDraftScopes = [uploadScopeOk ? null : 'video.upload'].filter(Boolean);
  const scopeOk = publishScopeOk;
  return {
    authenticated: !expired,
    expired,
    refreshed,
    hasRefreshToken: Boolean(token.refresh_token),
    scopeOk,
    uploadScopeOk,
    missingScopes,
    missingDraftScopes,
    expiresAt: expiryMs !== null ? new Date(expiryMs).toISOString() : null,
    scope: token.scope || null,
    openId: token.open_id || null,
    message: expired
      ? (refreshError
        ? `TikTok token 已過期且自動刷新失敗，請重新授權：${refreshError}`
        : 'TikTok token 已過期，請重新授權')
      : scopeOk && uploadScopeOk
        ? 'TikTok 已登入'
        : `TikTok 已登入，但缺少 ${[...missingScopes, ...missingDraftScopes].join('、')} 權限，請重新授權`,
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
 * 發布影片到 TikTok。
 *
 * mode='direct'：Content Posting API Direct Post（/video/init/），發布後由平台直接上架；
 *               需要 video.publish，且未審核的 App 只允許發到私人帳號。
 * mode='draft' ：Upload API（/inbox/video/init/），只把影片送進使用者的收件匣草稿，
 *               需要 video.upload；未審核的 App 也能使用，由使用者在 App 內完成發布。
 *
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
  mode = 'direct',
}) {
  const uploadMode = mode === 'draft' ? 'draft' : 'direct';
  assertTikTokScope(token, uploadMode);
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

  const sourceInfo = {
    source: 'FILE_UPLOAD',
    video_size: size,
    chunk_size: chunkSize,
    total_chunk_count: totalChunks,
  };
  // 草稿模式沒有 post_info：標題、隱私、留言等都由使用者在 App 內設定。
  const initBody = uploadMode === 'draft'
    ? { source_info: sourceInfo }
    : {
      post_info: {
        title: String(title || '').slice(0, 2200),
        privacy_level: safePrivacy,
        disable_comment: Boolean(disableComment),
        disable_duet: Boolean(disableDuet),
        disable_stitch: Boolean(disableStitch),
      },
      source_info: sourceInfo,
    };

  const initResponse = await fetch(uploadMode === 'draft' ? INBOX_INIT_URL : VIDEO_INIT_URL, {
    method: 'POST',
    headers: {
      ...authHeaders(token),
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify(initBody),
  });
  const initResult = await readTikTokResponse(initResponse);
  const initData = initResult.payload?.data || {};
  if (!initResponse.ok || !initData.publish_id || !initData.upload_url) {
    throw tiktokFailure(
      uploadMode === 'draft' ? 'TikTok 草稿初始化失敗' : 'TikTok 發布初始化失敗',
      initResponse,
      initResult,
    );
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
      const detail = htmlToText(await uploadResponse.text().catch(() => '')).slice(0, 300);
      throw new Error(`TikTok 影片上傳失敗（chunk ${index + 1}/${totalChunks}，HTTP ${uploadResponse.status}）${detail ? `：${detail}` : ''}`);
    }
  }

  return {
    publishId: initData.publish_id,
    mode: uploadMode,
    privacyLevel: uploadMode === 'draft' ? null : safePrivacy,
    size,
    chunkCount: totalChunks,
  };
}

/**
 * 查詢創作者資訊（TikTok 規定 Direct Post 頁面要顯示帳號與可用的隱私選項）。
 * 回傳 privacy_level_options、max_video_post_duration_sec、nickname 等。
 */
export async function fetchTikTokCreatorInfo(token) {
  const response = await fetch(CREATOR_INFO_URL, {
    method: 'POST',
    headers: {
      ...authHeaders(token),
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: '{}',
  });
  const result = await readTikTokResponse(response);
  if (!response.ok || (result.payload?.error?.code && result.payload.error.code !== 'ok')) {
    throw tiktokFailure('查詢 TikTok 創作者資訊失敗', response, result);
  }
  const data = result.payload?.data || {};
  const options = Array.isArray(data.privacy_level_options)
    ? data.privacy_level_options.filter((item) => PRIVACY_LEVELS.has(item))
    : [];
  return {
    username: data.creator_username || '',
    nickname: data.creator_nickname || '',
    avatarUrl: data.creator_avatar_url || '',
    privacyLevelOptions: options,
    maxVideoPostDurationSec: data.max_video_post_duration_sec ?? null,
    commentDisabled: Boolean(data.comment_disabled),
    duetDisabled: Boolean(data.duet_disabled),
    stitchDisabled: Boolean(data.stitch_disabled),
  };
}

/**
 * 查詢發布狀態：
 * PROCESSING_UPLOAD / PROCESSING_DOWNLOAD / SEND_TO_USER_INBOX / PUBLISH_COMPLETE / FAILED。
 * 草稿模式會在 SEND_TO_USER_INBOX 停住，直到使用者在 App 內完成發布。
 */
export async function fetchTikTokPublishStatus(token, publishId) {
  const response = await fetch(PUBLISH_STATUS_URL, {
    method: 'POST',
    headers: {
      ...authHeaders(token),
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify({ publish_id: publishId }),
  });
  const result = await readTikTokResponse(response);
  if (!response.ok || (result.payload?.error?.code && result.payload.error.code !== 'ok')) {
    throw tiktokFailure('查詢 TikTok 發布狀態失敗', response, result);
  }
  const data = result.payload?.data || {};
  const failReason = data.fail_reason || null;
  return {
    status: data.status || 'UNKNOWN',
    failReason,
    failReasonText: failReason ? describeTikTokFailReason(failReason) : '',
    postIds: data.publicaly_available_post_id || data.publicly_available_post_id || [],
    uploadedBytes: data.uploaded_bytes ?? null,
  };
}
