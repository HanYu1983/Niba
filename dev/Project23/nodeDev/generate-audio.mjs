/**
 * 一鍵讀取 elmDev/public/assets/audio-manifest.json，依各項目的 prompt（midi-gen 規格）
 * 生成 .mid 與 .wav，寫入 manifest 中定義、相對於 assets 目錄的路徑。
 *
 * 用法：
 *   node generate-audio.mjs                 # 全部生成（已存在且 input 未變會跳過）
 *   node generate-audio.mjs --force         # 覆寫已存在的檔案
 *   node generate-audio.mjs --only bgm_     # 只跑 id 含 bgm_ 的項目
 *   node generate-audio.mjs --type bgm      # 只跑 bgm（或 sfx）
 *   node generate-audio.mjs --dry-run       # 只列出待辦，不寫檔
 *   node generate-audio.mjs --rate 44100    # WAV 取樣率（預設 44100）
 *
 * 變更偵測（audio-generate-report.json）：
 *   每次成功生成後，把當時的 input（prompt 的樂器／音符 JSON、取樣率、循環參數等）寫入 nodeDev/audio-generate-report.json。
 *   再次執行時若某項目的 input 與 report 記錄不同，就會重新生成該項目（即使檔案已存在）。
 *
 * 生成鏈：audio-manifest.json.prompt → midi-gen.buildMidi → midi-to-wav.midiToWav
 *   - bgm（loop=true 且 loopSeconds 有值）：以無縫循環模式渲染（尾音環繞回開頭）
 *   - sfx：一般渲染（修剪尾端靜音＋淡入淡出）
 */

import { mkdir, readFile, writeFile, stat } from "node:fs/promises";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildMidi } from "./midi-gen.mjs";
import { midiToWav } from "./midi-to-wav.mjs";
import { loadReport, inputChanged, saveReport, recordGenerated } from "./generate-report.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = resolve(HERE, "../elmDev/public/assets");
const MANIFEST_PATH = join(ASSETS_DIR, "audio-manifest.json");
const REPORT_PATH = join(HERE, "audio-generate-report.json");

// ---- CLI 參數 ----------------------------------------------------------------

const args = process.argv.slice(2);
function argValue(name, fallback = null) {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : fallback;
}
const OPT = {
  force: args.includes("--force"),
  dryRun: args.includes("--dry-run"),
  only: argValue("--only"),
  type: argValue("--type"),
  rate: Number(argValue("--rate", "44100"))
};

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

// ---- 主流程 ------------------------------------------------------------------

/** 決定一首音訊生成結果的 input json（prompt 的樂器／音符規格與所有影響輸出的參數）。 */
function entryInput(entry) {
  return {
    prompt: entry.prompt,
    rate: OPT.rate,
    loop: entry.kind === "bgm" && entry.loop ? true : false,
    loopSeconds: entry.kind === "bgm" && entry.loop ? entry.loopSeconds : null,
    midiPath: entry.midiPath,
    path: entry.path
  };
}

/** report 的 key：用項目 id，唯一對應一組 .mid/.wav。 */
function entryKey(entry) {
  return entry.id;
}

const manifest = JSON.parse(await readFile(MANIFEST_PATH, "utf8"));
const report = await loadReport(REPORT_PATH, "audio-manifest.json");
const entries = [
  ...(manifest.bgm ?? []).map((e) => ({ ...e, kind: "bgm" })),
  ...(manifest.sfx ?? []).map((e) => ({ ...e, kind: "sfx" }))
].filter((e) => {
  if (OPT.only && !e.id.includes(OPT.only)) return false;
  if (OPT.type && e.kind !== OPT.type) return false;
  return true;
});

console.log(`音訊 manifest：${entries.length} 個項目（bgm ${manifest.bgm?.length ?? 0}／sfx ${manifest.sfx?.length ?? 0}）`);
console.log(`Report：${REPORT_PATH}`);

let created = 0, skipped = 0, failed = 0, regenerated = 0, baselined = 0;
for (const entry of entries) {
  const midPath = resolve(ASSETS_DIR, entry.midiPath);
  const wavPath = resolve(ASSETS_DIR, entry.path);
  const key = entryKey(entry);
  const input = entryInput(entry);
  const changed = inputChanged(report, key, input);
  const midPresent = await exists(midPath);
  const wavPresent = await exists(wavPath);
  const needMidi = OPT.force || changed || !midPresent;
  const needWav = OPT.force || changed || !wavPresent;

  if (OPT.dryRun) {
    const reason = OPT.force ? "force" : changed ? "⚠ input 已變更→重新生成" : needMidi || needWav ? "檔案不存在" : "跳過（未變）";
    console.log(`  ${needMidi || needWav ? "待辦" : "跳過"} ${entry.id} → ${entry.path}${entry.loop ? " (loop)" : ""}（${reason}）`);
    if (needMidi || needWav) created++;
    else skipped++;
    continue;
  }
  if (!needMidi && !needWav) {
    if (!report.items[key]) {
      report.items[key] = { id: entry.id, kind: entry.kind, midiPath: entry.midiPath, path: entry.path, input, generatedAt: null, note: "baseline（既有檔案，未重新生成）" };
      baselined++;
    }
    console.log(`  ↷ 跳過 ${entry.id}（${report.items[key]?.note ? "建立基線" : "已存在且 input 未變"}）`);
    skipped++;
    continue;
  }

  try {
    // 每次都依 prompt 重建 MIDI（WAV 需要），再依實際需求決定是否寫檔
    const { buffer, summary } = buildMidi(entry.prompt);
    const loopSeconds = entry.kind === "bgm" && entry.loop ? entry.loopSeconds : undefined;
    const wavResult = midiToWav(buffer, { sampleRate: OPT.rate, loopSeconds });

    if (needMidi) {
      await mkdir(dirname(midPath), { recursive: true });
      await writeFile(midPath, buffer);
    }
    if (needWav) {
      await mkdir(dirname(wavPath), { recursive: true });
      await writeFile(wavPath, wavResult.wav);
    }
    await recordGenerated(report, REPORT_PATH, key, {
      id: entry.id, kind: entry.kind, midiPath: entry.midiPath, path: entry.path,
      input, midiBytes: buffer.length, wavBytes: wavResult.wav.length, durationSeconds: wavResult.durationSeconds
    });
    console.log(
      `  ✔ ${entry.id}${changed ? "（input 已變更，重新生成）" : ""}｜${summary.notes} 音符｜${wavResult.durationSeconds}s` +
        `${wavResult.loop ? " (無縫循環)" : ""}｜${wavResult.wav.length} bytes`
    );
    created++;
    if (changed) regenerated++;
  } catch (err) {
    console.error(`  ✘ ${entry.id}：${err.message}`);
    failed++;
  }
}

await saveReport(report, REPORT_PATH);
console.log(`完成：生成 ${created} 項（其中 input 變更重生成 ${regenerated}），跳過 ${skipped} 項（含建立基線 ${baselined}）${failed ? `，失敗 ${failed} 項` : ""}。`);
if (failed) process.exit(1);
