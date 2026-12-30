/**
 * Burn post-production music cues into a finished MP4 according to a story JSON's
 * `post_production_music[]` timeline.
 *
 * Each cue's `start_sec` / `end_sec` are authored against the storyboard timeline
 * (the last cue's `end_sec`, or the sum of `shots[].duration`). The real MP4 is often a
 * little different (transitions shorten the cut, trims, re-renders), so every cue is
 * scaled by `video_duration / timeline_duration` before mixing:
 *
 *   actual_start = start_sec * scale,  actual_end = end_sec * scale
 *
 * Music files come from `<music>/<cue.id>/` — the audio file with the newest creation
 * time in that folder is used (so a regenerated take wins over older ones). A flat
 * `<music>/<cue.id>*.mp3` layout and `--id`-named folders also work.
 *
 *   node workspace/tools/burn_music_from_json.mjs \
 *        --json ./test_story13/最後一課_第一章第一節.json \
 *        --video ./test_story13/output/最後一課_第一章第一節/final.mp4 \
 *        --music ./test_story13/output/最後一課_第一章第一節/music
 *
 * Options:
 *   --json <file>            story JSON with post_production_music[] (required)
 *   --video <mp4>            input video (required)
 *   --music <dir>            music root; each cue reads <dir>/<cue.id>/ (required)
 *   --out <mp4>              output, default <video base>_music.mp4 next to the input
 *   --fade <sec>             fade-in / fade-out length per cue, default 1.2 (0 = none)
 *   --no-fade                disable fade-in / fade-out (same as --fade 0)
 *   --music-volume <0..2>    linear gain on the music, default 0.35 (~-9.1 dB)
 *   --loop / --no-loop       loop a cue whose file is shorter than its window, default on
 *   --duck / --no-duck       sidechain ducking under the video's own audio, default on
 *   --duck-threshold/ratio/attack/release   ducking tuning, same defaults as mix_bgm
 *   --id <id...>             only burn the given cue ids (repeat or comma separated)
 *   --timeline-duration <s>  override the authored timeline length used for scaling
 *   --report <file.json>     write the full summary
 *   --dry-run                print the scaled cue table and filter graph, render nothing
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, resolve } from "node:path";

import { boolArg, listArg, numArg, parseArgs, usage } from "../lib/args.mjs";
import { created, folderName } from "../lib/folders.mjs";
import { ffmpeg, probe } from "../lib/media.mjs";

const AUDIO_RE = /\.(mp3|wav|m4a|flac|ogg|aac)$/i;
const FMT = "aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo";

const r3 = (n) => Math.round(n * 1000) / 1000;

const args = parseArgs();
const usageLines = [
  "node workspace/tools/burn_music_from_json.mjs --json <story.json> --video <mp4> --music <dir>",
  "  [--out <mp4>] [--fade 1.2 | --no-fade] [--music-volume 0.35] [--duck | --no-duck] [--no-loop]",
  "  [--id <cue_id...>] [--timeline-duration <sec>] [--report mix.json] [--dry-run]"
];

const jsonArg = args.json ?? args._[0];
const videoArg = args.video ?? args._[1];
const musicArg = args.music ?? args._[2];
if (!jsonArg || jsonArg === true) usage("missing --json <story.json>", usageLines);
if (!videoArg || videoArg === true) usage("missing --video <mp4>", usageLines);
if (!musicArg || musicArg === true) usage("missing --music <dir>", usageLines);

const jsonFile = resolve(String(jsonArg));
const videoFile = resolve(String(videoArg));
const musicRoot = resolve(String(musicArg));
const outFile =
  args.out && args.out !== true
    ? resolve(String(args.out))
    : resolve(dirname(videoFile), `${basename(videoFile, extname(videoFile))}_music.mp4`);

if (!existsSync(jsonFile)) usage(`--json not found: ${jsonFile}`, usageLines);
if (!existsSync(videoFile)) usage(`--video not found: ${videoFile}`, usageLines);
if (!existsSync(musicRoot)) usage(`--music folder not found: ${musicRoot}`, usageLines);
if (outFile === videoFile) usage("--out must not overwrite --video", usageLines);

let story;
try {
  story = JSON.parse(readFileSync(jsonFile, "utf8"));
} catch (e) {
  usage(`cannot read ${jsonFile}: ${e.message}`, ["--json must point to a readable JSON file"]);
}
if (!Array.isArray(story?.post_production_music)) {
  usage(`${jsonFile} has no post_production_music[] array`, usageLines);
}

/* --------------------------------------------------------------- options */

const fadeArg = numArg(args, "fade", 1.2);
const fade = args["no-fade"] === true ? 0 : Math.max(0, fadeArg);
const musicVolume = numArg(args, "music-volume", numArg(args, "volume", 0.35));
const loopEnabled = boolArg(args, "loop", true);
const duck = boolArg(args, "duck", true);
const duckThreshold = numArg(args, "duck-threshold", 0.025);
const duckRatio = numArg(args, "duck-ratio", 8);
const duckAttack = numArg(args, "duck-attack", 25);
const duckRelease = numArg(args, "duck-release", 360);
const dryRun = boolArg(args, "dry-run", false);
const reportArg = args.report && args.report !== true ? resolve(String(args.report)) : null;

const requestedIds = listArg(args, "id");
const allIds = story.post_production_music.map((m) => m?.id).filter(Boolean);
const unknown = requestedIds.filter((id) => !allIds.includes(id));
if (unknown.length) {
  usage(`unknown music id(s): ${unknown.join(", ")}`, [`available: ${allIds.join(", ") || "(none)"}`]);
}
const targets = requestedIds.length
  ? story.post_production_music.filter((m) => requestedIds.includes(m.id))
  : story.post_production_music;

/* -------------------------------------------------------------- durations */

const videoInfo = probe(videoFile);
const actual = videoInfo.duration_sec;
if (!(actual > 0)) usage(`cannot read duration of ${videoFile}`, usageLines);

const maxEnd = Math.max(
  0,
  ...story.post_production_music.map((m) => Number(m?.end_sec)).filter((n) => Number.isFinite(n))
);
const shotsSum = Array.isArray(story.shots)
  ? story.shots.reduce((sum, s) => sum + (Number(s?.duration) || 0), 0)
  : 0;
const timelineTotal = numArg(args, "timeline-duration", maxEnd > 0 ? maxEnd : shotsSum);
if (!(timelineTotal > 0)) {
  usage("cannot determine the authored timeline length (no end_sec and no shot durations)", [
    "pass --timeline-duration <sec> explicitly"
  ]);
}
const scale = actual / timelineTotal;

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

/** Newest-created audio for this cue: <music>/<id>/ first, then flat <music>/<id>* files. */
function newestAudioFor(id) {
  const found = [];
  try {
    collectAudio(resolve(musicRoot, folderName(id)), 0, found);
  } catch {
    // unsafe id folder name; fall through to flat lookup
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
  const id = entry?.id;
  const startRaw = Number(entry?.start_sec);
  const endRaw = Number(entry?.end_sec);
  if (!id || !Number.isFinite(startRaw) || !Number.isFinite(endRaw)) {
    skipped.push({ id: id ?? null, reason: "missing id or start_sec/end_sec" });
    continue;
  }
  const start = r3(Math.max(0, Math.min(actual, startRaw * scale)));
  const end = r3(Math.max(0, Math.min(actual, endRaw * scale)));
  const dur = r3(end - start);
  if (dur <= 0.05) {
    skipped.push({ id, reason: "zero duration after scaling", start, end });
    continue;
  }
  const audio = newestAudioFor(id);
  if (!audio) {
    skipped.push({ id, reason: "no audio file", dir: resolve(musicRoot, folderName(id)) });
    continue;
  }
  const audioInfo = probe(audio.path);
  const audioDur = audioInfo.duration_sec ?? 0;
  const loop = loopEnabled && audioDur > 0 && audioDur < dur - 0.05;
  const cueFade = fade > 0 ? r3(Math.min(fade, dur / 2)) : 0;
  plan.push({
    id,
    start,
    end,
    dur,
    audio: audio.path,
    audioDuration: audioDur || null,
    loop,
    fade: cueFade,
    created: new Date(audio.created).toISOString(),
    sourceStart: startRaw,
    sourceEnd: endRaw,
    shots: Array.isArray(entry.shots) ? entry.shots : []
  });
}

const header = {
  json: jsonFile,
  video: videoFile,
  music: musicRoot,
  out: outFile,
  video_duration_sec: actual,
  timeline_duration_sec: timelineTotal,
  scale: Number(scale.toFixed(6)),
  has_voice: videoInfo.hasAudio,
  fade: fade > 0 ? { enabled: true, seconds: fade } : { enabled: false },
  music_volume: musicVolume,
  duck: duck && videoInfo.hasAudio,
  tracks: plan.map((p) => ({
    id: p.id,
    source_sec: [p.sourceStart, p.sourceEnd],
    scaled_sec: [p.start, p.end],
    duration_sec: p.dur,
    fade_sec: p.fade,
    audio: p.audio,
    audio_duration_sec: p.audioDuration,
    looped: p.loop,
    file_created_at: p.created
  })),
  skipped
};

if (!plan.length) {
  console.error(JSON.stringify({ ...header, error: "no music cues to burn" }, null, 2));
  process.exit(1);
}

/* ---------------------------------------------------------- filter graph */

const chains = [];
const musicLabels = [];
plan.forEach((p, idx) => {
  const input = idx + 1;
  const parts = [FMT, `atrim=duration=${p.dur}`, "asetpts=PTS-STARTPTS", `volume=${musicVolume}`];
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

const ffArgs = ["-hide_banner", "-nostdin", "-y", "-i", videoFile];
for (const p of plan) {
  if (p.loop) ffArgs.push("-stream_loop", "-1");
  ffArgs.push("-i", p.audio);
}
ffArgs.push(
  "-filter_complex", filterGraph,
  "-map", "0:v:0",
  "-map", "[aout]",
  "-c:v", "copy",
  "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
  "-movflags", "+faststart",
  outFile
);

if (dryRun) {
  console.log(JSON.stringify({ ...header, filter_graph: filterGraph, dry_run: true }, null, 2));
  process.exitCode = 0;
} else {
  mkdirSync(dirname(outFile), { recursive: true });
  const run = ffmpeg(ffArgs);
  if (run.status !== 0) {
    const tail = (run.stderr || "").trim().split(/\r?\n/).slice(-12).join("\n");
    console.error(JSON.stringify({ ...header, error: `ffmpeg failed (${run.status})`, stderr_tail: tail }, null, 2));
    process.exit(1);
  }
  const outInfo = probe(outFile);
  const summary = {
    ...header,
    rendered: true,
    out_duration_sec: outInfo.duration_sec,
    out_bytes: outInfo.bytes,
    duration_drift_sec:
      outInfo.duration_sec === null ? null : Number((outInfo.duration_sec - actual).toFixed(3)),
    output: outFile
  };
  if (reportArg) {
    mkdirSync(dirname(reportArg), { recursive: true });
    writeFileSync(reportArg, JSON.stringify(summary, null, 2) + "\n", "utf8");
  }
  console.log(JSON.stringify(summary, null, 2));
}
