/**
 * runner.mjs — tool call -> plan -> argv -> child process -> job record.
 *
 * The render itself is `tela render`, spawned with the workflow's numbers.
 * A timeout does not kill anything: the GPU job keeps going and `tela_job`
 * can still report on it, exactly like a queued ComfyUI prompt.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { TelaError, alive, doctor, findMediaDir, kill, resolveBin, sleep, start, version, withMediaPath } from "./tela.mjs";
import {
  listJobs,
  logPath,
  logsRoot,
  newJobId,
  readJob,
  tailLog,
  updateJob,
  writeJob,
  writePrompt
} from "./jobs.mjs";
import { buildArgv, buildPlan, envFor, listWorkflows } from "./workflows.mjs";

export const VERSION = "0.1.0";

const HERE = path.dirname(fileURLToPath(import.meta.url));

/* ------------------------------------------------------------------ metadata */

export function metadataPath() {
  return process.env.TELA_MCP_METADATA || path.join(HERE, "metadata.json");
}

export function readMetadata() {
  const file = metadataPath();
  if (!fs.existsSync(file)) return { file, exists: false, data: {} };
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  return { file, exists: true, data };
}

export function telaSettings(data = {}) {
  const t = data.tela ?? {};
  return {
    bin: t.bin ?? "",
    models: t.models ?? "",
    comfyuiModels: t.comfyui_models ?? "",
    outputDir: t.output_dir ?? path.join(HERE, "output"),
    timeoutSec: Number(t.timeout_sec ?? 1800),
    autoWindow: t.auto_window !== false,
    extraEnv: t.extra_env ?? {},
    crf: t.crf ?? null,
    overwrite: t.overwrite === true
  };
}

export function updateMetadata(patch) {
  const { data } = readMetadata();
  const next = { version: data.version ?? "1.0", ...data, tela: { ...(data.tela ?? {}), ...patch } };
  const file = metadataPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  return { file, data: next };
}

/* ------------------------------------------------------------------ runtime */

let cached = null;

const IMAGE_FORMAT_ORDER = ["nvfp4", "int4", "int8", "w4a8", "bf16"];

function pickImageCheckpoint(checkpoints = []) {
  const image = checkpoints.filter(
    (c) => c.capabilities?.image && !c.capabilities?.video && !c.capabilities?.audio && c.family === "h3"
  );
  if (!image.length) {
    const anyImage = checkpoints.filter((c) => c.capabilities?.image);
    return anyImage[0]?.name ?? null;
  }
  return (
    [...image].sort(
      (a, b) => IMAGE_FORMAT_ORDER.indexOf(a.format) - IMAGE_FORMAT_ORDER.indexOf(b.format)
    )[0]?.name ?? null
  );
}

export async function runtime({ refresh = false } = {}) {
  if (cached && !refresh) return cached;
  const { file, exists, data } = readMetadata();
  const settings = telaSettings(data);
  const bin = resolveBin(settings.bin);
  const env = withMediaPath(envFor(settings));

  const ver = await version(bin, env).catch((e) => ({ version: null, error: e.message }));
  const doc = await doctor(bin, env).catch((e) => ({ ok: false, error: e.message }));

  cached = {
    metadata_file: file,
    metadata_exists: exists,
    settings,
    bin,
    env,
    version: ver.version ?? null,
    doctor: doc,
    imageCheckpoint: pickImageCheckpoint(doc.checkpoints ?? []),
    workflows: null
  };
  return cached;
}

/* ------------------------------------------------------------------ log parsing */

const STAGE_KEYS = ["prompt_ms", "sheet_ms", "keyframe_ms", "guide_ms", "sound_ms", "pack_ms", "restore_ms", "sample_ms", "decode_ms"];

export function parseRenderLog(lines = []) {
  const stages = {};
  const warnings = [];
  const errors = [];
  let render = null;
  let perf = null;

  for (const line of lines) {
    if (line.startsWith("stages ")) {
      for (const m of line.matchAll(/([a-z_]+_ms)=([\d.]+)/g)) stages[m[1]] = Math.round(Number(m[2]));
    }
    if (line.includes(" · render · ")) render = line.replace(/^.*?render · render · /, "").trim();
    if (line.startsWith("[tela:perf]") && !line.startsWith("[tela:perf:warn]")) perf = line;
    if (/\[tela:perf:warn\]|\[!\]|event=|\bnot found\b|\bOOM\b|out of memory|failed|error:/i.test(line)) {
      if (!render) warnings.push(line);
    }
    if (/^tela: /i.test(line) || /\bcannot\b|\bfatal\b/i.test(line)) errors.push(line);
  }

  const total = Object.values(stages).reduce((a, b) => a + b, 0);
  return {
    stages,
    stage_total_ms: total || null,
    render,
    perf,
    warnings: [...new Set(warnings)].slice(-8),
    errors: [...new Set(errors)].slice(-5)
  };
}

/* ------------------------------------------------------------------ checkpoint check */

/**
 * tela only loads weights it recognises: MiniMax-H3 (video/image) for render,
 * SeedVR2 for restore. A ComfyUI checkpoint from another architecture is a real
 * file with a real name, so the failure only shows up after a 20 s model load.
 * Catch it here instead, and name what *is* loadable.
 */
function checkCheckpoint(rt, plan) {
  const known = (rt.doctor?.checkpoints ?? []).map((c) => ({
    name: c.name,
    family: c.family,
    format: c.format,
    capabilities: c.capabilities
  }));
  const hit = known.find((c) => c.name === plan.checkpoint);
  if (!hit) {
    return {
      ok: false,
      checkpoint: plan.checkpoint,
      reason: "tela does not report this checkpoint in any model root",
      loadable: known.map((c) => ({ name: c.name, family: c.family, capabilities: c.capabilities })),
      hint:
        "tela renders MiniMax-H3 weights only. A z-image / SDXL / Flux checkpoint is a different " +
        "architecture and cannot be loaded by it, even as a substitute — run that graph through the " +
        "comfyui MCP instead, or render the prompt with an H3 image checkpoint."
    };
  }
  const wantsVideo = plan.frames > 1;
  const capable = wantsVideo ? hit.capabilities?.video : hit.capabilities?.image;
  if (!capable) {
    return {
      ok: false,
      checkpoint: hit.name,
      family: hit.family,
      capabilities: hit.capabilities,
      reason: wantsVideo
        ? "this checkpoint has no video capability (it is image-only)"
        : "this checkpoint has no image capability",
      loadable: known.map((c) => ({ name: c.name, family: c.family, capabilities: c.capabilities }))
    };
  }
  return { ok: true, checkpoint: hit.name, family: hit.family, format: hit.format, capabilities: hit.capabilities };
}

/* ------------------------------------------------------------------ plan only */

export async function planTool(input) {
  const rt = await runtime({ refresh: input.refresh });
  const plan = buildPlan(input, { ...rt.settings, imageCheckpoint: rt.imageCheckpoint });
  const mediaDir = findMediaDir();
  const needsMedia = plan.refs.length > 0 || Boolean(plan.first_frame) || Boolean(plan.last_frame);
  if (needsMedia && !mediaDir) {
    plan.warnings.push("ffmpeg/ffprobe not found: tela render would abort while probing the references");
  }
  const checkpointCheck = checkCheckpoint(rt, plan);
  if (!checkpointCheck.ok) plan.warnings.push(`checkpoint: ${checkpointCheck.reason}`);
  const placeholder = "<job_id>.prompt.txt";
  const argv = buildArgv(plan, { promptFile: placeholder, negativeFile: "<job_id>.neg.txt" });
  return {
    ...plan,
    argv,
    command: [rt.bin, ...argv].map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(" "),
    env: rt.env,
    media_dir: mediaDir,
    checkpoint_check: checkpointCheck,
    bin: rt.bin,
    runs: false
  };
}

/* ------------------------------------------------------------------ render */

export async function runTool(input) {
  const rt = await runtime({ refresh: input.refresh });
  const plan = buildPlan(input, { ...rt.settings, imageCheckpoint: rt.imageCheckpoint });

  const mediaDir = findMediaDir();
  const needsMedia = plan.refs.length > 0 || Boolean(plan.first_frame) || Boolean(plan.last_frame);
  if (needsMedia && !mediaDir) {
    throw new TelaError(
      "tela shells out to ffprobe to size reference media, and ffmpeg/ffprobe are not on PATH",
      {
        workflow: plan.workflow,
        refs: plan.refs.map((r) => r.path),
        fix: [
          "install ffmpeg (winget install Gyan.FFmpeg) and restart the MCP server",
          "or drop the refs / keyframes: tela renders from the prompt alone"
        ]
      }
    );
  }

  const checkpointIssue = checkCheckpoint(rt, plan);
  if (!checkpointIssue.ok) {
    throw new TelaError(`tela cannot render ${checkpointIssue.checkpoint}`, checkpointIssue);
  }

  const id = newJobId();
  const promptFile = writePrompt(id, plan.prompt, "prompt");
  const negativeFile =
    plan.negative_prompt && plan.cfg > 1 ? writePrompt(id, plan.negative_prompt, "neg") : null;
  const argv = buildArgv(plan, { promptFile, negativeFile });
  const env = rt.env;

  fs.mkdirSync(path.dirname(plan.output), { recursive: true });
  fs.mkdirSync(logsRoot(), { recursive: true });
  const record = {
    version: "1.0",
    job_id: id,
    created_at: new Date().toISOString(),
    status: "submitted",
    tool: plan.tool,
    workflow: plan.workflow,
    family: plan.family,
    mode: plan.mode,
    bin: rt.bin,
    tela_version: rt.version,
    argv,
    env: {
      TELA_MODELS: env.TELA_MODELS ?? null,
      COMFYUI_MODELS: env.COMFYUI_MODELS ?? null,
      media_dir: mediaDir
    },
    plan,
    output: plan.output,
    log_file: logPath(id),
    label: input.label ?? null,
    pid: null,
    elapsed_ms: null,
    exit_code: null,
    summary: null,
    warnings: plan.warnings,
    substitutions: plan.substitutions
  };
  writeJob(record);

  const stream = fs.createWriteStream(logPath(id), { flags: "a" });
  stream.write(`# argv: ${[rt.bin, ...argv].join(" ")}\n`);

  let handle;
  try {
    handle = start(rt.bin, argv, {
      env,
      onLine: (line) => stream.write(`${line}\n`)
    });
  } catch (e) {
    stream.end();
    updateJob(id, { status: "error", error: e.message, finished_at: new Date().toISOString() });
    throw e;
  }

  updateJob(id, {
    status: "running",
    pid: handle.pid,
    started_at: new Date().toISOString()
  });

  const timeoutSec = Number(input.timeout_sec ?? rt.settings.timeoutSec) || 1800;
  const wait = input.wait !== false;

  const settle = handle.done.then(
    (r) => r,
    (e) => ({ error: e })
  );
  settle.then(() => stream.end());

  if (!wait) {
    // Nobody awaits this run, but the ledger must still settle: a job that
    // finished while the caller was gone has to be readable as success/error.
    settle.then((outcome) => {
      try {
        finalise(id, outcome, plan, handle, argv);
      } catch {
        /* the record already says running; nothing better to write */
      }
    });
    return {
      job_id: id,
      status: "running",
      pid: handle.pid,
      output: plan.output,
      log_file: logPath(id),
      argv,
      plan: briefPlan(plan),
      hint: "poll with tela_job { job_id }"
    };
  }

  // A plain `sleep()` here would keep the event loop alive for the whole budget
  // even after the render finished, so the timer is cleared as soon as it loses.
  let budgetTimer;
  const budget = new Promise((resolve) => {
    budgetTimer = setTimeout(() => resolve(null), timeoutSec * 1000);
  });
  const outcome = await Promise.race([settle, budget]);
  clearTimeout(budgetTimer);

  if (outcome === null) {
    updateJob(id, { status: "timeout", timed_out: true });
    return {
      job_id: id,
      status: "timeout",
      timed_out: true,
      pid: handle.pid,
      elapsed_sec: Math.round((Date.now() - handle.startedAt) / 1000),
      output: plan.output,
      log_file: logPath(id),
      argv,
      plan: briefPlan(plan),
      tail: tailLog(id, 12).lines,
      hint: `still rendering on the GPU; poll with tela_job { job_id: "${id}" } (a timeout is not a failure)`
    };
  }

  return finalise(id, outcome, plan, handle, argv);
}

function briefPlan(plan) {
  return {
    workflow: plan.workflow,
    mode: plan.mode,
    checkpoint: plan.checkpoint,
    size: plan.size,
    frames: plan.frames,
    steps: plan.steps,
    sampler: plan.sampler,
    cfg: plan.cfg,
    seed: plan.seed,
    loras: plan.loras.map((l) => l.spec),
    refs: plan.refs.map((r) => r.path),
    audio: plan.audio
  };
}

function finalise(id, outcome, plan, handle, argv) {
  const log = tailLog(id, 400);
  const parsed = parseRenderLog(log.lines);
  const produced = plan.output && fs.existsSync(plan.output) ? fs.statSync(plan.output) : null;
  const elapsedMs = outcome.elapsedMs ?? Date.now() - handle.startedAt;

  const ok = !outcome.error && outcome.code === 0 && produced;
  const status = ok ? "success" : outcome.error ? "error" : outcome.code === 0 ? "error" : "error";

  const patch = {
    status,
    finished_at: new Date().toISOString(),
    elapsed_ms: elapsedMs,
    exit_code: outcome.code ?? null,
    signal: outcome.signal ?? null,
    summary: {
      ...parsed,
      output_bytes: produced?.size ?? null,
      output_mb: produced ? Math.round((produced.size / 1024 ** 2) * 100) / 100 : null,
      frames: plan.frames,
      size: plan.size,
      megapixels: (plan.width * plan.height) / 1e6
    }
  };
  if (outcome.error) patch.error = outcome.error.message;
  updateJob(id, patch);

  const payload = {
    job_id: id,
    status,
    output: plan.output,
    output_exists: Boolean(produced),
    output_bytes: produced?.size ?? null,
    elapsed_sec: Math.round(elapsedMs / 100) / 10,
    exit_code: outcome.code ?? null,
    plan: briefPlan(plan),
    summary: patch.summary,
    warnings: plan.warnings,
    substitutions: plan.substitutions,
    log_file: logPath(id),
    argv
  };

  if (!ok) {
    payload.tail = log.lines.slice(-15);
    payload.hint =
      outcome.error?.message ??
      (outcome.code === 0
        ? "the process exited cleanly but wrote no output file — check the tail above"
        : `tela exited with ${outcome.code}`);
  } else if (plan.warnings.length) {
    payload.hint = "finished with warnings (see plan-warnings in the log)";
  }
  return payload;
}

/* ------------------------------------------------------------------ jobs */

export async function inspectJob(input) {
  if (input.job_id) {
    const rec = readJob(input.job_id);
    if (!rec) throw new TelaError(`no such job: ${input.job_id}`, { jobs: listJobs({ limit: 5 }).map((j) => j.job_id) });
    const running = rec.status === "running" && alive(rec.pid);
    const log = tailLog(input.job_id, input.lines ?? 20);
    return {
      ...rec,
      process_alive: running,
      log_tail: log.lines,
      log_exists: log.exists,
      output_exists: rec.output ? fs.existsSync(rec.output) : false
    };
  }

  const rows = listJobs({
    status: input.status,
    tool: input.tool,
    workflow: input.workflow,
    label: input.label,
    limit: input.limit ?? 20
  }).map((j) => ({
    job_id: j.job_id,
    status: j.status,
    created_at: j.created_at,
    workflow: j.workflow,
    output: j.output,
    elapsed_ms: j.elapsed_ms,
    pid: j.pid,
    label: j.label
  }));
  return { jobs: rows, count: rows.length, jobs_dir: path.dirname(logPath("x")) };
}

export async function cancelJob(input) {
  const rec = readJob(input.job_id);
  if (!rec) throw new TelaError(`no such job: ${input.job_id}`);
  if (rec.status !== "running") {
    return {
      job_id: rec.job_id,
      status: rec.status,
      cancelled: false,
      reason: `job is ${rec.status}, nothing to stop`
    };
  }
  const stopped = kill(rec.pid);
  updateJob(rec.job_id, {
    status: "cancelled",
    cancelled_at: new Date().toISOString(),
    signal: "taskkill"
  });
  return {
    job_id: rec.job_id,
    status: "cancelled",
    cancelled: stopped,
    pid: rec.pid,
    note: "partial output (if any) is left on disk; tela does not resume"
  };
}

/* ------------------------------------------------------------------ status */

const CRITICAL_WEIGHTS = [
  ["vae", "minimax_h3_video_vae_int8_convrot.safetensors", "video decode (required for any .mp4)"],
  ["vae", "minimax_h3_audio_vae_fp32.safetensors", "audio decode (--audio generate)"],
  ["vae", "minimax_h3_image_vae_fp16.safetensors", "16 MP stills"]
];

export async function status({ refresh = true } = {}) {
  const rt = await runtime({ refresh });
  const doc = rt.doctor ?? {};
  const checkpoints = doc.checkpoints ?? [];
  const names = new Set(checkpoints.map((c) => c.name));

  const files = CRITICAL_WEIGHTS.map(([sub, name, why]) => {
    // tela resolves weights from every root it knows (TELA_MODELS, then
    // COMFYUI_MODELS), so a file in either one is usable.
    const roots = [rt.settings.models, rt.settings.comfyuiModels].filter(Boolean);
    const candidates = roots.flatMap((root) => [path.join(root, sub, name), path.join(root, "models", sub, name)]);
    const found = candidates.find((p) => fs.existsSync(p)) ?? null;
    return { weight: `${sub}/${name}`, exists: Boolean(found), why, path: found ?? candidates[0] ?? null };
  });

  const perTemplate = listWorkflows().map((w) => {
    const wanted = w.weights?.checkpoint;
    const missing = [];
    let note = null;
    if (w.portable === false) missing.push("unsupported by tela");
    else if (w.portable === "substitute") {
      if (!rt.imageCheckpoint) missing.push("no image-only checkpoint found to substitute");
      else note = `renders with ${rt.imageCheckpoint} (needs allow_substitute)`;
    } else if (wanted && !names.has(wanted)) missing.push(`checkpoint missing: ${wanted}`);
    return { workflow: w.workflow, tool: w.tool, portable: w.portable, ready: missing.length === 0, missing, note };
  });

  return {
    version: rt.version,
    bin: rt.bin,
    ready: Boolean(doc.ok),
    gpu: doc.gpu ?? null,
    host: doc.host ?? null,
    media: doc.media ?? null,
    media_dir: findMediaDir(),
    models: {
      roots: { tela: rt.settings.models || null, comfyui: rt.settings.comfyuiModels || null },
      output_dir: rt.settings.outputDir,
      checkpoints: checkpoints.map((c) => ({
        name: c.name,
        format: c.format,
        gb: c.gb,
        capabilities: c.capabilities,
        source: c.source
      })),
      image_checkpoint: rt.imageCheckpoint,
      critical_files: files
    },
    templates: perTemplate,
    timeout_sec: rt.settings.timeoutSec,
    metadata_file: rt.metadata_file,
    hints: doc.ok
      ? []
      : [
          "tela doctor exited non-zero: missing weights are expected until TELA_MODELS/COMFYUI_MODELS point at them",
          "set tela.models / tela.comfyui_models with tela_metadata_set, then refresh"
        ]
  };
}
