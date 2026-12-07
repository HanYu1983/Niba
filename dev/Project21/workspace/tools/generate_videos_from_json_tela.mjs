/**
 * Render MiniMax-H3 clips from a plain story.json `shots` list — tela edition.
 *
 *   node workspace/tools/generate_videos_from_json_tela.mjs --json ./test_story5/story.json --output ./test_story5/output/video --mode r2v
 *   node workspace/tools/generate_videos_from_json_tela.mjs --json ./test_story5/story.json --output ./test_story5/output/video --id shot_1_1,shot_2_1 --mode t2v
 *   node workspace/tools/generate_videos_from_json_tela.mjs --json ./test_story5/story.json --output ./test_story5/output/video --reorder
 *
 * The shot contract is the same as generate_videos_from_json.mjs (ComfyUI):
 *
 * * `--id` / `--shot` may be repeated or comma separated; without them every shot runs.
 * * `--mode t2v|r2v` (default r2v). r2v resolves each `shot.ref_ids` to the newest folder owned
 *   by that id under `--refs` (exact id or a non-id `_...` / `-...` take), then the newest image
 *   inside it. Overlapping ids such as `ref_kairong` / `ref_kairong_father` stay distinct.
 *   If r2v is requested but a shot has no bound reference images, that shot falls back to t2v.
 *   `--ref-types character,prop` filters shot.ref_ids by the `type` in story.references.
 * * Clips land in `<output>/<shot.id>/<prefix>_<shot.id>.mp4`.
 * * `<output>/render_jobs.json` records one entry per shot (job_id, plan, output, status), written
 *   the moment tela accepts the render, so an interrupted batch can be resumed by re-running the
 *   same command (`--force` re-renders, otherwise finished shots are skipped).
 *
 * What differs from the ComfyUI version:
 *   - there is no remote queue: tela renders on this machine, one shot at a time, and the script
 *     waits for each clip. `--timeout_sec` is a per-shot budget; on expiry the render keeps going
 *     in the background and the batch stops so the GPU is not oversubscribed (`--no-stop-on-timeout`
 *     overrides that).
 *   - `duration` is converted to tela's 17k+5 frame rule at the template's fps (24): 5 s -> 124.
 *   - `--audio` defaults to the template (generate); pass `--audio none` for silent clips.
 *
 * Options: --json, --output, --refs / --ref-root, --id / --shot, --mode, --ref-types,
 *          --width, --height, --fps, --duration, --turbo / --no-turbo, --seed, --prefix,
 *          --ref-size, --audio, --checkpoint, --timeout_sec, --stop-on-timeout, --force,
 *          --dry-run, --jobs <file>, --reorder / --rebuild-order / --sync-order, --drop-extra
 *          (--reorder 只依 story.json 重排既有 render_jobs.json 的 shots[]，不產生任何影片)。
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

import { inspectJob, planTool, runTool, runtime } from "../../tela_mcp/runner.mjs";
import { findWorkflow, quantiseFrames } from "../../tela_mcp/workflows.mjs";
import { boolArg, listArg, numArg, parseArgs, usage } from "../lib/args.mjs";
import { created, folderName, newestOwnedFolder } from "../lib/folders.mjs";

const IMAGE_RE = /\.(png|jpe?g|webp)$/i;
const args = parseArgs();

const jsonArg = args.json ?? args._[0];
const outputArg = args.output ?? args.out;
if (!jsonArg || jsonArg === true) {
  usage("missing --json <story.json>", [
    "usage: node workspace/tools/generate_videos_from_json_tela.mjs --json <story.json> --output <dir> [--mode t2v|r2v] [--id <shot_id>]"
  ]);
}
if (!outputArg || outputArg === true) {
  usage("missing --output <dir>", ["clips land in <output>/<shot.id>/"]);
}

const mode = args.mode === undefined ? "r2v" : String(args.mode).toLowerCase();
if (mode !== "t2v" && mode !== "r2v") {
  usage(`--mode must be t2v or r2v, got ${JSON.stringify(args.mode)}`, ["example: --mode r2v"]);
}

const jsonFile = resolve(String(jsonArg));
const outputRoot = resolve(String(outputArg));
const refsArg = args.refs ?? args["ref-root"];
const refsRoot = refsArg && refsArg !== true ? resolve(String(refsArg)) : resolve(dirname(outputRoot), "refs");
const jobsFile = args.jobs && args.jobs !== true ? resolve(String(args.jobs)) : resolve(outputRoot, "render_jobs.json");

let story;
try {
  story = JSON.parse(readFileSync(jsonFile, "utf8").replace(/^\uFEFF/, ""));
} catch (e) {
  usage(`cannot read ${jsonFile}: ${e.message}`, ["--json must point to a readable JSON file"]);
}
if (!Array.isArray(story?.shots)) {
  usage(`${jsonFile} has no shots[] array`, ['expected a top-level "shots": [{ id, prompt, duration, ref_ids }]']);
}

const knownRefIds = [
  ...(Array.isArray(story.references) ? story.references.map((r) => r?.id) : []),
  ...story.shots.flatMap((s) => (Array.isArray(s?.ref_ids) ? s.ref_ids : []))
].filter(Boolean);

if (args["ref-types"] === true) {
  usage("--ref-types needs a value (comma separated or repeated)", ["example: --ref-types character,prop"]);
}
const allowedRefTypes = [...new Set(listArg(args, "ref-types").map((t) => String(t).toLowerCase()))];
const refTypeById = new Map(
  (Array.isArray(story.references) ? story.references : [])
    .filter((r) => r?.id)
    .map((r) => [
      String(r.id),
      Array.isArray(r.type) ? r.type.map((t) => String(t).toLowerCase()) : String(r.type ?? "").toLowerCase()
    ])
);

const requestedIds = [...new Set([...listArg(args, "id"), ...listArg(args, "shot"), ...listArg(args, "shots")])];
const availableIds = story.shots.map((s) => s?.id).filter(Boolean);
const unknown = requestedIds.filter((id) => !availableIds.includes(id));
if (unknown.length) {
  usage(`unknown shot id(s): ${unknown.join(", ")}`, [`available: ${availableIds.join(", ") || "(none)"}`]);
}
const targets = requestedIds.length ? story.shots.filter((s) => requestedIds.includes(s.id)) : story.shots;

const renderCfg = story.render ?? {};
const width = numArg(args, "width", Number(renderCfg.width ?? 352));
const height = numArg(args, "height", Number(renderCfg.height ?? 608));
const requestedFps = numArg(args, "fps", Number(renderCfg.fps ?? 24));
const turbo = boolArg(args, "turbo", renderCfg.turbo ?? true);
const seed = args.seed === undefined ? undefined : numArg(args, "seed", null);
const prefix = String(args.prefix ?? "shot");
const refSize = String(args["ref-size"] ?? "match");
const force = boolArg(args, "force", false);
const dryRun = boolArg(args, "dry-run", false);
const reorder =
  boolArg(args, "reorder", false) || boolArg(args, "rebuild-order", false) || boolArg(args, "sync-order", false);
const dropExtra = boolArg(args, "drop-extra", false);
const timeoutSec = numArg(args, "timeout_sec", 1800);
const stopOnTimeout = boolArg(args, "stop-on-timeout", true);

/* tela renders at the template's rate; a different --fps only changes the frame count. */
const templateFps = Number(findWorkflow(mode === "r2v" ? "minimax_r2v" : "minimax_t2v").defaults.fps ?? 24);
const fps = Number.isFinite(requestedFps) && requestedFps > 0 ? requestedFps : templateFps;

const dirFor = (id) => resolve(outputRoot, folderName(id));

/** Newest folder owned by this ref id, never another overlapping id. */
const newestRefFolder = (id) => newestOwnedFolder(refsRoot, id, knownRefIds);

function newestImage(dir) {
  if (!dir || !existsSync(dir)) return null;
  return (
    readdirSync(dir)
      .filter((f) => IMAGE_RE.test(f))
      .map((f) => {
        const path = resolve(dir, f);
        try {
          return { path, stat: statSync(path) };
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .sort((a, b) => created(b.stat) - created(a.stat) || b.stat.mtimeMs - a.stat.mtimeMs)[0]?.path ?? null
  );
}

function refsFor(shot) {
  const refs = [];
  const missing = [];
  const filtered = [];
  for (const rawId of shot.ref_ids ?? []) {
    const id = String(rawId);
    const types = refTypeById.get(id);
    const typeAllowed =
      !allowedRefTypes.length ||
      (Array.isArray(types) ? types.some((t) => allowedRefTypes.includes(t)) : allowedRefTypes.includes(types));
    if (!typeAllowed) {
      filtered.push(id);
      continue;
    }
    const image = newestImage(newestRefFolder(id));
    if (image) refs.push(image);
    else missing.push(id);
  }
  return { refs, missing, filtered };
}

function durationFor(shot) {
  const raw = shot.duration ?? args.duration ?? 5;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${shot.id}: invalid duration ${JSON.stringify(raw)}`);
  return n;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Stable 31-bit seed per shot, so a shot renders the same clip on a re-run. */
function seedFor(id) {
  if (seed !== undefined) return seed;
  let h = 2166136261;
  for (const ch of String(id)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 2147483647;
}

/* --------------------------------------------------------------- previous jobs info */

let prior = null;
if (existsSync(jobsFile)) {
  try {
    prior = JSON.parse(readFileSync(jobsFile, "utf8").replace(/^\uFEFF/, ""));
  } catch {
    prior = null;
  }
}
const reusable =
  prior && prior.json === jsonFile && prior.output === outputRoot && prior.mode === mode && Array.isArray(prior.shots);
const byId = new Map((reusable ? prior.shots : []).map((s) => [s.id, s]));

/* ------------------------------------------------------------- reorder-only mode */

if (reorder) {
  if (!prior || !Array.isArray(prior.shots)) {
    usage(`--reorder needs an existing ${jobsFile}`, ["run a normal render first, or pass --jobs <render_jobs.json>"]);
  }

  const storyIds = story.shots.map((s) => String(s.id)).filter(Boolean);
  const existing = new Map(prior.shots.map((s) => [String(s.id), s]));
  const used = new Set();
  const ordered = [];
  for (const id of storyIds) {
    const entry = existing.get(id);
    if (entry && !used.has(id)) {
      ordered.push(entry);
      used.add(id);
    }
  }
  const extra = prior.shots.filter((s) => !used.has(String(s.id)));
  const finalShots = dropExtra ? ordered : [...ordered, ...extra];
  const before = prior.shots.map((s) => s.id);
  const after = finalShots.map((s) => s.id);
  const moved = after.reduce((n, id, i) => n + (before[i] === id ? 0 : 1), 0) + Math.abs(after.length - before.length);
  const missing = storyIds.filter((id) => !existing.has(id));

  if (!dryRun) {
    prior.shots = finalShots;
    prior.reordered_at = new Date().toISOString();
    writeFileSync(jobsFile, `${JSON.stringify(prior, null, 2)}\n`, "utf8");
  }

  console.log(
    JSON.stringify(
      {
        reorder: true,
        jobs_file: jobsFile,
        json: jsonFile,
        shots: finalShots.length,
        order: after,
        moved,
        missing_from_jobs: missing,
        extra_in_jobs: extra.map((s) => s.id),
        ...(dropExtra ? { extra_dropped: extra.map((s) => s.id) } : {}),
        renders: 0,
        ...(dryRun ? { dry_run: true } : {})
      },
      null,
      2
    )
  );
  process.exit(0);
}

const prepared = [];
const skippedExisting = [];
const missingRefs = [];
const t2vFallbacks = [];
const invalid = [];
for (const shot of targets) {
  const id = shot.id;
  if (!id || typeof shot.prompt !== "string" || !shot.prompt.trim()) {
    invalid.push({ id: id ?? null, reason: "missing id or prompt" });
    continue;
  }
  const priorEntry = byId.get(id);
  const priorClip = priorEntry?.output && existsSync(priorEntry.output) ? priorEntry.output : null;
  if (!force && priorEntry?.status === "success" && priorClip) {
    skippedExisting.push({ id, output: priorClip });
    continue;
  }
  let shotMode = mode;
  let fallbackReason = null;
  let refs = [];
  let missing = [];
  let filtered = [];
  if (mode === "r2v") {
    ({ refs, missing, filtered } = refsFor(shot));
    if (refs.length) {
      if (missing.length) {
        missingRefs.push({ id, ref_ids: missing, refs_root: refsRoot });
        continue;
      }
    } else {
      shotMode = "t2v";
      fallbackReason = missing.length ? "missing_ref_images" : "no_allowed_refs";
      t2vFallbacks.push({
        id,
        reason: fallbackReason,
        ref_ids: shot.ref_ids ?? [],
        ...(missing.length ? { missing } : {}),
        ...(filtered.length ? { filtered } : {}),
        refs_root: refsRoot
      });
    }
  }
  let durationSec;
  try {
    durationSec = durationFor(shot);
  } catch (e) {
    invalid.push({ id, reason: e.message });
    continue;
  }
  const frames = quantiseFrames(Math.round(durationSec * fps));
  prepared.push({
    shot,
    destDir: dirFor(id),
    refs,
    durationSec,
    frames,
    seed: seedFor(id),
    shotMode,
    fallbackReason,
    filtered
  });
}

const rt = await runtime({});

console.log(
  JSON.stringify(
    {
      json: jsonFile,
      output: outputRoot,
      engine: "tela",
      bin: rt.bin,
      version: rt.version,
      refs_root: mode === "r2v" ? refsRoot : null,
      jobs_file: jobsFile,
      mode,
      ref_types: allowedRefTypes,
      shots: targets.length,
      rendering: prepared.length,
      skipped_existing: skippedExisting.length,
      missing_refs: missingRefs.length,
      t2v_fallbacks: t2vFallbacks.length,
      invalid: invalid.length,
      size: `${width}x${height}`,
      fps,
      turbo,
      ...(requestedFps !== templateFps ? { fps_note: `tela renders ${templateFps} fps; ${frames} frames from ${fps} fps` } : {}),
      ...(dryRun ? { dry_run: true } : {})
    },
    null,
    2
  )
);

const refArgv = (refs) => refs.map((r) => (refSize && refSize !== "match" ? { path: r, size: refSize } : r));

if (dryRun) {
  for (const { shot, destDir, refs, durationSec, frames, seed: shotSeed, shotMode, fallbackReason, filtered } of prepared) {
    const modeTag = shotMode !== mode ? ` [${shotMode}:${fallbackReason ?? "fallback"}]` : "";
    const excludedTag = filtered.length ? ` excluded=${filtered.join(",")}` : "";
    try {
      const plan = await planTool({
        workflow: shotMode === "r2v" ? "minimax_r2v" : "minimax_t2v",
        prompt: shot.prompt.trim(),
        frames,
        size: `${width}x${height}`,
        turbo,
        seed: shotSeed,
        ...(args.audio === undefined ? {} : { audio: args.audio }),
        ...(args.checkpoint === undefined ? {} : { checkpoint: String(args.checkpoint) }),
        ...(shotMode === "r2v" ? { refs: refArgv(refs) } : {}),
        output_dir: destDir,
        output: `${prefix}_${shot.id}.mp4`
      });
      console.log(
        `${shot.id} ${durationSec}s/${frames}f ${refs.length ? `refs=${refs.join(", ")}` : "no refs"}${modeTag}${excludedTag}`
      );
      console.log(`  ${plan.command}`);
      for (const w of plan.warnings ?? []) console.log(`  ! ${w}`);
    } catch (e) {
      console.error(`${shot.id} PLAN FAILED ${e.message}`);
      process.exitCode = 1;
    }
  }
  if (!process.exitCode) process.exitCode = missingRefs.length || invalid.length ? 1 : 0;
} else {
  mkdirSync(outputRoot, { recursive: true });

  const info = reusable
    ? prior
    : {
        version: 1,
        engine: "tela",
        json: jsonFile,
        output: outputRoot,
        mode,
        ref_types: allowedRefTypes,
        refs_root: mode === "r2v" ? refsRoot : null,
        created_at: new Date().toISOString(),
        shots: []
      };
  info.started_at = new Date().toISOString();
  info.tela = {
    bin: rt.bin,
    version: rt.version,
    image_checkpoint: rt.imageCheckpoint ?? null,
    timeout_sec: timeoutSec,
    size: `${width}x${height}`,
    fps,
    turbo
  };

  const saveInfo = () => writeFileSync(jobsFile, `${JSON.stringify(info, null, 2)}\n`, "utf8");
  const upsert = (entry) => {
    const at = info.shots.findIndex((s) => s.id === entry.id);
    if (at >= 0) info.shots[at] = entry;
    else info.shots.push(entry);
    saveInfo();
  };
  saveInfo();

  const failures = [];
  const timeouts = [];
  let stopped = false;

  for (const [i, item] of prepared.entries()) {
    const { shot, destDir, refs, durationSec, frames, seed: shotSeed, shotMode, fallbackReason, filtered } = item;
    const tag = `[${i + 1}/${prepared.length}] ${shot.id}`;
    mkdirSync(destDir, { recursive: true });

    const output = resolve(destDir, `${prefix}_${shot.id}.mp4`);
    if (force && existsSync(output)) rmSync(output, { force: true });

    const input = {
      workflow: shotMode === "r2v" ? "minimax_r2v" : "minimax_t2v",
      prompt: shot.prompt.trim(),
      frames,
      size: `${width}x${height}`,
      turbo,
      seed: shotSeed,
      ...(args.audio === undefined ? {} : { audio: args.audio }),
      ...(args.checkpoint === undefined ? {} : { checkpoint: String(args.checkpoint) }),
      ...(shotMode === "r2v" ? { refs: refArgv(refs) } : {}),
      output_dir: destDir,
      output: `${prefix}_${shot.id}.mp4`,
      wait: false,
      label: { project: "story_videos", engine: "tela", json: jsonFile, shot_id: shot.id, mode: shotMode }
    };

    const started = Date.now();
    try {
      const submitted = await runTool(input);
      const entry = {
        id: shot.id,
        status: submitted.status,
        job_id: submitted.job_id,
        mode: shotMode,
        requested_mode: mode,
        ...(fallbackReason ? { fallback_reason: fallbackReason } : {}),
        duration_sec: durationSec,
        frames,
        ref_ids: shot.ref_ids ?? [],
        reference_images: refs,
        excluded_ref_ids: filtered,
        size: `${width}x${height}`,
        fps,
        turbo,
        seed: submitted.plan?.seed ?? seed ?? null,
        steps: submitted.plan?.steps ?? null,
        checkpoint: submitted.plan?.checkpoint ?? null,
        output,
        log_file: submitted.log_file ?? null,
        output_dir: destDir,
        submitted_at: new Date().toISOString()
      };
      upsert(entry); // the job_id is on disk before the render can be interrupted
      console.log(`${tag} ${shotMode} submitted job_id=${submitted.job_id}`);

      const deadline = Date.now() + timeoutSec * 1000;
      let rec = submitted;
      for (;;) {
        rec = await inspectJob({ job_id: submitted.job_id, lines: 6 });
        if (rec.status !== "running" && rec.status !== "submitted") break;
        if (!rec.process_alive) {
          entry.orphaned = true;
          break;
        }
        if (Date.now() > deadline) break;
        await sleep(2000);
      }

      const done = rec.status === "success" || rec.status === "error" || rec.status === "cancelled";
      const timedOut = !done;
      const seconds = Math.round((Date.now() - started) / 100) / 10;

      Object.assign(entry, {
        status: timedOut ? "timeout" : rec.status,
        seconds,
        output_exists: Boolean(rec.output && existsSync(rec.output)),
        output_bytes: rec.summary?.output_bytes ?? (rec.output && existsSync(rec.output) ? statSync(rec.output).size : null),
        plan: rec.plan ?? null,
        summary: rec.summary ?? null,
        warnings: rec.warnings ?? [],
        finished_at: new Date().toISOString(),
        ...(timedOut
          ? {
              hint: `still rendering; poll with node tela_mcp/cli.mjs --job ${submitted.job_id} or MCP tela_job`,
              ...(rec.process_alive ? {} : { note: "the process is gone but the job never settled" })
            }
          : {})
      });
      upsert(entry);

      if (timedOut) {
        timeouts.push({ id: shot.id, job_id: submitted.job_id, seconds });
        console.error(`${tag} TIMEOUT after ${seconds}s (job ${submitted.job_id} still running)`);
        if (stopOnTimeout) {
          stopped = true;
          break;
        }
      } else if (rec.status === "success") {
        console.log(`${tag} success ${seconds}s ${entry.output_bytes ?? "?"} bytes`);
      } else {
        failures.push({ id: shot.id, error: rec.error ?? rec.status });
        console.error(`${tag} ${rec.status} ${seconds}s ${rec.error ?? ""}`);
      }
    } catch (e) {
      failures.push({ id: shot.id, error: e.message });
      upsert({ id: shot.id, status: "failed", error: e.message, output_dir: destDir });
      console.error(`${tag} FAILED ${e.message}`);
    }
  }

  console.log(
    JSON.stringify(
      {
        rendered: info.shots.filter((s) => s.status === "success").length,
        failed: failures,
        timeouts,
        stopped_early: stopped,
        skipped_existing: skippedExisting,
        missing_refs: missingRefs,
        t2v_fallbacks: t2vFallbacks,
        invalid,
        jobs_file: jobsFile,
        shots: info.shots.map((s) => ({
          id: s.id,
          status: s.status,
          job_id: s.job_id ?? null,
          output_exists: Boolean(s.output && existsSync(s.output))
        }))
      },
      null,
      2
    )
  );
  // process.exitCode, not process.exit(): the runner still has a log stream open.
  process.exitCode =
    failures.length || timeouts.length || missingRefs.length || invalid.length || stopped ? 1 : 0;
}
