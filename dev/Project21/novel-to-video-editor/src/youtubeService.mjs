import fs from 'node:fs/promises';
import path from 'node:path';

const VIDEO_UPLOAD_URL = 'https://www.googleapis.com/upload/youtube/v3/videos';
const CAPTION_UPLOAD_URL = 'https://www.googleapis.com/upload/youtube/v3/captions';
const CAPTION_API_URL = 'https://www.googleapis.com/youtube/v3/captions';
const PLAYLISTS_API_URL = 'https://www.googleapis.com/youtube/v3/playlists';
const PLAYLIST_ITEMS_API_URL = 'https://www.googleapis.com/youtube/v3/playlistItems';

function authHeaders(token) {
  return {
    Authorization: `${token.token_type || 'Bearer'} ${token.access_token}`,
  };
}

/** SRT 時間戳轉毫秒。 */
function srtTimeToMs(value) {
  const match = String(value).replace(',', '.').match(/(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  return Math.round((Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])) * 1000);
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** 將 SRT 轉成 YouTube captions.insert 接受的 TimedText XML。 */
export function srtToTimedTextXml(srt) {
  const blocks = String(srt).replace(/\r/g, '').trim().split(/\n{2,}/);
  const parts = ['<?xml version="1.0" encoding="UTF-8"?><timedtext format="3"><head></head><body>'];
  for (const block of blocks) {
    const lines = block.split('\n');
    const timeIndex = lines.findIndex((line) => line.includes('-->'));
    if (timeIndex < 0) continue;
    const [start, end] = lines[timeIndex].split('-->').map((item) => item.trim());
    const text = lines.slice(timeIndex + 1).join('\n').trim();
    if (!text) continue;
    const startMs = srtTimeToMs(start);
    const durationMs = Math.max(0, srtTimeToMs(end) - startMs);
    parts.push(`<p t="${startMs}" d="${durationMs}">${escapeXml(text).replace(/\n/g, '<br/>')}</p>`);
  }
  parts.push('</body></timedtext>');
  return parts.join('');
}

/**
 * 上傳影片（含標題／簡介）與選配字幕。
 * privacyStatus: private | unlisted | public（預設 private）。
 */
export async function uploadToYouTube({
  token,
  filePath,
  subtitlePath = null,
  title,
  description = '',
  privacyStatus = 'private',
}) {
  const videoBytes = await fs.readFile(filePath);
  const videoName = path.basename(filePath);
  const allowedPrivacy = new Set(['private', 'unlisted', 'public']);
  const safePrivacy = allowedPrivacy.has(privacyStatus) ? privacyStatus : 'private';
  const metadata = {
    snippet: {
      title: String(title || videoName).trim() || videoName,
      description: String(description || ''),
      categoryId: '22',
    },
    status: {
      privacyStatus: safePrivacy,
      selfDeclaredMadeForKids: false,
    },
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }), 'metadata.json');
  form.append('media', new Blob([new Uint8Array(videoBytes)], { type: 'video/mp4' }), videoName);

  const videoResponse = await fetch(`${VIDEO_UPLOAD_URL}?uploadType=multipart&part=snippet,status`, {
    method: 'POST',
    headers: authHeaders(token),
    body: form,
  });
  const videoPayload = await videoResponse.json().catch(() => ({}));
  if (!videoResponse.ok || !videoPayload.id) {
    const detail = videoPayload.error?.message || videoResponse.statusText;
    throw new Error(`YouTube 影片上傳失敗：${detail}`);
  }

  const videoId = videoPayload.id;
  let captionId = null;
  if (subtitlePath) {
    const srt = await fs.readFile(subtitlePath, 'utf8');
    // captions.insert 只允許 snippet.videoId / language / name / isDraft；
    // 傳 snippet.type 會被 API 以 400 invalidMetadata 拒絕。
    const captionMeta = {
      snippet: {
        language: 'zh-Hant',
        name: path.basename(subtitlePath),
        videoId,
      },
    };
    const captionForm = new FormData();
    captionForm.append('metadata', new Blob([JSON.stringify(captionMeta)], { type: 'application/json' }), 'metadata.json');
    captionForm.append('media', new Blob([srtToTimedTextXml(srt)], { type: 'text/xml' }), 'captions.xml');
    const captionResponse = await fetch(`${CAPTION_UPLOAD_URL}?uploadType=multipart&part=snippet`, {
      method: 'POST',
      headers: authHeaders(token),
      body: captionForm,
    });
    const captionPayload = await captionResponse.json().catch(() => ({}));
    if (!captionResponse.ok || !captionPayload.id) {
      const detail = captionPayload.error?.message || captionResponse.statusText;
      throw new Error(`字幕上傳失敗（影片已上傳，videoId=${videoId}）：${detail}`);
    }
    captionId = captionPayload.id;
  }

  // 上傳成功不代表已可供服務（可能仍在 syncing 或 failed），回傳實際狀態供 UI 顯示。
  let captionStatus = null;
  if (captionId) {
    try {
      const tracks = await listCaptionTracks(token, videoId);
      captionStatus = tracks.find((track) => track.id === captionId)?.status || null;
    } catch {
      // 查詢失敗不影響上傳結果；僅省略狀態。
    }
  }

  return {
    videoId,
    captionId,
    captionStatus,
    privacyStatus: safePrivacy,
    url: `https://www.youtube.com/watch?v=${videoId}`,
  };
}

/** 列出影片的字幕軌；需要 youtube.force-ssl scope。 */
export async function listCaptionTracks(token, videoId) {
  const url = `${CAPTION_API_URL}?part=snippet&videoId=${encodeURIComponent(videoId)}&maxResults=50`;
  const response = await fetch(url, { headers: authHeaders(token) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`查詢字幕失敗：${payload.error?.message || response.statusText}`);
  }
  return (payload.items ?? []).map((item) => ({
    id: item.id,
    language: item.snippet?.language,
    name: item.snippet?.name,
    isDraft: Boolean(item.snippet?.isDraft),
    status: item.snippet?.status,
    failureReason: item.snippet?.failureReason || null,
    lastUpdated: item.snippet?.lastUpdated || null,
  }));
}

export async function listMyPlaylists(token) {
  const items = [];
  let pageToken = '';
  for (let page = 0; page < 10; page += 1) {
    const params = new URLSearchParams({ part: 'snippet', mine: 'true', maxResults: '50' });
    if (pageToken) params.set('pageToken', pageToken);
    const response = await fetch(`${PLAYLISTS_API_URL}?${params}`, { headers: authHeaders(token) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(`查詢播放清單失敗：${payload.error?.message || response.statusText}`);
    }
    for (const item of payload.items || []) {
      items.push({ id: item.id, title: item.snippet?.title || '' });
    }
    pageToken = payload.nextPageToken || '';
    if (!pageToken) break;
  }
  return items;
}

export async function createPlaylist(token, title) {
  const name = String(title || '').trim();
  if (!name) throw new Error('請輸入播放清單名稱');
  const response = await fetch(`${PLAYLISTS_API_URL}?part=snippet,status`, {
    method: 'POST',
    headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      snippet: { title: name, description: '' },
      status: { privacyStatus: 'private' },
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.id) {
    throw new Error(`建立播放清單失敗：${payload.error?.message || response.statusText}`);
  }
  return { id: payload.id, title: payload.snippet?.title || name, created: true };
}

export async function ensurePlaylist(token, title) {
  const name = String(title || '').trim();
  if (!name) return null;
  const existing = (await listMyPlaylists(token)).find((item) => item.title.trim().toLowerCase() === name.toLowerCase());
  if (existing?.id) return { id: existing.id, title: existing.title, created: false };
  return createPlaylist(token, name);
}

export async function addVideoToPlaylist(token, playlistId, videoId) {
  const response = await fetch(`${PLAYLIST_ITEMS_API_URL}?part=snippet`, {
    method: 'POST',
    headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      snippet: {
        playlistId,
        resourceId: { kind: 'youtube#video', videoId },
      },
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.id) {
    throw new Error(`加入播放清單失敗：${payload.error?.message || response.statusText}`);
  }
  return { playlistItemId: payload.id };
}
