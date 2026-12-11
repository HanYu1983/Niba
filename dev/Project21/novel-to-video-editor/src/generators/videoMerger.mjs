import fs from 'node:fs/promises';
import path from 'node:path';
import { concatFileLine, runProcess } from '../lib/ffmpeg.mjs';
import { ensureDir, formatStamp, pathExists, uniqueFileName } from '../lib/fsUtils.mjs';
import { finalBaseName, normalizeSize } from '../sizes.mjs';

const FFMPEG_TIMEOUT_MS = 60 * 60 * 1000;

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

async function runConcat(config, listPath, outputPath, extraArgs) {
  return runProcess(config.ffmpegPath, [
    '-y',
    '-hide_banner',
    '-loglevel', 'error',
    '-f', 'concat',
    '-safe', '0',
    '-i', listPath,
    ...extraArgs,
    '-movflags', '+faststart',
    outputPath,
  ], { timeoutMs: FFMPEG_TIMEOUT_MS });
}

async function runFilterConcat(config, files, outputPath, withAudio, size = null) {
  const width = Math.max(64, Math.round(size?.width || config.merge.width));
  const height = Math.max(64, Math.round(size?.height || config.merge.height));
  const fps = Math.max(1, Math.round(config.merge.fps));

  const args = ['-y', '-hide_banner', '-loglevel', 'error'];
  for (const filePath of files) args.push('-i', filePath);

  const filters = [];
  const videoLabels = [];
  const audioLabels = [];
  files.forEach((_, index) => {
    filters.push(
      `[${index}:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,` +
      `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=${fps},format=yuv420p[v${index}]`,
    );
    videoLabels.push(`[v${index}]`);
    if (withAudio) {
      filters.push(`[${index}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[a${index}]`);
      audioLabels.push(`[a${index}]`);
    }
  });

  if (withAudio) {
    filters.push(`${videoLabels.join('')}${audioLabels.join('')}concat=n=${files.length}:v=1:a=1[outv][outa]`);
    args.push('-filter_complex', filters.join(';'), '-map', '[outv]', '-map', '[outa]');
    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p');
    args.push('-c:a', 'aac', '-b:a', '128k', '-ar', '44100');
  } else {
    filters.push(`${videoLabels.join('')}concat=n=${files.length}:v=1:a=0[outv]`);
    args.push('-filter_complex', filters.join(';'), '-map', '[outv]', '-an');
    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p');
  }

  args.push('-movflags', '+faststart', outputPath);
  return runProcess(config.ffmpegPath, args, { timeoutMs: FFMPEG_TIMEOUT_MS });
}

/**
 * 依序合併多段影片。先嘗試無損 concat（快），失敗再重新編碼，
 * 最後才用 scale/pad 的 filter_complex 處理解析度不一致的素材。
 */
export async function mergeProjectVideos({ project, files, config, sizeKey }) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new Error('沒有可合併的影片');
  }
  for (const filePath of files) {
    if (!(await pathExists(filePath))) throw new Error(`找不到影片：${filePath}`);
  }

  const size = normalizeSize(sizeKey, config.generation.video.defaultSize);
  await ensureDir(project.outputDir);
  const fileName = await uniqueFileName(project.outputDir, `${finalBaseName(size.key)}_${formatStamp()}`, '.mp4');
  const outputPath = path.join(project.outputDir, fileName);
  const listPath = path.join(project.outputDir, `.concat_${Date.now()}_${process.pid}.txt`);
  await fs.writeFile(listPath, `${files.map(concatFileLine).join('\n')}\n`, 'utf8');

  const failures = [];
  try {
    try {
      await runConcat(config, listPath, outputPath, ['-c', 'copy']);
    } catch (error) {
      failures.push(`無損合併失敗：${error.message}`);
      await fs.rm(outputPath, { force: true });
      try {
        await runConcat(config, listPath, outputPath, [
          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
          '-c:a', 'aac', '-b:a', '128k', '-ar', '44100',
        ]);
      } catch (secondError) {
        failures.push(`重新編碼合併失敗：${secondError.message}`);
        await fs.rm(outputPath, { force: true });

        const audioFlags = await Promise.all(files.map((filePath) => probeHasAudio(config, filePath)));
        const withAudio = audioFlags.every(Boolean);
        try {
          await runFilterConcat(config, files, outputPath, withAudio, size);
        } catch (thirdError) {
          failures.push(`濾鏡合併失敗：${thirdError.message}`);
          await fs.rm(outputPath, { force: true });
          throw new Error(`影片合併失敗：\n${failures.join('\n')}`);
        }
      }
    }
  } finally {
    await fs.rm(listPath, { force: true });
  }

  return { fileName, filePath: outputPath, size: size.key };
}
