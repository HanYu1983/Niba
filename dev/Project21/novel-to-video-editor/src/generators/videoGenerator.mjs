import fs from 'node:fs/promises';
import path from 'node:path';
import { listAssetFiles } from '../assetService.mjs';
import { ensureDir, pathExists } from '../lib/fsUtils.mjs';
import { describeToolCall, runToolScript } from '../lib/tools.mjs';

const STAGE_PREFIX = '.refs_stage_';

/**
 * 把「這次要用」的參考圖複製到暫存資料夾，讓工具挑到的就是編輯器選用的版本。
 * generate_videos_from_json.mjs 只會挑 <refs>/<refId>/ 內最新的圖，
 * 直接指向 refsDir 會忽略使用者在 UI 上的選擇，所以先攤平一份暫存。
 */
async function stageReferences(project, references) {
  const usable = references.filter((item) => item.filePath);
  if (!usable.length) return { dir: null, cleanup: async () => {} };

  const stageDir = path.join(project.outputDir, `${STAGE_PREFIX}${process.pid}_${Date.now()}`);
  await ensureDir(stageDir);
  try {
    for (const reference of usable) {
      const destDir = path.join(stageDir, reference.refId);
      await ensureDir(destDir);
      await fs.copyFile(reference.filePath, path.join(destDir, reference.fileName));
    }
  } catch (error) {
    await fs.rm(stageDir, { recursive: true, force: true });
    throw new Error(`準備參考圖暫存失敗：${error.message}`);
  }

  return { dir: stageDir, cleanup: () => fs.rm(stageDir, { recursive: true, force: true }) };
}

/** 依既有版本數量推移 seed，讓每次重新生成拿到不同結果。 */
async function seedFor(project, shot, config) {
  const cfg = config.generation.video;
  if (cfg.seed === null) return null;
  const existing = await listAssetFiles(path.join(project.videoDir, shot.id), 'video');
  return cfg.seed + existing.length * cfg.seedStep;
}

/**
 * 真實 R2V 影片生成：兩個指令接力。
 *
 *   node workspace/tools/generate_videos_from_json.mjs --json <劇本> --output <video> \
 *     --mode r2v --seed <n> --width 416 --height 736 --no-turbo --force --id <shot_id>
 *   node workspace/tools/download_videos_from_json.mjs \
 *     --jobs <video>/render_jobs.json --output <video> --id <shot_id>
 *
 * 第一個指令是非同步投稿（寫入 render_jobs.json），第二個指令等待完成並下載到
 * <videoDir>/<shot_id>/，這裡回傳最新的影片檔。
 * resolver 已先依 shot.ref_ids 與 metadata.selectedRefs 解析參考圖，缺少時直接回錯。
 */
export async function generateShotVideo({ project, shot, references, config }) {
  const cfg = config.generation.video;
  const stage = await stageReferences(project, references);

  try {
    const seed = await seedFor(project, shot, config);
    const submitArgs = [
      '--json', project.filePath,
      '--output', project.videoDir,
      '--mode', cfg.mode,
      '--width', String(cfg.width),
      '--height', String(cfg.height),
      '--id', shot.id,
    ];
    if (stage.dir) submitArgs.push('--refs', stage.dir);
    if (seed !== null) submitArgs.push('--seed', String(seed));
    submitArgs.push(cfg.turbo ? '--turbo' : '--no-turbo');
    if (cfg.force) submitArgs.push('--force');

    try {
      await runToolScript(config, 'generate_videos_from_json.mjs', submitArgs, {
        timeoutMs: cfg.submitTimeoutSec * 1000,
      });
    } catch (error) {
      throw new Error(
        `影片投稿失敗（${shot.id}）：${error.message}\n指令：${describeToolCall('generate_videos_from_json.mjs', submitArgs)}`,
      );
    }

    const jobsFile = path.join(project.videoDir, 'render_jobs.json');
    if (!(await pathExists(jobsFile))) {
      throw new Error(`影片投稿後找不到 ${path.basename(jobsFile)}，請確認 ComfyUI 已連線`);
    }

    const downloadArgs = [
      '--jobs', jobsFile,
      '--output', project.videoDir,
      '--id', shot.id,
      '--timeout_sec', String(cfg.downloadTimeoutSec),
      // 目錄裡已有舊版本時工具預設會跳過，重新生成就抓不到新檔，所以一律 --force。
      '--force',
    ];
    try {
      await runToolScript(config, 'download_videos_from_json.mjs', downloadArgs, {
        timeoutMs: (cfg.downloadTimeoutSec + 60) * 1000,
      });
    } catch (error) {
      throw new Error(
        `影片下載失敗（${shot.id}）：${error.message}\n指令：${describeToolCall('download_videos_from_json.mjs', downloadArgs)}`,
      );
    }

    const dir = path.join(project.videoDir, shot.id);
    const files = await listAssetFiles(dir, 'video');
    if (!files.length) {
      throw new Error(`影片下載後找不到檔案（${shot.id}）：${path.relative(project.folderPath, dir)}`);
    }

    return { fileName: files[0].name, filePath: path.join(dir, files[0].name), seed };
  } finally {
    await stage.cleanup();
  }
}
