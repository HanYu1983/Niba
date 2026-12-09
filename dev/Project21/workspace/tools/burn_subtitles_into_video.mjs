/**
 * Burn a subtitle file into a video as hard subtitles (open captions).
 *
 *   node workspace/tools/burn_subtitles_into_video.mjs \
 *     --video final.mp4 --srt final.zh-Hant.srt --out final.subtitled.mp4
 *
 * TikTok's Content Posting API has no caption upload endpoint, so the editor
 * calls this tool to render the SRT into the picture before uploading.
 *
 * To avoid clipped captions on narrow vertical video, the tool generates a real
 * ASS file (see workspace/lib/srt_ass.mjs) with:
 *   - PlayResX/Y matching the video, so Fontsize is in pixels
 *   - automatic CJK-aware line wrapping inside the frame margins
 *   - WrapStyle 0 so libass never draws past the safe area
 *
 * The video is re-encoded (libx264) and the audio stream is copied as-is.
 * Override with --width / --height (if probing fails), --font-name / --font-size
 * (px) / --margin-x / --margin-v (px) / --max-line (CJK-width units) / --outline /
 * --crf / --preset. `--ass-out <file>` keeps the generated ASS for debugging.
 *
 * Progress lines are printed first; the last stdout line is a JSON summary:
 *   {"ok":true,"output":"...","bytes":123,"width":416,"height":736,...}
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, resolve } from "node:path";

import { boolArg, numArg, parseArgs, usage } from "../lib/args.mjs";
import { ffmpegPath } from "../lib/comfy.mjs";
import { srtToAss } from "../lib/srt_ass.mjs";

const args = parseArgs();

const videoArg = args.video ?? args.input ?? args._[0];
const srtArg = args.srt ?? args.subtitle ?? args._[1];
if (!videoArg || videoArg === true) {
  usage("missing --video <file>", [
    "usage: node workspace/tools/burn_subtitles_into_video.mjs --video <file> --srt <file> [--out <file>]",
  ]);
}
if (!srtArg || srtArg === true) {
  usage("missing --srt <file>", [
    "usage: node workspace/tools/burn_subtitles_into_video.mjs --video <file> --srt <file> [--out <file>]",
  ]);
}

const video = resolve(String(videoArg));
const srt = resolve(String(srtArg));
if (!existsSync(video)) usage(`video not found: ${video}`, ["--video must point to an existing file"]);
if (!existsSync(srt)) usage(`subtitle not found: ${srt}`, ["--srt must point to an existing .srt file"]);
if (!/\.srt$/i.test(srt)) usage(`not an .srt file: ${srt}`, ["only SubRip (.srt) subtitles are supported"]);

const outArg = args.out ?? args.output;
const out = outArg && outArg !== true
  ? resolve(String(outArg))
  : resolve(dirname(video), `${basename(video, extname(video))}.subtitled.mp4`);
const assOut = args["ass-out"] && args["ass-out"] !== true ? resolve(String(args["ass-out"])) : null;

const ffmpeg = args.ffmpeg && args.ffmpeg !== true ? String(args.ffmpeg) : ffmpegPath();
const preset = String(args.preset && args.preset !== true ? args.preset : "veryfast");
const crf = numArg(args, "crf", 20);
const timeoutSec = numArg(args, "timeout-sec", 3600);
const dryRun = boolArg(args, "dry-run", false);

const fontName = String(args["font-name"] && args["font-name"] !== true ? args["font-name"] : "Microsoft JhengHei");
const fontSizeArg = args["font-size"];
const fontSize = fontSizeArg && fontSizeArg !== true && String(fontSizeArg).toLowerCase() !== "auto"
  ? numArg(args, "font-size", null)
  : null;
const marginXArg = args["margin-x"];
const marginX = marginXArg && marginXArg !== true ? numArg(args, "margin-x", null) : null;
const marginVArg = args["margin-v"];
const marginV = marginVArg && marginVArg !== true ? numArg(args, "margin-v", null) : null;
const maxLineArg = args["max-line"];
const maxUnits = maxLineArg && maxLineArg !== true && String(maxLineArg).toLowerCase() !== "auto"
  ? numArg(args, "max-line", null)
  : null;
const outline = numArg(args, "outline", 2);
const shadow = numArg(args, "shadow", 0);
const primaryColour = String(args["primary-colour"] && args["primary-colour"] !== true ? args["primary-colour"] : "&H00FFFFFF");
const outlineColour = String(args["outline-colour"] && args["outline-colour"] !== true ? args["outline-colour"] : "&H00000000");
const backColour = String(args["back-colour"] && args["back-colour"] !== true ? args["back-colour"] : "&H80000000");

function fail(message) {
  console.error(message);
  console.log(JSON.stringify({ ok: false, error: message }));
  process.exit(1);
}

/**
 * Read the demuxer report: display size (honouring rotation metadata), audio.
 * Avoids depending on ffprobe being installed.
 */
function probeVideo(file) {
  const probe = spawnSync(ffmpeg, ["-hide_banner", "-i", file], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  const report = probe.stderr || "";
  const videoLine = report.split(/\r?\n/).find((line) => /Stream #\d+:\d+.*Video:/.test(line));
  const dims = videoLine ? /(\d{2,5})x(\d{2,5})/.exec(videoLine) : null;
  let width = dims ? Number(dims[1]) : null;
  let height = dims ? Number(dims[2]) : null;
  const rotation = /rotation of (-?\d+(?:\.\d+)?) degrees/.exec(report);
  if (rotation && Math.abs(Math.round(Number(rotation[1]))) % 180 === 90) {
    [width, height] = [height, width];
  }
  return { width, height, hasAudio: /\bAudio:\s/.test(report) };
}

const probe = probeVideo(video);
const width = args.width && args.width !== true ? numArg(args, "width", null) : probe.width;
const height = args.height && args.height !== true ? numArg(args, "height", null) : probe.height;
if (!width || !height) {
  fail(`cannot detect video size: ${video}\n請用 --width / --height 指定畫面尺寸（例如 --width 416 --height 736）`);
}

const srtText = readFileSync(srt, "utf8");
const { ass, stats } = srtToAss(srtText, {
  width,
  height,
  fontName,
  fontSize,
  marginX,
  marginV,
  outline,
  shadow,
  maxUnits,
  primaryColour,
  outlineColour,
  backColour,
});

if (dryRun) {
  console.log(JSON.stringify({
    ok: true,
    dry_run: true,
    video,
    srt,
    output: out,
    width,
    height,
    ...stats,
  }));
  process.exit(0);
}

mkdirSync(dirname(out), { recursive: true });
if (assOut) {
  mkdirSync(dirname(assOut), { recursive: true });
  writeFileSync(assOut, ass, "utf8");
}

// Keep the ASS next to the output under an ASCII name so Windows drive colons,
// backslashes and spaces never reach the ffmpeg `subtitles` filter parser.
const tempName = `.burn_sub_${process.pid}_${Date.now()}_${randomBytes(3).toString("hex")}.ass`;
const tempPath = resolve(dirname(out), tempName);
writeFileSync(tempPath, ass, "utf8");

const ffArgs = [
  "-y", "-hide_banner", "-loglevel", "error", "-nostdin",
  "-i", video,
  "-vf", `subtitles=${tempName}:wrap_unicode=1`,
  "-map", "0:v:0",
  ...(probe.hasAudio ? ["-map", "0:a:0", "-c:a", "copy"] : ["-an"]),
  "-c:v", "libx264",
  "-preset", preset,
  "-crf", String(crf),
  "-pix_fmt", "yuv420p",
  "-movflags", "+faststart",
  out,
];

console.log(`burn subtitles: ${basename(video)} + ${basename(srt)} -> ${out}`);
console.log(`frame ${width}x${height}, font ${stats.fontSize}px, ${stats.maxUnits} units/line (CJK=1)`);
let failure = null;
try {
  const run = spawnSync(ffmpeg, ffArgs, {
    cwd: dirname(out),
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: Math.max(1, timeoutSec) * 1000,
  });
  if (run.error) throw new Error(run.error.message);
  if (run.status !== 0) {
    const tail = (run.stderr || "").trim().split(/\r?\n/).slice(-8).join("\n");
    throw new Error(`ffmpeg exited with ${run.status}${tail ? `\n${tail}` : ""}`);
  }
  const stat = statSync(out);
  if (!stat.isFile() || stat.size === 0) throw new Error("ffmpeg produced an empty output file");
  console.log(JSON.stringify({
    ok: true,
    video,
    srt,
    output: out,
    bytes: stat.size,
    with_audio: probe.hasAudio,
    width,
    height,
    font_size: stats.fontSize,
    max_units: stats.maxUnits,
    lines: stats.lineCount,
    cues: stats.cueCount,
  }));
} catch (error) {
  rmSync(out, { force: true });
  failure = error;
} finally {
  rmSync(tempPath, { force: true });
}

if (failure) fail(`subtitle burn failed: ${failure.message}`);
