import fs from 'node:fs/promises';
import path from 'node:path';
import { listAssetFiles } from './assetService.mjs';
import { downloadVideoJobs } from './generators/videoGenerator.mjs';
import { pathExists } from './lib/fsUtils.mjs';
import { loadProject, scanProjectCatalog } from './scanner.mjs';

async function readJson(file) {
  if (!(await pathExists(file))) return null;
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return null;
  }
}

/** 投稿時間：優先用 render_jobs.json，其次讀 comfyui_mcp 的 job ledger。 */
async function submittedAtFor(config, entry, jobsSubmittedAt = null) {
  if (entry?.submitted_at) return Date.parse(entry.submitted_at);
  if (jobsSubmittedAt) return Date.parse(jobsSubmittedAt);
  if (!entry?.prompt_id) return NaN;
  const ledger = path.join(config.workspaceDir, 'comfyui_mcp', 'jobs', `${entry.prompt_id}.json`);
  const record = await readJson(ledger);
  return record?.submitted_at ? Date.parse(record.submitted_at) : NaN;
}

/**
 * 有舊版本時不能只靠「資料夾裡有影片」判斷完成：重新投稿後、新片下載前，
 * 舊檔仍在資料夾內，會被誤判為 ready。用投稿時間比對最新檔案的 mtime。
 */
const READY_TIME_TOLERANCE_MS = 1000;

function isFreshVideo(files, submittedMs) {
  if (!files.length) return false;
  // 舊 render_jobs.json 沒有 submitted_at、ledger 也查不到時，退回原本行為。
  if (!Number.isFinite(submittedMs)) return true;
  return files[0].mtimeMs >= submittedMs - READY_TIME_TOLERANCE_MS;
}

function errorText(value) {
  if (!value) return null;
  if (Array.isArray(value)) return value.map((item) => (item?.message || String(item))).join('；');
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/**
 * 從 render_jobs.json / download_report.json / 磁碟档案組合每個分鏡的狀態。
 * 全部為唯讀，供 GraphQL 查詢與前端輪詢使用。
 */
export async function readVideoStatus(config, projectKey) {
  const project = await loadProject(config, projectKey);
  const jobs = config.useMock ? null : await readJson(path.join(project.videoDir, 'render_jobs.json'));
  const report = config.useMock ? null : await readJson(path.join(project.videoDir, 'download_report.json'));
  const rows = new Map((report?.shots || []).map((row) => [row.id, row]));
  const failedIds = new Set([
    ...(report?.failed || []).map((item) => item.id).filter(Boolean),
    ...(report?.shots || []).filter((row) => row?.status === 'failed').map((row) => row.id),
  ]);

  const staleHours = Math.max(1, Number(config.generation.video.staleJobHours) || 24);
  const staleBefore = Date.now() - staleHours * 3600 * 1000;
  const shots = [];
  for (const shot of project.data.shots) {
    const entry = (jobs?.shots || []).find((item) => item?.id === shot.id) || null;
    const row = rows.get(shot.id) || null;
    const files = await listAssetFiles(path.join(project.videoDir, shot.id), 'video');
    const submittedMs = entry ? await submittedAtFor(config, entry, jobs?.submitted_at) : NaN;
    let status = 'idle';
    let staleError = null;
    if (isFreshVideo(files, submittedMs)) status = 'ready';
    else if (entry?.status === 'failed' || entry?.error || failedIds.has(shot.id)) status = 'failed';
    else if (entry?.prompt_id) {
      if (Number.isFinite(submittedMs) && submittedMs < staleBefore) {
        // ComfyUI history 可能已被清除；inspectJob 會退回本地 ledger 而永遠回報 queued。
        // 這種舊工作不再背景重試，但需要讓使用者知道原因。
        status = 'stale';
        staleError = `投稿已超過 ${staleHours} 小時，ComfyUI 可能已清除此工作；若確定仍要抓取請按「強制下載全部影片」`;
      } else {
        status = row?.status === 'running' ? 'running' : 'queued';
      }
    }

    shots.push({
      shotId: shot.id,
      status,
      promptId: entry?.prompt_id || null,
      fileName: files[0]?.name || null,
      error: errorText(entry?.error || row?.error) || staleError,
    });
  }

  return {
    projectKey: project.key,
    shots,
    readyCount: shots.filter((item) => item.status === 'ready').length,
    pendingCount: shots.filter((item) => item.status === 'queued' || item.status === 'running').length,
    failedCount: shots.filter((item) => item.status === 'failed').length,
    jobsUpdatedAt: jobs?.submitted_at || null,
  };
}

/** 仍有 prompt_id、但尚未下載檔案、且未被回報失敗的分鏡 id。 */
export async function findPendingShotIds(config, projectKey) {
  const status = await readVideoStatus(config, projectKey);
  return status.shots.filter((item) => item.status === 'queued' || item.status === 'running').map((item) => item.shotId);
}

/**
 * 背景下載服務：不依附任何 HTTP 請求，定時對尚有待處理工作的專案執行
 * download_videos_from_json.mjs --no-wait，抓到一片就寫一片到 video/<shotId>/。
 */
export function createVideoJobService(config, { quiet = false } = {}) {
  const active = new Set();
  const running = new Set();
  let timer = null;
  let sweeping = false;

  async function sweepProject(projectKey) {
    if (config.useMock || running.has(projectKey)) return;
    running.add(projectKey);
    try {
      const pending = await findPendingShotIds(config, projectKey);
      if (!pending.length) {
        active.delete(projectKey);
        return;
      }
      const project = await loadProject(config, projectKey);
      const result = await downloadVideoJobs({
        project, config, shotIds: pending, wait: false, allowNonZero: true,
      });
      if (!quiet) {
        console.log(`[video-jobs] ${projectKey}：檢查 ${pending.length} 個分鏡，${result.summary?.downloaded ?? 0} 個已下載`);
      }
    } catch (error) {
      if (!quiet) console.warn(`[video-jobs] ${projectKey}：${error.message}`);
    } finally {
      running.delete(projectKey);
    }
  }

  async function sweep() {
    if (sweeping) return;
    sweeping = true;
    try {
      for (const key of [...active]) await sweepProject(key);
    } finally {
      sweeping = false;
    }
  }

  async function start() {
    if (timer || config.useMock) return;
    try {
      const { projects } = await scanProjectCatalog(config);
      for (const key of projects.keys()) {
        if ((await findPendingShotIds(config, key)).length) active.add(key);
      }
    } catch (error) {
      if (!quiet) console.warn(`[video-jobs] 初始掃描失敗：${error.message}`);
    }
    const intervalSec = Math.max(5, Number(config.generation.video.downloadPollSec) || 15);
    timer = setInterval(() => { sweep().catch(() => {}); }, intervalSec * 1000);
    timer.unref?.();
    await sweep();
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  /** 投稿完成後呼叫：排入背景下載；延遲觸發，避免拖慢 mutation 回傳。 */
  async function markActive(projectKey) {
    if (!projectKey || config.useMock) return;
    active.add(projectKey);
    setTimeout(() => { sweepProject(projectKey).catch(() => {}); }, 500).unref?.();
  }

  return { start, stop, sweep, markActive, isActive: (key) => active.has(key) };
}
