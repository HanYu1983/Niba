/**
 * 一鍵讀取 elmDev/public/assets/audio-manifest.json，依各項目的 prompt（midi-gen 規格）
 * 生成 .mid 與 .wav，寫入 manifest 中定義、相對於 assets 目錄的路徑。
 *
 * 用法：
 *   node generate-audio.mjs                 # 全部生成（已存在的檔案會跳過）
 *   node generate-audio.mjs --force         # 覆寫已存在的檔案
 *   node generate-audio.mjs --only bgm_     # 只跑 id 含 bgm_ 的項目
 *   node generate-audio.mjs --type bgm      # 只跑 bgm（或 sfx）
 *   node generate-audio.mjs --dry-run       # 只列出待辦，不寫檔
 *   node generate-audio.mjs --rate 44100    # WAV 取樣率（預設 44100）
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

const HERE = dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = resolve(HERE, "../elmDev/public/assets");
const MANIFEST_PATH = join(ASSETS_DIR, "audio-manifest.json");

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

const manifest = JSON.parse(await readFile(MANIFEST_PATH, "utf8"));
const entries = [
  ...(manifest.bgm ?? []).map((e) => ({ ...e, kind: "bgm" })),
  ...(manifest.sfx ?? []).map((e) => ({ ...e, kind: "sfx" }))
].filter((e) => {
  if (OPT.only && !e.id.includes(OPT.only)) return false;
  if (OPT.type && e.kind !== OPT.type) return false;
  return true;
});

console.log(`音訊 manifest：${entries.length} 個項目（bgm ${manifest.bgm?.length ?? 0}／sfx ${manifest.sfx?.length ?? 0}）`);

let created = 0, skipped = 0, failed = 0;
for (const entry of entries) {
  const midPath = resolve(ASSETS_DIR, entry.midiPath);
  const wavPath = resolve(ASSETS_DIR, entry.path);
  const needMidi = OPT.force || !(await exists(midPath));
  const needWav = OPT.force || !(await exists(wavPath));

  if (OPT.dryRun) {
    console.log(`  ${needMidi || needWav ? "待辦" : "跳過"} ${entry.id} → ${entry.path}${entry.loop ? " (loop)" : ""}`);
    if (needMidi || needWav) created++;
    else skipped++;
    continue;
  }
  if (!needMidi && !needWav) {
    console.log(`  ↷ 跳過 ${entry.id}（已存在）`);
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
    console.log(
      `  ✔ ${entry.id}｜${summary.notes} 音符｜${wavResult.durationSeconds}s` +
        `${wavResult.loop ? " (無縫循環)" : ""}｜${wavResult.wav.length} bytes`
    );
    created++;
  } catch (err) {
    console.error(`  ✘ ${entry.id}：${err.message}`);
    failed++;
  }
}

console.log(`完成：生成 ${created} 項，跳過 ${skipped} 項${failed ? `，失敗 ${failed} 項` : ""}。`);
if (failed) process.exit(1);
