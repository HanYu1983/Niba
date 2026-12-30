/**
 * Generate per-shot music from a story.json v2 whose shots[] carry `music_prompt`
 * and `music_duration`.
 *
 * Each target shot is submitted to ComfyUI `music_gen` (MiniMax Music 3, instrumental):
 *   <output>/<shot.id>/<shot.id>_00001_.mp3
 *
 *   node workspace/tools/generate_music_from_json_v2.mjs --json ./test_story13/ch1_1_v2.json \
 *        --output ./test_story13/output/ch1_1_v2/music
 *   node workspace/tools/generate_music_from_json_v2.mjs --json ... --output ... --id shot_10
 *   node workspace/tools/generate_music_from_json_v2.mjs --json ... --output ... --async
 *   node workspace/tools/generate_music_from_json_v2.mjs --json ... --output ... --dry-run
 *
 * * The id is the shot id (`--id` may be repeated or comma separated); without it every
 *   shot is considered.
 * * Shots with an empty `music_prompt` are skipped (`no_music`) because most shots only
 *   carry dialogue/video prompts. `music_prompt` starting with "No music"/"None"/"N/A" is
 *   also skipped unless `--include-no-music` is passed.
 * * `music_duration` is the requested length; when missing/0 it falls back to the shot's
 *   own `duration`. The value is clamped to 360s (model max).
 * * Default waits for each job and downloads it (`wait:true`). `--async` submits with
 *   `wait:false` and records prompt_ids in `<output>/music_jobs.json`; re-run without `--async`
 *   (same --json/--output) to resume those pending jobs and download them without resubmitting.
 * * Existing audio in `<output>/<shot.id>/` is skipped unless --force. `--force` also ignores
 *   a pending prompt_id and submits a new job (ComfyUI increments the file index).
 * * `music_jobs.json` holds every processed shot entry (prompt_id, status, files, download
 *   info) and is updated as each job is accepted / finishes.
 *
 * Options: --json <file> (or the first positional arg), --output <dir>, --id <shot_id...>,
 *          --force, --dry-run, --async, --include-no-music, --quality V0|128k|320k,
 *          --steps <n>, --cfg <n>, --seed <n>, --timeout_sec <sec>, --jobs <file>.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { jobsDir } from "../../comfyui_mcp/jobs.mjs";
import { inspectJob, runTool, runtime } from "../../comfyui_mcp/runner.mjs";
import { boolArg, listArg, numArg, parseArgs, usage } from "../lib/args.mjs";
import { folderName } from "../lib/folders.mjs";

const AUDIO_RE = /\.(mp3|wav|m4a|flac|ogg|aac)$/i;
const MAX_DURATION = 360;
const AUDIO_QUALITIES = ["V0", "128k", "320k"];
const NO_MUSIC_RE = /^\s*(?:no\s+music|none|n\/?a)\b/i;

const args = parseArgs();
const jsonArg = args.json ?? args._[0];
const outputArg = args.output ?? args.out;

if (!jsonArg || jsonArg === true) {
  usage("missing --json <story.json>", [
    "usage: node workspace/tools/generate_music_from_json_v2.mjs --json <story_v2.json> --output <dir> [--id <shot_id>]",
    "example: node workspace/tools/generate_music_from_json_v2.mjs --json ./test_story13/ch1_1_v2.json --output ./test_story13/output/ch1_1_v2/music"
  ]);
}
if (!outputArg || outputArg === true) {
  usage("missing --output <dir>", ["the download root is required; files land in <output>/<shot.id>/"]);
}

const jsonFile = resolve(String(jsonArg));
const outputRoot = resolve(String(outputArg));

let story;
try {
  story = JSON.parse(readFileSync(jsonFile, "utf8"));
} catch (e) {
  usage(`cannot read ${jsonFile}: ${e.message}`, ["--json must point to a readable JSON file"]);
}
if (!Array.isArray(story?.shots)) {
  usage(`${jsonFile} has no shots[] array`, [
    'expected a top-level "shots": [{ id, music_prompt, music_duration, duration, ... }]'
  ]);
}

const requestedIds = listArg(args, "id");
const availableIds = story.shots.map((s) => s?.id).filter(Boolean);
const unknown = requestedIds.filter((id) => !availableIds.includes(id));
if (unknown.length) {
  usage(`unknown shot id(s): ${unknown.join(", ")}`, [`available: ${availableIds.join(", ") || "(none)"}`]);
}
const targets = requestedIds.length
  ? story.shots.filter((s) => requestedIds.includes(s.id))
  : story.shots;

const force = boolArg(args, "force", false);
const dryRun = boolArg(args, "dry-run", false);
const includeNoMusic = boolArg(args, "include-no-music", false);
const asyncMode = boolArg(args, "async", false) || boolArg(args, "no-wait", false);
const wait = !asyncMode;
const quality = String(args.quality ?? "V0");
if (!AUDIO_QUALITIES.includes(quality)) {
  usage(`--quality must be one of ${AUDIO_QUALITIES.join(", ")}, got ${JSON.stringify(args.quality)}`, [
    "example: --quality V0"
  ]);
}
const steps = numArg(args, "steps", 30);
const cfg = numArg(args, "cfg", 1.7);
const seed = args.seed === undefined || args.seed === true ? undefined : numArg(args, "seed", null);
if (seed !== undefined && (!Number.isInteger(seed) || seed < 0)) {
  usage(`--seed must be a non-negative integer, got ${JSON.stringify(args.seed)}`, ["example: --seed 123"]);
}
const timeoutSecArg =
  args.timeout_sec !== undefined && args.timeout_sec !== true
    ? numArg(args, "timeout_sec", 900)
    : args.timeout !== undefined && args.timeout !== true
      ? numArg(args, "timeout", 900)
      : null;

const jobsFile =
  args.jobs && args.jobs !== true ? resolve(String(args.jobs)) : resolve(outputRoot, "music_jobs.json");

/* ----------------------------------------------------------------- previous jobs info */

let prior = null;
if (existsSync(jobsFile)) {
  try {
    prior = JSON.parse(readFileSync(jobsFile, "utf8"));
  } catch {
    prior = null;
  }
}
const reusable = prior && prior.json === jsonFile && prior.output === outputRoot && Array.isArray(prior.tracks);
const priorById = new Map((reusable ? prior.tracks : []).map((t) => [String(t.id), t]));

function existingAudio(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && AUDIO_RE.test(e.name) && statSync(resolve(dir, e.name)).size > 0)
    .map((e) => resolve(dir, e.name));
}

/* ------------------------------------------------------------------ build the queue */

const todo = [];
const skipped = [];
const invalid = [];

for (const shot of targets) {
  const id = shot?.id;
  if (!id || typeof id !== "string") {
    invalid.push({ id: id ?? null, reason: "missing shot id" });
    continue;
  }

  const rawPrompt = typeof shot.music_prompt === "string" ? shot.music_prompt.trim() : "";
  if (!rawPrompt) {
    skipped.push({ id, reason: "no_music", prompt: "" });
    continue;
  }
  if (!includeNoMusic && NO_MUSIC_RE.test(rawPrompt)) {
    skipped.push({ id, reason: "no_music", prompt: rawPrompt });
    continue;
  }

  let destDir;
  try {
    destDir = resolve(outputRoot, folderName(id));
  } catch (e) {
    invalid.push({ id, reason: e.message });
    continue;
  }

  // `music_duration` is authoritative; fall back to the shot's own duration when unset/0.
  const musicDuration = Number(shot.music_duration);
  const shotDuration = Number(shot.duration);
  let rawDuration;
  let durationSource;
  if (Number.isFinite(musicDuration) && musicDuration > 0) {
    rawDuration = musicDuration;
    durationSource = "music_duration";
  } else if (Number.isFinite(shotDuration) && shotDuration > 0) {
    rawDuration = shotDuration;
    durationSource = "duration";
  } else {
    invalid.push({
      id,
      reason: `invalid music_duration ${JSON.stringify(shot.music_duration)} (and fallback duration ${JSON.stringify(shot.duration)})`
    });
    continue;
  }
  const durationSec = Math.min(MAX_DURATION, Math.round(rawDuration * 100) / 100);
  const clamped = durationSec < rawDuration;

  const existing = existingAudio(destDir);
  if (!force && existing.length) {
    skipped.push({ id, reason: "already generated", dir: destDir, files: existing });
    continue;
  }

  const prev = priorById.get(String(id));
  const resumable =
    !force &&
    Boolean(prev?.prompt_id) &&
    ["queued", "running", "timeout"].includes(prev.status) &&
    !existing.length;
  if (resumable && asyncMode) {
    skipped.push({ id, reason: "already submitted", prompt_id: prev.prompt_id, dir: destDir });
    continue;
  }

  todo.push({
    shot,
    id,
    prompt: rawPrompt,
    destDir,
    durationSec,
    durationSource,
    clamped,
    resumePromptId: resumable ? prev.prompt_id : null
  });
}

console.log(
  JSON.stringify(
    {
      json: jsonFile,
      output: outputRoot,
      jobs_file: jobsFile,
      shots: targets.length,
      tracks: targets.length,
      submitting: todo.filter((t) => !t.resumePromptId).length,
      resuming: todo.filter((t) => t.resumePromptId).length,
      skipped: skipped.length,
      no_music_skipped: skipped.filter((s) => s.reason === "no_music").length,
      invalid: invalid.length,
      wait,
      quality,
      steps,
      cfg,
      ...(seed === undefined ? {} : { seed }),
      ...(includeNoMusic ? { include_no_music: true } : {}),
      ...(force ? { force: true } : {}),
      ...(dryRun ? { dry_run: true } : {})
    },
    null,
    2
  )
);

if (dryRun) {
  for (const t of todo) {
    const action = t.resumePromptId
      ? `resume prompt_id=${t.resumePromptId}`
      : asyncMode
        ? "submit(async)"
        : "submit";
    const clampTag = t.clamped ? ` (clamped from ${t.durationSource === "music_duration" ? t.shot.music_duration : t.shot.duration}s)` : "";
    const sourceTag = t.durationSource === "duration" ? " (fallback shot.duration)" : "";
    console.log(`${t.id} ${t.durationSec}s${sourceTag}${clampTag} ${action} -> ${resolve(t.destDir, folderName(t.id))}`);
  }
  for (const s of skipped) console.log(`${s.id} SKIP ${s.reason}${s.prompt_id ? ` prompt_id=${s.prompt_id}` : ""}`);
  for (const b of invalid) console.log(`${b.id ?? "(null)"} INVALID ${b.reason}`);
  process.exitCode = invalid.length ? 1 : 0;
} else {
  let rt;
  try {
    rt = runtime();
  } catch (e) {
    console.error(`ComfyUI 設定不可用：${e.message}`);
    console.error("請先設定 comfyui_mcp/metadata.json 的 comfyui.url（也可用 COMFYUI_MCP_METADATA 指向其它檔）。");
    process.exitCode = 1;
  }

  if (rt) {
    const timeoutSec = timeoutSecArg ?? rt.settings.timeoutSec ?? 900;
    mkdirSync(outputRoot, { recursive: true });

    let jobsDirPath = null;
    try {
      jobsDirPath = jobsDir();
    } catch {
      jobsDirPath = null;
    }

    const info = reusable
      ? structuredClone(prior)
      : { version: 2, json: jsonFile, output: outputRoot, submitted_at: null, comfyui: null, tracks: [] };
    info.mode = asyncMode ? "async" : "sync";
    info.submitted_at = new Date().toISOString();
    info.comfyui = {
      url: rt.settings.url,
      client_id: rt.settings.clientId,
      default_output_dir: rt.outputDir ?? null,
      timeout_sec: rt.settings.timeoutSec,
      jobs_dir: jobsDirPath
    };
    if (!Array.isArray(info.tracks)) info.tracks = [];

    const saveInfo = () => writeFileSync(jobsFile, JSON.stringify(info, null, 2) + "\n", "utf8");
    const upsert = (entry) => {
      const at = info.tracks.findIndex((t) => String(t.id) === String(entry.id));
      if (at >= 0) info.tracks[at] = entry;
      else info.tracks.push(entry);
      saveInfo();
    };
    saveInfo();

    const failures = [];
    const timedOut = [];

    for (const [i, t] of todo.entries()) {
      const tag = `[${i + 1}/${todo.length}] ${t.id}`;
      mkdirSync(t.destDir, { recursive: true });
      const started = Date.now();

      const payload = {
        prompt: t.prompt,
        lyrics: "",
        duration_sec: t.durationSec,
        steps,
        cfg,
        quality,
        filename_prefix: folderName(t.id),
        ...(seed === undefined ? {} : { seed })
      };
      const label = {
        project: "story_music_v2",
        json: jsonFile,
        shot_id: t.id,
        music_id: t.id,
        duration_sec: String(t.durationSec)
      };

      try {
        let result;
        if (t.resumePromptId) {
          result = await inspectJob(t.resumePromptId, {
            output_dir: t.destDir,
            wait: true,
            timeout_sec: timeoutSec
          });
          result = {
            ...result,
            tool: "music_gen",
            workflow: "audio_minimax_music_3.json",
            prompt_id: t.resumePromptId,
            resumed: true
          };
        } else {
          result = await runTool("music_gen", payload, {
            label,
            output_dir: t.destDir,
            wait,
            ...(wait ? { timeout_sec: timeoutSec } : {})
          });
        }

        const audioFiles = (result.files ?? []).filter((f) => AUDIO_RE.test(f.filename ?? f.path ?? ""));
        const entry = {
          id: t.id,
          shot_id: t.id,
          status: result.status,
          ...(result.resumed ? { resumed: true } : {}),
          prompt_id: result.prompt_id ?? null,
          queue_number: result.queue_number ?? null,
          queue_position: result.queue_position ?? null,
          tool: result.tool ?? "music_gen",
          workflow: result.workflow ?? "audio_minimax_music_3.json",
          prompt: t.prompt,
          duration_sec: t.durationSec,
          duration_source: t.durationSource,
          ...(t.clamped ? { duration_clamped: true } : {}),
          quality,
          steps,
          cfg,
          ...(result.summary?.seed !== undefined
            ? { seed: result.summary.seed }
            : seed === undefined
              ? {}
              : { seed }),
          shots: [t.id],
          shot_duration: t.shot.duration,
          music_duration: t.shot.music_duration,
          output_dir: t.destDir,
          label,
          files: (result.files ?? []).map((f) => f.path),
          ...(audioFiles[0]?.path ? { audio: audioFiles[0].path } : {}),
          elapsed_sec: result.elapsed_sec ?? Math.round((Date.now() - started) / 100) / 10,
          ...(wait
            ? {}
            : {
                download: { prompt_id: result.prompt_id, wait: true, download: true, output_dir: t.destDir },
                download_command: result.prompt_id
                  ? `node comfyui_mcp/cli.mjs --job ${result.prompt_id} --wait true --download true --output_dir ${JSON.stringify(t.destDir)}`
                  : null
              })
        };

        if (wait && !["success", "timeout"].includes(result.status)) {
          throw new Error(
            `ComfyUI job ${result.status}${result.errors ? `: ${JSON.stringify(result.errors)}` : ""}`
          );
        }

        upsert(entry);
        if (result.status === "timeout") {
          timedOut.push(t.id);
          console.error(
            `${tag} TIMEOUT prompt_id=${result.prompt_id}；之後再跑一次（不帶 --async）會接續等待並下載，不會重送。`
          );
        } else {
          console.log(
            `${tag} ${entry.status} prompt_id=${entry.prompt_id ?? "-"} ${entry.audio ?? ""} ${entry.elapsed_sec}s`
          );
        }
      } catch (e) {
        failures.push({ id: t.id, error: e.message });
        upsert({
          id: t.id,
          shot_id: t.id,
          status: "failed",
          error: e.message,
          prompt: t.prompt,
          duration_sec: t.durationSec,
          duration_source: t.durationSource,
          output_dir: t.destDir
        });
        console.error(`${tag} FAILED ${e.message}`);
      }
    }

    console.log(
      JSON.stringify(
        {
          submitted: todo.filter((t) => !t.resumePromptId).length - failures.length,
          resumed: todo.filter((t) => t.resumePromptId).length,
          failed: failures,
          timed_out: timedOut,
          skipped,
          invalid,
          jobs_file: jobsFile,
          tracks: info.tracks.map((t) => ({
            id: t.id,
            status: t.status,
            prompt_id: t.prompt_id ?? null,
            audio: t.audio ?? null
          }))
        },
        null,
        2
      )
    );
    // process.exitCode, not process.exit(): pending fetch sockets can abort stdout flushing on Windows.
    process.exitCode = failures.length || invalid.length ? 1 : timedOut.length ? 2 : 0;
  }
}
