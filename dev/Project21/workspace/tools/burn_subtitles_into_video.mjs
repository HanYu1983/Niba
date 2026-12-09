/**
 * Burn a subtitle file into a video as hard subtitles (open captions).
 *
 *   node workspace/tools/burn_subtitles_into_video.mjs \
 *     --video final.mp4 --srt final.zh-Hant.srt --out final.subtitled.mp4
 *
 * TikTok's Content Posting API has no caption upload endpoint, so the editor
 * calls this tool to render the SRT into the picture before uploading.
 *
 * The video is re-encoded (libx264) and the audio stream is copied as-is.
 * Subtitle styling defaults target a 416x736 vertical short: white text with a
 * black outline, bottom-center. Override with --font-name / --font-size /
 * --margin-v / --outline / --crf / --preset.
 *
 * Progress lines are printed first; the last stdout line is a JSON summary:
 *   {"ok":true,"output":"...","bytes":123,"with_audio":true}
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, rmSync, statSync } from "node:fs";
import { basename, dirname, extname, resolve } from "node:path";

import { boolArg, numArg, parseArgs, usage } from "../lib/args.mjs";
import { ffmpegPath } from "../lib/comfy.mjs";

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

const ffmpeg = args.ffmpeg && args.ffmpeg !== true ? String(args.ffmpeg) : ffmpegPath();
const preset = String(args.preset && args.preset !== true ? args.preset : "veryfast");
const crf = numArg(args, "crf", 20);
const timeoutSec = numArg(args, "timeout-sec", 3600);
const dryRun = boolArg(args, "dry-run", false);

const style = {
  fontName: String(args["font-name"] && args["font-name"] !== true ? args["font-name"] : "Microsoft JhengHei"),
  fontSize: numArg(args, "font-size", 18),
  primaryColour: String(args["primary-colour"] && args["primary-colour"] !== true ? args["primary-colour"] : "&H00FFFFFF"),
  outlineColour: String(args["outline-colour"] && args["outline-colour"] !== true ? args["outline-colour"] : "&H00000000"),
  backColour: String(args["back-colour"] && args["back-colour"] !== true ? args["back-colour"] : "&H80000000"),
  outline: numArg(args, "outline", 2),
  shadow: numArg(args, "shadow", 0),
  marginV: numArg(args, "margin-v", 24),
};
const forceStyle = [
  `FontName=${style.fontName}`,
  `FontSize=${style.fontSize}`,
  `PrimaryColour=${style.primaryColour}`,
  `OutlineColour=${style.outlineColour}`,
  `BackColour=${style.backColour}`,
  `Outline=${style.outline}`,
  `Shadow=${style.shadow}`,
  `MarginV=${style.marginV}`,
  "Alignment=2",
].join(",");

function fail(message) {
  console.error(message);
  console.log(JSON.stringify({ ok: false, error: message }));
  process.exit(1);
}

/** Read the demuxer report; avoids depending on ffprobe being installed. */
function hasAudio(file) {
  const probe = spawnSync(ffmpeg, ["-hide_banner", "-i", file], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  return /\bAudio:\s/.test(probe.stderr || "");
}

if (dryRun) {
  console.log(JSON.stringify({ ok: true, dry_run: true, video, srt, output: out, force_style: forceStyle }));
  process.exit(0);
}

mkdirSync(dirname(out), { recursive: true });

// Copy the SRT next to the output under an ASCII name so Windows drive colons,
// backslashes and spaces never reach the ffmpeg `subtitles` filter parser.
const tempName = `.burn_sub_${process.pid}_${Date.now()}_${randomBytes(3).toString("hex")}.srt`;
const tempPath = resolve(dirname(out), tempName);
copyFileSync(srt, tempPath);

const withAudio = hasAudio(video);
const ffArgs = [
  "-y", "-hide_banner", "-loglevel", "error", "-nostdin",
  "-i", video,
  "-vf", `subtitles=${tempName}:force_style='${forceStyle}'`,
  "-map", "0:v:0",
  ...(withAudio ? ["-map", "0:a:0", "-c:a", "copy"] : ["-an"]),
  "-c:v", "libx264",
  "-preset", preset,
  "-crf", String(crf),
  "-pix_fmt", "yuv420p",
  "-movflags", "+faststart",
  out,
];

console.log(`burn subtitles: ${basename(video)} + ${basename(srt)} -> ${out}`);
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
    with_audio: withAudio,
  }));
} catch (error) {
  rmSync(out, { force: true });
  failure = error;
} finally {
  rmSync(tempPath, { force: true });
}

if (failure) fail(`subtitle burn failed: ${failure.message}`);
