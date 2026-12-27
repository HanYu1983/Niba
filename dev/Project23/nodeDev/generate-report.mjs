/**
 * 生成腳本共用的 report 機制（generate-images.mjs / generate-audio.mjs）：
 *   - 每次成功生成後，把「當時的 input json」（prompt 及影響輸出的參數）寫入 report
 *   - 再次執行時，若某元素的 input 與 report 記錄不同，就重新生成該元素
 *
 * report 結構：
 *   {
 *     "version": 1,
 *     "manifest": "image-manifest.json",
 *     "updatedAt": "...",
 *     "items": {
 *       "<key>": { "id", ..., "input": { ...prompt... }, "generatedAt": "..." }
 *     }
 *   }
 *
 * 注意：若 report 中尚無某元素的紀錄，但檔案已存在，視為「建立基線」→ 跳過生成，
 *       並把目前 input 寫入 report；之後再改 prompt 才會觸發重新生成。
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

export const REPORT_VERSION = 1;

/** 遞迴排序物件 key，讓相同內容、不同 key 順序得到相同指紋。 */
function stable(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) {
    return "[" + value.map(stable).join(",") + "]";
  }
  return (
    "{" +
    Object.keys(value)
      .sort()
      .map((k) => JSON.stringify(k) + ":" + stable(value[k]))
      .join(",") +
    "}"
  );
}

export function inputFingerprint(input) {
  return stable(input);
}

export async function loadReport(reportPath, manifestName) {
  let report = null;
  try {
    const data = JSON.parse(await readFile(reportPath, "utf8"));
    if (data && typeof data === "object" && data.items && typeof data.items === "object") {
      report = data;
    }
  } catch {
    // 檔案不存在或損毀 → 建立新 report
  }
  if (!report) report = { version: REPORT_VERSION, items: {} };
  report.version = REPORT_VERSION;
  if (manifestName) report.manifest = manifestName;
  return report;
}

/** 回傳 true 代表 report 有舊紀錄且 input 與目前不同（需重新生成）。 */
export function inputChanged(report, key, input) {
  const prev = report.items?.[key];
  if (!prev || !("input" in prev)) return false;
  return inputFingerprint(prev.input) !== inputFingerprint(input);
}

export async function saveReport(report, reportPath) {
  report.version = REPORT_VERSION;
  report.updatedAt = new Date().toISOString();
  await mkdir(dirname(reportPath), { recursive: true });
  await writeFile(reportPath, JSON.stringify(report, null, 2) + "\n", "utf8");
}

/** 記錄某元素成功生成時的 input，並立即寫回 report（避免中途失敗遺失紀錄）。 */
export async function recordGenerated(report, reportPath, key, { input, ...meta }) {
  report.items[key] = {
    ...meta,
    input,
    generatedAt: new Date().toISOString()
  };
  await saveReport(report, reportPath);
}
