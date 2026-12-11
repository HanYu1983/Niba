import fs from 'node:fs/promises';
import path from 'node:path';
import { listAssetFiles } from '../assetService.mjs';
import { resolveVideoDir } from '../config.mjs';
import { ensureDir, pathExists } from '../lib/fsUtils.mjs';
import { describeToolCall, runToolScript } from '../lib/tools.mjs';
import { normalizeSize } from '../sizes.mjs';

const STAGE_PREFIX = '.refs_stage_';
const SUBMIT_SCRIPT = 'generate_videos_from_json.mjs';
const DOWNLOAD_SCRIPT = 'download_videos_from_json.mjs';

/**
 * 把「這次要用」的參考圖複製到暫存資料夾，讓工具挑到的就是編輯器選用的版本。
 * generate_videos_from_json.mjs 只會挑 <refs>/<refId>/ 內最新的圖，
 * 直接指向 refsDir 會忽略使用者在 UI 上的選擇，所以先攤平一份暫存。
 */
async function stageReferences(project, references) {
  const usable = references.filter((item) => item.filePath);
  if (!usable.length) return { dir: null, cleanup: async () => {} };

  const stageDir = path.join(project.outputDir, `${STAGE_PREFIX}${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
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

/** 依既有版本數量推移 seed，讓每次重新生成拿到不同結果（以該尺寸的版本數為準）。 */
export async function seedFor(project, shot, config, sizeKey) {
  const cfg = config.generation.video;
  if (cfg.seed === null) return null;
  const videoDir = resolveVideoDir(config, project, sizeKey);
  const existing = await listAssetFiles(path.join(videoDir, shot.id), 'video');
  return cfg.seed + existing.length * cfg.seedStep;
}

export function buildSubmitArgs(project, shot, config, { stageDir, seed, sizeKey } = {}) {
  const cfg = config.generation.video;
  const size = normalizeSize(sizeKey, cfg.defaultSize);
  const args = [
    '--json', project.filePath,
    '--output', resolveVideoDir(config, project, size.key),
    '--mode', cfg.mode,
    '--width', String(size.width),
    '--height', String(size.height),
    '--id', shot.id,
  ];
  if (stageDir) args.push('--refs', stageDir);
  if (seed !== null && seed !== undefined) args.push('--seed', String(seed));
  args.push(cfg.turbo ? '--turbo' : '--no-turbo');
  if (cfg.force) args.push('--force');
  return args;
}

/** 讀取 render_jobs.json 中某個 shot 的投稿結果（該尺寸自己的 jobs）。 */
export async function readJobEntry(config, project, shotId, sizeKey) {
  const jobsFile = path.join(resolveVideoDir(config, project, sizeKey), 'render_jobs.json');
  if (!(await pathExists(jobsFile))) return null;
  try {
    const info = JSON.parse(await fs.readFile(jobsFile, 'utf8'));
    return info.shots?.find((shot) => shot.id === shotId) || null;
  } catch {
    return null;
  }
}

/**
 * 只投稿到 ComfyUI（工具 wait:false），寫入 render_jobs.json 後立即回傳。
 * 不等待影片生成完成，因此可在短時間內處理大量分鏡。
 */
export async function submitShotVideo({ project, shot, references, config, sizeKey }) {
  const cfg = config.generation.video;
  const size = normalizeSize(sizeKey, cfg.defaultSize);
  const videoDir = resolveVideoDir(config, project, size.key);
  const stage = await stageReferences(project, references);

  try {
    const seed = await seedFor(project, shot, config, size.key);
    const args = buildSubmitArgs(project, shot, config, { stageDir: stage.dir, seed, sizeKey: size.key });
    let result;
    try {
      result = await runToolScript(config, SUBMIT_SCRIPT, args, {
        timeoutMs: cfg.submitTimeoutSec * 1000,
      });
    } catch (error) {
      throw new Error(
        `影片投稿失敗（${shot.id}）：${error.message}\n指令：${describeToolCall(SUBMIT_SCRIPT, args)}`,
      );
    }

    const jobsFile = path.join(videoDir, 'render_jobs.json');
    if (!(await pathExists(jobsFile))) {
      throw new Error(`影片投稿後找不到 ${path.basename(jobsFile)}，請確認 ComfyUI 已連線`);
    }
    const job = await readJobEntry(config, project, shot.id, size.key);
    if (!job) {
      throw new Error(`投稿後 ${path.basename(jobsFile)} 沒有 ${shot.id} 的記錄`);
    }
    return {
      seed,
      size: size.key,
      promptId: job.prompt_id || null,
      job,
      summary: result.summary || null,
      command: describeToolCall(SUBMIT_SCRIPT, args),
    };
  } finally {
    await stage.cleanup();
  }
}

/**
 * 執行 download_videos_from_json.mjs。
 * wait=true：等到完成（單筆生成用）；wait=false：只抓已完成的，留待下次（背景輪詢用）。
 */
export async function downloadVideoJobs({ project, config, shotIds = null, wait = true, allowNonZero = false, sizeKey }) {
  const cfg = config.generation.video;
  const size = normalizeSize(sizeKey, cfg.defaultSize);
  const videoDir = resolveVideoDir(config, project, size.key);
  const jobsFile = path.join(videoDir, 'render_jobs.json');
  if (!(await pathExists(jobsFile))) return { summary: null, skipped: true };

  const args = ['--jobs', jobsFile, '--output', videoDir];
  // workspace/lib/args.mjs 的 parseArgs 不保留重複 flag，最後一個會覆蓋前一個；
  // listArg 會用逗號拆分，所以多了 id 時必須合併成單一 --id 參數。
  if (shotIds && shotIds.length) args.push('--id', shotIds.join(','));
  if (wait) args.push('--timeout_sec', String(cfg.downloadTimeoutSec));
  else args.push('--no-wait');
  // 目錄裡已有舊版本時工具預設會跳過，重新生成就抓不到新檔，所以一律 --force。
  args.push('--force');

  try {
    const result = await runToolScript(config, DOWNLOAD_SCRIPT, args, {
      timeoutMs: (wait ? cfg.downloadTimeoutSec + 60 : 120) * 1000,
      allowNonZero,
    });
    return { summary: result.summary || null, stdout: result.stdout, stderr: result.stderr };
  } catch (error) {
    throw new Error(
      `影片下載失敗：${error.message}\n指令：${describeToolCall(DOWNLOAD_SCRIPT, args)}`,
    );
  }
}

/** 單筆生成：投稿後直接等待下載完成（保留卡片「生成」行為）。 */
export async function generateShotVideo({ project, shot, references, config, sizeKey }) {
  const size = normalizeSize(sizeKey, config.generation.video.defaultSize);
  const submitted = await submitShotVideo({ project, shot, references, config, sizeKey: size.key });
  if (!submitted.promptId) {
    throw new Error(`投稿沒有取得 prompt_id（${shot.id}）：${submitted.job?.error || 'ComfyUI 未接受工作'}`);
  }
  await downloadVideoJobs({ project, config, shotIds: [shot.id], wait: true, sizeKey: size.key });

  const dir = path.join(resolveVideoDir(config, project, size.key), shot.id);
  const files = await listAssetFiles(dir, 'video');
  if (!files.length) {
    throw new Error(`影片下載後找不到檔案（${shot.id}）：${path.relative(project.folderPath, dir)}`);
  }
  return { fileName: files[0].name, filePath: path.join(dir, files[0].name), seed: submitted.seed, size: size.key };
}
