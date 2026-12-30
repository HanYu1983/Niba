import { describeToolCall, runToolScript } from '../lib/tools.mjs';

const BURN_TIMEOUT_MS = 60 * 60 * 1000;

/**
 * 叫用 workspace/tools/burn_music_into_video.mjs，依音樂時間段檔（.music.json）
 * 把各分鏡的音樂混進影片音軌。
 *
 * CLI：--video <file> --timeline <file.music.json> --out <file> --music <dir> --ffmpeg <path>
 *      [--music-volume <0..2>] [--duck|--no-duck] [--fade <sec>]
 * 工具最後會印出 JSON 摘要（ok / output / bytes / tracks / has_voice），
 * 由 runToolScript 的 parseLastJson 取出。
 */
export async function burnMusicWithTool(config, {
  videoPath,
  timelinePath,
  musicDir,
  outputPath,
  volume,
  duck,
  fade,
}) {
  const args = [
    '--video', videoPath,
    '--timeline', timelinePath,
    '--out', outputPath,
    '--ffmpeg', config.ffmpegPath,
  ];
  if (musicDir) args.push('--music', musicDir);
  if (volume !== undefined && volume !== null) args.push('--music-volume', String(volume));
  if (duck === false) args.push('--no-duck');
  else if (duck === true) args.push('--duck');
  if (fade !== undefined && fade !== null) args.push('--fade', String(fade));

  let result;
  try {
    result = await runToolScript(config, 'burn_music_into_video.mjs', args, {
      timeoutMs: BURN_TIMEOUT_MS,
    });
  } catch (error) {
    throw new Error(
      `音樂燒錄失敗：${error.message}\n指令：${describeToolCall('burn_music_into_video.mjs', args)}`,
    );
  }

  const summary = result.summary;
  if (!summary || summary.ok !== true) {
    const detail = summary?.error || (result.stderr || '').trim() || '工具沒有回傳 JSON 摘要';
    throw new Error(`音樂燒錄失敗：${detail}`);
  }

  return {
    size: Number(summary.bytes) || 0,
    tracks: Array.isArray(summary.tracks) ? summary.tracks.length : 0,
    withAudio: Boolean(summary.has_voice),
    musicVolume: Number(summary.music_volume),
    duck: Boolean(summary.duck),
    fade: summary.fade?.enabled ? Number(summary.fade.seconds) : 0,
    output: summary.output || outputPath,
    source: 'tool',
  };
}
