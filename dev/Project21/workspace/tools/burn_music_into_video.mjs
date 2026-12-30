/**
 * Burn music cues from a timeline JSON (written by concat_videos_from_report.mjs) into a
 * finished video.
 *
 *   node workspace/tools/burn_music_into_video.mjs \
 *     --video ./test_story13/output/最後一課_第一章第一節/final_xxx.mp4 \
 *     --timeline ./test_story13/output/最後一課_第一章第一節/final_xxx.music.json
 *
 * Unlike burn_music_from_json.mjs (which scales post_production_music[] from the authored
 * storyboard timeline), the cue `start_sec` / `end_sec` here are already on the merged
 * film's transition-aware timeline — the same one the subtitle cues use. So windows are
 * used as-is (only clamped to the real video length); an ignored shot never has a cue.
 *
 * For each cue the audio file with the newest creation time under `<music>/<folder>/` is
 * used (so a regenerated take wins over older ones). `<music>` defaults to the timeline's
 * `music_dir`; `--music <dir>` overrides it. A flat `<music>/<id>*` layout also works.
 *
 * Options:
 *   --video <mp4>            input video (required)
 *   --timeline <file>        .music.json from concat_videos_from_report.mjs (required)
 *   --music <dir>            music root; defaults to timeline.music_dir
 *   --out <mp4>              output, default <video base>.music.mp4 next to the input
 *   --fade <sec>             fade-in / fade-out length per cue, default 1.2 (0 = none)
 *   --no-fade                disable fade-in / fade-out (same as --fade 0)
 *   --music-volume <0..2>    global master gain on the music, default 0.35 (~-9.1 dB);
 *                            multiplied by each cue's `volume` (shot `music_volume`,
 *                            default 1; 0 = mute)
 *   --loop / --no-loop       loop a cue whose file is shorter than its window, default on
 *   --duck / --no-duck       sidechain ducking under the video's own audio, default on
 *   --duck-threshold/ratio/attack/release   ducking tuning, same defaults as mix_bgm
 *   --id <id...>             only burn the given shot ids (repeat or comma separated)
 *   --report <file.json>     write the full summary
 *   --dry-run                print the cue table and filter graph, render nothing
 *   --ffmpeg <path>          ffmpeg binary override
 *
 * The filter graph is written to a temp file next to the output and passed via
 * `-/filter_complex` (old ffmpeg: `-filter_complex_script`) so long cue lists never hit
 * the Windows command-line length limit. The video stream is copied; audio is re-encoded
 * to AAC 48 kHz stereo. The last stdout line is a JSON summary:
 *   {"ok":true,"output":"...","bytes":123,"tracks":[...],...}
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, resolve } from "node:path";

import { boolArg, listArg, numArg, parseArgs, usage } from "../lib/args.mjs";
import { ffmpegPath } from "../lib/comfy.mjs";
import { created, folderName } from "../lib/folders.mjs";
import { probe } from "../lib/media.mjs";

const AUDIO_RE = /\.(mp3|wav|m4a|flac|ogg|aac)$/i;
const FMT = "aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo";

const r3 = (n) => Math.round(n * 1000) / 1000;

const args = parseArgs();
const usageLines = [
  "node workspace/tools/burn_music_into_video.mjs --video <mp4> --timeline <file.music.json> [--music <dir>]",
  "  [--out <mp4>] [--fade 1.2 | --no-fade] [--music-volume 0.35] [--duck | --no-duck] [--no-loop]",
  "  [--id <shot_id...>] [--report mix.json] [--dry-run] [--ffmpeg <path>]",
];

const videoArg = args.video ?? args.input ?? args._[0];
const timelineArg = args.timeline ?? args["music-timeline"] ?? args.json ?? args._[1];
if (!videoArg || videoArg === true) usage("missing --video <mp4>", usageLines);
if (!timelineArg || timelineArg === true) usage("missing --timeline <file.music.json>", usageLines);

const videoFile = resolve(String(videoArg));
const timelineFile = resolve(String(timelineArg));

function fail(message, extra = {}) {
  console.error(message);
  console.log(JSON.stringify({ ok: false, error: message, ...extra }));
  process.exit(1);
}

if (!existsSync(videoFile)) usage(`--video not found: ${videoFile}`, usageLines);
if (!existsSync(timelineFile)) usage(`--timeline not found: ${timelineFile}`, usageLines);

const outArg = args.out ?? args.output;
const outFile = outArg && outArg !== true
  ? resolve(String(outArg))
  : resolve(dirname(videoFile), `${basename(videoFile, extname(videoFile))}.music.mp4`);
if (outFile === videoFile) usage("--out must not overwrite --video", usageLines);

let timeline;
try {
  timeline = JSON.parse(readFileSync(timelineFile, "utf8"));
} catch (e) {
  usage(`cannot read ${timelineFile}: ${e.message}`, ["--timeline must point to a readable .music.json file"]);
}
if (!Array.isArray(timeline?.cues)) {
  usage(`${timelineFile} has no cues[] array`, [
    "expected the .music.json written by concat_videos_from_report.mjs",
  ]);
}

const musicArg = args.music ?? args["music-dir"];
const musicRoot = musicArg && musicArg !== true
  ? resolve(String(musicArg))
  : timeline.music_dir
    ? resolve(String(timeline.music_dir))
    : null;
if (!musicRoot) {
  usage("no music folder: timeline has no music_dir and --music was not given", usageLines);
}
if (!existsSync(musicRoot)) usage(`--music folder not found: ${musicRoot}`, usageLines);

/* --------------------------------------------------------------- options */

const fade = args["no-fade"] === true ? 0 : Math.max(0, numArg(args, "fade", 1.2));
const musicVolume = numArg(args, "music-volume", numArg(args, "volume", 0.35));
const loopEnabled = boolArg(args, "loop", true);
const duck = boolArg(args, "duck", true);const duckThreshold = numArg(args, "duck-threshold", 0.025);
const duckRatio = numArg(args, "duck-ratio", 8);
const duckAttack = numArg(args, "duck-attack", 25);
const duckRelease = numArg(args, "duck-release", 360);
const dryRun = boolArg(args, "dry-run", false);
const reportArg = args.report && args.report !== true ? resolve(String(args.report)) : null;
const ffmpeg = args.ffmpeg && args.ffmpeg !== true ? String(args.ffmpeg) : ffmpegPath();
const timeoutSec = numArg(args, "timeout-sec", 3600);

const requestedIds = listArg(args, "id");
const allIds = timeline.cues.map((c) => c?.id ?? c?.shot_id).filter(Boolean).map(String);
const unknown = requestedIds.filter((id) => !allIds.includes(id));
if (unknown.length) {
  usage(`unknown music id(s): ${unknown.join(", ")}`, [`available: ${allIds.join(", ") || "(none)"}`]);
}
const targets = requestedIds.length
  ? timeline.cues.filter((c) => requestedIds.includes(String(c?.id ?? c?.shot_id)))
  : timeline.cues;

/* -------------------------------------------------------------- durations */

const videoInfo = probe(videoFile);
const actual = Number(videoInfo.duration_sec);
if (!(actual > 0)) fail(`cannot read duration of ${videoFile}`);

/* ----------------------------------------------------------- music lookup */

function collectAudio(dir, depth, found) {
  if (depth > 3 || !existsSync(dir)) return;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const path = resolve(dir, e.name);
    if (e.isDirectory()) {
      collectAudio(path, depth + 1, found);
    } else if (e.isFile() && AUDIO_RE.test(e.name)) {
      try {
        const st = statSync(path);
        if (st.size > 0) found.push({ path, created: created(st), mtime: st.mtimeMs, size: st.size });
      } catch {
        // unreadable file: ignore
      }
    }
  }
}

/** Newest-created audio for this cue: <music>/<folder>/ first, then flat <music>/<id>* files. */
function newestAudioFor(id, folder) {
  const found = [];
  const candidates = [...new Set([folder, folderName(id)].filter(Boolean))];
  for (const name of candidates) {
    try {
      collectAudio(resolve(musicRoot, name), 0, found);
    } catch {
      // unsafe folder name; try the next layout
    }
    if (found.length) break;
  }
  if (!found.length) {
    const escaped = String(id).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const prefix = new RegExp(`^${escaped}(?:[._-]|$)`);
    for (const e of readdirSync(musicRoot, { withFileTypes: true })) {
      if (!e.isFile() || !AUDIO_RE.test(e.name) || !prefix.test(e.name)) continue;
      const path = resolve(musicRoot, e.name);
      try {
        const st = statSync(path);
        if (st.size > 0) found.push({ path, created: created(st), mtime: st.mtimeMs, size: st.size });
      } catch {
        // ignore
      }
    }
  }
  found.sort((a, b) => b.created - a.created || b.mtime - a.mtime || a.path.localeCompare(b.path));
  return found[0] ?? null;
}

/* ------------------------------------------------------------- build plan */

const plan = [];
const skipped = [];
for (const entry of targets) {
  const id = entry?.id ?? entry?.shot_id;
  const startRaw = Number(entry?.start_sec ?? entry?.start);
  const endRaw = Number(entry?.end_sec ?? entry?.end);
  if (!id || !Number.isFinite(startRaw) || !Number.isFinite(endRaw)) {
    skipped.push({ id: id ?? null, reason: "missing id or start_sec/end_sec" });
    continue;
  }
  const start = r3(Math.max(0, Math.min(actual, startRaw)));
  const end = r3(Math.max(0, Math.min(actual, endRaw)));
  const dur = r3(end - start);
  if (dur <= 0.05) {
    skipped.push({ id, reason: "zero duration inside the video", start, end });
    continue;
  }
  const folder = entry?.folder ? String(entry.folder) : folderName(String(id));
  const audio = newestAudioFor(String(id), folder);
  if (!audio) {
    skipped.push({ id, reason: "no audio file", dir: resolve(musicRoot, folder) });
    continue;
  }
  const audioInfo = probe(audio.path);
  const audioDur = Number(audioInfo.duration_sec) || 0;
  const loop = loopEnabled && audioDur > 0 && audioDur < dur - 0.05;
  const cueFade = fade > 0 ? r3(Math.min(fade, dur / 2)) : 0;
  // Per-shot relative volume from the timeline cue (default 1); the global --music-volume
  // stays the master gain, so actual gain = master × cue volume.
  const cueVolumeRaw = entry?.volume;
  const cueVolume = cueVolumeRaw === undefined || cueVolumeRaw === null
    ? 1
    : (Number.isFinite(Number(cueVolumeRaw)) && Number(cueVolumeRaw) >= 0 ? Number(cueVolumeRaw) : 1);
  plan.push({
    id: String(id),
    start,
    end,
    dur,
    audio: audio.path,
    audioDuration: audioDur || null,
    loop,
    fade: cueFade,
    cueVolume,
    effectiveVolume: r3(musicVolume * cueVolume),
    created: new Date(audio.created).toISOString(),
    sourceStart: startRaw,
    sourceEnd: endRaw,
  });
}

const header = {
  video: videoFile,
  timeline: timelineFile,
  music: musicRoot,
  out: outFile,
  video_duration_sec: actual,
  timeline_expected_duration_sec: Number(timeline.expected_duration_sec) || null,
  has_voice: videoInfo.hasAudio,
  fade: fade > 0 ? { enabled: true, seconds: fade } : { enabled: false },
  music_volume: musicVolume,
  duck: duck && videoInfo.hasAudio,
  loop: loopEnabled,
  tracks: plan.map((p) => ({
    id: p.id,
    window_sec: [p.start, p.end],
    duration_sec: p.dur,
    fade_sec: p.fade,
    cue_volume: p.cueVolume,
    effective_volume: p.effectiveVolume,
    audio: p.audio,
    audio_duration_sec: p.audioDuration,
    looped: p.loop,
    file_created_at: p.created,
  })),
  skipped,
};

if (!plan.length) {
  fail("no music cues to burn", { ...header });
}

/* ---------------------------------------------------------- filter graph */

const chains = [];
const musicLabels = [];
plan.forEach((p, idx) => {
  const input = idx + 1;
  const parts = [FMT, `atrim=duration=${p.dur}`, "asetpts=PTS-STARTPTS", `volume=${p.effectiveVolume}`];
  if (p.fade > 0) {
    parts.push(`afade=t=in:st=0:d=${p.fade}`, `afade=t=out:st=${r3(p.dur - p.fade)}:d=${p.fade}`);
  }
  const delayMs = Math.max(0, Math.round(p.start * 1000));
  parts.push(`adelay=${delayMs}:all=1`);
  chains.push(`[${input}:a]${parts.join(",")}[m${idx}raw]`);
  if (duck && videoInfo.hasAudio) {
    chains.push(
      `[m${idx}raw][vk${idx}]sidechaincompress=threshold=${duckThreshold}:ratio=${duckRatio}` +
        `:attack=${duckAttack}:release=${duckRelease}:makeup=1[m${idx}]`
    );
  } else {
    chains.push(`[m${idx}raw]anull[m${idx}]`);
  }
  musicLabels.push(`[m${idx}]`);
});

if (videoInfo.hasAudio) {
  if (duck && plan.length) {
    const split = `asplit=${plan.length + 1}[voice]` + plan.map((_, i) => `[vk${i}]`).join("");
    chains.unshift(
      `[0:a]${FMT},apad=whole_dur=${actual},atrim=duration=${actual},asetpts=PTS-STARTPTS,${split}`
    );
  } else {
    chains.unshift(`[0:a]${FMT},apad=whole_dur=${actual},atrim=duration=${actual},asetpts=PTS-STARTPTS[voice]`);
  }
  chains.push(
    `[voice]${musicLabels.join("")}amix=inputs=${plan.length + 1}:duration=first:normalize=0,atrim=duration=${actual}[aout]`
  );
} else {
  chains.push(
    `${musicLabels.join("")}amix=inputs=${plan.length}:duration=longest:normalize=0,` +
      `apad=whole_dur=${actual},atrim=duration=${actual}[aout]`
  );
}
const filterGraph = chains.join(";");

if (dryRun) {
  console.log(JSON.stringify({ ok: true, dry_run: true, ...header, filter_graph: filterGraph }, null, 2));
  process.exit(0);
}

/* ------------------------------------------------------------------ run */

mkdirSync(dirname(outFile), { recursive: true });
const scriptName = `.burn_music_${process.pid}_${Date.now()}_${randomBytes(3).toString("hex")}.filter.txt`;
const scriptPath = resolve(dirname(outFile), scriptName);
writeFileSync(scriptPath, filterGraph, "utf8");

const inputArgs = ["-hide_banner", "-nostdin", "-y", "-i", videoFile];
for (const p of plan) {
  if (p.loop) inputArgs.push("-stream_loop", "-1");
  inputArgs.push("-i", p.audio);
}
const outputArgs = [
  "-map", "0:v:0",
  "-map", "[aout]",
  "-c:v", "copy",
  "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
  "-movflags", "+faststart",
  outFile,
];

let failure = null;
try {
  const runWith = (option) =>
    spawnSync(ffmpeg, [...inputArgs, option, scriptPath, ...outputArgs], {
      cwd: dirname(outFile),
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      timeout: Math.max(1, timeoutSec) * 1000,
    });
  let run = runWith("-/filter_complex");
  if (run.status !== 0 && /Unrecognized option|Option not found/i.test(run.stderr || "")) {
    run = runWith("-filter_complex_script");
  }
  if (run.error) throw new Error(run.error.message);
  if (run.status !== 0) {
    const tail = (run.stderr || "").trim().split(/\r?\n/).slice(-12).join("\n");
    throw new Error(`ffmpeg exited with ${run.status}${tail ? `\n${tail}` : ""}`);
  }
  const stat = statSync(outFile);
  if (!stat.isFile() || stat.size === 0) throw new Error("ffmpeg produced an empty output file");

  const outInfo = probe(outFile);
  const summary = {
    ok: true,
    video: videoFile,
    timeline: timelineFile,
    music: musicRoot,
    output: outFile,
    bytes: stat.size,
    out_duration_sec: outInfo.duration_sec,
    video_duration_sec: actual,
    duration_drift_sec:
      outInfo.duration_sec === null ? null : Number((outInfo.duration_sec - actual).toFixed(3)),
    has_voice: videoInfo.hasAudio,
    fade: header.fade,
    music_volume: musicVolume,
    duck: header.duck,
    tracks: header.tracks,
    skipped,
  };
  if (reportArg) {
    mkdirSync(dirname(reportArg), { recursive: true });
    writeFileSync(reportArg, JSON.stringify(summary, null, 2) + "\n", "utf8");
  }
  console.log(JSON.stringify(summary));
} catch (error) {
  rmSync(outFile, { force: true });
  failure = error;
} finally {
  rmSync(scriptPath, { force: true });
}

if (failure) fail(`music burn failed: ${failure.message}`, { ...header });
