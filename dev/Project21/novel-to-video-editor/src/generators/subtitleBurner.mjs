import { describeToolCall, runToolScript } from '../lib/tools.mjs';

const BURN_TIMEOUT_MS = 60 * 60 * 1000;

/**
 * 叫用 workspace/tools/burn_subtitles_into_video.mjs 把 SRT 燒成硬字幕。
 *
 * CLI：--video <file> --srt <file> --out <file> --ffmpeg <path>
 * 工具最後會印出 JSON 摘要（ok / output / bytes / with_audio），
 * 由 runToolScript 的 parseLastJson 取出。
 */
export async function burnSubtitlesWithTool(config, { videoPath, subtitlePath, outputPath }) {
  const args = [
    '--video', videoPath,
    '--srt', subtitlePath,
    '--out', outputPath,
    '--ffmpeg', config.ffmpegPath,
  ];

  let result;
  try {
    result = await runToolScript(config, 'burn_subtitles_into_video.mjs', args, {
      timeoutMs: BURN_TIMEOUT_MS,
    });
  } catch (error) {
    throw new Error(
      `字幕燒錄失敗：${error.message}\n指令：${describeToolCall('burn_subtitles_into_video.mjs', args)}`,
    );
  }

  const summary = result.summary;
  if (!summary || summary.ok !== true) {
    const detail = summary?.error || (result.stderr || '').trim() || '工具沒有回傳 JSON 摘要';
    throw new Error(`字幕燒錄失敗：${detail}`);
  }

  return {
    size: Number(summary.bytes) || 0,
    withAudio: Boolean(summary.with_audio),
    output: summary.output || outputPath,
    source: 'tool',
  };
}
