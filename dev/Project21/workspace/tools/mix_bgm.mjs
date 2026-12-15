/**
 * Mix a music bed under a video's narration, with real sidechain ducking and a
 * linear two-pass loudness pass, then verify that the bed stays under the voice.
 *
 *   node workspace/tools/mix_bgm.mjs --video final.mp4 --bgm bgm.mp3 --out mixed.mp4
 *   node workspace/tools/mix_bgm.mjs --video final.mp4 --bgm bgm.mp3 --out mixed.mp4 \
 *        --bgm-volume 0.42 --lufs -15 --tp -1.5 --no-duck --report mix.json
 *
 * What it does that editkin's render does not (doc/editkin-mcp-使用心得.md 7.3.1):
 *   1. Ducking is always on by default: the narration keys a sidechaincompress on the
 *      music, so the bed drops while someone is speaking instead of relying on a fixed
 *      volume. `--no-duck` gives a flat bed.
 *   2. Loudness is measured first and applied linearly (two-pass loudnorm), so quiet
 *      music passages are not pumped up to dialogue level by a dynamic normalizer.
 *   3. After rendering it re-measures the result: pauses in the ORIGINAL narration are
 *      music-only windows, and the tool reports speech mean vs bed mean (headroom).
 *
 * Options:
 *   --video <file>          required, video with narration audio (or silent)
 *   --bgm <file>            required, music file (mp3/wav/m4a...)
 *   --out <file>            required
 *   --bgm-volume <0..2>     linear gain on the music, default 0.35 (~-9.1 dB)
 *   --duck / --no-duck      sidechain ducking, default on
 *   --duck-threshold <lin>  default 0.025 (~-32 dBFS trigger)
 *   --duck-ratio <n>        default 8
 *   --duck-attack <ms>      default 25
 *   --duck-release <ms>     default 360
 *   --fade <sec>            music fade in/out, default 1.2 (clamped to duration/3)
 *   --lufs <target>         integrated loudness target, default -15
 *   --tp <dBTP>             true peak ceiling, default -1.5
 *   --no-normalize          skip loudnorm (not recommended; report still runs)
 *   --loop-bgm              loop the music if it is shorter than the video
 *   --speech-db <dB>        RMS threshold for "speech" during verification, default -38
 *   --no-verify             skip the post-render headroom measurement
 *   --report <file.json>    write the full summary as JSON
 *   --dry-run               print the filter graph and ffmpeg commands, render nothing
 */
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

import { boolArg, numArg, parseArgs, usage } from "../lib/args.mjs";
import { ffmpeg, probe } from "../lib/media.mjs";
import {
  bedHeadroom,
  buildMixFilter,
  extractLoudnormJson,
  loudnormPass1,
  loudnormPass2,
  measureLoudness,
  narrationLayout
} from "../lib/mixing.mjs";

const args = parseArgs();
const usageLines = [
  "node workspace/tools/mix_bgm.mjs --video <mp4> --bgm <audio> --out <mp4>",
  "  [--bgm-volume 0.35] [--no-duck] [--fade 1.2] [--lufs -15] [--tp -1.5]",
  "  [--loop-bgm] [--no-normalize] [--no-verify] [--report mix.json] [--dry-run]"
];
if (args.help || !args.video || !args.bgm || !args.out) usage("missing --video / --bgm / --out", usageLines);

const video = resolve(String(args.video));
const bgm = resolve(String(args.bgm));
const out = resolve(String(args.out));
for (const [name, file] of [["video", video], ["bgm", bgm]]) {
  if (!existsSync(file)) usage(`--${name} not found: ${file}`, usageLines);
}

const bgmVolume = numArg(args, "bgm-volume", 0.35);
const fade = numArg(args, "fade", 1.2);
const duck = boolArg(args, "duck", true);
const duckThreshold = numArg(args, "duck-threshold", 0.025);
const duckRatio = numArg(args, "duck-ratio", 8);
const duckAttack = numArg(args, "duck-attack", 25);
const duckRelease = numArg(args, "duck-release", 360);
const lufs = numArg(args, "lufs", -15);
const tp = numArg(args, "tp", -1.5);
const normalize = boolArg(args, "normalize", true);
const loopBgm = boolArg(args, "loop-bgm", false);
const verify = boolArg(args, "verify", true);
const speechDb = numArg(args, "speech-db", -38);
const dryRun = boolArg(args, "dry-run", false);

const vInfo = probe(video);
const bInfo = probe(bgm);
const duration = vInfo.duration_sec;
if (!(duration > 0)) usage(`cannot read duration of ${video}`, usageLines);
const hasVoice = vInfo.hasAudio;
const shortBgm = (bInfo.duration_sec ?? 0) < duration - 0.05;
if (shortBgm && !loopBgm && !dryRun) {
  console.warn(`warning: bgm is ${bInfo.duration_sec}s, video is ${duration.toFixed(3)}s; pass --loop-bgm to loop it`);
}

const base = {
  duration,
  hasVoice,
  bgmVolume,
  fade,
  duck: duck && hasVoice,
  duckThreshold,
  duckRatio,
  duckAttack,
  duckRelease
};
const inputArgs = ["-hide_banner", "-nostdin", "-y", "-i", video];
if (loopBgm) inputArgs.push("-stream_loop", "-1");
inputArgs.push("-i", bgm);

let measured = null;
if (normalize) {
  const pass1 = buildMixFilter({ ...base, loudnorm: loudnormPass1({ lufs, tp }) });
  const pass1Args = [...inputArgs, "-filter_complex", pass1.filter, "-map", pass1.output, "-f", "null", "-"];
  if (dryRun) {
    console.log("pass 1 filter:", pass1.filter);
  } else {
    console.log("pass 1: measuring mix loudness...");
    const r = ffmpeg(pass1Args);
    if (r.status !== 0) {
      const tail = (r.stderr || "").trim().split(/\r?\n/).slice(-8).join("\n");
      throw new Error(`loudnorm pass 1 failed (${r.status})\n${tail}`);
    }
    measured = extractLoudnormJson(r.stderr);
    console.log(`  measured: ${measured.input_i} LUFS, ${measured.input_tp} dBTP, LRA ${measured.input_lra}`);
  }
}

const finalGraph = buildMixFilter({
  ...base,
  loudnorm: normalize ? loudnormPass2({ lufs, tp, measured: measured ?? { input_i: -99, input_tp: -99, input_lra: 0, input_thresh: -99, target_offset: 0 } }) : null
});
const renderArgs = [
  ...inputArgs,
  "-filter_complex", finalGraph.filter,
  "-map", "0:v:0",
  "-map", finalGraph.output,
  "-c:v", "copy",
  "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
  "-t", String(Number(duration.toFixed(3))),
  "-movflags", "+faststart",
  out
];

if (dryRun) {
  console.log("render filter:", finalGraph.filter);
  console.log("render args:", renderArgs.join(" "));
  process.exit(0);
}

mkdirSync(dirname(out), { recursive: true });
console.log("rendering...");
const run = ffmpeg(renderArgs);
if (run.status !== 0) {
  const tail = (run.stderr || "").trim().split(/\r?\n/).slice(-12).join("\n");
  throw new Error(`mix render failed (${run.status})\n${tail}`);
}

const outInfo = probe(out);
const loudness = measureLoudness(out);
const summary = {
  out,
  duration_sec: outInfo.duration_sec,
  bytes: statSync(out).size,
  settings: {
    bgm_volume: bgmVolume,
    bgm_gain_db: Number((20 * Math.log10(Math.max(bgmVolume, 1e-6))).toFixed(2)),
    duck: duck && hasVoice,
    duck_threshold: duckThreshold,
    duck_ratio: duckRatio,
    duck_attack_ms: duckAttack,
    duck_release_ms: duckRelease,
    fade_sec: fade,
    normalize,
    lufs_target: normalize ? lufs : null,
    tp_target: normalize ? tp : null,
    loop_bgm: loopBgm
  },
  loudness: {
    lufs: loudness.lufs,
    true_peak_dbtp: loudness.tp,
    lra: loudness.lra
  },
  verification: null
};

if (verify && hasVoice) {
  const layout = narrationLayout(video, duration, { regionDb: speechDb });
  summary.verification = {
    speech_windows: layout.regions.length,
    pause_windows: layout.gaps.length,
    ...bedHeadroom(out, layout)
  };
  const v = summary.verification;
  if (v.headroom_db === null) {
    console.log("verify: not enough speech/pause contrast to measure (try --speech-db)");
  } else {
    console.log(`verify: speech mean ${v.speech_mean_db} dB | bed mean ${v.bed_mean_db} dB | headroom ${v.headroom_db} dB`);
    for (const p of v.pauses) console.log(`  pause ${p.from}s-${p.to}s: ${p.db} dB`);
    if (v.headroom_db < 10) console.log("  warning: headroom < 10 dB, the bed may compete with dialogue");
  }
}

if (args.report) {
  const reportPath = resolve(String(args.report));
  mkdirSync(dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, JSON.stringify(summary, null, 2), "utf8");
  console.log(`report: ${reportPath}`);
}

console.log(JSON.stringify(summary, null, 2));
