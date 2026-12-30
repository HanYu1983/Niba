import fs from 'node:fs/promises';
import path from 'node:path';

export const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.bmp', '.svg']);
export const AUDIO_EXTENSIONS = new Set(['.wav', '.mp3', '.m4a', '.flac', '.ogg', '.aac']);
export const VIDEO_EXTENSIONS = new Set(['.mp4', '.webm', '.mov', '.mkv', '.m4v']);

/** reference.type 為 audio（不分大小寫）時，產物是參考音訊而非圖片。 */
export function isAudioReference(reference) {
  return String(reference?.type ?? '').toLowerCase() === 'audio';
}

/** 依 reference 類型列出 refs/<refId>/ 內的圖片或音訊檔（新到舊）。 */
export function listReferenceFiles(dir, reference) {
  return listAssetFiles(dir, isAudioReference(reference) ? 'audio' : 'refs');
}

function encodePath(...segments) {
  return segments.map((segment) => encodeURIComponent(segment)).join('/');
}

/** output/<劇本檔名>/refs/<refId>/<file> 對應的靜態 URL。 */
export function buildAssetUrl(config, project, kind, targetId, fileName = null) {
  const base = [
    config.staticPrefix,
    encodePath(project.folderName, config.outputDirName, project.outputKey, kind, targetId),
  ].join('/');
  return fileName ? `${base}/${encodeURIComponent(fileName)}` : base;
}

/** output/<劇本檔名>/<file>（例如 final_xxx.mp4）對應的靜態 URL。 */
export function buildOutputUrl(config, project, fileName) {
  return [
    config.staticPrefix,
    encodePath(project.folderName, config.outputDirName, project.outputKey),
    encodeURIComponent(fileName),
  ].join('/');
}

export async function listAssetFiles(dir, kind) {
  const allowed = kind === 'refs'
    ? IMAGE_EXTENSIONS
    : kind === 'audio'
      ? AUDIO_EXTENSIONS
      : VIDEO_EXTENSIONS;
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return [];
    throw error;
  }

  const files = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!allowed.has(path.extname(entry.name).toLowerCase())) continue;
    try {
      const stat = await fs.stat(path.join(dir, entry.name));
      files.push({ name: entry.name, mtimeMs: stat.mtimeMs, size: stat.size });
    } catch {
      // 檔案在掃描過程被刪除，忽略即可。
    }
  }

  return files.sort((a, b) => b.mtimeMs - a.mtimeMs || a.name.localeCompare(b.name, 'en'));
}

/**
 * 依 references / shots 的 id 彙整現有檔案、URL 與 metadata 的選用狀態。
 */
export async function buildProjectAssets(config, project, metadata) {
  const refs = await Promise.all(project.data.references.map(async (reference) => {
    const files = await listReferenceFiles(path.join(project.refsDir, reference.id), reference);
    const names = files.map((file) => file.name);
    const selectedFile = metadata.selectedRefs[reference.id];
    const selected = selectedFile && names.includes(selectedFile) ? selectedFile : null;
    return {
      refId: reference.id,
      files: names,
      urls: names.map((name) => buildAssetUrl(config, project, 'refs', reference.id, name)),
      selectedFile: selected,
      selectedUrl: selected ? buildAssetUrl(config, project, 'refs', reference.id, selected) : null,
    };
  }));

  const videos = await Promise.all(project.data.shots.map(async (shot) => {
    const files = await listAssetFiles(path.join(project.videoDir, shot.id), 'video');
    const names = files.map((file) => file.name);
    const selectedFile = metadata.selectedVideos[shot.id];
    const selected = selectedFile && names.includes(selectedFile) ? selectedFile : null;
    return {
      shotId: shot.id,
      files: names,
      urls: names.map((name) => buildAssetUrl(config, project, 'video', shot.id, name)),
      selectedFile: selected,
      selectedUrl: selected ? buildAssetUrl(config, project, 'video', shot.id, selected) : null,
      isIgnored: metadata.ignoredVideos.includes(shot.id),
      isFlagged: (metadata.flaggedShots || []).includes(shot.id),
    };
  }));

  const musicDir = project.musicDir || path.join(project.outputDir, 'music');
  const music = await Promise.all(project.data.shots.map(async (shot) => {
    const files = await listAssetFiles(path.join(musicDir, shot.id), 'audio');
    const names = files.map((file) => file.name);
    const latest = names[0] || null;
    return {
      shotId: shot.id,
      files: names,
      urls: names.map((name) => buildAssetUrl(config, project, 'music', shot.id, name)),
      selectedFile: latest,
      selectedUrl: latest ? buildAssetUrl(config, project, 'music', shot.id, latest) : null,
    };
  }));

  return { refs, videos, music };
}
