import fs from 'node:fs/promises';
import path from 'node:path';
import { ensureDir, formatStamp, uniqueFileName } from '../lib/fsUtils.mjs';
import { describeToolCall, runToolScript } from '../lib/tools.mjs';
import { finalBaseName, normalizeSize } from '../sizes.mjs';

const STAGE_PREFIX = '.merge_stage_';

/**
 * 用選定版本把影片組成暫存目錄，並產生一份「只含已選用分鏡」的 render_jobs.json。
 *
 * concat_videos_from_report.mjs 是依 render_jobs.json 的 shots 順序、抓每個 id 資料夾內
 * 最新的影片，它不知道編輯器的「選用版本／忽略分鏡」。所以先把選定的檔案以原檔名
 * 連（硬連結，失敗則複製）進暫存目錄，再讓工具照這份 jobs 合併。
 */
async function stageSelection(project, candidates) {
  const stageRoot = path.join(project.outputDir, `${STAGE_PREFIX}${process.pid}_${Date.now()}`);
  await ensureDir(stageRoot);

  try {
    for (const candidate of candidates) {
      const dir = path.join(stageRoot, candidate.shotId);
      await ensureDir(dir);
      const dest = path.join(dir, path.basename(candidate.filePath));
      try {
        await fs.link(candidate.filePath, dest);
      } catch {
        await fs.copyFile(candidate.filePath, dest);
      }
    }

    const jobsFile = path.join(stageRoot, 'render_jobs.json');
    const jobs = {
      version: 1,
      json: project.filePath,
      output: stageRoot,
      mode: 'merge',
      submitted_at: new Date().toISOString(),
      shots: candidates.map((candidate) => ({ id: candidate.shotId })),
    };
    await fs.writeFile(jobsFile, `${JSON.stringify(jobs, null, 2)}\n`, 'utf8');
    return { stageRoot, jobsFile };
  } catch (error) {
    await fs.rm(stageRoot, { recursive: true, force: true });
    throw new Error(`準備合併暫存失敗：${error.message}`);
  }
}

/**
 * 真實合併：叫用 workspace/tools/concat_videos_from_report.mjs。
 *
 *   node workspace/tools/concat_videos_from_report.mjs --jobs <stage>/render_jobs.json \
 *     --root <stage> --out <output/劇本檔名>/final_<WxH>_<timestamp>.mp4
 *
 * 工具會同時產生 <out>.<lang>.srt（台詞字幕），這裡回傳最終檔名。
 * 檔名帶尺寸，讓不同尺寸的成品不會互相覆蓋，也方便成果物清單分辨。
 */
export async function mergeWithTool({ project, candidates, config, sizeKey }) {
  if (!candidates.length) throw new Error('沒有可合併的影片');

  const size = normalizeSize(sizeKey, config.generation.video.defaultSize);
  const { stageRoot, jobsFile } = await stageSelection(project, candidates);
  try {
    const fileName = await uniqueFileName(project.outputDir, `${finalBaseName(size.key)}_${formatStamp()}`, '.mp4');
    const outFile = path.join(project.outputDir, fileName);
    const args = ['--jobs', jobsFile, '--root', stageRoot, '--out', outFile];

    let result;
    try {
      result = await runToolScript(config, 'concat_videos_from_report.mjs', args, {
        timeoutMs: config.merge.timeoutSec * 1000,
      });
    } catch (error) {
      throw new Error(
        `合併失敗：${error.message}\n指令：${describeToolCall('concat_videos_from_report.mjs', args)}`,
      );
    }

    const subtitle = result.summary?.srt ? path.basename(result.summary.srt) : null;
    return { fileName, filePath: outFile, subtitle, size: size.key, summary: result.summary };
  } finally {
    await fs.rm(stageRoot, { recursive: true, force: true });
  }
}
