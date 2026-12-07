/**
 * workflows.mjs — the ComfyUI templates in ./workflow, turned into tela plans.
 *
 * A template is the source of truth for *what the artist tuned*: checkpoint,
 * size, frame count, seed, steps, LoRA, references. `buildPlan` overlays a
 * tool call on top of that, and `buildArgv` renders the plan as a `tela render`
 * command line. Nothing here spawns a process — `tela_plan` returns the argv
 * without running it.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { GraphError, analyze, pymod } from "./graph.mjs";
import { TelaError } from "./tela.mjs";

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const WORKFLOW_DIR = process.env.TELA_MCP_WORKFLOW_DIR || path.join(HERE, "workflow");

/** Tool names double as short handles for a template. */
const ALIASES = {
  minimax_t2v: "video_minimax_h3_t2v.json",
  minimax_r2v: "video_minimax_h3_r2v.json",
  comfy_image: "workflow_sdxl_t2i.json"
};

const LATENT_IMAGE_CHECKPOINT_HINT =
  "tela can only render MiniMax-H3 weights. Pass checkpoint:\"<image ckpt>.safetensors\" " +
  "(one whose capabilities are image-only) together with allow_substitute:true, or run this " +
  "template on the comfyui MCP.";

/* ------------------------------------------------------------------ frames */

/** tela accepts 1 or 17k+5. Round up, the way the templates' own math node does. */
export function quantiseFrames(n) {
  const base = Math.round(Number(n));
  if (!Number.isFinite(base) || base <= 1) return 1;
  return base + pymod(5 - (base % 17), 17);
}

export function isValidFrames(n) {
  return n === 1 || (n >= 5 && pymod(n - 5, 17) === 0);
}

/* ------------------------------------------------------------------ registry */

let cache = null;

function readTemplate(file) {
  const full = path.join(WORKFLOW_DIR, file);
  const graph = JSON.parse(fs.readFileSync(full, "utf8"));
  const analysis = analyze(graph, { file });
  return { file, full, analysis };
}

function describeOne({ file, analysis }) {
  const { family, tool, param, switches, switch_nodes, unsupported } = analysis;

  const portability =
    family === "fl2va" || family === "r2v"
      ? { portable: true, mode: "native" }
      : family === "comfy_image"
        ? { portable: "substitute", mode: "substitute", reason: LATENT_IMAGE_CHECKPOINT_HINT }
        : { portable: false, mode: "unsupported", reason: unsupported?.reason ?? "unknown graph" };

  const stepSwitch = switch_nodes.find(
    (sw) => typeof sw.on === "number" && typeof sw.off === "number"
  );

  return {
    workflow: file,
    tool,
    family,
    ...portability,
    generator: analysis.generator?.class_type ?? null,
    weights: {
      checkpoint: param.checkpoint,
      text_encoder: param.clip,
      video_vae: param.video_vae,
      audio_vae: param.audio_vae
    },
    defaults: {
      prompt: param.prompt ? String(param.prompt).slice(0, 160) : null,
      width: param.width,
      height: param.height,
      frames: param.frames,
      duration_sec: param.duration_sec,
      fps: param.fps ?? 24,
      seed: param.seed,
      steps: param.steps,
      sampler: param.sampler,
      cfg: param.cfg,
      audio: param.audio ? "generate" : "none",
      refs: param.refs.filter((r) => r.image).length,
      ref_slots: param.refs.length,
      ref_image_size: param.ref_image_size,
      first_frame: param.first_frame || null,
      last_frame: param.last_frame || null,
      loras: param.loras.map((l) => `${l.name}${l.active ? "" : " (off)"}`)
    },
    steps_switch: stepSwitch ? { default: stepSwitch.off, turbo: stepSwitch.on } : null,
    switches,
    overridable: [
      "prompt",
      "negative_prompt",
      "width",
      "height",
      "size",
      "frames",
      "duration_sec",
      "seed",
      "steps",
      "sampler",
      "cfg",
      "turbo",
      "lora",
      "refs",
      "first_frame",
      "last_frame",
      "audio",
      "checkpoint",
      "output",
      "quant",
      "vram_budget",
      "window_frames",
      "extra_args"
    ]
  };
}

export function listWorkflows() {
  if (cache) return cache;
  if (!fs.existsSync(WORKFLOW_DIR)) {
    throw new TelaError(`workflow directory not found: ${WORKFLOW_DIR}`, { dir: WORKFLOW_DIR });
  }
  const files = fs
    .readdirSync(WORKFLOW_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort();
  cache = files.map((file) => {
    try {
      return describeOne(readTemplate(file));
    } catch (e) {
      return {
        workflow: file,
        tool: "unknown",
        family: "unreadable",
        portable: false,
        mode: "unsupported",
        reason: e.message
      };
    }
  });
  return cache;
}

export function findWorkflow(ref) {
  const all = listWorkflows();
  const wanted = String(ref ?? "").trim();
  if (!wanted) {
    throw new TelaError(`workflow is required; one of: ${all.map((w) => w.workflow).join(", ")}`);
  }
  const file = ALIASES[wanted] ?? (wanted.endsWith(".json") ? wanted : `${wanted}.json`);
  const hit =
    all.find((w) => w.workflow === file) ??
    all.find((w) => w.workflow === wanted) ??
    all.find((w) => w.tool === wanted) ??
    all.find((w) => w.workflow.replace(/\.json$/, "") === wanted.replace(/\.json$/, ""));
  if (!hit) {
    throw new TelaError(`unknown workflow: ${wanted}`, {
      known: all.map((w) => w.workflow)
    });
  }
  return hit;
}

/** tools ↔ templates, and files nothing maps to. */
export function coverage() {
  const all = listWorkflows();
  const byTool = {};
  for (const w of all) (byTool[w.tool] ??= []).push(w.workflow);
  return {
    dir: WORKFLOW_DIR,
    workflows: all.length,
    native: all.filter((w) => w.portable === true).map((w) => w.workflow),
    substitute: all.filter((w) => w.portable === "substitute").map((w) => w.workflow),
    unsupported: all.filter((w) => w.portable === false).map((w) => ({ workflow: w.workflow, reason: w.reason })),
    by_tool: byTool
  };
}

/* ------------------------------------------------------------------ plan */

const SAMPLER_MAP = {
  res_multistep: "euler",
  res_2s: "euler",
  dpmpp_2m: "euler",
  dpmpp_2m_sde: "euler",
  dpmpp_sde: "euler",
  euler_ancestral: "euler",
  euler: "euler",
  lcm: "lcm",
  piflow: "piflow"
};

const round32 = (v) => Math.max(32, Math.round(v / 32) * 32);

function specs(v) {
  if (v == null || v === false || v === "none") return [];
  const list = Array.isArray(v) ? v : [v];
  return list
    .map((item) => (typeof item === "string" ? { path: item } : { ...item }))
    .filter((item) => item.path);
}

function is4bit(checkpoint, quant) {
  const name = String(checkpoint ?? "").toLowerCase();
  if (/(nvfp4|int4|w4a4|w4a8)/.test(name)) return true;
  return (quant ?? []).some((q) => /^(dit=(nvfp4|nvfp4a8|w4a8|w4a4|int4))/.test(q));
}

function loraSpec(lora, { checkpoint, quant, fold }) {
  const strength = Number(lora.strength ?? 1);
  const mode = fold ?? (lora.fold || (is4bit(checkpoint, quant) ? "branch" : null));
  return mode ? `${lora.path}:${strength}:${mode}` : `${lora.path}:${strength}`;
}

/**
 * Overlay a call on a template.
 *
 * @param {object} input   tool arguments (workflow | tool, plus overrides)
 * @param {object} settings metadata.tela + resolved runtime info
 */
export function buildPlan(input, settings) {
  const tpl = findWorkflow(input.workflow ?? input.tool);
  const analysis = readTemplate(tpl.workflow).analysis;
  const param = analysis.param;

  const overrides = [];
  const warnings = [];
  const substitutions = [];
  const notes = [];
  const note = (msg) => warnings.push(msg);

  if (tpl.portable === false) {
    throw new TelaError(`${tpl.workflow} cannot run on tela`, {
      workflow: tpl.workflow,
      family: tpl.family,
      reason: tpl.reason,
      alternatives: ["comfyui MCP: it owns this template", "ffmpeg for any post-process step"]
    });
  }

  const substitute = tpl.portable === "substitute";
  if (substitute && !input.allow_substitute) {
    throw new TelaError(
      `${tpl.workflow} is a ${tpl.family === "comfy_image" ? "non-MiniMax image graph" : "graph tela has no stage for"}`,
      {
        workflow: tpl.workflow,
        reason: tpl.reason,
        how_to_proceed: "pass allow_substitute:true to render the same prompt/size with a MiniMax-H3 image checkpoint",
        substitutions_that_would_apply: [
          "checkpoint -> a MiniMax-H3 image checkpoint",
          "sampler/steps/cfg -> tela's H3 schedule (cfg forced to 1.0)",
          "negative prompt -> dropped (H3 uses a single conditioning stream)"
        ]
      }
    );
  }

  /* ---- checkpoint */
  let checkpoint = input.checkpoint ?? param.checkpoint ?? null;
  if (substitute) {
    checkpoint = input.checkpoint ?? settings.imageCheckpoint ?? null;
    if (!checkpoint) {
      throw new TelaError("no image checkpoint available for the substitution", {
        reason: LATENT_IMAGE_CHECKPOINT_HINT,
        hint: "run tela doctor, or name one explicitly with checkpoint:"
      });
    }
    if (input.checkpoint) substitutions.push(`checkpoint -> ${input.checkpoint} (caller)`);
    else substitutions.push(`checkpoint -> ${checkpoint} (auto: image-only H3 checkpoint)`);
  }
  if (!checkpoint) {
    throw new TelaError(`${tpl.workflow} has no checkpoint node and none was passed`, {
      workflow: tpl.workflow
    });
  }
  if (checkpoint !== param.checkpoint) overrides.push(`checkpoint: ${param.checkpoint} -> ${checkpoint}`);

  /* ---- prompt */
  const prompt = String(input.prompt ?? param.prompt ?? "").trim();
  if (!prompt) {
    throw new TelaError("prompt is empty", {
      workflow: tpl.workflow,
      hint: "the template's prompt node is blank, or it is driven by a wired string — pass prompt:"
    });
  }
  const negative = String(input.negative_prompt ?? (substitute ? "" : (param.negative_prompt ?? ""))).trim();

  /* ---- size */
  let width = Number(input.width ?? param.width ?? 0) || null;
  let height = Number(input.height ?? param.height ?? 0) || null;
  let size = null;
  if (input.size) {
    size = String(input.size);
  } else {
    if (!width || !height) {
      throw new TelaError("cannot determine output size", {
        workflow: tpl.workflow,
        defaults: { width: param.width, height: param.height },
        hint: 'pass size:"WxH" or width/height'
      });
    }
    const w = round32(width);
    const h = round32(height);
    if (w !== width || h !== height) note(`size rounded to a multiple of 32: ${width}x${height} -> ${w}x${h}`);
    width = w;
    height = h;
    size = `${w}x${h}`;
  }

  /* ---- frames */
  const fps = Number(param.fps ?? 24) || 24;
  let frames;
  let duration = null;
  if (input.frames != null) {
    frames = Math.round(Number(input.frames));
    if (!isValidFrames(frames)) {
      const fixed = quantiseFrames(frames);
      note(`frames ${frames} is not 17k+5; rounded up to ${fixed}`);
      frames = fixed;
    }
  } else if (input.duration_sec != null) {
    duration = Number(input.duration_sec);
    frames = quantiseFrames(Math.round(duration * fps));
  } else if (param.frames != null) {
    frames = Math.round(Number(param.frames));
    duration = param.duration_sec != null ? Number(param.duration_sec) : null;
  } else {
    frames = substitute ? 1 : 73;
  }
  if (substitute && frames !== 1) {
    note(`image substitution forces frames=1 (was ${frames})`);
    frames = 1;
  }

  /* ---- sampling */
  let steps = input.steps != null ? Math.round(Number(input.steps)) : param.steps != null ? Math.round(Number(param.steps)) : null;

  let loras = param.loras.filter((l) => l.active).map((l) => ({ path: l.name, strength: l.strength }));
  if (input.lora === "none" || input.lora === false) {
    loras = [];
    if (param.loras.length) overrides.push("lora: none (template LoRA dropped)");
  } else if (input.lora != null) {
    loras = specs(input.lora);
    overrides.push(`lora: ${loras.map((l) => l.path).join(", ") || "none"}`);
  } else if (input.turbo === true && loras.length === 0 && param.loras.length) {
    loras = param.loras.map((l) => ({ path: l.name, strength: l.strength }));
    overrides.push("turbo: LoRA enabled");
  } else if (input.turbo === false && loras.length) {
    loras = [];
    overrides.push("turbo: LoRA disabled");
  }

  if (input.turbo != null) {
    const stepSwitch = analysis.switch_nodes.find((sw) => typeof sw.on === "number" && typeof sw.off === "number");
    if (stepSwitch) {
      const wanted = input.turbo ? stepSwitch.on : stepSwitch.off;
      if (steps == null || steps === (input.turbo ? stepSwitch.off : stepSwitch.on)) {
        steps = Math.round(Number(wanted));
        overrides.push(`steps: ${steps} (turbo=${input.turbo})`);
      }
    }
  }

  let sampler = input.sampler ?? null;
  if (!sampler && param.sampler) {
    const mapped = SAMPLER_MAP[param.sampler];
    if (mapped && mapped !== param.sampler) {
      if (steps == null || steps >= 10) {
        sampler = mapped;
        note(`sampler ${param.sampler} has no tela equivalent; using ${mapped}`);
      } else {
        notes.push(`sampler ${param.sampler} left to tela's default (turbo step count ${steps})`);
      }
    } else if (mapped) {
      sampler = mapped;
    }
  }
  if (sampler && !["lcm", "euler", "piflow"].includes(sampler)) {
    throw new TelaError(`sampler must be lcm, euler or piflow (got ${sampler})`);
  }

  let cfg = input.cfg != null ? Number(input.cfg) : null;
  if (cfg == null) {
    if (substitute) {
      if (param.cfg != null && Number(param.cfg) !== 1) {
        substitutions.push(`cfg ${param.cfg} -> 1.0 (H3 uses a single conditioning stream)`);
        note(`template cfg ${param.cfg} is SDXL/flow-matching guidance; H3 runs at cfg 1.0`);
      }
      cfg = 1.0;
    } else {
      cfg = 1.0;
    }
  }
  if (negative && cfg <= 1.0) {
    note("negative_prompt is ignored while cfg <= 1.0");
  }

  /* ---- references */
  const refs = [];
  const refsIn = input.refs ?? input.ref ?? null;
  const rawRefs = refsIn != null ? specs(refsIn) : specs(param.refs.map((r) => r.image));
  for (const ref of rawRefs) {
    const p = path.resolve(String(ref.path));
    if (!fs.existsSync(p)) note(`reference not found, skipped: ${p}`);
    else refs.push({ path: p, size: ref.size ?? null });
  }

  const pathOrNull = (v, source) => {
    if (!v) return null;
    const p = path.resolve(String(v));
    if (!fs.existsSync(p)) {
      if (source === "template") {
        notes.push(`template image "${v}" is not local; that branch is dropped (tela renders without it)`);
      } else {
        note(`${source} not found, skipped: ${p}`);
      }
      return null;
    }
    return p;
  };
  const firstFrame = pathOrNull(input.first_frame ?? param.first_frame, input.first_frame ? "first_frame" : "template");
  const lastFrame = pathOrNull(input.last_frame ?? param.last_frame, input.last_frame ? "last_frame" : "template");

  if (firstFrame || lastFrame) {
    if (refs.length) note("--ref images are mutually exclusive with --first-frame/--last-frame on tela; refs dropped");
    if (refs.length) refs.length = 0;
    if (frames < 5) {
      note(`first/last frame needs frames >= 5; ${frames} -> 5`);
      frames = 5;
    }
  }

  /* ---- audio */
  let audio = input.audio ?? (param.audio ? "generate" : "none");
  if (audio === true) audio = "generate";
  if (audio === false) audio = "none";
  if (substitute) audio = "none";

  /* ---- quant / window / output */
  const quant = input.quant ? (Array.isArray(input.quant) ? input.quant : [input.quant]) : [];
  const extraIn = input.extra_args ?? input.extra ?? null;
  const extra = extraIn ? (Array.isArray(extraIn) ? extraIn : [extraIn]) : [];

  let windowFrames = input.window_frames ?? null;
  let windowOverlap = input.window_overlap ?? null;
  let windowBlend = input.window_blend ?? null;
  const autoWindow = [];
  if (frames > 124 && windowFrames == null && settings.autoWindow !== false) {
    windowFrames = 124;
    windowOverlap = 39;
    windowBlend = "warmup:4:5";
    autoWindow.push(`frames ${frames} > 124 -> --window-frames 124 --window-overlap 39 --window-blend warmup:4:5`);
  } else if (frames > 124 && windowFrames == null) {
    note(`frames ${frames} exceeds the single-window budget on 16 GB; consider window_frames:124`);
  }

  const ext = frames === 1 ? ".png" : ".mp4";
  const outputDir = path.resolve(input.output_dir ?? settings.outputDir ?? path.join(HERE, "output"));
  let output;
  if (input.output) {
    output = path.resolve(outputDir, String(input.output));
    const got = path.extname(output).toLowerCase();
    if (!got) output += ext;
    else if ((ext === ".png" && got !== ".png") || (ext === ".mp4" && ![".mp4", ".mkv", ".webm"].includes(got))) {
      note(`output extension ${got} does not match a ${frames === 1 ? "still" : "video"} render; using ${ext}`);
      output = output.slice(0, -got.length) + ext;
    }
  } else {
    const stem = tpl.workflow
      .replace(/\.json$/, "")
      .replace(/^video_/, "")
      .replace(/^workflow_/, "");
    const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
    const prefix = param.video_prefix ?? param.image_prefix ?? "";
    const sub = prefix.includes("/") ? prefix.slice(0, prefix.lastIndexOf("/")) : "";
    output = path.join(outputDir, sub, `${stem}_${stamp}${ext}`);
  }

  const plan = {
    workflow: tpl.workflow,
    tool: tpl.tool,
    family: tpl.family,
    mode: substitute ? "substitute" : "native",
    checkpoint,
    text_encoder: param.clip ?? null,
    prompt,
    negative_prompt: negative || null,
    width,
    height,
    size,
    frames,
    duration_sec: duration,
    fps,
    seed: input.seed != null ? Number(input.seed) : param.seed != null ? Number(param.seed) : 0,
    steps,
    sampler,
    cfg,
    audio,
    loras: loras.map((l) => ({ ...l, spec: loraSpec(l, { checkpoint, quant, fold: input.fold }) })),
    refs,
    first_frame: firstFrame,
    last_frame: lastFrame,
    quant,
    window_frames: windowFrames,
    window_overlap: windowOverlap,
    window_blend: windowBlend,
    vram_budget: input.vram_budget ?? null,
    output,
    extra_args: extra,
    overrides,
    substitutions,
    notes,
    auto_applied: autoWindow,
    warnings
  };

  return plan;
}

/* ------------------------------------------------------------------ argv */

/**
 * @param {object} plan
 * @param {{promptFile: string, negativeFile?: string|null}} paths
 */
export function buildArgv(plan, { promptFile, negativeFile = null } = {}) {
  const argv = ["render", "--checkpoint", plan.checkpoint, "--spark", "on"];

  argv.push("--prompt", promptFile ? `@${promptFile}` : plan.prompt);
  if (plan.negative_prompt && plan.cfg > 1.0 && negativeFile) {
    argv.push("--prompt-neg", `@${negativeFile}`);
  }

  argv.push("--size", plan.size);
  argv.push("--frames", String(plan.frames));
  argv.push("--seed", String(plan.seed));
  if (plan.steps != null) argv.push("--steps", String(plan.steps));
  if (plan.sampler) argv.push("--sampler", plan.sampler);
  if (plan.cfg != null) argv.push("--cfg", String(plan.cfg));
  if (plan.audio) argv.push("--audio", String(plan.audio));

  for (const lora of plan.loras) argv.push("--lora", lora.spec);
  for (const ref of plan.refs) argv.push("--ref", ref.size ? `${ref.path}:${ref.size}` : ref.path);
  if (plan.first_frame) argv.push("--first-frame", plan.first_frame);
  if (plan.last_frame) argv.push("--last-frame", plan.last_frame);

  if (plan.window_frames) argv.push("--window-frames", String(plan.window_frames));
  if (plan.window_overlap) argv.push("--window-overlap", String(plan.window_overlap));
  if (plan.window_blend) argv.push("--window-blend", String(plan.window_blend));
  if (plan.vram_budget) argv.push("--vram-budget", String(plan.vram_budget));

  for (const q of plan.quant) argv.push("--quant", q);
  for (const arg of plan.extra_args) argv.push(arg);

  argv.push("-o", plan.output);
  return argv;
}

export function envFor(settings) {
  const env = { NO_COLOR: "1" };
  if (settings.models) env.TELA_MODELS = settings.models;
  if (settings.comfyuiModels) env.COMFYUI_MODELS = settings.comfyuiModels;
  if (settings.outputDir) env.TELA_OUTPUT_DIR = settings.outputDir;
  if (settings.crf != null) env.TELA_CRF = String(settings.crf);
  if (settings.overwrite) env.TELA_OVERWRITE = "1";
  return { ...env, ...(settings.extraEnv ?? {}) };
}

export { GraphError };
