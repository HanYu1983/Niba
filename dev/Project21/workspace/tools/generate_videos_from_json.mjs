/**
 * Submit MiniMax H3 clips from a plain story.json `shots` list, asynchronously.
 *
 *   node workspace/tools/generate_videos_from_json.mjs --json .\test_story5\story.json --output .\test_story5\output\video --mode r2v
 *   node workspace/tools/generate_videos_from_json.mjs --json .\test_story5\story.json --output .\test_story5\output\video --id shot_1_1,shot_2_1 --mode t2v
 *   node workspace/tools/generate_videos_from_json.mjs --json .\test_story5\story.json --output .\test_story5\output\video --reorder
 *
 * * `--id` / `--shot` may be repeated or comma separated; without them every shot is submitted.
 * * `--mode t2v|r2v` (default r2v). r2v resolves each `shot.ref_ids` to the newest folder owned
 *   by that id under `--refs` (exact id or a non-id `_...` / `-...` take), then the newest asset
 *   inside it. Overlapping ids such as `ref_kairong` / `ref_kairong_father` stay distinct.
 *   A reference whose story type is `audio` resolves to a sound file and is attached to
 *   MiniMax H3's `ref_audios.ref_audio_N` slots (up to 3); images go to `ref_images`.
 *   If r2v is requested but a shot has neither images nor audio, that shot falls back to t2v.
 *   `--ref-types character,prop` filters shot.ref_ids by the `type` in story.references;
 *   `--ref-types all` allows every type. An empty / omitted list allows none, so shots with
 *   ref_ids fall back to t2v (`no_allowed_refs`). Filtered-out or missing refs trigger t2v.
 * * Downloads are meant to land in `<output>/<shot.id>/` (e.g. video/shot_1_1/shot_00001.mp4).
 * * Submission is async (`wait:false`). `<output>/render_jobs.json` holds prompt_ids + ComfyUI
 *   connection info so the clips can be downloaded later, e.g.:
 *     node comfyui_mcp/cli.mjs --job <prompt_id> --wait true --download true --output_dir <dir>
 *
 * Options: --json, --output, --refs / --ref-root, --id / --shot, --mode, --ref-types,
 *          --width, --height, --fps, --duration, --turbo / --no-turbo, --seed, --prefix,
 *          --ref-size, --force, --dry-run, --jobs <file>, --reorder / --rebuild-order / --sync-order
 *          (--reorder 只依 story.json 重排既有 render_jobs.json 的 shots[]，不聯絡 ComfyUI；
 *           不在 story 裡的 entry 預設保留在最後，--drop-extra 可丟棄)。
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

import { jobsDir } from "../../comfyui_mcp/jobs.mjs";
import { runTool, runtime } from "../../comfyui_mcp/runner.mjs";
import { boolArg, listArg, numArg, parseArgs, usage } from "../lib/args.mjs";
import { created, folderName, newestOwnedFolder } from "../lib/folders.mjs";

const IMAGE_RE = /\.(png|jpe?g|webp)$/i;
const AUDIO_RE = /\.(wav|mp3|m4a|flac|ogg|aac)$/i;
const args = parseArgs();

const jsonArg = args.json ?? args._[0];
const outputArg = args.output ?? args.out;
if (!jsonArg || jsonArg === true) {
  usage("missing --json <story.json>", [
    "usage: node workspace/tools/generate_videos_from_json.mjs --json <story.json> --output <dir> [--mode t2v|r2v] [--id <shot_id>]"
  ]);
}
if (!outputArg || outputArg === true) {
  usage("missing --output <dir>", ["results are downloaded to <output>/<shot.id>/"]);
}

const mode = args.mode === undefined ? "r2v" : String(args.mode).toLowerCase();
if (mode !== "t2v" && mode !== "r2v") {
  usage(`--mode must be t2v or r2v, got ${JSON.stringify(args.mode)}`, ["example: --mode r2v"]);
}

const jsonFile = resolve(String(jsonArg));
const outputRoot = resolve(String(outputArg));
// Default assumes the reference generator wrote to <story>/output/refs and clips go to
// <story>/output/video — both share the same parent.
const refsArg = args.refs ?? args["ref-root"];
const refsRoot = refsArg && refsArg !== true ? resolve(String(refsArg)) : resolve(dirname(outputRoot), "refs");
const jobsFile = args.jobs && args.jobs !== true ? resolve(String(args.jobs)) : resolve(outputRoot, "render_jobs.json");

let story;
try {
  story = JSON.parse(readFileSync(jsonFile, "utf8"));
} catch (e) {
  usage(`cannot read ${jsonFile}: ${e.message}`, ["--json must point to a readable JSON file"]);
}
if (!Array.isArray(story?.shots)) {
  usage(`${jsonFile} has no shots[] array`, ["expected a top-level \"shots\": [{ id, prompt, duration, ref_ids }]"]);
}
// All reference ids are known up front so overlapping ids (e.g. ref_kairong /
// ref_kairong_father) cannot be treated as takes of one another.
const knownRefIds = [
  ...(Array.isArray(story.references) ? story.references.map((r) => r?.id) : []),
  ...story.shots.flatMap((s) => (Array.isArray(s?.ref_ids) ? s.ref_ids : []))
].filter(Boolean);

// Optional r2v whitelist, e.g. `--ref-types character,prop`. `--ref-types all` allows every
// type; an empty / omitted whitelist allows none, so shots with ref_ids fall back to t2v.
if (args["ref-types"] === true) {
  usage("--ref-types needs a value (comma separated or repeated; use \"all\" to allow every type)", [
    "example: --ref-types character,prop",
    "allow all: --ref-types all"
  ]);
}
const refTypeArgs = [...new Set(listArg(args, "ref-types").map((t) => String(t).toLowerCase()))];
const allowAllRefTypes = refTypeArgs.includes("all");
const allowedRefTypes = refTypeArgs.filter((t) => t !== "all");
// What gets recorded in summaries / render_jobs.json: ["all"] or the explicit whitelist.
const refTypesReported = allowAllRefTypes ? ["all"] : allowedRefTypes;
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
const fps = numArg(args, "fps", Number(renderCfg.fps ?? 24));
const turbo = boolArg(args, "turbo", renderCfg.turbo ?? true);
const seed = args.seed === undefined ? undefined : numArg(args, "seed", null);
const prefix = String(args.prefix ?? "");
const refSize = String(args["ref-size"] ?? "match");
const force = boolArg(args, "force", false);
const dryRun = boolArg(args, "dry-run", false);
const reorder =
  boolArg(args, "reorder", false) ||
  boolArg(args, "rebuild-order", false) ||
  boolArg(args, "sync-order", false);
const dropExtra = boolArg(args, "drop-extra", false);

const dirFor = (id) => resolve(outputRoot, folderName(id));

/** Newest folder owned by this ref id, never another overlapping id. */
const newestRefFolder = (id) => newestOwnedFolder(refsRoot, id, knownRefIds);

function newestAsset(dir, re = IMAGE_RE) {
  if (!dir || !existsSync(dir)) return null;
  return readdirSync(dir)
    .filter((f) => re.test(f))
    .map((f) => {
      const path = resolve(dir, f);
      try {
        return { path, stat: statSync(path) };
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .sort((a, b) => created(b.stat) - created(a.stat) || b.stat.mtimeMs - a.stat.mtimeMs)[0]?.path ?? null;
}

const isAudioType = (types) =>
  Array.isArray(types)
    ? types.some((t) => String(t).toLowerCase() === "audio")
    : String(types ?? "").toLowerCase() === "audio";

function refsFor(shot) {
  const refs = [];
  const audios = [];
  const missing = [];
  const missingAudios = [];
  const filtered = [];
  for (const rawId of shot.ref_ids ?? []) {
    const id = String(rawId);
    const types = refTypeById.get(id);
    const typeAllowed =
      allowAllRefTypes ||
      (allowedRefTypes.length > 0 &&
        (Array.isArray(types) ? types.some((t) => allowedRefTypes.includes(t)) : allowedRefTypes.includes(types)));
    if (!typeAllowed) {
      filtered.push(id);
      continue;
    }
    const dir = newestRefFolder(id);
    if (isAudioType(types)) {
      const audio = newestAsset(dir, AUDIO_RE);
      if (audio) audios.push(audio);
      else missingAudios.push(id);
    } else {
      const image = newestAsset(dir, IMAGE_RE);
      if (image) refs.push(image);
      else missing.push(id);
    }
  }
  return { refs, audios, missing, missingAudios, filtered };
}

function durationFor(shot) {
  const raw = shot.duration ?? args.duration ?? 5;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${shot.id}: invalid duration ${JSON.stringify(raw)}`);
  return n;
}

/* --------------------------------------------------------------- previous jobs info */

let prior = null;
if (existsSync(jobsFile)) {
  try {
    prior = JSON.parse(readFileSync(jobsFile, "utf8"));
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
    usage(`--reorder needs an existing ${jobsFile}`, [
      "run a normal submission first, or pass --jobs <render_jobs.json>"
    ]);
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
    writeFileSync(jobsFile, JSON.stringify(prior, null, 2) + "\n", "utf8");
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
        submissions: 0,
        ...(dryRun ? { dry_run: true } : {})
      },
      null,
      2
    )
  );
  // No network sockets have been opened in this mode, so a hard exit is safe here.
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
  if (!force && byId.get(id)?.prompt_id) {
    skippedExisting.push({ id, prompt_id: byId.get(id).prompt_id });
    continue;
  }
  let shotMode = mode;
  let fallbackReason = null;
  let refs = [];
  let audios = [];
  let missing = [];
  let missingAudios = [];
  let filtered = [];
  if (mode === "r2v") {
    ({ refs, audios, missing, missingAudios, filtered } = refsFor(shot));
    if (refs.length || audios.length) {
      if (missing.length) {
        missingRefs.push({ id, ref_ids: missing, refs_root: refsRoot });
        continue;
      }
    } else {
      // No usable image or audio after the whitelist/lookup: send this shot as t2v.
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
  prepared.push({ shot, destDir: dirFor(id), refs, audios, missingAudios, durationSec, shotMode, fallbackReason, filtered });
}

console.log(
  JSON.stringify(
    {
      json: jsonFile,
      output: outputRoot,
      refs_root: mode === "r2v" ? refsRoot : null,
      jobs_file: jobsFile,
      mode,
      ref_types: refTypesReported,
      shots: targets.length,
      submitting: prepared.length,
      skipped_existing: skippedExisting.length,
      missing_refs: missingRefs.length,
      t2v_fallbacks: t2vFallbacks.length,
      invalid: invalid.length,
      size: `${width}x${height}`,
      turbo,
      audio_refs: prepared.reduce((n, p) => n + p.audios.length, 0),
      missing_audio_refs: prepared.flatMap((p) => p.missingAudios),
      ...(dryRun ? { dry_run: true } : {})
    },
    null,
    2
  )
);

if (dryRun) {
  for (const { shot, destDir, refs, audios, missingAudios, durationSec, shotMode, fallbackReason, filtered } of prepared) {
    const modeTag = shotMode !== mode ? ` [${shotMode}:${fallbackReason ?? "fallback"}]` : "";
    const excludedTag = filtered.length ? ` excluded=${filtered.join(",")}` : "";
    const audioTag = audios.length ? ` audio=${audios.join(", ")}` : "";
    const missingAudioTag = missingAudios.length ? ` missing_audio=${missingAudios.join(",")}` : "";
    console.log(
      `${shot.id} ${durationSec}s ${refs.length ? `refs=${refs.join(", ")}` : "no refs"}${audioTag}${missingAudioTag}${modeTag}${excludedTag} -> ${destDir}/${prefix}`
    );
  }
  process.exitCode = missingRefs.length || invalid.length ? 1 : 0;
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
    mkdirSync(outputRoot, { recursive: true });

    let jobsDirPath = null;
    try {
      jobsDirPath = jobsDir();
    } catch {
      jobsDirPath = null;
    }

    const info = reusable
      ? structuredClone(prior)
      : {
          version: 1,
          json: jsonFile,
          output: outputRoot,
          mode,
          ref_types: refTypesReported,
          refs_root: mode === "r2v" ? refsRoot : null,
          submitted_at: null,
          shots: []
        };
    info.submitted_at = new Date().toISOString();
    info.comfyui = {
      url: rt.settings.url,
      client_id: rt.settings.clientId,
      default_output_dir: rt.outputDir ?? null,
      timeout_sec: rt.settings.timeoutSec,
      jobs_dir: jobsDirPath
    };

    const saveInfo = () => writeFileSync(jobsFile, JSON.stringify(info, null, 2) + "\n", "utf8");
    saveInfo();

    const failures = [];
    for (const [i, { shot, destDir, refs, audios, missingAudios, durationSec, shotMode, fallbackReason, filtered }] of prepared.entries()) {
      const tag = `[${i + 1}/${prepared.length}] ${shot.id}`;
      mkdirSync(destDir, { recursive: true });

      const payload = {
        prompt: shot.prompt.trim(),
        width,
        height,
        duration_sec: durationSec,
        fps,
        turbo,
        ...(seed === undefined ? {} : { seed }),
        filename_prefix: `${prefix}_${shot.id}`,
        ...(shotMode === "r2v"
          ? {
              reference_images: refs,
              ref_image_size: refSize,
              ...(audios.length ? { reference_audios: audios } : {})
            }
          : {})
      };
      const label = { project: "story_videos", json: jsonFile, shot_id: shot.id, mode: shotMode, model: "minimax_h3" };

      try {
        const result = await runTool(shotMode === "r2v" ? "minimax_r2v" : "minimax_t2v", payload, {
          label,
          output_dir: destDir,
          wait: false
        });

        const entry = {
          id: shot.id,
          status: result.status,
          prompt_id: result.prompt_id,
          queue_number: result.queue_number ?? null,
          queue_position: result.queue_position ?? null,
          tool: result.tool,
          workflow: result.workflow,
          prompt: shot.prompt.trim(),
          duration_sec: durationSec,
          ref_ids: shot.ref_ids ?? [],
          reference_images: refs,
          reference_audios: audios,
          ...(missingAudios.length ? { missing_audio_refs: missingAudios } : {}),
          requested_mode: mode,
          mode: shotMode,
          ...(fallbackReason ? { fallback_reason: fallbackReason } : {}),
          ref_types: refTypesReported,
          excluded_ref_ids: filtered,
          width,
          height,
          fps,
          turbo,
          filename_prefix: prefix,
          output_dir: destDir,
          label,
          job_file: result.job_file ?? null,
          summary: result.summary ?? null,
          history_url: result.prompt_id ? `${rt.settings.url}/history/${result.prompt_id}` : null,
          // Pass this object to comfy_job / inspectJob to pull the finished clip.
          download: { prompt_id: result.prompt_id, wait: true, download: true, output_dir: destDir },
          download_command: result.prompt_id
            ? `node comfyui_mcp/cli.mjs --job ${result.prompt_id} --wait true --download true --output_dir ${JSON.stringify(destDir)}`
            : null
        };

        const at = info.shots.findIndex((s) => s.id === shot.id);
        if (at >= 0) info.shots[at] = entry;
        else info.shots.push(entry);
        saveInfo(); // persist each prompt_id as soon as ComfyUI accepts it
        console.log(`${tag} ${shotMode} ${result.status} prompt_id=${result.prompt_id} queue=${result.queue_number ?? "-"}`);
      } catch (e) {
        failures.push({ id: shot.id, error: e.message });
        const at = info.shots.findIndex((s) => s.id === shot.id);
        const entry = { id: shot.id, status: "failed", error: e.message, output_dir: destDir };
        if (at >= 0) info.shots[at] = entry;
        else info.shots.push(entry);
        saveInfo();
        console.error(`${tag} FAILED ${e.message}`);
      }
    }

    console.log(
      JSON.stringify(
        {
          submitted: prepared.length - failures.length,
          failed: failures,
          skipped_existing: skippedExisting,
          missing_refs: missingRefs,
          missing_audio_refs: prepared.flatMap((p) => p.missingAudios),
          t2v_fallbacks: t2vFallbacks,
          invalid,
          jobs_file: jobsFile,
          shots: info.shots.map((s) => ({ id: s.id, status: s.status, prompt_id: s.prompt_id ?? null }))
        },
        null,
        2
      )
    );
    // process.exitCode, not process.exit(): pending fetch sockets can abort stdout on Windows.
    process.exitCode = failures.length || missingRefs.length || invalid.length ? 1 : 0;
  }
}
