import fs from 'node:fs/promises';
import path from 'node:path';
import { resolveVideoDir } from './config.mjs';

export const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.bmp', '.svg']);
export const VIDEO_EXTENSIONS = new Set(['.mp4', '.webm', '.mov', '.mkv', '.m4v']);

function encodePath(...segments) {
  return segments.map((segment) => encodeURIComponent(segment)).join('/');
}

/** output/<劇本檔名>/refs/<refId>/<file> 對應的靜態 URL。 */
export function buildAssetUrl(config, project, kind, targetId, fileName = null, sizeKey = null) {
  const base = kind === 'refs'
    ? [config.staticPrefix, encodePath(project.folderName, config.outputDirName, project.outputKey, kind, targetId)]
    : [
      config.staticPrefix,
      encodePath(project.folderName, config.outputDirName, project.outputKey, kind),
      // 預設尺寸沿用舊的平鋪路徑，其餘尺寸多一層 <WxH>。
      ...(config.generation.video.flatSizeKey === sizeKey || !sizeKey ? [] : [encodeURIComponent(sizeKey)]),
      encodePath(targetId),
    ];
  return fileName ? `${base.join('/')}/${encodeURIComponent(fileName)}` : base.join('/');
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
  const allowed = kind === 'refs' ? IMAGE_EXTENSIONS : VIDEO_EXTENSIONS;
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
 * 影片只列 sizeKey 這套環境的檔案（每個尺寸各自獨立）。
 */
export async function buildProjectAssets(config, project, metadata, sizeKey = null) {
  const size = sizeKey || config.generation.video.defaultSize;
  const videoDir = resolveVideoDir(config, project, size);
  const refs = await Promise.all(project.data.references.map(async (reference) => {
    const files = await listAssetFiles(path.join(project.refsDir, reference.id), 'refs');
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
    const files = await listAssetFiles(path.join(videoDir, shot.id), 'video');
    const names = files.map((file) => file.name);
    const selectedFile = metadata.selectedVideos[`${shot.id}@${size}`]
      || (size === config.generation.video.flatSizeKey ? metadata.selectedVideos[shot.id] : null);
    const selected = selectedFile && names.includes(selectedFile) ? selectedFile : null;
    return {
      shotId: shot.id,
      size,
      files: names,
      urls: names.map((name) => buildAssetUrl(config, project, 'video', shot.id, name, size)),
      selectedFile: selected,
      selectedUrl: selected ? buildAssetUrl(config, project, 'video', shot.id, selected, size) : null,
      isIgnored: metadata.ignoredVideos.includes(shot.id),
      isFlagged: (metadata.flaggedShots || []).includes(shot.id),
    };
  }));

  return { refs, videos, size };
}
