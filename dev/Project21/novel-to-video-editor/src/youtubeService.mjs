import fs from 'node:fs/promises';
import path from 'node:path';

const VIDEO_UPLOAD_URL = 'https://www.googleapis.com/upload/youtube/v3/videos';
const CAPTION_UPLOAD_URL = 'https://www.googleapis.com/upload/youtube/v3/captions';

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
 * 影片文章内容為 private，避免意外公開；上傳後可在 YouTube 後台改為公開。
 */
export async function uploadToYouTube({ token, filePath, subtitlePath = null, title, description = '' }) {
  const videoBytes = await fs.readFile(filePath);
  const videoName = path.basename(filePath);
  const metadata = {
    snippet: {
      title: String(title || videoName).trim() || videoName,
      description: String(description || ''),
      categoryId: '22',
    },
    status: {
      privacyStatus: 'private',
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
    const captionMeta = {
      snippet: {
        type: 'srt',
        language: 'zh-Hant',
        name: path.basename(subtitlePath),
        videoId,
      },
    };
    const captionForm = new FormData();
    captionForm.append('metadata', new Blob([JSON.stringify(captionMeta)], { type: 'application/json' }), 'metadata.json');
    captionForm.append('media', new Blob([srtToTimedTextXml(srt)], { type: 'application/xml' }), 'captions.xml');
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

  return {
    videoId,
    captionId,
    url: `https://www.youtube.com/watch?v=${videoId}`,
  };
}
