/**
 * 从视频抽出参考音频，供 ComfyUI 语音克隆节点使用
 * （F5-TTS / ChatterBox / OmniVoice / VoxCPM2）。
 *
 * 输出一律为无损 WAV（单声道 / 24kHz 默认），避免 MP3 二次压缩损失音色细节。
 * -ss 放在 -i 之后做精准裁切，不会切到头尾的静音或别人的声音。
 *
 *   node workspace/tools/extract_audio.mjs --video input.mp4 --out ref.wav
 *   node workspace/tools/extract_audio.mjs --video input.mp4 --out ref.wav \
 *        --start 00:00:12 --duration 00:00:06
 *   node workspace/tools/extract_audio.mjs --video input.mp4 --out ref.wav \
 *        --start 12 --to 18 --sr 48000
 *   node workspace/tools/extract_audio.mjs --video input.mp4 --out ref.wav \
 *        --auto-voice                       # 自动挑最长的一段说话声（6~12 秒）
 *   node workspace/tools/extract_audio.mjs --from-json clips.json --outdir refs/ \
 *        --report refs/report.json          # 批量
 *   node workspace/tools/extract_audio.mjs --video input.mp4 --out ref.wav --dry-run
 *
 * 时间支持：12 / 12.5 / 00:12 / 00:00:12.5。--sr 0 表示保留源采样率。
 *
 * 抽完会做 3 项检查并写入报告：底噪/BGM 风险、片段长度是否够锁声线、
 * 以及是否需要填 Reference Text。加 --no-check 可跳过（省一次 ffmpeg 扫描）。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

import { boolArg, numArg, parseArgs, usage } from "../lib/args.mjs";
import { ffmpeg, probe, rmsProfile, speechRegions } from "../lib/media.mjs";

const args = parseArgs();
const usageLines = [
  "node workspace/tools/extract_audio.mjs --video <mp4> --out <wav>",
  "  [--start 00:00:12 --duration 00:00:06 | --start 12 --to 18 | --auto-voice]",
  "  [--sr 24000 (0=keep source)] [--channels 1] [--pcm pcm_s16le|pcm_s24le]",
  "  [--min-dur 3] [--max-dur 12] [--pad 0.15] [--region-db -38]",
  "  [--from-json clips.json --outdir refs/] [--no-check] [--dry-run] [--report report.json]"
];

if (args.help) {
  console.log(usageLines.join("\n"));
  process.exit(0);
}
const fromJson = args["from-json"] ? resolve(String(args["from-json"])) : null;
if (!fromJson && (!args.video || !args.out)) usage("missing --video / --out (or --from-json)", usageLines);

/** 12 / 00:12 / 00:00:12.5 -> seconds; null means "not specified". */
function parseTime(value, label) {
  if (value === undefined || value === null || value === true) return null;
  const s = String(value).trim();
  if (!s) return null;
  if (/^\d+(?:\.\d+)?$/.test(s)) return Number(s);
  const parts = s.split(":");
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+(?:\.\d+)?$/.test(p))) {
    throw new Error(`--${label} 时间格式无效: ${s}（支持 12 / 00:12 / 00:00:12.5）`);
  }
  let sec = 0;
  for (const p of parts) sec = sec * 60 + Number(p);
  return sec;
}

const secArg = (n) => String(Number(n.toFixed(3)));
const showTime = (n) => (n === null ? "full" : `${n.toFixed(2)}s`);

const defaults = {
  sr: numArg(args, "sr", 24000),
  channels: numArg(args, "channels", 1),
  pcm: String(args.pcm ?? "pcm_s16le"),
  start: parseTime(args.start, "start"),
  duration: parseTime(args.duration ?? args.dur, "duration"),
  to: parseTime(args.to, "to"),
  autoVoice: boolArg(args, "auto-voice", false),
  minDur: numArg(args, "min-dur", 3),
  maxDur: numArg(args, "max-dur", 12),
  pad: numArg(args, "pad", 0.15),
  regionDb: numArg(args, "region-db", -38),
  check: boolArg(args, "check", true),
  dryRun: boolArg(args, "dry-run", false)
};
if (defaults.duration !== null && defaults.to !== null) {
  usage("--duration and --to are mutually exclusive", usageLines);
}

/** 用现有的 RMS 语音检测，挑最长的一段说话声作为参考片段。 */
function pickVoice(video, { minDur, maxDur, pad, regionDb }) {
  const frames = rmsProfile(video);
  const regions = speechRegions(frames, {
    regionDb,
    minDur: Math.max(0.3, minDur - 2 * pad),
    hangover: 0.2
  });
  if (!regions.length) return null;
  const best = regions.reduce((a, b) => (b.end - b.start > a.end - a.start ? b : a));
  let start = Math.max(0, best.start - pad);
  let end = best.end + pad;
  if (end - start > maxDur) {
    const mid = (best.start + best.end) / 2;
    start = Math.max(0, mid - maxDur / 2);
    end = start + maxDur;
  }
  return { start, end, detected: best, candidates: regions.length };
}

/**
 * 参考音频的 3 项检查：底噪/BGM、片段长度、Reference Text 提醒。
 * 底噪用 RMS 的第 10 百分位估计；高底噪通常意味着配乐或环境音没去掉。
 */
function checks(wav, duration, { check }) {
  const warnings = [];
  let noiseFloorDb = null;
  if (check) {
    const frames = rmsProfile(wav).map((f) => f.db).filter(Number.isFinite).sort((a, b) => a - b);
    if (frames.length) {
      noiseFloorDb = Number(frames[Math.floor(frames.length * 0.1)].toFixed(1));
      if (noiseFloorDb > -45) {
        warnings.push(
          `底噪估计 ${noiseFloorDb} dBFS 偏高，可能混有 BGM/环境音/混响；建议先做人声分离（UVR5、Adobe Podcast）或 ComfyUI 降噪节点，否则克隆结果容易有「水下感」或怪底噪。`
        );
      }
    } else {
      warnings.push("无法从音频测量底噪（ffmpeg astats 无输出），请自己听一遍确认没有背景音。");
    }
  }
  if (duration < 5) {
    warnings.push(`片段只有 ${duration.toFixed(1)}s，Zero-shot 模型可能锁不稳声线；尽量凑到 6~12s 的连续纯人声。`);
  } else if (duration < 6) {
    warnings.push(`片段 ${duration.toFixed(1)}s 可以尝试，但 6~12s 的连续纯人声会让声线稳定很多。`);
  } else if (duration > 12) {
    warnings.push(`片段 ${duration.toFixed(1)}s 偏长，建议裁到 6~12s 的连续纯人声（同一人的多句可拼接）再喂给克隆节点。`);
  }
  warnings.push(
    "Reference Text：F5-TTS 需填这段音频实际说的字；字打错容易跳字或怪腔。OmniVoice / ChatterBox 等较新节点可省略或走 ASR 自动辨识。"
  );
  return { noise_floor_db: noiseFloorDb, warnings };
}

function runOne(raw, opts) {
  const videoRaw = raw.video ?? raw.input;
  if (!videoRaw) throw new Error("missing video path");
  const outRaw = raw.out ?? raw.output;
  if (!outRaw) throw new Error("missing out path");
  const video = resolve(String(videoRaw));
  const out = resolve(String(outRaw));
  if (!existsSync(video)) throw new Error(`video not found: ${video}`);

  let start = raw.start !== undefined ? parseTime(raw.start, "start") : opts.start;
  let duration = raw.duration !== undefined ? parseTime(raw.duration, "duration") : opts.duration;
  let to = raw.to !== undefined ? parseTime(raw.to, "to") : opts.to;
  if (duration !== null && to !== null) throw new Error("--duration and --to are mutually exclusive");
  if (start !== null && start < 0) throw new Error("--start must be >= 0");

  const autoVoice = raw.autoVoice !== undefined ? Boolean(raw.autoVoice) : opts.autoVoice;
  let voice = null;
  if (autoVoice) {
    voice = pickVoice(video, opts);
    if (!voice) throw new Error(`no speech region detected in ${video}（可调低 --region-db 或 --min-dur）`);
    start = voice.start;
    to = voice.end;
    duration = null;
  }

  const sr = raw.sr !== undefined ? Number(raw.sr) : opts.sr;
  const channels = raw.channels !== undefined ? Number(raw.channels) : opts.channels;
  const pcm = raw.pcm ? String(raw.pcm) : opts.pcm;
  const doCheck = opts.check && raw.check !== false;

  const cmd = ["-hide_banner", "-nostdin", "-y", "-i", video];
  // -ss after -i: precise seek, avoids cutting into silence or another speaker.
  if (start !== null && start > 0) cmd.push("-ss", secArg(start));
  if (duration !== null) {
    if (duration <= 0) throw new Error("--duration must be > 0");
    cmd.push("-t", secArg(duration));
  } else if (to !== null) {
    if (to <= (start ?? 0)) throw new Error("--to must be greater than --start");
    cmd.push("-t", secArg(to - (start ?? 0)));
  }
  cmd.push("-vn", "-ac", String(channels));
  if (sr > 0) cmd.push("-ar", String(sr));
  cmd.push("-c:a", pcm, out);

  if (opts.dryRun) {
    return { video, out, command: `ffmpeg ${cmd.join(" ")}`, dry_run: true };
  }

  mkdirSync(dirname(out), { recursive: true });
  const run = ffmpeg(cmd);
  if (run.status !== 0) {
    const tail = (run.stderr || "").trim().split(/\r?\n/).slice(-12).join("\n");
    throw new Error(`ffmpeg extract failed (${run.status})\n${tail}`);
  }

  const info = probe(out);
  const durationSec = info.duration_sec ?? 0;
  return {
    video,
    out,
    command: `ffmpeg ${cmd.join(" ")}`,
    cut: { start: showTime(start), duration: showTime(duration ?? (to !== null ? to - (start ?? 0) : null)) },
    auto_voice: voice
      ? { start: secArg(voice.start), end: secArg(voice.end), candidates: voice.candidates }
      : null,
    output: {
      sample_rate: sr > 0 ? sr : "source",
      channels,
      pcm,
      duration_sec: durationSec,
      bytes: info.bytes
    },
    checks: checks(out, durationSec, { check: doCheck })
  };
}

let clips;
if (fromJson) {
  const parsed = JSON.parse(readFileSync(fromJson, "utf8"));
  const list = Array.isArray(parsed) ? parsed : parsed.clips ?? [];
  if (!Array.isArray(list) || !list.length) usage(`no clips in ${fromJson}`, usageLines);
  const outdir = args.outdir ? resolve(String(args.outdir)) : null;
  clips = list.map((item) => ({
    ...item,
    out: item.out ?? item.output
      ? resolve(String(item.out ?? item.output))
      : resolve(outdir ?? dirname(fromJson), `${String(item.label ?? item.video ?? "clip").replace(/\.[^.]+$/, "")}.wav`)
  }));
} else {
  clips = [{ video: args.video, out: args.out }];
}

const results = [];
for (const clip of clips) {
  try {
    const r = runOne(clip, defaults);
    results.push({ ...r, status: "ok" });
    if (r.dry_run) console.log(r.command);
    else {
      console.log(`${r.out}  (${r.output.duration_sec}s, ${r.output.bytes} bytes)`);
      for (const w of r.checks.warnings) console.log(`  warning: ${w}`);
    }
  } catch (err) {
    results.push({ video: clip.video, out: clip.out, status: "error", error: String(err.message ?? err) });
    console.error(`failed: ${clip.video ?? "?"} — ${err.message ?? err}`);
    process.exitCode = 1;
  }
}

const summary = {
  count: results.length,
  ok: results.filter((r) => r.status === "ok").length,
  failed: results.filter((r) => r.status === "error").length,
  results
};
console.log(JSON.stringify(summary, null, 2));
if (args.report) {
  const reportPath = resolve(String(args.report));
  mkdirSync(dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, JSON.stringify(summary, null, 2), "utf8");
  console.log(`report: ${reportPath}`);
}
