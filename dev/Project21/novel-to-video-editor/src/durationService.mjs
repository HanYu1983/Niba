import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describeToolCall, runToolScript } from './lib/tools.mjs';

/**
 * 依台詞字數重算 duration：叫用 workspace/tools/set_durations_from_dialog.mjs。
 *
 *   node workspace/tools/set_durations_from_dialog.mjs --json <劇本 JSON> \
 *     --rate 5 --min-duration 2 [--output <file>]
 *
 * duration = max(min-duration, ceil(台詞字數 / rate))；沒有台詞的分鏡維持原值。
 * 預設會直接改寫劇本 JSON；dryRun 時寫到暫存檔再讀回來，不動原始劇本。
 */
export async function syncDurations(project, config, { rate, minDuration, dryRun = false } = {}) {
  const cfg = config.generation.durations;
  const useRate = Number.isFinite(rate) && rate > 0 ? rate : cfg.rate;
  const useMin = Number.isFinite(minDuration) && minDuration > 0 ? minDuration : cfg.minDuration;

  const args = [
    '--json', project.filePath,
    '--rate', String(useRate),
    '--min-duration', String(useMin),
  ];
  const tempFile = dryRun
    ? path.join(os.tmpdir(), `nve_durations_${process.pid}_${Date.now()}.json`)
    : null;
  if (tempFile) args.push('--output', tempFile);

  try {
    const result = await runToolScript(config, 'set_durations_from_dialog.mjs', args, { timeoutMs: 120_000 });
    let shots = null;
    if (tempFile) {
      try {
        const parsed = JSON.parse(await fs.readFile(tempFile, 'utf8'));
        if (Array.isArray(parsed?.shots)) shots = parsed.shots;
      } catch {
        shots = null;
      }
    }
    return { summary: result.summary, rate: useRate, minDuration: useMin, dryRun, shots };
  } catch (error) {
    throw new Error(
      `時長校正失敗：${error.message}\n指令：${describeToolCall('set_durations_from_dialog.mjs', args)}`,
    );
  } finally {
    if (tempFile) await fs.rm(tempFile, { force: true });
  }
}
