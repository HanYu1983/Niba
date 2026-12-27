/**
 * 用 midi-gen.mjs 把 sfx/ 下的打字機音效 JSON 規格轉成 .mid，再用 midi-to-wav.mjs 轉成 .wav。
 *
 * 輸入：nodeDev/sfx/typewriter-key.json、typewriter-bell.json、typewriter-typing.json
 * 輸出：elmDev/public/assets/sfx/
 *   - typewriter_key.mid / .wav     單次按鍵「咔嗒」聲（約 0.1s）
 *   - typewriter_bell.mid / .wav    換行鈴「叮」＋機械觸發聲（約 0.9s）
 *   - typewriter_typing.mid / .wav  完整打字序列：連續敲擊 → 換行鈴 → 滑架回棘輪 → 換行頓點 → 再敲兩下（約 2.7s）
 *
 * 用法：
 *   node make-typewriter-sfx.mjs                 # 生成 .mid 與 .wav
 *   node make-typewriter-sfx.mjs --mid-only      # 只生成 .mid
 *   node make-typewriter-sfx.mjs --wav-only      # 只生成 .wav
 *   node make-typewriter-sfx.mjs --out <dir>     # 指定輸出目錄（預設 elmDev/public/assets/sfx）
 *   node make-typewriter-sfx.mjs --rate 44100    # WAV 取樣率（預設 44100）
 *
 * 想調整音色：直接改 sfx/*.json（樂器、音高、力度、時間），再跑一次本腳本；
 * 或單獨用 `node midi-gen.mjs sfx/typewriter-key.json out.mid`、
 * `node midi-to-wav.mjs out.mid out.wav` 轉任意規格。
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildMidi } from "./midi-gen.mjs";
import { midiToWav } from "./midi-to-wav.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SPEC_DIR = join(HERE, "sfx");
const DEFAULT_OUT_DIR = resolve(HERE, "../elmDev/public/assets/sfx");

const SPEC_FILES = ["typewriter-key.json", "typewriter-bell.json", "typewriter-typing.json"];

const args = process.argv.slice(2);
const flagValue = (name) => {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : null;
};
const outDir = flagValue("--out") ? resolve(flagValue("--out")) : DEFAULT_OUT_DIR;
const sampleRate = Number(flagValue("--rate") ?? 44100);
const wantMidi = !args.includes("--wav-only");
const wantWav = !args.includes("--mid-only");

await mkdir(outDir, { recursive: true });

let failed = false;
for (const file of SPEC_FILES) {
  const specPath = join(SPEC_DIR, file);
  try {
    const spec = JSON.parse(await readFile(specPath, "utf8"));
    const { buffer, summary } = buildMidi(spec);
    const lines = [];

    if (wantMidi) {
      const midPath = join(outDir, `${spec.name}.mid`);
      await writeFile(midPath, buffer);
      lines.push(
        `  ♪ ${midPath}\n` +
          `    ${String(buffer.length).padStart(4)} bytes｜${summary.tracks} 軌｜${summary.notes} 個音符｜` +
          `${summary.bpm} BPM｜${summary.durationSeconds}s`
      );
    }
    if (wantWav) {
      const result = midiToWav(buffer, { sampleRate });
      const wavPath = join(outDir, `${spec.name}.wav`);
      await writeFile(wavPath, result.wav);
      lines.push(
        `  ♫ ${wavPath}\n` +
          `    ${String(result.wav.length).padStart(6)} bytes｜${result.sampleRate} Hz｜16-bit mono｜` +
          `${result.durationSeconds}s｜峰值 ${result.peak}`
      );
    }
    console.log(`✔ ${spec.name}\n${lines.join("\n")}`);
  } catch (err) {
    failed = true;
    console.error(`✘ ${file}：${err.message}`);
  }
}

if (failed) process.exit(1);
