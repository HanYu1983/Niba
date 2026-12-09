import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { runProcess } from './lib/ffmpeg.mjs';
import { ensureDir, pathExists } from './lib/fsUtils.mjs';

const BURN_TIMEOUT_MS = 60 * 60 * 1000;

/**
 * libass 的字幕樣式（ASS 顏色格式為 &HAABBGGRR）。
 * 以 416x736 的短影音為基準，字級與邊距用 ASS 的 288 行腳本座標。
 */
const STYLE = {
  fontName: 'Microsoft JhengHei',
  fontSize: 18,
  primaryColour: '&H00FFFFFF',
  outlineColour: '&H00000000',
  backColour: '&H80000000',
  outline: 2,
  shadow: 0,
  marginV: 24,
};

function forceStyle(style = STYLE) {
  return [
    `FontName=${style.fontName}`,
    `FontSize=${style.fontSize}`,
    `PrimaryColour=${style.primaryColour}`,
    `OutlineColour=${style.outlineColour}`,
    `BackColour=${style.backColour}`,
    `Outline=${style.outline}`,
    `Shadow=${style.shadow}`,
    `MarginV=${style.marginV}`,
    'Alignment=2',
  ].join(',');
}

async function probeHasAudio(config, filePath) {
  try {
    const { stdout } = await runProcess(config.ffprobePath, [
      '-v', 'error',
      '-select_streams', 'a',
      '-show_entries', 'stream=index',
      '-of', 'csv=p=0',
      filePath,
    ], { timeoutMs: 120_000 });
    return stdout.trim().length > 0;
  } catch {
    return false;
  }
}

/**
 * 把 SRT 硬字幕燒進影片，輸出到指定路徑（重新編碼影片、音訊直接複製）。
 * 會先把字幕複製成輸出資料夾內的短檔名，避免 Windows 路徑在 subtitles
 * 濾鏡中被 `:`、`\`、空白破壞。
 */
export async function burnSubtitlesIntoVideo(config, { videoPath, subtitlePath, outputPath }) {
  if (!(await pathExists(videoPath))) throw new Error(`找不到影片：${videoPath}`);
  if (!(await pathExists(subtitlePath))) throw new Error(`找不到字幕檔：${subtitlePath}`);
  await ensureDir(path.dirname(outputPath));

  const token = `${Date.now()}_${process.pid}_${randomBytes(3).toString('hex')}`;
  const tempSubName = `.nve_sub_${token}.srt`;
  const tempSubPath = path.join(path.dirname(outputPath), tempSubName);
  await fs.copyFile(subtitlePath, tempSubPath);

  const withAudio = await probeHasAudio(config, videoPath);
  const args = [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-i', videoPath,
    '-vf', `subtitles=${tempSubName}:force_style='${forceStyle()}'`,
    '-map', '0:v:0',
    ...(withAudio ? ['-map', '0:a:0', '-c:a', 'copy'] : ['-an']),
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-crf', '20',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    outputPath,
  ];

  try {
    await runProcess(config.ffmpegPath, args, {
      cwd: path.dirname(outputPath),
      timeoutMs: BURN_TIMEOUT_MS,
    });
  } finally {
    await fs.rm(tempSubPath, { force: true }).catch(() => {});
  }

  const stat = await fs.stat(outputPath);
  if (!stat.isFile() || stat.size === 0) throw new Error('字幕燒錄失敗：輸出檔為空');
  return { size: stat.size, withAudio };
}
