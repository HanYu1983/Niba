/**
 * 提示詞 → ComfyUI t2v（MiniMax H3 Turbo, 352x608）→ 抽參考音頻。
 *
 * 唯一需要的輸入是提示詞（位置參數、--prompt 或 --prompt-file）。
 * 影片算完並下載後，直接呼叫 extract_audio.mjs 抽出無損 WAV（24kHz/mono），
 * 並把抽後 3 項檢查（底噪／長度／Reference Text）一併寫進報告。
 *
 *   node workspace/tools/t2v_prompt_to_audio.mjs "a woman says hello in the rain"
 *   node workspace/tools/t2v_prompt_to_audio.mjs "..." --output output/t2v \
 *        --duration 5 --seed 123 --report run.json
 *   node workspace/tools/t2v_prompt_to_audio.mjs --prompt-file prompt.txt --no-turbo
 *   node workspace/tools/t2v_prompt_to_audio.mjs "..." --dry-run
 *
 * 參數：
 *   <prompt>            位置參數即提示詞
 *   --prompt / --prompt-file  另一種給提示詞的方式
 *   --output / --out    影片與音頻的輸出目錄，預設 output/t2v
 *   --width / --height  預設 352 / 608（皆須為 32 的倍數）
 *   --turbo / --no-turbo      預設 on
 *   --duration / --fps / --seed / --prefix
 *   --sr / --channels / --pcm 透傳給 extract_audio.mjs
 *   --no-audio          只出影片，不抽音頻
 *   --timeout           等待 ComfyUI 的秒數（預設讀 metadata.json）
 *   --report            寫出完整 JSON 報告
 *   --dry-run           只印將送出的參數與抽音頻指令，不聯絡 ComfyUI
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { ComfyError } from "../../comfyui_mcp/comfy.mjs";
import { runtime, runTool } from "../../comfyui_mcp/runner.mjs";
import { boolArg, numArg, parseArgs, usage } from "../lib/args.mjs";

const EXTRACT_SCRIPT = fileURLToPath(new URL("./extract_audio.mjs", import.meta.url));
const VIDEO_RE = /\.(mp4|webm|mov|mkv)$/i;

const args = parseArgs();
const usageLines = [
  'node workspace/tools/t2v_prompt_to_audio.mjs "<prompt>"',
  "  [--output <dir>] [--width 352 --height 608] [--no-turbo] [--duration 5 --fps 24 --seed <n>]",
  "  [--sr 24000 --channels 1 --pcm pcm_s16le] [--no-audio] [--report run.json] [--dry-run]"
];

if (args.help) {
  console.log(usageLines.join("\n"));
  process.exit(0);
}

/* ------------------------------------------------------------------ prompt */
let prompt = args.prompt;
if (prompt === true) usage("--prompt needs a value", usageLines);
if (prompt === undefined && args["prompt-file"]) {
  prompt = readFileSync(resolve(String(args["prompt-file"])), "utf8");
}
if (prompt === undefined) prompt = args._.join(" ");
prompt = String(prompt ?? "").trim();
if (!prompt) usage("missing prompt (positional text, --prompt or --prompt-file)", usageLines);

/* ----------------------------------------------------------------- options */
const outputDir = resolve(String(args.output ?? args.out ?? "output/t2v"));
const width = numArg(args, "width", 352);
const height = numArg(args, "height", 608);
const turbo = boolArg(args, "turbo", true);
const duration = numArg(args, "duration", 5);
const fps = numArg(args, "fps", 24);
const seedArg = args.seed === undefined || args.seed === true ? null : numArg(args, "seed", null);
const seed = seedArg ?? Math.floor(Date.now() / 1000) % 2_000_000_000;
const prefix = String(args.prefix ?? `video/t2v_${Date.now()}`);
const withAudio = boolArg(args, "audio", true);
const dryRun = boolArg(args, "dry-run", false);

const toolArgs = {
  prompt,
  width,
  height,
  turbo,
  duration_sec: duration,
  fps,
  seed,
  filename_prefix: prefix
};
const runOptions = (timeoutSec) => ({
  label: { project: "t2v_prompt_to_audio", mode: "t2v", turbo: String(turbo), seed: String(seed) },
  wait: true,
  timeout_sec: timeoutSec,
  output_dir: outputDir
});

if (dryRun) {
  console.log(
    JSON.stringify(
      {
        dry_run: true,
        tool: "minimax_t2v",
        args: toolArgs,
        output_dir: outputDir,
        extract_command: withAudio
          ? `node ${EXTRACT_SCRIPT} --video <downloaded-video> --out <video-basename>.wav --report <video-basename>.audio.json`
          : null
      },
      null,
      2
    )
  );
  process.exit(0);
}

let rt;
try {
  rt = runtime();
} catch (e) {
  console.error(`ComfyUI 設定不可用：${e.message}`);
  console.error("請先設定 comfyui_mcp/metadata.json 的 comfyui.url（也可用 COMFYUI_MCP_METADATA 指向其它檔）。");
  process.exitCode = 1;
}

if (rt) {
  const timeoutSec = numArg(args, "timeout", rt.settings.timeoutSec ?? 900);
  try {
    const result = await runTool("minimax_t2v", toolArgs, runOptions(timeoutSec));

    if (result.status !== "success") {
      console.log(JSON.stringify({ ...result, audio: null }, null, 2));
      console.error(`job ${result.status}；完成後可用 node comfyui_mcp/cli.mjs --job --prompt_id ${result.prompt_id} --wait true 收檔。`);
      process.exitCode = 2;
    } else {
      const videos = (result.files ?? []).filter((f) => VIDEO_RE.test(f.filename ?? f.path ?? ""));
      const video = videos[0];
      let audio = null;
      if (video && withAudio) {
        const base = basename(video.path, extname(video.path));
        const wav = resolve(dirname(video.path), `${base}.wav`);
        const audioReport = resolve(dirname(video.path), `${base}.audio.json`);
        const childArgs = [EXTRACT_SCRIPT, "--video", video.path, "--out", wav, "--report", audioReport];
        for (const key of ["sr", "channels", "pcm"]) {
          if (args[key] !== undefined && args[key] !== true) childArgs.push(`--${key}`, String(args[key]));
        }
        const child = spawnSync(process.execPath, childArgs, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
        if (child.stdout) process.stdout.write(child.stdout);
        if (child.stderr) process.stderr.write(child.stderr);
        if (child.status !== 0) {
          throw new Error(`extract_audio.mjs failed (${child.status})；影片仍在 ${video.path}`);
        }
        audio = {
          wav,
          report: audioReport,
          checks: JSON.parse(readFileSync(audioReport, "utf8")).results?.[0]?.checks ?? null
        };
      } else if (!video) {
        console.warn("warning: no video file among the downloaded outputs; cannot extract audio");
      }

      const summary = {
        status: "success",
        prompt_id: result.prompt_id,
        prompt,
        tool: result.tool,
        workflow: result.workflow,
        summary: result.summary,
        video: video ?? null,
        audio,
        output_dir: outputDir,
        elapsed_sec: result.elapsed_sec
      };
      console.log(JSON.stringify(summary, null, 2));
      if (args.report) {
        const reportPath = resolve(String(args.report));
        mkdirSync(dirname(reportPath), { recursive: true });
        writeFileSync(reportPath, JSON.stringify(summary, null, 2), "utf8");
        console.error(`report: ${reportPath}`);
      }
    }
  } catch (e) {
    const detail = e instanceof ComfyError && e.details ? e.details : null;
    console.error(JSON.stringify({ error: e.message, ...(detail ?? {}) }, null, 2));
    process.exitCode = 1;
  }
}
