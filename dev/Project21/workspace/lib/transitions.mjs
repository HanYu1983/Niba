/**
 * Cut transitions for the concat tools.
 *
 * A transition is a self-contained entry in TRANSITIONS with two hooks:
 *
 *   overlapSec(cutIndex, durations, seconds)
 *                                    running time the cut eats. 0 means the merged
 *                                    film is exactly as long as the sum of the clips,
 *                                    so the subtitle timeline does not move at all.
 *                                    A crossfade returns `seconds`: the next clip
 *                                    starts that much earlier and blends with the
 *                                    tail of the previous one.
 *   filter({ durations, hasAudio, seconds, canvas })
 *                                    the FFmpeg filter_complex body, plus the [label]
 *                                    that carries the joined video / audio.
 *
 * The concat tool and the subtitle timeline never branch on the effect name, so
 * adding a new transition is one object here and nothing else.
 *
 * Implemented:
 *   `dip`       fade out to black, fade in from black. Costs no running time.
 *   `crossfade` real cross-dissolve through `xfade` + `acrossfade`. Every cut eats
 *               `seconds`, so the film gets `seconds` shorter per cut and the
 *               subtitle timeline shifts with it automatically.
 */

/** Smallest fade worth emitting; below this the filter is a no-op. */
const EPS = 1e-6;

/** 0.25 -> "0.25", 24 -> "24", 0 -> "0": FFmpeg-friendly, no exponent. */
function num(value) {
  return Number(value).toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
}

/** Scale/pad every input onto the same canvas, same rate, same pixel format. */
function canvasShape(canvas) {
  const width = Math.round(canvas.width);
  const height = Math.round(canvas.height);
  const geometry = Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0
    ? [
        `scale=${width}:${height}:force_original_aspect_ratio=decrease`,
        `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black`,
        "setsar=1"
      ]
    : [];
  const rate = Number.isFinite(canvas.fps) && canvas.fps > 0 ? [`fps=${num(canvas.fps)}`] : [];
  return [...geometry, ...rate, "format=yuv420p", "settb=AVTB"].join(",");
}

/**
 * Fade the tail of every clip but the last, and the head of every clip but the first.
 * Back to back that is a dip to black at each cut, with no overlap and no time lost.
 *
 * Both sides are clamped to half the clip so a shot shorter than 2x the transition
 * never fades in and out at the same moment.
 */
function dipFilter({ durations, hasAudio, seconds, canvas }) {
  const chains = [];
  const shape = canvasShape(canvas);

  durations.forEach((duration, index) => {
    const d = num(duration);
    const fadeIn = index > 0 ? Math.min(seconds, duration / 2) : 0;
    const fadeOut = index < durations.length - 1 ? Math.min(seconds, duration / 2) : 0;
    // tpad + a second trim guarantees exactly `duration` seconds even when the stream
    // is a frame or two short; otherwise every cut would drift the subtitle timeline.
    const pad = Math.max(seconds, 0.5);
    // Filters are comma-joined, the output label is appended with no separator:
    // `...[v0]`, never `...,[v0]` (ffmpeg would read that as an empty filter name).
    const video = [
      `[${index}:v]trim=duration=${d}`,
      "setpts=PTS-STARTPTS",
      `tpad=stop_mode=clone:stop_duration=${num(pad)}`,
      `trim=duration=${d}`,
      shape,
      ...(fadeIn > EPS ? [`fade=t=in:st=0:d=${num(fadeIn)}`] : []),
      ...(fadeOut > EPS ? [`fade=t=out:st=${num(duration - fadeOut)}:d=${num(fadeOut)}`] : [])
    ];
    chains.push(`${video.join(",")}[v${index}]`);

    const fades = [
      ...(fadeIn > EPS ? [`afade=t=in:st=0:d=${num(fadeIn)}`] : []),
      ...(fadeOut > EPS ? [`afade=t=out:st=${num(duration - fadeOut)}:d=${num(fadeOut)}`] : [])
    ];
    const audio = hasAudio[index]
      ? [
          `[${index}:a]atrim=duration=${d}`,
          "asetpts=PTS-STARTPTS",
          "aresample=48000",
          "aformat=sample_fmts=fltp:channel_layouts=stereo",
          `apad=whole_dur=${d}`,
          ...fades
        ]
      : [
          "anullsrc=r=48000:cl=stereo",
          `atrim=duration=${d}`,
          "asetpts=PTS-STARTPTS",
          "aformat=sample_fmts=fltp:channel_layouts=stereo"
        ];
    chains.push(`${audio.join(",")}[a${index}]`);
  });

  const inputs = durations.map((_, index) => `[v${index}][a${index}]`).join("");
  chains.push(`${inputs}concat=n=${durations.length}:v=1:a=1[vout][aout]`);
  return { filter: chains.join(";"), video: "vout", audio: "aout" };
}

/**
 * How much time one cut eats for a crossfade. Clamped to half of the shorter neighbour
 * so a 0.4s pickup shot cannot request a 0.5s dissolve into itself.
 */
function crossfadeOverlap(index, durations, seconds = 0) {
  const a = Number(durations[index]);
  const b = Number(durations[index + 1]);
  const wanted = Number(seconds);
  if (!Number.isFinite(wanted) || wanted <= 0) return 0;
  const limit = Math.min(
    Number.isFinite(a) ? a / 2 : wanted,
    Number.isFinite(b) ? b / 2 : wanted
  );
  return Math.max(0, Math.min(wanted, limit));
}

/**
 * Real cross-dissolve: `xfade` chains the video pairwise, `acrossfade` does the same
 * for audio, so both sides are genuinely blended instead of fading against black.
 *
 * Each join shortens the running length by its own overlap, which is why the offset
 * fed to `xfade` is measured on the *accumulated* stream, not on the raw clips.
 */
function crossfadeFilter({ durations, hasAudio, seconds, canvas }) {
  const n = durations.length;
  const shape = canvasShape(canvas);
  const chains = [];

  durations.forEach((duration, index) => {
    const d = num(duration);
    // tpad + trim keeps every segment exactly `duration` long; otherwise a clip that is
    // a frame short would drift the xfade offsets and slide the subtitles off their shots.
    const pad = Math.max(seconds, 0.5);
    chains.push(
      [
        `[${index}:v]trim=duration=${d}`,
        "setpts=PTS-STARTPTS",
        `tpad=stop_mode=clone:stop_duration=${num(pad)}`,
        `trim=duration=${d}`,
        shape
      ].join(",") + `[v${index}]`
    );

    const audio = hasAudio[index]
      ? [
          `[${index}:a]atrim=duration=${d}`,
          "asetpts=PTS-STARTPTS",
          "aresample=48000",
          "aformat=sample_fmts=fltp:channel_layouts=stereo",
          `apad=whole_dur=${d}`
        ]
      : [
          "anullsrc=r=48000:cl=stereo",
          `atrim=duration=${d}`,
          "asetpts=PTS-STARTPTS",
          "aformat=sample_fmts=fltp:channel_layouts=stereo"
        ];
    chains.push(`${audio.join(",")}[a${index}]`);
  });

  if (n === 1) {
    return { filter: chains.join(";"), video: "v0", audio: "a0" };
  }

  // Video: [v0][v1]xfade -> [vx1], then [vx1][v2]xfade -> [vx2] ...
  // `acc` is the length of the stream built so far; the dissolve starts `overlap`
  // seconds before its end.
  let video = "v0";
  let acc = durations[0];
  for (let index = 1; index < n; index++) {
    const overlap = crossfadeOverlap(index - 1, durations, seconds);
    const offset = Math.max(0, acc - overlap);
    const label = `vx${index}`;
    chains.push(
      `[${video}][v${index}]xfade=transition=fade:duration=${num(overlap)}:offset=${num(offset)}[${label}]`
    );
    video = label;
    acc = acc + durations[index] - overlap;
  }

  // Audio: acrossfade must see the same overlap or the sound and picture split.
  let audio = "a0";
  for (let index = 1; index < n; index++) {
    const overlap = crossfadeOverlap(index - 1, durations, seconds);
    const label = `ax${index}`;
    chains.push(`[${audio}][a${index}]acrossfade=d=${num(overlap)}:c1=tri:c2=tri[${label}]`);
    audio = label;
  }

  return { filter: chains.join(";"), video, audio };
}

export const TRANSITIONS = {
  none: {
    id: "none",
    label: "硬切（不處理接縫）",
    defaultDuration: 0,
    overlapSec: () => 0,
    filter: null
  },
  dip: {
    id: "dip",
    label: "淡出黑 → 淡入（dip）",
    defaultDuration: 0.25,
    overlapSec: () => 0,
    filter: dipFilter
  },
  crossfade: {
    id: "crossfade",
    label: "交叉溶解（cross-dissolve）",
    defaultDuration: 0.5,
    overlapSec: crossfadeOverlap,
    filter: crossfadeFilter
  }
};

export const TRANSITION_IDS = Object.keys(TRANSITIONS);

/**
 * `--transition <name> --transition-dur <sec>` -> { effect, seconds }.
 * `seconds` may arrive as `true` from the argv parser when the flag has no value.
 */
export function resolveTransition(name, seconds) {
  const id = String(name ?? "none").trim().toLowerCase();
  const effect = TRANSITIONS[id];
  if (!effect) throw new Error(`unknown transition ${JSON.stringify(String(name))}`);
  const wanted = seconds === undefined || seconds === null || seconds === true || seconds === ""
    ? effect.defaultDuration
    : Number(seconds);
  if (!Number.isFinite(wanted) || wanted < 0) {
    throw new Error(`--transition-dur must be a non-negative number of seconds`);
  }
  return { effect, seconds: effect.id === "none" ? 0 : wanted };
}

/**
 * Where each clip lands in the merged film, and how long the film is.
 *
 * With an overlap of 0 this is plain cumulative time, i.e. exactly the old
 * `cueAt += clip.duration` loop. A transition that eats time at each cut (crossfade)
 * shifts every later start earlier here, and the SRT follows without extra code.
 */
export function timelineFromDurations(durations, effect, seconds = 0) {
  const starts = [];
  let at = 0;
  for (let index = 0; index < durations.length; index++) {
    starts.push(at);
    if (index === durations.length - 1) break;
    at += durations[index] - effect.overlapSec(index, durations, seconds);
  }
  const total = durations.length ? starts[starts.length - 1] + durations[durations.length - 1] : 0;
  return { starts, total };
}

/** Cue end: the next clip's start (last clip: end of film). No overlap, no gap. */
export function cueEndFor(starts, total, index) {
  return index < starts.length - 1 ? starts[index + 1] : total;
}

export function buildTransitionFilter({ durations, hasAudio, effect, seconds, canvas }) {
  if (!effect.filter) return null;
  return effect.filter({
    durations,
    hasAudio: hasAudio.map(Boolean),
    seconds,
    canvas: { width: canvas?.width, height: canvas?.height, fps: canvas?.fps }
  });
}
