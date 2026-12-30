/**
 * Concatenate clips listed in a render_jobs.json into one film.
 *
 *   node workspace/tools/concat_videos_from_report.mjs .\test_story5\output\video\render_jobs.json
 *   node workspace/tools/concat_videos_from_report.mjs --jobs ... --reencode
 *   node workspace/tools/concat_videos_from_report.mjs --jobs ... --from shot_1_1 --to shot_2_1 --out .\final.mp4
 *
 * For each shot id this looks under the jobs' output root for the folder with the newest
 * creation time (`<id>` or `<id>_...` / `<id>-...`), then takes the newest video file inside it.
 * Order comes from the jobs' shots[] array (the order the jobs were submitted).
 * Stream copy is the default; --reencode forces H.264/AAC when a join drifts.
 *
 * --transition <name> adds a cut transition and always re-encodes; --transition-dur <sec>
 * overrides its length. Transitions that consume running time at a cut report it through
 * `overlapSec`, so the subtitle timeline below is built from the shifted starts and stays
 * aligned; `dip` costs no time, `crossfade` eats `seconds` at every cut.
 * A bare `--transition` means the default effect (`dip`); `--transition none` is a hard cut.
 * Available names live in workspace/lib/transitions.mjs (see TRANSITIONS); the list is
 * printed on an unknown name.
 *
 *   --transition crossfade --transition-dur 0.5     # 交叉溶解，每個接縫吃 0.5s
 *
 * There is no separate "remapped SRT": cue times are derived from the transition-aware
 * timeline below, so switching --transition rewrites the SRT correctly by construction.
 *
 * The merged file is probed after the join and its length compared with the planned
 * timeline: `duration_drift_sec` in the summary is the difference, and a warning is
 * printed when it is large enough to push the burned subtitles off their shots.
 *
 * Every selected clip is probed for its real duration. Dialog timing is built from those
 * durations, so each shot's subtitle starts and ends exactly on its clip. A simple YouTube
 * SRT (`<out>.<lang>.srt`) is written next to the merged video by default; --srt <file>
 * changes the path, --lang changes the tag, --max-line sets wrap width, and --no-srt
 * disables it. Skipped clips never consume subtitle time.
 *
 * The same transition-aware timeline also drives the music cues: every clip whose story
 * shot has a non-empty `music_prompt` (and that is not a "No music"/"None" placeholder)
 * gets a window `{ id, start_sec, end_sec, prompt, volume, ... }`. The windows are written to
 * `<out>.music.json` (`--music-timeline <file>` changes the path, --no-music-timeline
 * disables it), with `music_dir` pointing at `output/<story>/music` (override with
 * `--music-dir <dir>`). Because the timeline is built from the clips that actually made
 * it into the film, a shot ignored in the editor never contributes a music window.
 * `volume` is the shot's relative `music_volume` (0–2, default 1); the burn tool multiplies
 * it with the global `--music-volume`.
 *
 * A cue normally fills its own shot's slot on the timeline, but music is allowed to outlast
 * the shot: when the shot's `music_duration` is longer than its slot (e.g. a 30s track on a
 * 10s shot) the window is extended to `start + music_duration`, so the track keeps playing
 * across the following shots. It stops at whichever comes first: the track running out,
 * the next music cue's start (that cue takes over), or the end of the film. `shot_end_sec`
 * records where the shot itself ends, so consumers can tell an extended cue from a
 * single-shot one.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, resolve } from "node:path";

import { boolArg, numArg, parseArgs, usage } from "../lib/args.mjs";
import { created, folderName, newestOwnedFolder } from "../lib/folders.mjs";
import { concat, concatWithTransition, probe } from "../lib/media.mjs";
import { toSrt } from "../lib/subtitle.mjs";
import { cueEndFor, resolveTransition, timelineFromDurations, TRANSITION_IDS } from "../lib/transitions.mjs";

const VIDEO_RE = /\.(mp4|webm|mov|mkv)$/i;
const args = parseArgs();

const jobsArg = args.jobs ?? args.json ?? args.report ?? args._[0];
if (!jobsArg || jobsArg === true) {
  usage("missing --jobs <render_jobs.json>", [
    "usage: node workspace/tools/concat_videos_from_report.mjs --jobs <render_jobs.json> [--out <file>] [--reencode] [--transition <name>] [--transition-dur <sec>] [--srt <file>|--no-srt] [--music-timeline <file>|--no-music-timeline] [--music-dir <dir>]"
  ]);
}

const jobsFile = resolve(String(jobsArg));
let jobs;
try {
  jobs = JSON.parse(readFileSync(jobsFile, "utf8"));
} catch (e) {
  usage(`cannot read ${jobsFile}: ${e.message}`, ["--jobs must point to a readable render_jobs.json"]);
}
if (!Array.isArray(jobs?.shots)) {
  usage(`${jobsFile} has no shots[] array`, ["expected the render_jobs.json written by generate_videos_from_json.mjs"]);
}
// Use every job id, not just the selected range, so overlapping ids cannot
// steal another shot's folder.
const knownShotIds = jobs.shots.map((s) => s?.id).filter(Boolean);

const rootArg = args.root ?? args.output ?? args["output-root"];
const outputRoot = rootArg && rootArg !== true ? resolve(String(rootArg)) : resolve(String(jobs.output ?? dirname(jobsFile)));
const out = resolve(String(args.out ?? resolve(outputRoot, "merged.mp4")));
const reencodeArg = boolArg(args, "reencode", false);
const dryRun = boolArg(args, "dry-run", false);

// `--transition` alone means "the default simple effect"; `none` is an explicit hard cut.
// Unknown names are a usage error, so a typo can never silently produce a hard cut film.
const transitionName = args.transition === undefined
  ? "none"
  : args.transition === true
    ? "dip"
    : String(args.transition);
let transition;
try {
  transition = resolveTransition(transitionName, args["transition-dur"]);
} catch (e) {
  usage(e.message, [`available transitions: ${TRANSITION_IDS.join(", ")}`]);
}

const lang = String(args.lang ?? "zh-Hant");
const writeSrt = boolArg(args, "srt", true);
const maxLine = numArg(args, "max-line", 20);
const srtArg = args.srt && args.srt !== true && !["false", "0", "no", "off"].includes(String(args.srt).toLowerCase())
  ? resolve(String(args.srt))
  : null;
let srtFile = srtArg ?? resolve(dirname(out), `${basename(out, extname(out))}.${lang}.srt`);
if (!/\.srt$/i.test(srtFile)) srtFile += ".srt";

const writeMusicTimeline = boolArg(args, "music-timeline", true);
const musicTimelineRaw = args["music-timeline"];
const musicTimelineArg = musicTimelineRaw && musicTimelineRaw !== true
  && !["false", "0", "no", "off"].includes(String(musicTimelineRaw).toLowerCase())
  ? resolve(String(musicTimelineRaw))
  : null;
let musicTimelineFile = musicTimelineArg ?? resolve(dirname(out), `${basename(out, extname(out))}.music.json`);
if (!/\.json$/i.test(musicTimelineFile)) musicTimelineFile += ".json";
const musicDirArg = args["music-dir"] && args["music-dir"] !== true ? resolve(String(args["music-dir"])) : null;

// Jobs only carry prompts; the authored dialog lives in the story JSON recorded by
// generate_videos_from_json.mjs. Fall back to per-shot dialog if a newer jobs file has it.
const storyShots = new Map();
let storyFile = null;
if (jobs.json && jobs.json !== true) {
  const candidate = resolve(dirname(jobsFile), String(jobs.json));
  if (existsSync(candidate)) {
    try {
      const story = JSON.parse(readFileSync(candidate, "utf8"));
      for (const s of story?.shots ?? []) if (s?.id) storyShots.set(String(s.id), s);
      storyFile = candidate;
    } catch (e) {
      console.error(`warning: cannot read story ${candidate}: ${e.message}`);
    }
  } else {
    console.error(`warning: story file not found: ${candidate}`);
  }
}

function dialogFor(shot) {
  const own = shot?.dialog;
  if (own !== undefined && own !== null && String(own).trim()) return String(own).trim();
  const s = storyShots.get(String(shot?.id));
  return s?.dialog !== undefined && s?.dialog !== null ? String(s.dialog).trim() : "";
}

// Same rule as generate_music_from_json_v2.mjs: empty prompt or a "No music"/"None"/"N/A"
// placeholder means the shot has no music.
const NO_MUSIC_RE = /^\s*(?:no\s+music|none|n\/?a)\b/i;

function musicPromptFor(shot) {
  const own = typeof shot?.music_prompt === "string" ? shot.music_prompt.trim() : "";
  const s = storyShots.get(String(shot?.id));
  const authored = typeof s?.music_prompt === "string" ? s.music_prompt.trim() : "";
  const prompt = own || authored;
  if (!prompt || NO_MUSIC_RE.test(prompt)) return "";
  return prompt;
}

function musicDurationFor(shot) {
  const s = storyShots.get(String(shot?.id));
  for (const value of [s?.music_duration, shot?.music_duration]) {
    const n = Number(value);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 0;
}

// Per-shot relative music gain (0–2, default 1 = follow the global master volume; 0 = mute).
// 0 is a meaningful value, so check the raw field instead of truthiness.
function musicVolumeFor(shot) {
  const s = storyShots.get(String(shot?.id));
  for (const value of [s?.music_volume, shot?.music_volume]) {
    if (value === undefined || value === null) continue;
    const n = Number(value);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return 1;
}

// Music files live next to the story: output/<story base>/music/<shot id>/ (the same
// folder the editor generates into). --music-dir overrides it for relocated outputs.
const musicRoot = musicDirArg
  ?? (storyFile
    ? resolve(dirname(storyFile), "output", basename(storyFile, extname(storyFile)), "music")
    : null);

let shots = jobs.shots;
if (args.from && args.from !== true) {
  const idx = shots.findIndex((s) => s.id === String(args.from));
  if (idx < 0) usage(`--from ${args.from} is not in the jobs`, ["available: " + shots.map((s) => s.id).join(", ")]);
  shots = shots.slice(idx);
}
if (args.to && args.to !== true) {
  const idx = shots.findIndex((s) => s.id === String(args.to));
  if (idx < 0) usage(`--to ${args.to} is not in the jobs`, ["available: " + shots.map((s) => s.id).join(", ")]);
  shots = shots.slice(0, idx + 1);
}

/** Newest folder owned by this shot id, never another overlapping id. */
const newestDirFor = (id) => newestOwnedFolder(outputRoot, id, knownShotIds);

function newestVideo(dir) {
  if (!dir || !existsSync(dir)) return null;
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && VIDEO_RE.test(e.name))
    .map((e) => {
      const file = resolve(dir, e.name);
      try {
        return { file, stat: statSync(file) };
      } catch {
        return null;
      }
    })
    .filter((r) => r && r.stat.size > 0)
    .sort((a, b) => created(b.stat) - created(a.stat) || b.stat.mtimeMs - a.stat.mtimeMs)[0]?.file ?? null;
}

const clips = [];
const skipped = [];
for (const shot of shots) {
  const id = shot?.id;
  if (!id) {
    skipped.push({ id: null, reason: "no id in jobs entry" });
    continue;
  }
  let dir;
  try {
    dir = newestDirFor(id);
  } catch (e) {
    skipped.push({ id, reason: e.message });
    continue;
  }
  if (!dir) {
    skipped.push({ id, reason: "no folder for id", root: outputRoot });
    continue;
  }
  const file = newestVideo(dir);
  if (!file) {
    skipped.push({ id, reason: "no video file in newest folder", dir });
    continue;
  }
  clips.push({ id, dir, file, shot });
}

/* ------------------------------------------- real durations -> subtitle timeline */

let clipsTotal = 0;
let probeFallbacks = 0;
for (const clip of clips) {
  const info = probe(clip.file);
  clip.info = info;
  const actual = Number(info.duration_sec);
  if (Number.isFinite(actual) && actual > 0) {
    clip.duration = actual;
    clip.duration_source = "actual";
  } else {
    const planned = Number(clip.shot?.duration_sec ?? clip.shot?.duration);
    clip.duration = Number.isFinite(planned) && planned > 0 ? planned : 0;
    clip.duration_source = clip.duration ? "planned-fallback" : "unknown";
    probeFallbacks++;
    console.error(
      `warning: cannot probe ${clip.file}; ` +
        (clip.duration ? `using planned ${clip.duration}s` : "subtitle timing may be wrong")
    );
  }
  clipsTotal += clip.duration;
}

/* ------------------------------------------- transition-aware timeline */

// A transition needs at least one cut; a single clip is always a plain copy/encode.
const withTransition = clips.length > 1 && transition.effect.id !== "none";
if (!withTransition && transition.effect.id !== "none") {
  console.error(`warning: --transition ${transition.effect.id} ignored, there are only ${clips.length} clip(s)`);
}
if (withTransition && !(transition.seconds > 0)) {
  usage(`--transition ${transition.effect.id} needs a positive --transition-dur`, [
    `e.g. --transition ${transition.effect.id} --transition-dur 0.3`
  ]);
}
// The filter graph can only cut on frame boundaries, so a 6.58s clip becomes 158 frames
// (6.5833s). Round the durations onto the frame grid *before* timing the subtitles, or
// every clip's rounded-up last frame accumulates and slides the cues off their shots.
if (withTransition) {
  const fps = Number(clips[0]?.info?.fps);
  if (Number.isFinite(fps) && fps > 0) {
    clipsTotal = 0;
    for (const clip of clips) {
      const frames = Math.round(clip.duration * fps);
      if (frames > 0) {
        clip.duration = frames / fps;
        clip.info = { ...clip.info, duration_sec: clip.duration };
      }
      clipsTotal += clip.duration;
    }
  }
}
// `overlapSec` is the only thing that can move the timeline: 0 (dip) keeps the film
// exactly as long as the clips, a positive value (crossfade) shortens it at every cut.
const timeline = timelineFromDurations(clips.map((c) => c.duration), transition.effect, transition.seconds);
const expectedTotal = timeline.total;
const overlapTotal = Number((clipsTotal - expectedTotal).toFixed(3));
const reencode = reencodeArg || withTransition;

const r3 = (n) => Math.round(n * 1000) / 1000;

const cues = [];
clips.forEach((clip, index) => {
  const text = dialogFor(clip.shot);
  if (!text) return;
  cues.push({
    seg: clip.id,
    start: timeline.starts[index],
    end: cueEndFor(timeline.starts, expectedTotal, index),
    text
  });
});

// Music windows follow the exact same transition-aware timeline as the subtitle cues.
// `clips` only holds shots that actually made it into the film (ignored shots are not in
// the jobs/stage), so an ignored shot with music never produces a window here.
//
// First collect the shots that own a cue, then resolve each window: it starts on the
// shot's slot and runs for at least the slot, but a track longer than the shot
// (`music_duration` > slot) keeps going across the following shots until it runs out,
// the next cue starts, or the film ends.
const rawMusicCues = [];
clips.forEach((clip, index) => {
  const prompt = musicPromptFor(clip.shot);
  if (!prompt) return;
  const start = timeline.starts[index];
  const shotEnd = cueEndFor(timeline.starts, expectedTotal, index);
  let folder = clip.id;
  try {
    folder = folderName(clip.id);
  } catch {
    // unsafe id: fall back to the raw id for the summary
  }
  rawMusicCues.push({
    id: clip.id,
    shot_id: clip.id,
    folder,
    start,
    shotEnd,
    prompt,
    musicDuration: musicDurationFor(clip.shot),
    volume: musicVolumeFor(clip.shot)
  });
});

const musicCues = rawMusicCues.map((cue, cueIndex) => {
  const next = rawMusicCues[cueIndex + 1];
  const naturalEnd = cue.musicDuration > 0 ? cue.start + cue.musicDuration : cue.shotEnd;
  const wantedEnd = Math.max(cue.shotEnd, naturalEnd);
  const limit = next ? next.start : expectedTotal;
  const end = Math.min(wantedEnd, limit, expectedTotal);
  return {
    id: cue.id,
    shot_id: cue.shot_id,
    folder: cue.folder,
    start_sec: r3(cue.start),
    end_sec: r3(end),
    duration_sec: r3(Math.max(0, end - cue.start)),
    shot_end_sec: r3(cue.shotEnd),
    prompt: cue.prompt,
    music_duration: cue.musicDuration || null,
    volume: cue.volume
  };
});

const musicTimeline = writeMusicTimeline && musicCues.length
  ? {
      version: 1,
      generated_at: new Date().toISOString(),
      video: out,
      jobs: jobsFile,
      story: storyFile,
      music_dir: musicRoot,
      transition: withTransition
        ? { id: transition.effect.id, seconds: transition.seconds }
        : { id: "none", seconds: 0 },
      expected_duration_sec: Number(expectedTotal.toFixed(3)),
      cues: musicCues
    }
  : null;

const srt = writeSrt && cues.length ? toSrt(cues, { maxLine }) : null;

console.log(
  JSON.stringify(
    {
      jobs: jobsFile,
      root: outputRoot,
      output: out,
      clips: clips.length,
      skipped: skipped.length,
      mode: withTransition ? `transition:${transition.effect.id}` : reencode ? "reencode" : "copy",
      transition: withTransition
        ? { id: transition.effect.id, seconds: transition.seconds, overlap_total_sec: overlapTotal }
        : { id: "none", seconds: 0, overlap_total_sec: 0 },
      total_mb: Number((clips.reduce((n, c) => n + statSync(c.file).size, 0) / 1048576).toFixed(1)),
      clips_duration_sec: Number(clipsTotal.toFixed(3)),
      expected_duration_sec: Number(expectedTotal.toFixed(3)),
      cues: cues.length,
      music_cues: musicCues.length,
      music_dir: musicRoot,
      probe_fallbacks: probeFallbacks,
      story: storyFile,
      first: clips[0]?.id ?? null,
      last: clips.at(-1)?.id ?? null,
      ...(dryRun
        ? { dry_run: true, srt: null, music_timeline: null }
        : { srt: srt ? srtFile : null, music_timeline: musicTimeline ? musicTimelineFile : null })
    },
    null,
    2
  )
);

if (!clips.length) {
  console.error("no clips found to concatenate");
  process.exitCode = 2;
} else if (dryRun) {
  for (const c of clips) console.log(`${c.id} -> ${c.dir} -> ${c.file}`);
  process.exitCode = skipped.length || probeFallbacks ? 1 : 0;
} else {
  const list = resolve(dirname(out), `${basename(out, extname(out))}_concat.txt`);
  // A transition cannot be expressed through the concat demuxer, so it goes through a
  // filter_complex that rebuilds every clip at its probed length; otherwise keep the
  // (fast) stream copy unless the caller asked for a re-encode.
  const info = withTransition
    ? concatWithTransition({
        files: clips.map((c) => c.file),
        infos: clips.map((c) => c.info),
        out,
        effect: transition.effect,
        seconds: transition.seconds
      })
    : concat({ files: clips.map((c) => c.file), out, listFile: list, reencode });

  if (srt) {
    mkdirSync(dirname(srtFile), { recursive: true });
    writeFileSync(srtFile, srt, "utf8");
  }
  if (musicTimeline) {
    mkdirSync(dirname(musicTimelineFile), { recursive: true });
    writeFileSync(musicTimelineFile, JSON.stringify(musicTimeline, null, 2) + "\n", "utf8");
  }

  // The subtitles were timed against `expectedTotal`; if the encoder drifted away from
  // it, later cues slide off their shots. Report it instead of hiding it.
  const drift = Number((Number(info.duration_sec ?? 0) - expectedTotal).toFixed(3));
  const tolerance = Math.max(0.15, transition.seconds);
  if (Math.abs(drift) > tolerance) {
    console.error(
      `warning: merged length ${info.duration_sec}s vs planned ${expectedTotal.toFixed(3)}s ` +
        `(drift ${drift}s); subtitles may drift toward the end`
    );
  }

  console.log(
    JSON.stringify(
      {
        output: out,
        list: withTransition ? null : list,
        srt: srt ? srtFile : null,
        music_timeline: musicTimeline ? musicTimelineFile : null,
        cues: cues.length,
        music_cues: musicCues.length,
        mode: withTransition ? `transition:${transition.effect.id}` : reencode ? "reencode" : "copy",
        transition: withTransition
          ? { id: transition.effect.id, seconds: transition.seconds, overlap_total_sec: overlapTotal }
          : { id: "none", seconds: 0, overlap_total_sec: 0 },
        clips_duration_sec: Number(clipsTotal.toFixed(3)),
        expected_duration_sec: Number(expectedTotal.toFixed(3)),
        duration_drift_sec: drift,
        mb: Number((info.bytes / 1048576).toFixed(2)),
        duration_sec: info.duration_sec,
        resolution: `${info.width}x${info.height}`,
        fps: info.fps,
        first_clip: basename(clips[0].file),
        last_clip: basename(clips.at(-1).file),
        skipped
      },
      null,
      2
    )
  );
  process.exitCode = skipped.length || probeFallbacks ? 1 : 0;
}
