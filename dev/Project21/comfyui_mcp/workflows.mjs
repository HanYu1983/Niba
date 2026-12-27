/**
 * The workflow templates in ./workflow, and the small builder that turns tool arguments into a
 * /prompt payload for each of them.
 *
 * Everything here is pure (plus an injected `upload` for image inputs), so the graphs can be
 * unit-tested without a GPU.
 */

import { readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { ComfyError } from "./comfy.mjs";

export const WORKFLOW_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "workflow");

const DEFAULT_NEGATIVE =
  "blurry, low quality, deformed, ugly, bad anatomy, bad hands, extra fingers, fewer fingers";

/** Load one template. Always a fresh deep copy, so builders can mutate freely. */
export function loadWorkflow(file) {
  const path = resolve(WORKFLOW_DIR, file);
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    throw new ComfyError(`cannot read workflow template ${file}: ${e.code ?? e.message}`, { file: path });
  }
}

export function listWorkflowFiles() {
  try {
    return readdirSync(WORKFLOW_DIR).filter((f) => f.endsWith(".json")).sort();
  } catch {
    return [];
  }
}

/** `"140:131.inputs.prompt"` -> workflow["140:131"].inputs.prompt = value */
export function setPath(target, path, value) {
  const parts = path.split(".");
  let cur = target;
  for (const key of parts.slice(0, -1)) {
    const next = cur[key];
    if (next === null || typeof next !== "object") cur[key] = {};
    cur = cur[key];
  }
  cur[parts.at(-1)] = value;
}

export function dropInput(workflow, nodeId, key) {
  const inputs = workflow[nodeId]?.inputs;
  if (inputs && key in inputs) delete inputs[key];
}

/** Remove whole nodes and any link that pointed at them. */
export function dropNodes(workflow, ids) {
  const gone = new Set(ids);
  for (const id of gone) delete workflow[id];
  for (const node of Object.values(workflow)) {
    for (const [key, value] of Object.entries(node?.inputs ?? {})) {
      if (Array.isArray(value) && value.length === 2 && gone.has(String(value[0]))) {
        delete node.inputs[key];
      }
    }
  }
  return workflow;
}

/** Random 48-bit seed: comfortably inside ComfyUI's int range and readable in logs. */
export function randomSeed() {
  return Math.floor(Math.random() * 2 ** 48);
}

function requirePrompt(args) {
  if (typeof args.prompt !== "string" || args.prompt.trim() === "") {
    throw new ComfyError("prompt is required and must be a non-empty string");
  }
  return args.prompt;
}

function positiveInt(value, fallback, name) {
  if (value === undefined || value === null) return fallback;
  if (!Number.isInteger(value) || value <= 0) throw new ComfyError(`${name} must be a positive integer`, { got: value });
  return value;
}

function clampSeed(value) {
  if (value === undefined || value === null) return randomSeed();
  if (!Number.isInteger(value) || value < 0) throw new ComfyError("seed must be a non-negative integer", { got: value });
  return value;
}

/* ------------------------------------------------------------------ text to image */

/** SDXL-family txt2img: workflow_sdxl_t2i.json, workflow_first_frame.json, workflow_last_frame.json. */
function txt2img(file, defaults, args) {
  const wf = loadWorkflow(file);
  const seed = clampSeed(args.seed);
  const steps = positiveInt(args.steps, defaults.steps, "steps");
  if (args.cfg !== undefined && (typeof args.cfg !== "number" || args.cfg <= 0)) {
    throw new ComfyError("cfg must be a positive number", { got: args.cfg });
  }

  wf["1"].inputs.ckpt_name = args.ckpt_name ?? wf["1"].inputs.ckpt_name;
  wf["2"].inputs.text = requirePrompt(args);
  wf["3"].inputs.text = args.negative_prompt ?? defaults.negative_prompt ?? DEFAULT_NEGATIVE;
  wf["4"].inputs.width = positiveInt(args.width, defaults.width, "width");
  wf["4"].inputs.height = positiveInt(args.height, defaults.height, "height");
  wf["4"].inputs.batch_size = positiveInt(args.batch_size, 1, "batch_size");
  wf["5"].inputs.seed = seed;
  wf["5"].inputs.steps = steps;
  wf["5"].inputs.cfg = args.cfg ?? defaults.cfg;
  wf["5"].inputs.sampler_name = args.sampler_name ?? defaults.sampler_name;
  wf["5"].inputs.scheduler = args.scheduler ?? defaults.scheduler;
  wf["7"].inputs.filename_prefix = args.filename_prefix ?? defaults.filename_prefix;

  return {
    workflow: wf,
    summary: {
      model: wf["1"].inputs.ckpt_name,
      width: wf["4"].inputs.width,
      height: wf["4"].inputs.height,
      batch_size: wf["4"].inputs.batch_size,
      seed,
      steps,
      cfg: wf["5"].inputs.cfg,
      filename_prefix: wf["7"].inputs.filename_prefix
    }
  };
}

const SDXL_DEFAULTS = {
  width: 1024,
  height: 1024,
  steps: 25,
  cfg: 7,
  sampler_name: "euler_ancestral",
  scheduler: "normal",
  filename_prefix: "sdxl"
};

export function buildSdxlT2I(args) {
  return txt2img("workflow_sdxl_t2i.json", SDXL_DEFAULTS, args);
}

export function buildFirstFrame(args) {
  return txt2img(
    "workflow_first_frame.json",
    { ...SDXL_DEFAULTS, steps: 20, filename_prefix: "frame_first" },
    args
  );
}

export function buildLastFrame(args) {
  return txt2img(
    "workflow_last_frame.json",
    { ...SDXL_DEFAULTS, steps: 20, filename_prefix: "frame_last" },
    args
  );
}

/**
 * z-image turbo: distilled, 8 steps, cfg 1 on a zeroed negative (so there is no negative prompt
 * slot at all). The template's UNET/CLIP/VAE are all overridable.
 */
export function buildZImageT2I(args) {
  const wf = loadWorkflow("workflow_z_image_turbo.json");
  const seed = clampSeed(args.seed);

  if (args.unet_name) wf["1"].inputs.unet_name = args.unet_name;
  if (args.clip_name) wf["2"].inputs.clip_name = args.clip_name;
  if (args.vae_name) wf["4"].inputs.vae_name = args.vae_name;
  if (args.shift !== undefined) wf["3"].inputs.shift = args.shift;

  wf["5"].inputs.width = positiveInt(args.width, 1024, "width");
  wf["5"].inputs.height = positiveInt(args.height, 1024, "height");
  wf["5"].inputs.batch_size = positiveInt(args.batch_size, 1, "batch_size");
  wf["6"].inputs.text = requirePrompt(args);
  wf["8"].inputs.seed = seed;
  wf["8"].inputs.steps = positiveInt(args.steps, 8, "steps");
  wf["8"].inputs.cfg = args.cfg ?? 1;
  wf["8"].inputs.sampler_name = args.sampler_name ?? wf["8"].inputs.sampler_name;
  wf["8"].inputs.scheduler = args.scheduler ?? wf["8"].inputs.scheduler;
  wf["10"].inputs.filename_prefix = args.filename_prefix ?? "zimage";

  return {
    workflow: wf,
    summary: {
      model: wf["1"].inputs.unet_name,
      width: wf["5"].inputs.width,
      height: wf["5"].inputs.height,
      batch_size: wf["5"].inputs.batch_size,
      seed,
      steps: wf["8"].inputs.steps,
      cfg: wf["8"].inputs.cfg,
      filename_prefix: wf["10"].inputs.filename_prefix
    }
  };
}

/* ------------------------------------------------------------------ video */

/**
 * MiniMax H3 duration is quantised to 17-frame blocks at 24 fps by the template's math node, so a
 * requested 12 s turns into 294 frames (12.25 s). Override `frames` to bypass the conversion.
 */
function quantiseFrames(requested) {
  // The model pads to the 17k+5 frame grid (verified on the box: 48 -> 56), so round up here
  // instead of reporting a duration the render will not have.
  const raw = Math.max(5, requested);
  return raw + (((5 - (raw % 17)) % 17) + 17) % 17;
}

function setLength(wf, promptNodeId, args, defaultDuration) {
  if (args.frames !== undefined) {
    const frames = quantiseFrames(positiveInt(args.frames, null, "frames"));
    wf[promptNodeId].inputs.length = frames;
    return { frames, duration_sec: Number((frames / 24).toFixed(2)) };
  }
  const duration = args.duration_sec ?? defaultDuration;
  if (typeof duration !== "number" || !(duration > 0)) {
    throw new ComfyError("duration_sec must be a positive number", { got: duration });
  }
  // The math node is already wired; just move the primitive it reads from.
  const floatNode = Object.values(wf).find(
    (n) => n.class_type === "PrimitiveFloat" && n._meta?.title?.toLowerCase().includes("duration")
  );
  if (!floatNode) throw new ComfyError("template changed: no PrimitiveFloat duration node found");
  floatNode.inputs.value = duration;

  const frames = quantiseFrames(Math.round(duration * 24));
  return { frames, duration_sec: Number((frames / 24).toFixed(2)) };
}

function setTurbo(wf, enabled) {
  const boolNode = Object.entries(wf).find(([, n]) => n.class_type === "PrimitiveBoolean");
  if (!boolNode) throw new ComfyError("template changed: no PrimitiveBoolean turbo switch found");
  boolNode[1].inputs.value = Boolean(enabled);
}

function setFps(wf, fps, createVideoNodeId) {
  if (fps === undefined) return wf[createVideoNodeId].inputs.fps;
  if (typeof fps !== "number" || !(fps > 0)) throw new ComfyError("fps must be a positive number", { got: fps });
  wf[createVideoNodeId].inputs.fps = fps;
  return fps;
}

function assertSize(value, fallback, name) {
  const out = positiveInt(value, fallback, name);
  if (out % 32 !== 0) throw new ComfyError(`${name} must be a multiple of 32`, { got: out });
  return out;
}

/** workflow_minimax_h3_t2v.json — text (plus optional first/last frame stills) to video+audio. */
export async function buildMinimaxT2V(args, ctx) {
  const wf = loadWorkflow("video_minimax_h3_t2v.json");
  const width = assertSize(args.width, 512, "width");
  const height = assertSize(args.height, 512, "height");
  const seed = clampSeed(args.seed);
  const turbo = Boolean(args.turbo);

  wf["140:131"].inputs.prompt = requirePrompt(args);
  wf["140:131"].inputs.width = width;
  wf["140:131"].inputs.height = height;
  const timing = setLength(wf, "140:131", args, 12);
  wf["140:129"].inputs.noise_seed = seed;
  setTurbo(wf, turbo);
  wf["92"].inputs.filename_prefix = args.filename_prefix ?? "video/MiniMax_H3";
  const fps = setFps(wf, args.fps, "140:130");

  // Keep the still frames at the generation size, otherwise ImageScale fights the prompt node.
  wf.scale_first.inputs.width = width;
  wf.scale_first.inputs.height = height;
  wf.scale_last.inputs.width = width;
  wf.scale_last.inputs.height = height;
  wf.scale_first.inputs.upscale_method = args.scale_method ?? wf.scale_first.inputs.upscale_method;
  wf.scale_last.inputs.upscale_method = wf.scale_first.inputs.upscale_method;
  wf.scale_first.inputs.crop = args.crop ?? wf.scale_first.inputs.crop;
  wf.scale_last.inputs.crop = wf.scale_first.inputs.crop;

  const inputs = {};
  if (args.first_frame) {
    inputs.first_frame = await ctx.upload(args.first_frame);
    wf.load_first.inputs.image = inputs.first_frame;
  } else {
    dropInput(wf, "140:131", "first_frame");
    dropNodes(wf, ["load_first", "scale_first"]);
  }
  if (args.last_frame) {
    inputs.last_frame = await ctx.upload(args.last_frame);
    wf.load_last.inputs.image = inputs.last_frame;
  } else {
    dropInput(wf, "140:131", "last_frame");
    dropNodes(wf, ["load_last", "scale_last"]);
  }

  return {
    workflow: wf,
    summary: {
      model: wf["140:127"].inputs.unet_name,
      width,
      height,
      fps,
      turbo,
      seed,
      ...timing,
      filename_prefix: wf["92"].inputs.filename_prefix,
      ...inputs
    }
  };
}

/** workflow_minimax_h3_r2v.json — up to nine reference images and three reference audios -> video+audio. */
export const MAX_REF_IMAGES = 9;
export const MAX_REF_AUDIOS = 3;

export async function buildMinimaxR2V(args, ctx) {
  const wf = loadWorkflow("video_minimax_h3_r2v.json");
  const width = assertSize(args.width, 352, "width");
  const height = assertSize(args.height, 608, "height");
  const seed = clampSeed(args.seed);
  const turbo = Boolean(args.turbo);

  const asList = (value) =>
    Array.isArray(value)
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? [value]
        : [];
  const refs = asList(args.reference_images);
  const audios = asList(args.reference_audios);
  if (refs.length === 0 && audios.length === 0) {
    throw new ComfyError("reference_images or reference_audios must hold at least one local path or ComfyUI input name");
  }
  if (refs.length > MAX_REF_IMAGES) {
    throw new ComfyError(`reference_images holds at most ${MAX_REF_IMAGES} images`, { got: refs.length });
  }
  if (audios.length > MAX_REF_AUDIOS) {
    throw new ComfyError(`reference_audios holds at most ${MAX_REF_AUDIOS} audio files`, { got: audios.length });
  }

  wf["136"].inputs.prompt = requirePrompt(args);
  wf["136"].inputs.width = width;
  wf["136"].inputs.height = height;
  wf["136"].inputs.ref_image_size = args.ref_image_size ?? "match";
  const timing = setLength(wf, "136", args, 5);
  wf["129"].inputs.noise_seed = seed;
  setTurbo(wf, turbo);
  wf["92"].inputs.filename_prefix = args.filename_prefix ?? "video/MiniMax_H3_r2v";
  const fps = setFps(wf, args.fps, "130");

  const uploaded = await setReferenceImages(wf, "136", refs, ctx);
  const uploadedAudios = audios.length ? await setReferenceAudios(wf, "136", audios, ctx) : [];

  return {
    workflow: wf,
    summary: {
      model: wf["127"].inputs.unet_name,
      width,
      height,
      fps,
      turbo,
      seed,
      ...timing,
      filename_prefix: wf["92"].inputs.filename_prefix,
      reference_images: uploaded,
      reference_audios: uploadedAudios
    }
  };
}

/**
 * Rebuild the `ref_images.*` slots of a MiniMax node.
 *
 * The template ships three LoadImage nodes, but `ref_images` is a variable-length list — the
 * node takes up to nine plates. Every loader that fed only a ref_image slot is dropped, then
 * one fresh LoadImage per file is wired in slot order, so the count follows the caller.
 */
async function setReferenceImages(workflow, nodeId, files, ctx, max = MAX_REF_IMAGES) {
  if (files.length > max) {
    throw new ComfyError(`a MiniMax prompt holds at most ${max} reference images`, { got: files.length });
  }
  const target = workflow[nodeId];
  if (!target) throw new ComfyError(`workflow has no node ${nodeId}`);

  const slotNodes = new Set();
  const otherLinks = new Set();
  for (const [id, node] of Object.entries(workflow)) {
    for (const [key, value] of Object.entries(node?.inputs ?? {})) {
      if (!Array.isArray(value) || value.length !== 2) continue;
      if (key.startsWith("ref_images.")) slotNodes.add(String(value[0]));
      else otherLinks.add(String(value[0]));
    }
  }
  for (const key of Object.keys(target.inputs)) {
    if (key.startsWith("ref_images.")) delete target.inputs[key];
  }
  dropNodes(
    workflow,
    [...slotNodes].filter((id) => !otherLinks.has(id) && workflow[id]?.class_type === "LoadImage")
  );

  const used = new Set(Object.keys(workflow));
  const nextId = () => {
    let n = 900;
    while (used.has(String(n))) n++;
    used.add(String(n));
    return String(n);
  };

  const uploaded = [];
  for (const [index, file] of files.entries()) {
    const remote = await ctx.upload(file);
    const id = nextId();
    workflow[id] = { inputs: { image: remote }, class_type: "LoadImage" };
    target.inputs[`ref_images.ref_image_${index}`] = [id, 0];
    uploaded.push({ role: `ref_image_${index}`, name: remote });
  }
  return uploaded;
}

/**
 * Rebuild the `ref_audios.ref_audio_N` slots of a MiniMax node. Files are uploaded to
 * ComfyUI's input folder and loaded through LoadAudio nodes (AUDIO output). The ComfyUI node
 * declares this as a COMFY_AUTOGROW_V3 group with prefix `ref_audio_` and max 3 entries.
 */
async function setReferenceAudios(workflow, nodeId, files, ctx, max = MAX_REF_AUDIOS) {
  if (files.length > max) {
    throw new ComfyError(`a MiniMax prompt holds at most ${max} reference audios`, { got: files.length });
  }
  const target = workflow[nodeId];
  if (!target) throw new ComfyError(`workflow has no node ${nodeId}`);

  const slotNodes = new Set();
  const otherLinks = new Set();
  for (const node of Object.values(workflow)) {
    for (const [key, value] of Object.entries(node?.inputs ?? {})) {
      if (!Array.isArray(value) || value.length !== 2) continue;
      const source = String(value[0]);
      if (key.startsWith("ref_audios.ref_audio_")) slotNodes.add(source);
      else otherLinks.add(source);
    }
  }
  for (const key of Object.keys(target.inputs)) {
    if (key.startsWith("ref_audios.")) delete target.inputs[key];
  }
  dropNodes(
    workflow,
    [...slotNodes].filter((id) => !otherLinks.has(id) && workflow[id]?.class_type === "LoadAudio")
  );

  const used = new Set(Object.keys(workflow));
  const nextId = () => {
    let n = 900;
    while (used.has(String(n))) n++;
    used.add(String(n));
    return String(n);
  };

  const uploaded = [];
  for (const [index, file] of files.entries()) {
    const remote = await ctx.upload(file);
    const id = nextId();
    workflow[id] = { inputs: { audio: remote }, class_type: "LoadAudio" };
    target.inputs[`ref_audios.ref_audio_${index}`] = [id, 0];
    uploaded.push({ role: `ref_audio_${index}`, name: remote });
  }
  return uploaded;
}

/** utility-gan_upscaler.json — 4x a video, keeping its audio and frame rate. */
export async function buildUpscaleVideo(args, ctx) {
  if (typeof args.video !== "string" || args.video.trim() === "") {
    throw new ComfyError("video is required: a local path to upload, or a name already in ComfyUI's input folder");
  }
  const wf = loadWorkflow("utility-gan_upscaler.json");
  wf["9"].inputs.file = await ctx.upload(args.video);
  wf["1"].inputs.model_name = args.model_name ?? wf["1"].inputs.model_name;
  wf["12"].inputs.filename_prefix = args.filename_prefix ?? "video/upscaled";
  if (args.codec) wf["12"].inputs.codec = args.codec;

  return {
    workflow: wf,
    summary: {
      model: wf["1"].inputs.model_name,
      video: wf["9"].inputs.file,
      filename_prefix: wf["12"].inputs.filename_prefix
    }
  };
}

/* ------------------------------------------------------------------ music */

const MUSIC_DURATION_MAX = 360;
const AUDIO_QUALITIES = ["V0", "128k", "320k"];

/**
 * audio_minimax_music_3.json — MiniMax Music 3, text (caption) + lyrics to a song, fully local.
 *
 * `max_duration` is an upper bound: the model may end the song earlier, and the encode node's
 * second output (the realised length in seconds) feeds the empty latent, so the two stay in sync.
 * One `SeedNode` drives both the encode and the sampler. `tiled` picks the tiled VAE decode branch
 * through the template's If/Else switch — useful for long songs on a small card.
 */
export function buildMinimaxMusic(args) {
  const wf = loadWorkflow("audio_minimax_music_3.json");
  const encode = wf["37:13"].inputs;
  const sampler = wf["37:9"].inputs;
  const save = wf["35"].inputs;
  const seed = clampSeed(args.seed);

  encode.caption = requirePrompt(args);
  encode.lyrics = typeof args.lyrics === "string" ? args.lyrics : "";
  encode.seed = ["37:38", 0];
  wf["37:38"].inputs.seed = seed;

  const seconds = args.duration_sec ?? 30;
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 1) {
    throw new ComfyError("duration_sec must be a positive number of seconds", { got: args.duration_sec });
  }
  if (seconds > MUSIC_DURATION_MAX) {
    throw new ComfyError(`duration_sec must be at most ${MUSIC_DURATION_MAX}`, { got: seconds });
  }
  encode.max_duration = seconds;

  const steps = positiveInt(args.steps, 30, "steps");
  sampler.steps = steps;
  const cfg = args.cfg ?? 1.7;
  if (typeof cfg !== "number" || !(cfg > 0)) throw new ComfyError("cfg must be a positive number", { got: args.cfg });
  sampler.cfg = cfg;
  encode.cfg_scale = cfg;
  if (args.top_k !== undefined) encode.top_k = positiveInt(args.top_k, 50, "top_k");
  if (args.sampler_name) sampler.sampler_name = args.sampler_name;
  if (args.scheduler) sampler.scheduler = args.scheduler;

  // Both decoders stay wired; the switch only decides which one runs.
  const tiled = args.tiled !== false;
  wf["37:43"].inputs.switch = tiled;
  if (args.tile_size !== undefined) wf["37:42"].inputs.tile_size = positiveInt(args.tile_size, 1536, "tile_size");
  if (args.overlap !== undefined) wf["37:42"].inputs.overlap = positiveInt(args.overlap, 64, "overlap");

  const quality = args.quality ?? "V0";
  if (!AUDIO_QUALITIES.includes(quality)) {
    throw new ComfyError(`quality must be one of ${AUDIO_QUALITIES.join(", ")}`, { got: quality });
  }
  save["format"] = "mp3";
  save["format.quality"] = quality;
  save.filename_prefix = args.filename_prefix ?? "audio/minimax_music3";

  return {
    workflow: wf,
    summary: {
      backend: "minimax-music-3",
      model: wf["37:6"].inputs.unet_name,
      caption: encode.caption,
      lyrics_chars: encode.lyrics.length,
      max_duration_sec: seconds,
      steps,
      cfg,
      tiled,
      quality,
      seed,
      filename_prefix: save.filename_prefix
    }
  };
}

/* ------------------------------------------------------------------ text */

/** llm_qwen3_5_text_gen.json — Qwen3.5 VL, optionally looking at one image. */
export async function buildTextGen(args, ctx) {
  const wf = loadWorkflow("llm_qwen3_5_text_gen.json");
  if (args.clip_name) wf["1"].inputs.clip_name = args.clip_name;

  const node = wf["3"].inputs;
  node.prompt = requirePrompt(args);
  node.max_length = positiveInt(args.max_length, 256, "max_length");
  if (args.thinking !== undefined) node.thinking = Boolean(args.thinking);

  const sampling = args.sampling ?? {};
  node["sampling_mode"] = sampling.mode ?? "on";
  if (node["sampling_mode"] === "on") {
    if (sampling.temperature !== undefined) node["sampling_mode.temperature"] = sampling.temperature;
    if (sampling.top_k !== undefined) node["sampling_mode.top_k"] = sampling.top_k;
    if (sampling.top_p !== undefined) node["sampling_mode.top_p"] = sampling.top_p;
    if (sampling.min_p !== undefined) node["sampling_mode.min_p"] = sampling.min_p;
    if (sampling.repetition_penalty !== undefined) {
      node["sampling_mode.repetition_penalty"] = sampling.repetition_penalty;
    }
    if (sampling.presence_penalty !== undefined) node["sampling_mode.presence_penalty"] = sampling.presence_penalty;
    if (sampling.seed !== undefined) node["sampling_mode.seed"] = clampSeed(sampling.seed);
  }

  if (args.system_prompt) {
    node.system_prompt = args.system_prompt;
    node.use_default_template = false;
  }

  let image = null;
  if (args.image) {
    image = await ctx.upload(args.image);
    wf["2"].inputs.image = image;
  } else {
    dropInput(wf, "3", "image");
    dropNodes(wf, ["2"]);
  }

  return {
    workflow: wf,
    summary: {
      model: wf["1"].inputs.clip_name,
      max_length: node.max_length,
      image,
      filename_prefix: null
    }
  };
}

/* ------------------------------------------------------------------ segmentation */

/**
 * utility_image_segment_wevisone_vl.json — WeVisOne-VL text-prompted foreground/background split.
 *
 * `query` describes the foreground (what to cut out); the WeVisOneDetect segmentation mask marks
 * the complement, so node 51 joins the image with the inverted mask as alpha (transparent cutout)
 * and node 52 joins it with the raw mask as alpha (the remaining background). Both are saved as
 * RGBA PNGs. `filename_prefix`, when given, drives both SaveImage nodes as `<base>_foreground` and
 * `<base>_background`; the individual prefixes can also be set directly.
 */
export async function buildImageSegment(args, ctx) {
  if (typeof args.image !== "string" || args.image.trim() === "") {
    throw new ComfyError("image is required: a local path to upload, or a name already in ComfyUI's input folder");
  }
  if (typeof args.query !== "string" || args.query.trim() === "") {
    throw new ComfyError("query is required: describe the foreground to cut out, e.g. 'human'");
  }

  const wf = loadWorkflow("utility_image_segment_wevisone_vl.json");
  const image = await ctx.upload(args.image);
  wf["10"].inputs.image = image;
  wf["36:1"].inputs.clip_name = args.clip_name ?? wf["36:1"].inputs.clip_name;

  const detect = wf["36:11"].inputs;
  detect.task = "segmentation";
  detect.query = args.query;
  detect.individual_masks = false;
  const maxLength = positiveInt(args.max_length, detect.max_length, "max_length");
  if (maxLength > 32768) throw new ComfyError("max_length must be at most 32768", { got: maxLength });
  detect.max_length = maxLength;

  const base = args.filename_prefix;
  if (base !== undefined && base !== null) {
    const prefix = String(base).trim();
    if (prefix === "") throw new ComfyError("filename_prefix must be a non-empty string");
    wf["51"].inputs.filename_prefix = args.foreground_prefix ?? `${prefix}_foreground`;
    wf["52"].inputs.filename_prefix = args.background_prefix ?? `${prefix}_background`;
  } else {
    if (args.foreground_prefix) wf["51"].inputs.filename_prefix = args.foreground_prefix;
    if (args.background_prefix) wf["52"].inputs.filename_prefix = args.background_prefix;
  }

  return {
    workflow: wf,
    summary: {
      model: wf["36:1"].inputs.clip_name,
      query: detect.query,
      image,
      max_length: detect.max_length,
      foreground_prefix: wf["51"].inputs.filename_prefix,
      background_prefix: wf["52"].inputs.filename_prefix
    }
  };
}

/* ------------------------------------------------------------------ manifest */

/**
 * Tool <-> template map. `requires` is used by comfy_status for a preflight (does the box have
 * the weights this template names?).
 */
export const TOOLS = [
  {
    tool: "sdxl_t2i",
    workflow: "workflow_sdxl_t2i.json",
    kind: "image",
    build: buildSdxlT2I,
    requires: { checkpoints: ["nostrarealisticmix_v20SDXLVAE.safetensors"] }
  },
  {
    tool: "z_image_t2i",
    workflow: "workflow_z_image_turbo.json",
    kind: "image",
    build: buildZImageT2I,
    requires: {
      unets: ["zImageUltimateNSFW_v20.safetensors"],
      clips: ["qwen_3_4b.safetensors"],
      vaes: ["ae.safetensors"]
    }
  },
  {
    tool: "first_frame",
    workflow: "workflow_first_frame.json",
    kind: "image",
    build: buildFirstFrame,
    requires: { checkpoints: ["nostrarealisticmix_v20SDXLVAE.safetensors"] }
  },
  {
    tool: "last_frame",
    workflow: "workflow_last_frame.json",
    kind: "image",
    build: buildLastFrame,
    requires: { checkpoints: ["nostrarealisticmix_v20SDXLVAE.safetensors"] }
  },
  {
    tool: "minimax_t2v",
    workflow: "video_minimax_h3_t2v.json",
    kind: "video",
    build: buildMinimaxT2V,
    requires: {
      unets: ["minimax_h3_fl2va_pruned_int8_convrot.safetensors"],
      clips: ["qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors"],
      vaes: ["minimax_h3_video_vae_fp16.safetensors", "minimax_h3_audio_vae_fp32.safetensors"],
      loras: ["minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors"]
    }
  },
  {
    tool: "minimax_r2v",
    workflow: "video_minimax_h3_r2v.json",
    kind: "video",
    build: buildMinimaxR2V,
    requires: {
      unets: ["minimax_h3_ref2va_pruned_int8_convrot.safetensors"],
      clips: ["qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors"],
      vaes: ["minimax_h3_video_vae_fp16.safetensors", "minimax_h3_audio_vae_fp32.safetensors"],
      loras: ["minimax_h3_ref2v_turbo_4step_v0.1_comfyui_bf16.safetensors"]
    }
  },
  {
    tool: "upscale_video",
    workflow: "utility-gan_upscaler.json",
    kind: "video",
    build: buildUpscaleVideo,
    requires: { upscalers: ["RealESRGAN_x4plus.safetensors"] }
  },
  {
    tool: "text_gen",
    workflow: "llm_qwen3_5_text_gen.json",
    kind: "text",
    build: buildTextGen,
    requires: { clips: ["qwen3.5_4b_bf16.safetensors"] }
  },
  {
    tool: "music_gen",
    workflow: "audio_minimax_music_3.json",
    kind: "audio",
    build: buildMinimaxMusic,
    requires: {
      unets: ["minimax_music3_dit_fp16.safetensors"],
      clips: ["minimax_music3_text_encoder_pruned_int8_convrot.safetensors"],
      vaes: ["minimax_music3_dav.safetensors"]
    }
  },
  {
    tool: "image_segment",
    workflow: "utility_image_segment_wevisone_vl.json",
    kind: "image",
    build: buildImageSegment,
    requires: { clips: ["wevisone_vl_2b_int8_convrot.safetensors"] }
  }
];

export const TOOL_MAP = Object.fromEntries(TOOLS.map((t) => [t.tool, t]));

/** Files present on disk but not wired to a tool (and vice versa). */
export function coverage() {
  const files = listWorkflowFiles();
  const mapped = new Set(TOOLS.map((t) => t.workflow));
  return {
    files,
    unmapped_files: files.filter((f) => !mapped.has(f)),
    missing_files: TOOLS.map((t) => t.workflow).filter((f) => !files.includes(f))
  };
}

export { DEFAULT_NEGATIVE, DEFAULT_NEGATIVE as DEFAULT_NEGATIVE_PROMPT };
