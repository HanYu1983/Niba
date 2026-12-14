/**
 * Cut transitions for the concat tools.
 *
 * A transition is a self-contained entry in TRANSITIONS with two hooks:
 *
 *   overlapSec(cutIndex, durations)  running time the cut eats. 0 means the merged
 *                                    film is exactly as long as the sum of the clips,
 *                                    so the subtitle timeline does not move at all.
 *                                    A real crossfade would return -seconds.
 *   filter({ durations, hasAudio, seconds, canvas })
 *                                    the FFmpeg filter_complex body, plus the [label]
 *                                    that carries the joined video / audio.
 *
 * The concat tool and the subtitle timeline never branch on the effect name, so
 * adding a new transition is one object here and nothing else.
 *
 * Currently implemented: `dip` (fade out to black, fade in from black). It costs no
 * running time, which is why burned subtitles stay aligned.
 */

/** Smallest fade worth emitting; below this the filter is a no-op. */
const EPS = 1e-6;

/** 0.25 -> "0.25", 24 -> "24", 0 -> "0": FFmpeg-friendly, no exponent. */
function num(value) {
  return Number(value).toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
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
  const shape = [...geometry, ...rate, "format=yuv420p"].join(",");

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
  }
  // A crossfade would go here as:
  //   { id: "crossfade", overlapSec: () => -seconds, filter: xfadeFilter }
  // and `xfade` chains the clips pairwise instead of trimming them one by one; the
  // subtitle timeline then shifts automatically because it reads overlapSec.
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
export function timelineFromDurations(durations, effect) {
  const starts = [];
  let at = 0;
  for (let index = 0; index < durations.length; index++) {
    starts.push(at);
    if (index === durations.length - 1) break;
    at += durations[index] - effect.overlapSec(index, durations);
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
