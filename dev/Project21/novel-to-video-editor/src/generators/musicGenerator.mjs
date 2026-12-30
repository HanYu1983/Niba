import path from 'node:path';
import { listAssetFiles } from '../assetService.mjs';
import { describeToolCall, runToolScript } from '../lib/tools.mjs';

/**
 * 真實分鏡音樂生成：叫用 workspace/tools/generate_music_from_json_v2.mjs。
 *
 *   node workspace/tools/generate_music_from_json_v2.mjs \
 *     --json <劇本 JSON> --output <output/劇本檔名/music> --id <shot_id> --force
 *
 * 產物是 <musicDir>/<shot_id>/<shot_id>_NNNNN_.mp3；這裡回傳新產生（或最新）的那一個檔案。
 * resolver 已負責驗證專案、分鏡與 music_prompt / 長度。
 */

/** 單筆分鏡音樂的工具參數。 */
export function buildMusicArgs(project, shot, config) {
  const cfg = config.generation.music;
  const musicDir = project.musicDir || path.join(project.outputDir, 'music');
  const args = [
    '--json', project.filePath,
    '--output', musicDir,
    '--id', shot.id,
  ];
  if (cfg.quality) args.push('--quality', String(cfg.quality));
  if (Number.isFinite(Number(cfg.steps))) args.push('--steps', String(cfg.steps));
  if (Number.isFinite(Number(cfg.cfg))) args.push('--cfg', String(cfg.cfg));
  if (cfg.force) args.push('--force');
  return args;
}

export async function generateShotMusic({ project, shot, config }) {
  const cfg = config.generation.music;
  const musicDir = project.musicDir || path.join(project.outputDir, 'music');
  const dir = path.join(musicDir, shot.id);
  const before = new Set((await listAssetFiles(dir, 'audio')).map((file) => file.name));

  const args = buildMusicArgs(project, shot, config);

  let result;
  try {
    result = await runToolScript(config, 'generate_music_from_json_v2.mjs', args, {
      timeoutMs: cfg.timeoutSec * 1000,
    });
  } catch (error) {
    throw new Error(
      `分鏡音樂生成失敗（${shot.id}）：${error.message}\n指令：${describeToolCall('generate_music_from_json_v2.mjs', args)}`,
    );
  }

  const files = await listAssetFiles(dir, 'audio');
  const fresh = files.find((file) => !before.has(file.name)) ?? files[0];
  if (!fresh) {
    const reason = result.summary?.skipped?.length
      ? '工具回報已存在且未重新生成'
      : '目錄中沒有音樂檔';
    throw new Error(`分鏡音樂生成後找不到檔案（${shot.id}）：${reason}`);
  }

  return { fileName: fresh.name, filePath: path.join(dir, fresh.name), summary: result.summary };
}
