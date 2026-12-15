/**
 * BGM mixing: put a music bed under a narration track with real ducking, then
 * normalize once (linear two-pass loudnorm) instead of letting a dynamic single-pass
 * normalizer pump the quiet passages up to dialogue level.
 *
 * Why this exists (see doc/editkin-mcp-使用心得.md 7.3.1):
 *   - editkin's master stage runs `loudnorm=I=-18:LRA=11:TP=-3` in dynamic mode, which
 *     lifts quiet music passages by ~15 dB, so a "0.42 volume" bed can end up as loud
 *     as the narration.
 *   - editkin's sidechain ducking only engages when the timeline has more than one
 *     voice clip; a video's own audio track counts as one, so a single-track film gets
 *     no ducking at all.
 * This module builds the FFmpeg graph directly:
 *
 *   [bgm] volume + fade  ─┐
 *                         ├─ sidechaincompress (key = narration) ─┐
 *   [voice] ──────────────┴───────────────────────────────────────┴─ amix ─ loudnorm ─ out
 *
 * The tool layer (workspace/tools/mix_bgm.mjs) does the two-pass measurement and the
 * post-render verification; everything here is pure string building + ffmpeg parsing
 * so it can be unit-tested or reused by other tools.
 */
import { ffmpeg, rmsProfile, speechRegions } from "./media.mjs";

const FMT = "aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo";

/** Round to milliseconds so the filter graph stays readable and reproducible. */
function sec(value) {
  return Number(Number(value).toFixed(3));
}

/**
 * Build the filter_complex body for a music bed under a video's own audio.
 *
 * `loudnorm` is the full filter string (pass 1 uses print_format=json, pass 2 carries
 * the measured_* values). Pass null to skip normalization and return the raw mix.
 */
export function buildMixFilter({
  duration,
  hasVoice,
  bgmVolume = 0.35,
  fade = 1.2,
  duck = true,
  duckThreshold = 0.025,
  duckRatio = 8,
  duckAttack = 25,
  duckRelease = 360,
  loudnorm = null
}) {
  const D = sec(duration);
  if (!(D > 0)) throw new Error(`mix duration must be positive, got ${duration}`);
  const F = sec(Math.max(0, Math.min(fade, D / 3)));
  const chains = [];

  const bgmTail = [`atrim=duration=${D}`, "asetpts=PTS-STARTPTS", `volume=${bgmVolume}`];
  if (F > 0) bgmTail.push(`afade=t=in:st=0:d=${F}`, `afade=t=out:st=${sec(D - F)}:d=${F}`);
  chains.push(`[1:a]${FMT},${bgmTail.join(",")}[bgmraw]`);

  let mix = "[bgmraw]";
  if (hasVoice) {
    // ffmpeg will not feed the same link label to two filters (sidechain key + mix),
    // so the narration is split explicitly.
    const voiceTail = duck ? ",asplit=2[voice][voicekey]" : "[voice]";
    chains.push(`[0:a]${FMT},atrim=duration=${D},asetpts=PTS-STARTPTS${voiceTail}`);
    if (duck) {
      chains.push(
        `[bgmraw][voicekey]sidechaincompress=threshold=${duckThreshold}:ratio=${duckRatio}` +
        `:attack=${duckAttack}:release=${duckRelease}:makeup=1[bgmduck]`
      );
      mix = "[bgmduck]";
    }
    chains.push(`[voice]${mix}amix=inputs=2:duration=first:normalize=0[mix]`);
    mix = "[mix]";
  }

  if (!loudnorm) return { filter: chains.join(";"), output: mix };
  chains.push(`${mix}${loudnorm}[aout]`);
  return { filter: chains.join(";"), output: "[aout]" };
}

export function loudnormPass1({ lufs = -15, tp = -1.5, lra = 11 } = {}) {
  return `loudnorm=I=${lufs}:TP=${tp}:LRA=${lra}:print_format=json`;
}

export function loudnormPass2({ lufs = -15, tp = -1.5, lra = 11, measured } = {}) {
  if (!measured) throw new Error("loudnormPass2 needs measured values from pass 1");
  return [
    `loudnorm=I=${lufs}:TP=${tp}:LRA=${lra}`,
    `measured_I=${measured.input_i}`,
    `measured_TP=${measured.input_tp}`,
    `measured_LRA=${measured.input_lra}`,
    `measured_thresh=${measured.input_thresh}`,
    `offset=${measured.target_offset}`,
    "linear=true",
    "print_format=summary"
  ].join(":");
}

/** Pull the JSON block loudnorm prints after `print_format=json` out of ffmpeg's stderr. */
export function extractLoudnormJson(stderr) {
  const text = String(stderr || "");
  const match = text.match(/\{[^{}]*"input_i"[\s\S]*?\}/);
  if (!match) throw new Error("loudnorm did not print a JSON report");
  return JSON.parse(match[0]);
}

/** Integrated loudness / true peak of a finished file (EBU R128, same as ffmpeg loudnorm). */
export function measureLoudness(file) {
  const r = ffmpeg(["-hide_banner", "-nostats", "-i", file, "-af", "loudnorm=print_format=json", "-f", "null", "-"]);
  const json = extractLoudnormJson(r.stderr);
  return {
    lufs: Number(json.input_i),
    tp: Number(json.input_tp),
    lra: Number(json.input_lra)
  };
}

function powerMeanDb(frames, from, to) {
  const win = frames.filter((f) => f.t >= from && f.t < to && Number.isFinite(f.db) && f.db > -120);
  if (!win.length) return null;
  const p = win.reduce((sum, f) => sum + 10 ** (f.db / 10), 0) / win.length;
  return 10 * Math.log10(p);
}

/**
 * Speech regions and pauses from the ORIGINAL narration (before mixing), so the pauses
 * are known to be music-only windows in the mixed film.
 */
export function narrationLayout(file, duration, { regionDb = -38, minPause = 0.6 } = {}) {
  const frames = rmsProfile(file);
  const regions = speechRegions(frames, { regionDb, minDur: 0.35, hangover: 0.18 });
  const gaps = [];
  let cursor = 0;
  for (const r of regions) {
    if (r.start - cursor >= minPause) gaps.push({ start: sec(cursor), end: sec(r.start) });
    cursor = Math.max(cursor, r.end);
  }
  if (duration - cursor >= minPause) gaps.push({ start: sec(cursor), end: sec(duration) });
  return { frames, regions, gaps };
}

/**
 * How far the music bed sits under the narration in the finished file:
 * mean level over pauses (music only) vs mean level over speech (voice + music).
 * A headroom of 12 dB or more means the bed is not competing with dialogue.
 */
export function bedHeadroom(file, { regions, gaps }) {
  const frames = rmsProfile(file);
  const speechParts = [];
  for (const r of regions) {
    const v = powerMeanDb(frames, r.start, r.end);
    if (v !== null) speechParts.push({ from: r.start, to: r.end, db: v, weight: Math.max(0.01, r.end - r.start) });
  }
  const bedParts = [];
  for (const g of gaps) {
    const v = powerMeanDb(frames, g.start, g.end);
    if (v !== null) bedParts.push({ from: g.start, to: g.end, db: v, weight: Math.max(0.01, g.end - g.start) });
  }
  const weighted = (parts) => {
    const total = parts.reduce((s, p) => s + p.weight, 0);
    if (!total) return null;
    const p = parts.reduce((s, x) => s + x.weight * 10 ** (x.db / 10), 0) / total;
    return 10 * Math.log10(p);
  };
  const speech = weighted(speechParts);
  const bed = weighted(bedParts);
  return {
    speech_mean_db: speech === null ? null : Number(speech.toFixed(2)),
    bed_mean_db: bed === null ? null : Number(bed.toFixed(2)),
    headroom_db: speech === null || bed === null ? null : Number((speech - bed).toFixed(2)),
    pauses: bedParts.map((p) => ({ from: p.from, to: p.to, db: Number(p.db.toFixed(2)) })),
    speech_windows: speechParts.length
  };
}
