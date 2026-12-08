import fs from 'node:fs/promises';
import path from 'node:path';
import { buildOutputUrl } from './assetService.mjs';

const VIDEO_EXTENSIONS = new Set(['.mp4', '.webm', '.mov', '.mkv', '.m4v']);

/** 列出 output/<劇本檔名>/ 內由合併工具產生的 final_* 影片與字幕。 */
export async function listMergedArtifacts(config, project) {
  let entries;
  try {
    entries = await fs.readdir(project.outputDir, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return { videos: [], subtitles: [] };
    throw error;
  }

  const videos = [];
  const subtitles = [];
  for (const entry of entries) {
    if (!entry.isFile() || !/^final_/i.test(entry.name)) continue;
    const ext = path.extname(entry.name).toLowerCase();
    const isSubtitle = ext === '.srt';
    const isVideo = VIDEO_EXTENSIONS.has(ext);
    if (!isSubtitle && !isVideo) continue;
    try {
      const stat = await fs.stat(path.join(project.outputDir, entry.name));
      const item = {
        name: entry.name,
        url: buildOutputUrl(config, project, entry.name),
        size: stat.size,
        updatedAt: stat.mtimeMs ? new Date(stat.mtimeMs).toISOString() : null,
      };
      (isSubtitle ? subtitles : videos).push(item);
    } catch {
      // 檔案在掃描期間被移除，忽略。
    }
  }

  const newestFirst = (a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')) || a.name.localeCompare(b.name, 'en');
  videos.sort(newestFirst);
  subtitles.sort(newestFirst);
  return { videos, subtitles };
}
