/**
 * graph.mjs — read a ComfyUI API-format graph and pull out the knobs that
 * matter to a diffusion sampler: prompt, size, frame count, seed, steps,
 * sampler, cfg, checkpoint, LoRAs, references.
 *
 * tela does not execute a ComfyUI graph. What this module produces is a
 * *translation source*: the same numbers ComfyUI would have sampled with, so
 * `tela render` can be driven from the template the artist actually tuned.
 *
 * The only non-trivial evaluation is `ComfyMathExpression` — the MiniMax
 * templates quantise duration into `17k+5` frames with
 *   max(5, round(a * 24)) + (5 - (max(5, round(a * 24)) % 17)) % 17
 * which is exactly tela's own frame rule, so it is reproduced rather than
 * copied.
 */

export class GraphError extends Error {
  constructor(message, details) {
    super(message);
    this.name = "GraphError";
    this.details = details;
  }
}

const PRIMITIVES = new Set([
  "PrimitiveInt",
  "PrimitiveFloat",
  "PrimitiveString",
  "PrimitiveStringMultiline",
  "PrimitiveBoolean"
]);

const LATENTS = new Set(["EmptyLatentImage", "EmptySD3LatentImage", "EmptyHunyuanLatentVideo"]);

export function isApiFormat(graph) {
  if (!graph || typeof graph !== "object" || Array.isArray(graph)) return false;
  const values = Object.values(graph);
  return values.length > 0 && values.every((n) => n && typeof n === "object" && "class_type" in n);
}

/** A link is `[nodeId, outputSlot]`. */
export function isLink(v) {
  return Array.isArray(v) && v.length === 2 && typeof v[0] === "string" && typeof v[1] === "number";
}

export function linkTarget(graph, value) {
  if (!isLink(value)) return null;
  const node = graph[value[0]];
  return node ? { id: value[0], node, slot: value[1] } : null;
}

/* ------------------------------------------------------------------ expressions */

const FUNCS = {
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  abs: Math.abs,
  max: Math.max,
  min: Math.min,
  pow: Math.pow,
  sqrt: Math.sqrt,
  int: (v) => Math.trunc(v)
};

/** Modulo that matches Python/ComfyUI (`-11 % 17 === 6`), not JS. */
export function pymod(a, b) {
  return ((a % b) + b) % b;
}

/**
 * Tiny recursive-descent evaluator: numbers, + - * / %, parens, the function
 * table above, and variables from `scope`. No `eval`, no property access.
 */
export function evalExpression(src, scope = {}) {
  const s = String(src ?? "");
  let i = 0;

  const ws = () => {
    while (i < s.length && /\s/.test(s[i])) i += 1;
  };
  const take = (token) => {
    ws();
    if (!s.startsWith(token, i)) return false;
    i += token.length;
    return true;
  };
  const peek = () => {
    ws();
    return s[i];
  };

  function primary() {
    ws();
    if (peek() === "(") {
      take("(");
      const v = expr();
      take(")");
      return v;
    }
    const num = /^\d+(\.\d+)?/.exec(s.slice(i));
    if (num) {
      i += num[0].length;
      return Number(num[0]);
    }
    const id = /^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)*/.exec(s.slice(i));
    if (id) {
      i += id[0].length;
      if (take("(")) {
        const args = [];
        if (peek() !== ")") {
          args.push(expr());
          while (take(",")) args.push(expr());
        }
        take(")");
        const fn = FUNCS[id[0]];
        if (!fn) throw new GraphError(`unknown function in expression: ${id[0]}`);
        return fn(...args);
      }
      if (!(id[0] in scope)) throw new GraphError(`unknown variable in expression: ${id[0]}`);
      return Number(scope[id[0]]);
    }
    throw new GraphError(`cannot parse expression: ${s.slice(i)}`);
  }

  function term() {
    let v = primary();
    for (;;) {
      if (take("*")) v *= primary();
      else if (take("/")) v /= primary();
      else if (take("%")) v = pymod(v, primary());
      else return v;
    }
  }

  function expr() {
    let v = term();
    for (;;) {
      if (take("+")) v += term();
      else if (take("-")) v -= term();
      else return v;
    }
  }

  const out = expr();
  ws();
  if (i !== s.length) throw new GraphError(`trailing input in expression: ${s.slice(i)}`);
  return out;
}

/* ------------------------------------------------------------------ resolution */

const ASPECTS = {
  "1:1": [1, 1],
  "2:3": [2, 3],
  "3:2": [3, 2],
  "3:4": [3, 4],
  "4:3": [4, 3],
  "9:16": [9, 16],
  "16:9": [16, 9],
  "21:9": [21, 9]
};

/** ResolutionSelector: aspect_ratio + megapixels + multiple -> pixel size. */
export function resolveResolution(inputs, fallback = { width: 512, height: 512 }) {
  const label = String(inputs.aspect_ratio ?? "");
  const key = Object.keys(ASPECTS).find((k) => label.startsWith(k));
  const mp = Number(inputs.megapixels ?? 0);
  const multiple = Number(inputs.multiple ?? 32) || 32;
  if (!key || !(mp > 0)) return { ...fallback };
  const [aw, ah] = ASPECTS[key];
  const ratio = aw / ah;
  const h = Math.sqrt((mp * 1e6) / ratio);
  const w = h * ratio;
  const q = (v) => Math.max(multiple, Math.round(v / multiple) * multiple);
  return { width: q(w), height: q(h) };
}

/* ------------------------------------------------------------------ value resolution */

/**
 * Follow a link to a literal. Returns the raw value for primitives, a small
 * descriptor object for loaders/samplers, `null` when the value is computed by
 * something we do not model (an image, a latent, ...).
 */
export function resolveValue(graph, value, depth = 0) {
  if (depth > 24) return null;
  if (!isLink(value)) return value ?? null;

  const target = linkTarget(graph, value);
  if (!target) return null;
  const { node } = target;
  const cls = node.class_type;
  const inp = node.inputs ?? {};

  if (PRIMITIVES.has(cls)) return inp.value ?? null;

  switch (cls) {
    case "ComfyMathExpression": {
      const scope = {};
      for (const [k, v] of Object.entries(inp)) {
        if (!k.startsWith("values.")) continue;
        const name = k.slice("values.".length);
        const resolved = resolveValue(graph, v, depth + 1);
        scope[name] = Number(resolved);
        scope[k] = Number(resolved);
      }
      try {
        return evalExpression(inp.expression, scope);
      } catch {
        return null;
      }
    }
    case "ComfySwitchNode": {
      const on = resolveValue(graph, inp.switch, depth + 1);
      return resolveValue(graph, on ? inp.on_true : inp.on_false, depth + 1);
    }
    case "ResolutionSelector": {
      const r = resolveResolution(inp);
      return { width: r.width, height: r.height, kind: "resolution" };
    }
    case "LoadImage":
      return { image: inp.image ?? "", kind: "image" };
    case "ImageScale":
    case "ImageScaleBy":
    case "ImageResize":
      return resolveValue(graph, inp.image, depth + 1);
    case "LoadVideo":
      return { video: inp.file ?? "", kind: "video" };
    case "UNETLoader":
      return { checkpoint: inp.unet_name, kind: "checkpoint" };
    case "CheckpointLoaderSimple":
      return { checkpoint: inp.ckpt_name, kind: "checkpoint" };
    case "CLIPLoader":
      return { clip: inp.clip_name, clip_type: inp.type, kind: "clip" };
    case "VAELoader":
      return { vae: inp.vae_name, kind: "vae" };
    case "LoraLoaderModelOnly":
    case "LoraLoader":
      return {
        lora: inp.lora_name,
        strength: inp.strength_model ?? inp.strength_clip ?? 1,
        kind: "lora"
      };
    case "RandomNoise":
      return { seed: resolveValue(graph, inp.noise_seed, depth + 1), kind: "seed" };
    case "KSamplerSelect":
      return { sampler: inp.sampler_name, kind: "sampler" };
    case "BasicScheduler":
      return {
        scheduler: inp.scheduler,
        steps: resolveValue(graph, inp.steps, depth + 1),
        kind: "scheduler"
      };
    case "KSampler":
    case "KSamplerAdvanced":
      return {
        seed: resolveValue(graph, inp.seed, depth + 1),
        steps: resolveValue(graph, inp.steps, depth + 1),
        cfg: inp.cfg,
        sampler: inp.sampler_name,
        scheduler: inp.scheduler,
        denoise: inp.denoise,
        kind: "sampler"
      };
    case "CreateVideo":
      return { fps: resolveValue(graph, inp.fps, depth + 1), kind: "video" };
    case "CLIPTextEncode":
      return { text: resolveValue(graph, inp.text, depth + 1), kind: "text" };
    case "TextGenerate":
      return { text: inp.prompt ?? "", kind: "text" };
    case "SaveVideo":
    case "SaveImage":
      return { prefix: inp.filename_prefix ?? "", kind: "save" };
    case "PrimitiveNode":
      return inp.value ?? null;
    default:
      return null;
  }
}

export function findNodes(graph, predicate) {
  return Object.entries(graph)
    .filter(([, n]) => predicate(n))
    .map(([id, n]) => ({ id, ...n }));
}

export function findByClass(graph, cls) {
  const names = Array.isArray(cls) ? cls : [cls];
  return findNodes(graph, (n) => names.includes(n.class_type));
}

/** The node a link points at, or null. */
export function inputNode(graph, node, key) {
  const target = linkTarget(graph, node?.inputs?.[key]);
  return target ? { id: target.id, ...target.node } : null;
}

/** Both arms of a ComfySwitchNode, plus which one is live. */
export function switchInfo(graph, node) {
  const on = resolveValue(graph, node.inputs?.on_true);
  const off = resolveValue(graph, node.inputs?.on_false);
  const value = resolveValue(graph, node.inputs?.switch);
  const trueNode = inputNode(graph, node, "on_true");
  const falseNode = inputNode(graph, node, "on_false");
  const truthy = value === true || value === "true";
  return {
    id: node.id,
    title: node._meta?.title ?? "",
    value: truthy,
    on,
    off,
    live: truthy ? on : off,
    live_node: truthy ? trueNode : falseNode,
    on_node: trueNode ? { id: trueNode.id, class_type: trueNode.class_type } : null,
    off_node: falseNode ? { id: falseNode.id, class_type: falseNode.class_type } : null,
    branch_class: [trueNode?.class_type ?? null, falseNode?.class_type ?? null]
  };
}

/* ------------------------------------------------------------------ analysis */

function classify(graph) {
  if (findByClass(graph, "MiniMaxH3ReferenceToVideo").length) {
    return { family: "r2v", tool: "minimax_r2v" };
  }
  if (findByClass(graph, "MiniMaxH3ImageToVideo").length) {
    return { family: "fl2va", tool: "minimax_t2v" };
  }
  if (findByClass(graph, ["TextGenerate", "SaveText", "PreviewAny"]).length && !findByClass(graph, "KSampler").length) {
    return { family: "text", tool: "comfy_text_gen" };
  }
  if (findByClass(graph, ["UpscaleModelLoader", "ImageUpscaleWithModel"]).length) {
    return { family: "upscale", tool: "comfy_upscale" };
  }
  if (findByClass(graph, "KSampler").length && findByClass(graph, [...LATENTS]).length) {
    return { family: "comfy_image", tool: "comfy_image" };
  }
  return { family: "unknown", tool: "unknown" };
}

/**
 * @returns {{
 *   family: string, tool: string,
 *   generator: {id: string, class_type: string} | null,
 *   param: object, switches: object[],
 *   unsupported: null | {reason: string, kind: string}
 * }}
 */
export function analyze(graph, { file = "" } = {}) {
  if (!isApiFormat(graph)) {
    throw new GraphError(`not a ComfyUI API-format graph: ${file}`, { file });
  }

  const { family, tool } = classify(graph);
  const switchNodes = findByClass(graph, "ComfySwitchNode").map((n) => switchInfo(graph, n));
  const switches = findByClass(graph, "PrimitiveBoolean").map((n) => ({
    id: n.id,
    title: n._meta?.title ?? "",
    value: resolveValue(graph, [n.id, 0]) === true
  }));

  const param = {
    prompt: null,
    negative_prompt: null,
    width: null,
    height: null,
    frames: null,
    duration_sec: null,
    fps: null,
    seed: null,
    steps: null,
    sampler: null,
    scheduler: null,
    cfg: null,
    checkpoint: null,
    clip: null,
    video_vae: null,
    audio_vae: null,
    refs: [],
    ref_image_size: null,
    first_frame: null,
    last_frame: null,
    loras: [],
    audio: false,
    image_prefix: null,
    video_prefix: null
  };

  /* ---- the generator node */
  let generator = null;
  if (family === "r2v") generator = findByClass(graph, "MiniMaxH3ReferenceToVideo")[0];
  else if (family === "fl2va") generator = findByClass(graph, "MiniMaxH3ImageToVideo")[0];
  else if (family === "text") generator = findByClass(graph, "TextGenerate")[0];
  else if (family === "comfy_image") generator = findByClass(graph, "KSampler")[0];

  if (generator) {
    const inp = generator.inputs ?? {};
    if (family === "r2v" || family === "fl2va") {
      param.prompt = resolveValue(graph, inp.prompt);
      param.width = resolveValue(graph, inp.width)?.width ?? resolveValue(graph, inp.width);
      param.height = resolveValue(graph, inp.height)?.height ?? resolveValue(graph, inp.height);
      param.frames = resolveValue(graph, inp.length);
      param.ref_image_size = inp.ref_image_size ?? null;

      // duration that produced the frame count
      const exprNode = inputNode(graph, generator, "length");
      if (exprNode?.class_type === "ComfyMathExpression") {
        const feed = Object.entries(exprNode.inputs ?? {}).find(([k]) => k.startsWith("values."));
        if (feed) param.duration_sec = resolveValue(graph, feed[1]);
      }

      for (const [key, value] of Object.entries(inp)) {
        if (!key.startsWith("ref_images.")) continue;
        const img = resolveValue(graph, value);
        param.refs.push({
          slot: Number(key.split(".").pop() ?? param.refs.length),
          image: img?.image ?? (typeof img === "string" ? img : "")
        });
      }
      param.refs.sort((a, b) => a.slot - b.slot);

      const first = resolveValue(graph, inp.first_frame);
      const last = resolveValue(graph, inp.last_frame);
      param.first_frame = first?.image ?? (typeof first === "string" ? first : null);
      param.last_frame = last?.image ?? (typeof last === "string" ? last : null);
    } else if (family === "text") {
      param.prompt = inp.prompt ?? null;
      const img = resolveValue(graph, inp.image);
      param.refs.push({ slot: 0, image: img?.image ?? "" });
    } else if (family === "comfy_image") {
      param.seed = resolveValue(graph, inp.seed);
      param.steps = resolveValue(graph, inp.steps);
      param.cfg = inp.cfg ?? null;
      param.sampler = inp.sampler_name ?? null;
      param.scheduler = inp.scheduler ?? null;
      const pos = inputNode(graph, generator, "positive");
      if (pos?.class_type === "CLIPTextEncode") param.prompt = resolveValue(graph, pos.inputs?.text);
      const neg = inputNode(graph, generator, "negative");
      if (neg?.class_type === "CLIPTextEncode") param.negative_prompt = resolveValue(graph, neg.inputs?.text);
      const latent = inputNode(graph, generator, "latent_image");
      if (latent && LATENTS.has(latent.class_type)) {
        param.width = resolveValue(graph, latent.inputs?.width) ?? latent.inputs?.width;
        param.height = resolveValue(graph, latent.inputs?.height) ?? latent.inputs?.height;
      }
    }
  }

  /* ---- shared nodes */
  const noise = findByClass(graph, "RandomNoise")[0];
  if (noise && param.seed == null) param.seed = resolveValue(graph, [noise.id, 0])?.seed ?? resolveValue(graph, noise.inputs?.noise_seed);

  const schedule = findByClass(graph, "BasicScheduler")[0];
  if (schedule) {
    if (param.steps == null) param.steps = resolveValue(graph, schedule.inputs?.steps);
    param.scheduler ??= schedule.inputs?.scheduler ?? null;
  }

  const samplerNode = findByClass(graph, "KSamplerSelect")[0];
  if (samplerNode && !param.sampler) {
    param.sampler = resolveValue(graph, [samplerNode.id, 0])?.sampler ?? samplerNode.inputs?.sampler_name ?? null;
  }

  const unet = findByClass(graph, ["UNETLoader", "CheckpointLoaderSimple"])[0];
  if (unet) param.checkpoint = unet.inputs?.unet_name ?? unet.inputs?.ckpt_name ?? null;

  const clip = findByClass(graph, "CLIPLoader")[0];
  if (clip) param.clip = clip.inputs?.clip_name ?? null;

  const videoDecode = findByClass(graph, "VAEDecode")[0];
  if (videoDecode) {
    const v = inputNode(graph, videoDecode, "vae");
    param.video_vae = v?.inputs?.vae_name ?? null;
  }
  const audioDecode = findByClass(graph, "VAEDecodeAudio")[0];
  if (audioDecode) {
    const v = inputNode(graph, audioDecode, "vae");
    param.audio_vae = v?.inputs?.vae_name ?? null;
  }
  param.audio = Boolean(audioDecode);

  const createVideo = findByClass(graph, "CreateVideo")[0];
  if (createVideo) param.fps = resolveValue(graph, createVideo.inputs?.fps) ?? createVideo.inputs?.fps ?? null;

  const saveVideo = findByClass(graph, "SaveVideo")[0];
  if (saveVideo) param.video_prefix = saveVideo.inputs?.filename_prefix ?? null;
  const saveImage = findByClass(graph, "SaveImage")[0];
  if (saveImage) param.image_prefix = saveImage.inputs?.filename_prefix ?? null;

  /* ---- LoRAs, with the switch that enables them */
  for (const node of findByClass(graph, ["LoraLoaderModelOnly", "LoraLoader"])) {
    const gate = switchNodes.find((sw) => sw.on_node?.id === node.id || sw.off_node?.id === node.id);
    const active = gate ? (gate.on_node?.id === node.id ? gate.value : !gate.value) : true;
    param.loras.push({
      name: node.inputs?.lora_name,
      strength: node.inputs?.strength_model ?? node.inputs?.strength_clip ?? 1,
      active,
      switch_id: gate?.id ?? null
    });
  }

  /* ---- unsupported families */
  let unsupported = null;
  if (family === "text") {
    unsupported = {
      kind: "no_text_model",
      reason:
        "tela has no text/vision LM stage: the MiniMax-H3 bundles ship a Qwen3-VL encoder for " +
        "prompting, not a sampler that emits captions. Use the comfyui MCP for this template."
    };
  } else if (family === "upscale") {
    unsupported = {
      kind: "no_upscaler",
      reason:
        "tela has no ESRGAN/upscale stage. Upscale the rendered mp4 with ffmpeg " +
        "(e.g. -vf scale=2*w:2*h:flags=lanczos) or run this template on ComfyUI."
    };
  } else if (family === "unknown") {
    unsupported = {
      kind: "unknown_graph",
      reason: "no MiniMax-H3 generator node and no KSampler+latent pair found; cannot map this graph onto tela."
    };
  }

  return {
    family,
    tool,
    generator: generator ? { id: generator.id, class_type: generator.class_type } : null,
    param,
    switches,
    switch_nodes: switchNodes,
    unsupported
  };
}
