import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createYoga } from 'graphql-yoga';
import { makeExecutableSchema } from '@graphql-tools/schema';
import { assertInside, loadConfig, resolveProjectKey } from './config.mjs';
import {
  buildAuthorizationUrl,
  clearTokens,
  consumeOAuthState,
  createOAuthState,
  exchangeCodeForToken,
  getAuthStatus,
  requireValidToken,
} from './googleAuth.mjs';
import { addVideoToPlaylist, createPlaylist, ensurePlaylist, listCaptionTracks, listMyPlaylists, uploadToYouTube } from './youtubeService.mjs';
import {
  assertTikTokScope,
  fetchTikTokCreatorInfo,
  fetchTikTokPublishStatus,
  getTikTokAuthStatus,
  publishVideoToTikTok,
  requireValidTikTokToken,
} from './tiktokService.mjs';
import { burnSubtitlesWithTool } from './generators/subtitleBurner.mjs';
import { burnMusicWithTool } from './generators/musicBurner.mjs';
import { burnOutputName, hasBurnedMusic, hasBurnedSubtitle } from './burnNaming.mjs';
import { buildOutputUrl } from './assetService.mjs';
import { readMetadata, updateMusicMeta, updateTiktokMeta, updateYoutubeMeta } from './metadataService.mjs';
import { loadProject } from './scanner.mjs';
import { createResolvers } from './graphql/resolvers.mjs';
import { createVideoJobService } from './videoJobService.mjs';
import { typeDefs } from './graphql/schema.mjs';
import { scanProjectCatalog } from './scanner.mjs';
import { handleAssets, sendFile } from './staticServer.mjs';

const PUBLIC_FILES = new Map([
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/app.js', 'app.js'],
  ['/style.css', 'style.css'],
]);

const GRAPHIQL_QUERY = `# 小說轉視頻編輯器 API
query Projects {
  projects {
    key
    folderName
    fileName
    refCount
    shotCount
    isFavorite
  }
}

mutation SetProjectFavorite($projectKey: ID!, $favorite: Boolean!) {
  setProjectFavorite(projectKey: $projectKey, favorite: $favorite) {
    success projectKey isFavorite message
  }
}

query Project($key: ID!) {
  project(key: $key) {
    key
    data {
      references { id type prompt }
      shots { id prompt duration dialog ref_ids }
      metadata {
        updatedAt
        selectedRefs { targetId fileName url }
        selectedVideos { targetId fileName url }
        ignoredVideos
        flaggedShots
      }
    }
    assets {
      refs { refId files urls selectedFile selectedUrl }
      videos { shotId files urls selectedFile selectedUrl isIgnored isFlagged }
    }
  }
}

# 讀取／覆蓋劇本原始 JSON
query ProjectRaw($key: ID!) {
  projectRawJson(key: $key) { key fileName byteSize updatedAt content }
}

mutation UpdateRawJson($projectKey: ID!, $content: String!) {
  updateRawJson(projectKey: $projectKey, content: $content) {
    success message byteSize refCount shotCount warnings
  }
}

# 一次呼叫 workspace 工具生成全部參考圖（不帶 --id）
mutation GenerateAllRefs($projectKey: ID!) {
  generateAllRefs(projectKey: $projectKey) {
    success projectKey message generatedCount failedCount
    items { id fileName error }
  }
}

# 批次投稿分鏡（不等待生成），再查狀態
mutation SubmitVideoBatch($projectKey: ID!) {
  submitVideoBatch(projectKey: $projectKey) {
    success projectKey message submitted failed
    items { shotId promptId seed status error }
  }
}

mutation DownloadAllVideos($projectKey: ID!) {
  downloadAllVideos(projectKey: $projectKey) {
    success projectKey message downloaded pending failed
  }
}

query VideoBatchStatus($projectKey: ID!) {
  videoBatchStatus(projectKey: $projectKey) {
    projectKey readyCount pendingCount failedCount jobsUpdatedAt
    shots { shotId status promptId fileName error }
  }
}

query ProjectArtifacts($key: ID!) {
  projectArtifacts(projectKey: $key) {
    videos { name url size updatedAt }
    subtitles { name url size updatedAt }
  }
}
`;

function jsonResponse(res, status, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function htmlResponse(res, status, title, message, ok = false) {
  const body = `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>body{font-family:system-ui,sans-serif;background:#0b0f17;color:#e6edf7;display:grid;place-items:center;height:100vh;margin:0}
main{max-width:520px;padding:28px;border:1px solid #243044;border-radius:16px;background:#0f1622;line-height:1.8}</style></head>
<body><main><h2>${escapeHtml(title)}</h2><p>${escapeHtml(message)}</p>
${ok ? '<button type="button" onclick="window.close()">關閉視窗</button>' : ''}
<script>
  if (window.opener) {
    window.opener.postMessage({ type: 'nve-google-auth', ok: ${ok ? 'true' : 'false'} }, '*');
  }
  ${ok ? 'setTimeout(() => window.close(), 2500);' : ''}
</script></main></body></html>`;
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function parseCookies(req) {
  const result = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    try {
      result[key] = decodeURIComponent(value);
    } catch {
      result[key] = value;
    }
  }
  return result;
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 1024 * 1024) throw new Error('請求內容過大（上限 1MB）');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}

const STATE_COOKIE = 'nve_oauth_state';

async function handleGraphQL(req, res, yoga) {
  const host = req.headers.host || 'localhost';
  const url = new URL(req.url || '/graphql', `http://${host}`);
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    headers.set(key, Array.isArray(value) ? value.join(', ') : value);
  }

  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const request = new Request(url, {
    method: req.method,
    headers,
    body: hasBody ? Readable.toWeb(req) : undefined,
    duplex: hasBody ? 'half' : undefined,
  });

  const response = await yoga.fetch(request);
  const responseHeaders = Object.fromEntries(response.headers.entries());
  res.writeHead(response.status, responseHeaders);

  if (!response.body || req.method === 'HEAD') {
    res.end();
    return;
  }

  for await (const chunk of Readable.fromWeb(response.body)) {
    res.write(chunk);
  }
  res.end();
}

async function handlePublic(req, res, config, pathname) {
  const fileName = PUBLIC_FILES.get(pathname);
  if (!fileName) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end();
    return;
  }
  await sendFile(req, res, path.join(config.publicDir, fileName), { cacheControl: 'no-cache' });
}

/** Google OAuth 與 YouTube 上傳的 HTTP 端點；回傳 true 表示已處理。 */
async function handleGoogleEndpoints(req, res, config, url) {
  if (url.pathname === '/auth/google/start') {
    if (req.method !== 'GET') {
      res.writeHead(405, { Allow: 'GET' });
      res.end();
      return true;
    }
    const state = createOAuthState();
    res.setHeader('Set-Cookie', `${STATE_COOKIE}=${state}; HttpOnly; SameSite=Lax; Path=/; Max-Age=600`);
    const authUrl = await buildAuthorizationUrl(config, state);
    jsonResponse(res, 200, {
      url: authUrl,
      redirectUri: config.auth.redirectUri,
      scopes: config.auth.scopes,
    });
    return true;
  }

  if (url.pathname === '/auth/google/status') {
    if (req.method !== 'GET') {
      res.writeHead(405, { Allow: 'GET' });
      res.end();
      return true;
    }
    jsonResponse(res, 200, await getAuthStatus(config));
    return true;
  }

  if (url.pathname === '/auth/google/logout') {
    if (req.method !== 'POST') {
      res.writeHead(405, { Allow: 'POST' });
      res.end();
      return true;
    }
    await clearTokens(config);
    jsonResponse(res, 200, { ok: true, message: '已清除本機 Google 登入狀態' });
    return true;
  }

  if (url.pathname === '/auth/google/callback') {
    if (req.method !== 'GET') {
      res.writeHead(405, { Allow: 'GET' });
      res.end();
      return true;
    }
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    const cookieState = parseCookies(req)[STATE_COOKIE];
    const stateValid = Boolean(state) && state === cookieState && consumeOAuthState(state);
    if (!stateValid) {
      res.setHeader('Set-Cookie', `${STATE_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
      htmlResponse(res, 400, 'Google 登入失敗', 'OAuth state 驗證失敗，請回到編輯器重新按下登入。', false);
      return true;
    }
    res.setHeader('Set-Cookie', `${STATE_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
    if (!code) {
      const error = url.searchParams.get('error') || '使用者取消授權';
      htmlResponse(res, 400, 'Google 登入失敗', `授權未完成：${error}`, false);
      return true;
    }
    try {
      await exchangeCodeForToken(config, code);
      htmlResponse(res, 200, 'Google 登入成功', '已取得 YouTube 存取權，請回到編輯器繼續。', true);
    } catch (error) {
      htmlResponse(res, 500, 'Google 登入失敗', error.message, false);
    }
    return true;
  }

  if (url.pathname === '/api/youtube/captions') {
    if (req.method !== 'GET') {
      res.writeHead(405, { Allow: 'GET' });
      res.end();
      return true;
    }
    try {
      const videoId = String(url.searchParams.get('videoId') || '');
      if (!/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) throw new Error('videoId 不合法');
      const token = await requireValidToken(config);
      const tracks = await listCaptionTracks(token, videoId);
      jsonResponse(res, 200, { ok: true, videoId, tracks });
    } catch (error) {
      const status = /尚未登入 Google|登入已過期|請重新登入/.test(error.message) ? 401 : 400;
      jsonResponse(res, status, { ok: false, error: error.message });
    }
    return true;
  }

  if (url.pathname === '/api/youtube/playlists') {
    if (req.method === 'GET') {
      try {
        const token = await requireValidToken(config);
        const playlists = await listMyPlaylists(token);
        jsonResponse(res, 200, { ok: true, playlists });
      } catch (error) {
        const status = /尚未登入 Google|登入已過期|請重新登入/.test(error.message) ? 401 : 400;
        jsonResponse(res, status, { ok: false, error: error.message });
      }
      return true;
    }
    if (req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const title = String(body.title || '').trim();
        const token = await requireValidToken(config);
        const playlist = await createPlaylist(token, title);
        jsonResponse(res, 200, { ok: true, playlist });
      } catch (error) {
        const status = /尚未登入 Google|登入已過期|請重新登入/.test(error.message) ? 401 : 400;
        jsonResponse(res, status, { ok: false, error: error.message });
      }
      return true;
    }
    res.writeHead(405, { Allow: 'GET, POST' });
    res.end();
    return true;
  }

  if (url.pathname === '/api/youtube/upload') {
    if (req.method !== 'POST') {
      res.writeHead(405, { Allow: 'POST' });
      res.end();
      return true;
    }
    try {
      const body = await readJsonBody(req);
      const project = await loadProject(config, body.projectKey);
      const videoFile = String(body.videoFile || '');
      if (!videoFile) throw new Error('請選擇要上傳的影片');
      const videoPath = assertInside(project.outputDir, path.join(project.outputDir, videoFile), '影片檔');
      const videoStat = await fs.stat(videoPath);
      if (!videoStat.isFile()) throw new Error(`影片檔不存在：${videoFile}`);

      let subtitlePath = null;
      let ignoredSubtitleFile = null;
      if (body.subtitleFile) {
        const subtitleFile = String(body.subtitleFile);
        // 已含 .subtitled 的影片本身就有字幕：忽略指定的字幕檔，不驗證、不上傳。
        if (hasBurnedSubtitle(videoFile)) {
          ignoredSubtitleFile = subtitleFile;
        } else {
          if (path.extname(subtitleFile).toLowerCase() !== '.srt') throw new Error('字幕檔必須是 .srt');
          subtitlePath = assertInside(project.outputDir, path.join(project.outputDir, subtitleFile), '字幕檔');
          const subtitleStat = await fs.stat(subtitlePath);
          if (!subtitleStat.isFile()) throw new Error(`字幕檔不存在：${subtitleFile}`);
        }
      }

      // 標題／簡介以專案 metadata 為準；前端不再提供輸入框，API 呼叫端可省略。
      const metadata = await readMetadata(project);
      const fallbackTitle = metadata.name || path.basename(project.fileName, '.json');
      const title = String(body.title || '').trim() || fallbackTitle;
      const description = typeof body.description === 'string'
        ? body.description
        : (metadata.description || '');
      const playlist = String(body.playlist || '').trim();
      const allowedPrivacy = new Set(['private', 'unlisted', 'public']);
      const privacy = allowedPrivacy.has(String(body.privacy || '')) ? String(body.privacy) : 'public';

      // 使用者要求：標題/簡介/播放清單名稱放入專案 metadata 管理（上傳時一併保存）
      await updateYoutubeMeta(project, { title, description, playlist, privacy });

      const token = await requireValidToken(config);
      const result = await uploadToYouTube({
        token,
        filePath: videoPath,
        subtitlePath,
        title,
        description,
        privacyStatus: privacy,
      });

      let playlistResult = null;
      let playlistError = null;
      if (playlist) {
        try {
          const ensured = await ensurePlaylist(token, playlist);
          if (ensured?.id) {
            await addVideoToPlaylist(token, ensured.id, result.videoId);
            playlistResult = { id: ensured.id, title: ensured.title, created: ensured.created };
          }
        } catch (error) {
          // 影片已上傳成功，播放清單失敗不應讓整體變成失敗；回傳警告供 UI 顯示。
          playlistError = error.message || String(error);
        }
      }

      jsonResponse(res, 200, {
        ok: true,
        ...result,
        subtitleFile: subtitlePath ? String(body.subtitleFile) : null,
        ignoredSubtitleFile,
        playlist: playlistResult,
        playlistError,
      });
    } catch (error) {
      const status = /尚未登入 Google|登入已過期|請重新登入/.test(error.message) ? 401 : 400;
      jsonResponse(res, status, { ok: false, error: error.message });
    }
    return true;
  }

  return false;
}

/**
 * 燒錄端點（不需要登入任何平台）：
 *   POST /api/subtitles/burn  { projectKey, videoFile, subtitleFile } → <原名>.subtitled.<ext>
 *   POST /api/music/burn      { projectKey, videoFile, timelineFile,
 *                               musicVolume?, duck?, fade? } → <原名>.music.<ext>
 *
 * 音樂燒錄的混音設定（musicVolume 0–2、duck、fade 秒）存於專案 metadata.music；
 * body 有帶就更新並記住，沒帶則沿用上次的值。
 *
 * 副檔名標記四種組合：原始 / .subtitled / .music / .subtitled.music。
 * 已含該種標記的影片不可再燒同一種（例如 .music 不可再燒音樂），但可以補燒另一種
 * （.music + 字幕 → .subtitled.music；.subtitled + 音樂 → .subtitled.music）。
 */
async function handleBurnEndpoints(req, res, config, url) {
  if (url.pathname !== '/api/subtitles/burn' && url.pathname !== '/api/music/burn') return false;
  if (req.method !== 'POST') {
    res.writeHead(405, { Allow: 'POST' });
    res.end();
    return true;
  }
  try {
    const body = await readJsonBody(req);
    const project = await loadProject(config, body.projectKey);
    const isMusic = url.pathname === '/api/music/burn';
    const videoFile = String(body.videoFile || '');
    if (!videoFile) throw new Error(isMusic ? '請選擇要燒錄音樂的影片' : '請選擇要燒錄字幕的影片');
    if (isMusic && hasBurnedMusic(videoFile)) {
      throw new Error('已含 .music 後綴的影片不可再燒錄音樂，請選擇原始影片或僅含字幕的影片');
    }
    if (!isMusic && hasBurnedSubtitle(videoFile)) {
      throw new Error('已含 .subtitled 後綴的影片不可再燒錄字幕，請選擇原始影片或僅含音樂的影片');
    }
    const videoExt = path.extname(videoFile).toLowerCase();
    if (!['.mp4', '.mov', '.mkv', '.webm', '.m4v'].includes(videoExt)) {
      throw new Error('影片檔必須是 .mp4 / .mov / .mkv / .webm / .m4v');
    }
    const videoPath = assertInside(project.outputDir, path.join(project.outputDir, videoFile), '影片檔');
    const videoStat = await fs.stat(videoPath).catch(() => null);
    if (!videoStat?.isFile()) throw new Error(`影片檔不存在：${videoFile}`);

    const outputName = burnOutputName(videoFile, isMusic ? { music: true } : { subtitles: true });
    const outputPath = assertInside(project.outputDir, path.join(project.outputDir, outputName), '輸出檔');

    if (isMusic) {
      const timelineFile = String(body.timelineFile || '');
      if (!timelineFile) throw new Error('請選擇音樂時間段檔（.music.json）');
      if (path.extname(timelineFile).toLowerCase() !== '.json') {
        throw new Error('音樂時間段檔必須是 .music.json');
      }
      const timelinePath = assertInside(project.outputDir, path.join(project.outputDir, timelineFile), '音樂時間段檔');
      const timelineStat = await fs.stat(timelinePath).catch(() => null);
      if (!timelineStat?.isFile()) throw new Error(`音樂時間段檔不存在：${timelineFile}`);
      const musicStat = await fs.stat(project.musicDir).catch(() => null);
      if (!musicStat?.isDirectory()) {
        throw new Error('找不到音樂資料夾（output/<劇本>/music），請先為分鏡生成音樂');
      }

      // 全域混音設定存在專案 metadata：body 有帶就更新並記住，沒帶就沿用上次的值。
      const metadata = await readMetadata(project);
      let mix = metadata.music;
      if (body.musicVolume !== undefined || body.duck !== undefined || body.fade !== undefined) {
        const updated = await updateMusicMeta(project, {
          volume: body.musicVolume,
          duck: body.duck,
          fade: body.fade,
        });
        mix = updated.music;
      }

      const burned = await burnMusicWithTool(config, {
        videoPath,
        timelinePath,
        musicDir: project.musicDir,
        outputPath,
        volume: mix.volume,
        duck: mix.duck,
        fade: mix.fade,
      });
      const outputStat = await fs.stat(outputPath);

      jsonResponse(res, 200, {
        ok: true,
        kind: 'music',
        fileName: outputName,
        url: buildOutputUrl(config, project, outputName),
        size: outputStat.size,
        tracks: burned.tracks,
        mix: { volume: mix.volume, duck: mix.duck, fade: mix.fade },
        source: burned.source,
      });
      return true;
    }

    const subtitleFile = String(body.subtitleFile || '');
    if (!subtitleFile) throw new Error('請選擇字幕檔');
    if (path.extname(subtitleFile).toLowerCase() !== '.srt') throw new Error('字幕檔必須是 .srt');
    const subtitlePath = assertInside(project.outputDir, path.join(project.outputDir, subtitleFile), '字幕檔');
    const subtitleStat = await fs.stat(subtitlePath).catch(() => null);
    if (!subtitleStat?.isFile()) throw new Error(`字幕檔不存在：${subtitleFile}`);

    const burned = await burnSubtitlesWithTool(config, { videoPath, subtitlePath, outputPath });
    const outputStat = await fs.stat(outputPath);

    jsonResponse(res, 200, {
      ok: true,
      kind: 'subtitles',
      fileName: outputName,
      url: buildOutputUrl(config, project, outputName),
      size: outputStat.size,
      withAudio: Boolean(burned.withAudio),
      source: burned.source,
    });
  } catch (error) {
    jsonResponse(res, 400, { ok: false, error: error.message || String(error) });
  }
  return true;
}

/** TikTok 登入狀態、上傳與發布狀態查詢；回傳 true 表示已處理。 */
async function handleTikTokEndpoints(req, res, config, url) {
  if (url.pathname === '/api/tiktok/status') {
    if (req.method !== 'GET') {
      res.writeHead(405, { Allow: 'GET' });
      res.end();
      return true;
    }
    try {
      jsonResponse(res, 200, { ok: true, ...(await getTikTokAuthStatus(config)) });
    } catch (error) {
      jsonResponse(res, 400, { ok: false, error: error.message || String(error) });
    }
    return true;
  }

  if (url.pathname === '/api/tiktok/creator-info') {
    if (req.method !== 'GET') {
      res.writeHead(405, { Allow: 'GET' });
      res.end();
      return true;
    }
    try {
      const token = await requireValidTikTokToken(config);
      jsonResponse(res, 200, { ok: true, ...(await fetchTikTokCreatorInfo(token)) });
    } catch (error) {
      const status = /尚未登入 TikTok|TikTok token 已過期|請重新授權/.test(error.message) ? 401 : 400;
      jsonResponse(res, status, { ok: false, error: error.message || String(error) });
    }
    return true;
  }

  if (url.pathname === '/api/tiktok/publish-status') {
    if (req.method !== 'GET') {
      res.writeHead(405, { Allow: 'GET' });
      res.end();
      return true;
    }
    try {
      const publishId = String(url.searchParams.get('publishId') || '').trim();
      if (!publishId) throw new Error('缺少 publishId');
      const token = await requireValidTikTokToken(config);
      const status = await fetchTikTokPublishStatus(token, publishId);
      jsonResponse(res, 200, { ok: true, publishId, ...status });
    } catch (error) {
      const status = /尚未登入 TikTok|TikTok token 已過期|請重新授權/.test(error.message) ? 401 : 400;
      jsonResponse(res, status, { ok: false, error: error.message || String(error) });
    }
    return true;
  }

  if (url.pathname === '/api/tiktok/upload') {
    if (req.method !== 'POST') {
      res.writeHead(405, { Allow: 'POST' });
      res.end();
      return true;
    }
    try {
      const body = await readJsonBody(req);
      const project = await loadProject(config, body.projectKey);
      const videoFile = String(body.videoFile || '');
      if (!videoFile) throw new Error('請選擇要上傳的影片');
      if (!['.mp4', '.mov'].includes(path.extname(videoFile).toLowerCase())) {
        throw new Error('TikTok 上傳影片必須是 .mp4 或 .mov');
      }
      const videoPath = assertInside(project.outputDir, path.join(project.outputDir, videoFile), '影片檔');
      const videoStat = await fs.stat(videoPath);
      if (!videoStat.isFile()) throw new Error(`影片檔不存在：${videoFile}`);

      let subtitlePath = null;
      let subtitleFile = '';
      let ignoredSubtitleFile = null;
      if (body.subtitleFile) {
        subtitleFile = String(body.subtitleFile);
        // 已含 .subtitled 的成品本身就有字幕：忽略指定的字幕檔，不驗證、不燒錄。
        if (hasBurnedSubtitle(videoFile)) {
          ignoredSubtitleFile = subtitleFile;
          subtitleFile = '';
        } else {
          if (path.extname(subtitleFile).toLowerCase() !== '.srt') throw new Error('字幕檔必須是 .srt');
          subtitlePath = assertInside(project.outputDir, path.join(project.outputDir, subtitleFile), '字幕檔');
          const subtitleStat = await fs.stat(subtitlePath);
          if (!subtitleStat.isFile()) throw new Error(`字幕檔不存在：${subtitleFile}`);
        }
      }

      const metadata = await readMetadata(project);
      const title = String(body.title || '').slice(0, 2200)
        || metadata.name
        || path.basename(project.fileName, '.json');
      const privacy = String(body.privacy || 'SELF_ONLY');
      const disableComment = Boolean(body.disableComment);
      const disableDuet = Boolean(body.disableDuet);
      const disableStitch = Boolean(body.disableStitch);
      // direct = Direct Post 直接發布；draft = 上傳到收件匣草稿。
      // 未審核的 TikTok App 只能走 draft（或發到私人帳號）。
      const mode = String(body.mode || 'draft').toLowerCase() === 'direct' ? 'direct' : 'draft';

      // 上傳前先保存表單設定到專案 metadata，與 YouTube 面板行為一致。
      await updateTiktokMeta(project, { title, privacy, disableComment, disableDuet, disableStitch });

      const token = await requireValidTikTokToken(config);
      // 先確認 scope，避免燒完字幕才發現權限不足。
      assertTikTokScope(token, mode);

      // TikTok 沒有字幕檔上傳 API，只能把 SRT 硬字幕燒進影片後再上傳。
      let uploadPath = videoPath;
      let tempBurnPath = null;
      try {
        if (subtitlePath) {
          tempBurnPath = path.join(
            project.outputDir,
            `.nve_tiktok_${Date.now()}_${process.pid}_${Math.random().toString(16).slice(2, 8)}.mp4`,
          );
          await burnSubtitlesWithTool(config, {
            videoPath,
            subtitlePath,
            outputPath: tempBurnPath,
          });
          uploadPath = tempBurnPath;
        }

        const result = await publishVideoToTikTok({
          token,
          filePath: uploadPath,
          title,
          privacyLevel: privacy,
          disableComment,
          disableDuet,
          disableStitch,
          mode,
        }).catch(async (error) => {
          // 未審核的 App 不能 Direct Post 到公開帳號；草稿模式不受此限制。
          // 字幕都已經燒好了，直接改存草稿，避免使用者重來一次。
          if (mode === 'direct' && error.message.includes('unaudited_client_can_only_post_to_private_accounts')) {
            const draftResult = await publishVideoToTikTok({
              token,
              filePath: uploadPath,
              mode: 'draft',
            });
            return { ...draftResult, fallbackFromDirect: true, directError: error.message };
          }
          throw error;
        });

        jsonResponse(res, 200, {
          ok: true,
          ...result,
          file: videoFile,
          subtitleFile: subtitleFile || null,
          ignoredSubtitleFile: ignoredSubtitleFile || null,
          burned: Boolean(tempBurnPath),
        });
      } finally {
        if (tempBurnPath) await fs.rm(tempBurnPath, { force: true }).catch(() => {});
      }
    } catch (error) {
      const status = /尚未登入 TikTok|TikTok token 已過期|請重新授權/.test(error.message) ? 401 : 400;
      jsonResponse(res, status, { ok: false, error: error.message || String(error) });
    }
    return true;
  }

  return false;
}

async function handleRequest(req, res, config, yoga) {
  const host = req.headers.host || 'localhost';
  let url;
  try {
    url = new URL(req.url || '/', `http://${host}`);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  if (await handleGoogleEndpoints(req, res, config, url)) return;
  if (await handleBurnEndpoints(req, res, config, url)) return;
  if (await handleTikTokEndpoints(req, res, config, url)) return;

  if (url.pathname === '/graphql' || url.pathname === '/graphql/') {
    await handleGraphQL(req, res, yoga);
    return;
  }

  if (url.pathname === '/health') {
    jsonResponse(res, 200, {
      ok: true,
      rootDir: config.rootDir,
      useMock: config.useMock,
      outputDirName: config.outputDirName,
      staticPrefix: config.staticPrefix,
      newProjectDir: config.newProjectDir,
      graphqlEndpoint: '/graphql',
    });
    return;
  }

  if (url.pathname === config.staticPrefix || url.pathname.startsWith(`${config.staticPrefix}/`)) {
    await handleAssets(req, res, config);
    return;
  }

  await handlePublic(req, res, config, url.pathname);
}

/**
 * 建立並啟動 HTTP + GraphQL + 靜態資源服務。
 * 回傳 { server, config, url, close } 方便測試或嵌入其他程式。
 */
export async function startServer(overrides = {}, { quiet = false } = {}) {
  const config = await loadConfig(overrides);
  const videoJobs = createVideoJobService(config, { quiet });
  const resolvers = createResolvers(config, videoJobs);
  const schema = makeExecutableSchema({ typeDefs, resolvers });

  const yoga = createYoga({
    schema,
    graphqlEndpoint: '/graphql',
    landingPage: false,
    graphiql: {
      title: '小說轉視頻編輯器',
      defaultQuery: GRAPHIQL_QUERY,
    },
    cors: false,
    logging: false,
    maskedErrors: false,
  });

  const server = http.createServer((req, res) => {
    handleRequest(req, res, config, yoga).catch((error) => {
      console.error(`[server] ${req.method} ${req.url} 失敗：${error?.stack || error}`);
      if (!res.headersSent) {
        jsonResponse(res, 500, { ok: false, error: error?.message || String(error) });
      } else {
        res.destroy();
      }
    });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, config.host, resolve);
  });

  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : config.port;
  const displayHost = config.host === '0.0.0.0' || config.host === '::' ? '127.0.0.1' : config.host;
  const url = `http://${displayHost}:${actualPort}`;

  await videoJobs.start();

  if (!quiet) {
    let projectCount = 0;
    try {
      const { projects } = await scanProjectCatalog(config);
      projectCount = projects.size;
    } catch (error) {
      console.warn(`[server] 專案掃描失敗：${error.message}`);
    }
    console.log('[server] 小說轉視頻編輯器已啟動');
    console.log(`[server]   編輯器：${url}/`);
    console.log(`[server]   GraphQL：${url}/graphql`);
    console.log(`[server]   rootDir：${config.rootDir}`);
    console.log(`[server]   模式：${config.useMock ? 'Mock 生成（useMock=true）' : '真實生成器'}，找到 ${projectCount} 個專案`);
  }

  return {
    server,
    config,
    url,
    videoJobs,
    close: async () => {
      videoJobs.stop();
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    },
  };
}

const isDirectRun = process.argv[1]
  && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();

if (isDirectRun) {
  startServer().then((instance) => {
    let closing = false;
    const shutdown = async (signal) => {
      if (closing) return;
      closing = true;
      console.log(`\n[server] 收到 ${signal}，正在關閉…`);
      try {
        await instance.close();
        process.exit(0);
      } catch (error) {
        console.error(`[server] 關閉失敗：${error.message}`);
        process.exit(1);
      }
    };
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  }).catch((error) => {
    console.error(`[server] 啟動失敗：${error.message}`);
    process.exitCode = 1;
  });
}
