/**
 * Build a Dreamina canvas from a story JSON (references + audio + shots).
 *
 *   node workspace/tools/dreamina_canvas_from_json.mjs --json test_story12/第一章_雨日書籤.json
 *   node workspace/tools/dreamina_canvas_from_json.mjs --json test_story12/第一章_雨日書籤.json --project-id <uuid>
 *   node workspace/tools/dreamina_canvas_from_json.mjs --json test_story12/第一章_雨日書籤.json --dry-run
 *
 * What it creates (no node is ever run — no credits are spent):
 *   1. every reference image / audio -> uploaded resource -> image node / audio node
 *      env references become plain image nodes (never element nodes): the image is uploaded
 *      when it exists and the ref prompt is written onto the node as its t2i prompt draft
 *      (`--mode t2i --prompt ...`, saved only — not run); when the env image does not exist
 *      yet the upload is skipped and the image node is still created carrying the prompt.
 *   2. every character reference      -> element node (main = its image node, voice = its paired audio node)
 *   3. every shot                     -> video node (mode m2v) wired to those elements
 *   3b. shots with music_prompt        -> audio node (mode music, prompt + music_duration written,
 *                                         NOT run). Needs a model from `model ls --type audio` whose
 *                                         mode is "music"; override with `--music-model <id>`.
 *                                         `--no-music` skips this step.
 *   4. one timeline at the bottom      -> every shot video node as a visual clip, in story order
 *      NOTE: Dreamina refuses to build a timeline while a source node has no bound media
 *      (error 20049 source_node_has_no_output). Un-run shot nodes therefore leave the
 *      timeline "pending": the script records it, keeps going, and builds/updates it on a
 *      later re-run once the shot nodes have outputs. `--no-timeline` skips it entirely.

 * Prompt mapping for a shot (original MiniMax-style tags -> canvas chips):
 *   <Picture N>  -> {{node:element}}  (character image; the element's main)
 *   <Audio N>    -> {{node:element}}  (the element that owns this audio as its voice)
 *   <Subject K>  -> {{node:element}}  (resolved through "from <Picture P>" in subject_definitions)
 *   Any ref that has no element (e.g. an unpaired audio, or an env image node) falls back to
 *   its own media node.
 *
 *   `--raw-prompt` turns all of that off: the shot prompt is sent exactly as written
 *   (tags such as <Subject 1> stay in the text, no {{node:...}} chips are injected) and
 *   every ref in shot.ref_ids is simply attached with --ref. Use it for story JSONs whose
 *   prompts are self-contained MiniMax prompts (inline "subject_definitions:" block), where
 *   <Subject N> is a written-out description rather than a reference to an image.
 *   Shots with zero refs fall back to mode t2v when the chosen mode requires references.
 *
 * Media lookup:
 *   <json dir>/output/<json base>/refs/<ref id>/
 *     both kinds: <json base>.metadata.json selectedRefs[<id>] wins if that file exists;
 *                 otherwise the newest file of the right kind (mtime, then name stamp/index)
 *     image: *.png / *.jpg / *.webp / *.bmp
 *     audio: *.wav / *.mp3 / ...
 *
 * State lives in <output>/canvas_state.json, so re-running the script is idempotent:
 * existing nodes are verified with `node show` and reused; missing ones are recreated.
 *
 * Options:
 *   --json <file>            story JSON (or first positional arg)
 *   --output <dir>           default <json dir>/output/<json base>
 *   --project-id <uuid>      write into an existing canvas (default: reuse state, else create)
 *   --canvas-name <name>     canvas name when creating (default: metadata.name or json base)
 *   --model <id>             video model (default dreamina_happywan)
 *   --mode <m2v|t2v|...>     video mode (default m2v)
 *   --ratio <16:9|9:16|...>  default 16:9
 *   --resolution <480p|...>  default 480p
 *   --pairs a=b,c=d          character->audio pairing override (default: auto by id suffix)
 *   --raw-prompt             keep shot prompts verbatim (no <Picture>/<Audio>/<Subject> rewriting)
 *   --shots id1,id2          only build these shots (refs/elements are still built)
 *   --music-model <id>       audio model for music nodes (default: first mode=music model in `model ls --type audio`)
 *   --no-music               do not create music nodes from shot.music_prompt / music_duration
 *   --no-timeline            do not create/update the timeline node
 *   --timeline-title <name>  timeline node title (default "<metadata name or json base> timeline")
 *   --dry-run                plan only; no canvas, no uploads, no writes to the service
 *   --no-verify              skip the `node show` check of cached node ids
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

import { boolArg, listArg, parseArgs, usage } from "../lib/args.mjs";

const CLI = "dreamina-canvas";
const IMAGE_RE = /\.(png|jpe?g|webp|bmp)$/i;
const AUDIO_RE = /\.(wav|mp3|m4a|flac|ogg|aac)$/i;

// ---------------------------------------------------------------- CLI wrapper

function cli(args) {
  const res = spawnSync(CLI, [...args, "--format", "json", "--non-interactive"], {
    encoding: "utf8",
    maxBuffer: 128 * 1024 * 1024,
    windowsHide: true
  });
  if (res.error) throw new Error(`cannot run ${CLI}: ${res.error.message}`);
  const stdout = (res.stdout ?? "").trim();
  const stderr = (res.stderr ?? "").trim();
  let body = null;
  for (const text of [stdout, stderr]) {
    if (body || !text) continue;
    try {
      body = JSON.parse(text);
    } catch {
      const i = text.indexOf("{");
      const j = text.lastIndexOf("}");
      if (i >= 0 && j > i) {
        try {
          body = JSON.parse(text.slice(i, j + 1));
        } catch {
          /* keep null */
        }
      }
    }
  }
  if (res.status !== 0 || !body || body.ok === false) {
    const msg = body?.error?.message ?? (stderr || stdout || `exit ${res.status}`);
    const diag = body?.error?.diagnostics ? ` ${JSON.stringify(body.error.diagnostics)}` : "";
    const err = new Error(`dreamina-canvas ${args.slice(0, 2).join(" ")} failed: ${msg}${diag}`);
    err.code = body?.error?.code;
    err.reason = body?.error?.reason;
    err.diagnostics = body?.error?.diagnostics;
    throw err;
  }
  return body.data;
}

/** Timeline creation fails while any source node has no rendered media yet. */
function isMediaNotReady(e) {
  return e?.code === 20049 || e?.reason === "source_node_has_no_output" || /timeline source media is not ready|has no bound media/i.test(String(e?.message ?? ""));
}

/** Put the timeline under everything that already exists on the canvas. */
function timelinePosition(state) {
  let bottom = 0;
  for (const group of [state.refs, state.elements, state.shots, state.music]) {
    for (const v of Object.values(group ?? {})) {
      if (v.layout && Number.isFinite(v.layout.y) && Number.isFinite(v.layout.height)) {
        bottom = Math.max(bottom, v.layout.y + v.layout.height);
      }
    }
  }
  return { x: 0, y: Math.round(bottom + 200) };
}

// ---------------------------------------------------------------- story helpers

const typeOf = (ref) => String(ref?.type ?? "").toLowerCase();
const kindOf = (ref) => (typeOf(ref) === "audio" ? "audio" : "image");
const mediaTypeOf = (ref) => (kindOf(ref) === "audio" ? "audio" : "image");
/** env 參考圖只建立 image node（上傳圖片＋寫上提示詞），不建立 element node。 */
const isEnvRef = (ref) => typeOf(ref) === "env";

function stampOf(name) {
  const m = /_(\d{10,})_/.exec(name);
  return m ? Number(m[1]) : 0;
}

function readJson(file, fallback = null) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(file, value) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2) + "\n", "utf8");
  renameSync(tmp, file);
}

function mtimeOf(file) {
  try {
    return statSync(file).mtimeMs;
  } catch {
    return 0;
  }
}

/**
 * Pick the file to upload for one ref:
 *   1. <json base>.metadata.json selectedRefs[ref.id] if it names a file that exists here
 *   2. otherwise the most recently created file of the expected kind (mtime, then name
 *      stamp/index as tie-breakers) — i.e. the latest generated plate / audio
 */
function resolveRefFile(ref, refsDir, metadata, { optional = false } = {}) {
  const dir = join(refsDir, ref.id);
  if (!existsSync(dir)) {
    if (optional) return null;
    throw new Error(`ref folder not found: ${dir}`);
  }
  const files = readdirSync(dir).filter((f) => {
    try {
      return statSync(join(dir, f)).isFile();
    } catch {
      return false;
    }
  });

  // 1) explicit pick from metadata
  const selected = metadata?.selectedRefs?.[ref.id];
  if (selected && files.includes(selected)) return join(dir, selected);
  if (selected) {
    console.warn(`[warn] ${ref.id}: selectedRefs names ${selected}, which is not in ${dir}; using the newest file instead`);
  }

  // 2) newest file of the expected kind
  const isAudio = kindOf(ref) === "audio";
  const candidates = files.filter((f) => (isAudio ? AUDIO_RE : IMAGE_RE).test(f));
  if (!candidates.length) {
    if (optional) return null;
    throw new Error(`no ${isAudio ? "audio" : "image"} file for ref ${ref.id} in ${dir}`);
  }
  candidates.sort((a, b) => {
    const ta = mtimeOf(join(dir, a));
    const tb = mtimeOf(join(dir, b));
    if (tb !== ta) return tb - ta;
    const sa = stampOf(a);
    const sb = stampOf(b);
    if (sb !== sa) return sb - sa;
    return b.localeCompare(a, undefined, { numeric: true });
  });
  return join(dir, candidates[0]);
}

/** Pair each character with an audio ref. Default rule: same id suffix (char_f -> aud_f). */
function resolvePairs(refs, override) {
  const pairs = new Map();
  // env 參考圖不是角色，不參與配音配對。
  const chars = refs.filter((r) => kindOf(r) === "image" && !isEnvRef(r));
  const audios = refs.filter((r) => kindOf(r) === "audio");
  const charIds = new Set(chars.map((r) => r.id));
  const audioIds = new Set(audios.map((r) => r.id));

  if (override.size) {
    for (const [c, a] of override) {
      if (!charIds.has(c)) throw new Error(`--pairs: ${c} is not an image/character reference`);
      if (!audioIds.has(a)) throw new Error(`--pairs: ${a} is not an audio reference`);
      pairs.set(c, a);
    }
    return pairs;
  }

  const suffix = (id) => {
    const m = /^[a-zA-Z]+[_-](.+)$/.exec(id);
    return m ? m[1].toLowerCase() : id.toLowerCase();
  };
  for (const c of chars) {
    const hit = audios.find((a) => suffix(a.id) === suffix(c.id));
    if (hit) pairs.set(c.id, hit.id);
  }
  return pairs;
}

// ---------------------------------------------------------------- model spec

let videoModelsCache = null;

function loadVideoSpec(modelId, mode) {
  const data = videoModelsCache ?? (videoModelsCache = cli(["model", "ls", "--type", "video"]));
  const item = data.items.find((it) => it.model === modelId || (it.aliases ?? []).includes(modelId));
  if (!item) {
    throw new Error(`video model not found: ${modelId}. available: ${data.items.map((i) => i.model).join(", ")}`);
  }
  const spec = (item.modes ?? []).find((m) => m.name === mode);
  if (!spec) throw new Error(`model ${item.model} has no mode "${mode}" (has: ${(item.modes ?? []).map((m) => m.name).join(", ")})`);
  return { model: item.model, displayName: item.displayName, ...spec };
}

function flagOf(spec, name) {
  return (spec.flags ?? []).find((f) => f.flag === name) ?? null;
}

function resolveDuration(spec, requested) {
  const flag = flagOf(spec, "--duration");
  if (!flag) return { seconds: requested, note: null };
  if (Array.isArray(flag.values) && flag.values.length) {
    const allowed = flag.values.map(Number).filter(Number.isFinite).sort((a, b) => a - b);
    if (allowed.includes(requested)) return { seconds: requested, note: null };
    const nearest = allowed.reduce((a, b) => (Math.abs(b - requested) < Math.abs(a - requested) ? b : a));
    return { seconds: nearest, note: `duration ${requested}s not allowed; nearest allowed is ${nearest}s (allowed: ${allowed.join(",")})` };
  }
  const min = Number.isFinite(flag.min) ? flag.min : requested;
  const max = Number.isFinite(flag.max) ? flag.max : requested;
  const step = Number.isFinite(flag.step) && flag.step > 0 ? flag.step : 1;
  let v = Math.min(max, Math.max(min, requested));
  v = Math.round((v - min) / step) * step + min;
  v = Math.min(max, Math.max(min, v));
  if (v === requested) return { seconds: requested, note: null };
  return { seconds: v, note: `duration ${requested}s clamped to ${v}s (${spec.model}/${spec.name} allows ${min}-${max}s)` };
}

function resolveOption(spec, flagName, wanted) {
  const flag = flagOf(spec, flagName);
  if (!flag || !Array.isArray(flag.values) || !flag.values.length) return { value: wanted, note: null };
  const hit = flag.values.find((v) => String(v).toLowerCase() === String(wanted).toLowerCase());
  if (hit) return { value: hit, note: null };
  const fallback = flag.defaultValue ?? flag.values[0];
  return { value: fallback, note: `${flagName} ${wanted} not allowed; using ${fallback} (allowed: ${flag.values.join(", ")})` };
}

// ---------------------------------------------------------------- music spec

let audioModelsCache = null;

/** Friendly names shown in the Dreamina UI -> CLI model ids. */
const MUSIC_MODEL_ALIASES = new Map([
  ["minimax music 3.0", "minimax_music_3"],
  ["minimax music 3.0 by minimax", "minimax_music_3"],
  ["minimax_music_3.0", "minimax_music_3"],
  ["mureka v8", "mureka_v8"],
  ["mureka v8 by mureka", "mureka_v8"]
]);
/** Tried when `model ls --type audio` exposes no mode=music model at all. */
const MUSIC_MODEL_FALLBACKS = ["minimax_music_3", "mureka_v8"];

function normalizeMusicModel(id) {
  const raw = String(id).trim();
  return MUSIC_MODEL_ALIASES.get(raw.toLowerCase()) ?? raw;
}

/**
 * Music generation needs an audio model whose mode is "music".
 * With `preferred` (--music-model) that id is used as-is; otherwise the first such model
 * from `model ls --type audio` is picked, falling back to known music model ids when the
 * catalog lists none (some CLI builds do not expose them yet).
 */
function loadMusicSpec(preferred) {
  let items = [];
  let catalogError = null;
  try {
    const data = audioModelsCache ?? (audioModelsCache = cli(["model", "ls", "--type", "audio"]));
    items = data.items ?? [];
  } catch (e) {
    catalogError = e;
  }
  const findMusicMode = (id) => {
    const item = items.find((it) => it.model === id || (it.aliases ?? []).includes(id));
    return { item, spec: (item?.modes ?? []).find((m) => m.name === "music") ?? null };
  };

  if (preferred) {
    const id = normalizeMusicModel(preferred);
    const { item, spec } = findMusicMode(id);
    return { model: item?.model ?? id, spec, catalogError, note: spec ? null : `${id} is not listed with mode=music in \`model ls --type audio\`; using it as given` };
  }
  if (catalogError) throw catalogError;
  for (const it of items) {
    const spec = (it.modes ?? []).find((m) => m.name === "music");
    if (spec) return { model: it.model, spec, catalogError: null, note: null };
  }
  for (const id of MUSIC_MODEL_FALLBACKS) {
    const { item, spec } = findMusicMode(id);
    if (spec) return { model: item.model, spec, catalogError: null, note: null };
  }
  return {
    model: MUSIC_MODEL_FALLBACKS[0],
    spec: null,
    catalogError: null,
    note: `no mode=music model in \`model ls --type audio\`; falling back to ${MUSIC_MODEL_FALLBACKS[0]} (override with --music-model <id>)`
  };
}

// ---------------------------------------------------------------- shot prompt

function buildShotPlan(shot, ctx, opts = {}) {
  const rawPrompt = Boolean(opts.rawPrompt);
  const warnings = [];
  const refIds = Array.isArray(shot.ref_ids) ? shot.ref_ids : [];
  const pics = [];
  const auds = [];
  for (const id of refIds) {
    const ref = ctx.refById.get(id);
    if (!ref) {
      warnings.push(`unknown ref id in shot.ref_ids: ${id}`);
      continue;
    }
    (kindOf(ref) === "audio" ? auds : pics).push(id);
  }

  // "<Subject 1> is the young woman ... from <Picture 1>: ..."  ->  subject 1 uses picture 1
  const subjectToPic = new Map();
  for (const m of String(shot.prompt ?? "").matchAll(/<Subject\s+(\d+)>\s+is\b[^\n]*?from\s+<Picture\s+(\d+)>/g)) {
    subjectToPic.set(Number(m[1]), Number(m[2]));
  }

  const used = new Map(); // nodeId -> ref entry (order = first appearance in prompt)

  function chipFor(id) {
    const ref = ctx.refById.get(id);
    if (!ref) return null;
    const asMain = ctx.elementByRefId.get(id);
    if (asMain) return { chip: `{{node:${asMain.nodeId}}}`, kind: "element", nodeId: asMain.nodeId, sourceId: id, role: "main" };
    const asVoice = ctx.elementByVoiceId.get(id);
    if (asVoice) return { chip: `{{node:${asVoice.nodeId}}}`, kind: "element", nodeId: asVoice.nodeId, sourceId: id, role: "voice" };
    const media = ctx.mediaByRefId.get(id);
    if (!media) return null;
    return { chip: `{{node:${media.nodeId}}}`, kind: media.mediaType, nodeId: media.nodeId, sourceId: id, role: "media" };
  }

  function use(id, label) {
    const c = chipFor(id);
    if (!c) {
      warnings.push(`${label}: cannot resolve ${id}`);
      return null;
    }
    const prev = used.get(c.nodeId);
    if (!prev) used.set(c.nodeId, c);
    else if (prev.sourceId !== id) prev.alsoFrom = [...(prev.alsoFrom ?? []), id];
    return c;
  }

  let prompt = String(shot.prompt ?? "");
  if (!rawPrompt) {
    prompt = prompt.replace(/<Picture\s+(\d+)>/g, (m, n) => {
      const id = pics[Number(n) - 1];
      if (!id) {
        warnings.push(`<Picture ${n}> has no matching image reference`);
        return m;
      }
      return use(id, `Picture ${n}`)?.chip ?? m;
    });
    prompt = prompt.replace(/<Audio\s+(\d+)>/g, (m, n) => {
      const id = auds[Number(n) - 1];
      if (!id) {
        warnings.push(`<Audio ${n}> has no matching audio reference`);
        return m;
      }
      return use(id, `Audio ${n}`)?.chip ?? m;
    });
    prompt = prompt.replace(/<Subject\s+(\d+)>/g, (m, n) => {
      const k = Number(n);
      const p = subjectToPic.get(k) ?? k;
      const id = pics[p - 1];
      if (!id) {
        warnings.push(`<Subject ${k}> has no matching image reference`);
        return m;
      }
      return use(id, `Subject ${k}`)?.chip ?? m;
    });
  }

  // every ref_id must be attached to the node, even when the prompt never mentions it
  for (const id of refIds) {
    const c = chipFor(id);
    if (!c) {
      if (rawPrompt) warnings.push(`cannot resolve ref ${id}`);
      continue;
    }
    if (!used.has(c.nodeId)) {
      used.set(c.nodeId, c);
      if (!rawPrompt) warnings.push(`ref ${id} is attached to the video node but is not mentioned in the prompt text`);
    }
  }

  if (!rawPrompt) {
    const leftovers = [...new Set([...prompt.matchAll(/<(?:Picture|Audio|Subject)\s+\d+>/g)].map((m) => m[0]))];
    if (leftovers.length) warnings.push(`unresolved tags left in prompt: ${leftovers.join(", ")}`);
  }

  return { prompt, refs: [...used.values()], warnings };
}

// ---------------------------------------------------------------- main

function main() {
  const args = parseArgs();
  const jsonArg = args.json ?? args._[0];
  if (!jsonArg || jsonArg === true) {
    usage("missing --json <story.json>", [
      "usage: node workspace/tools/dreamina_canvas_from_json.mjs --json <story.json> [--project-id <uuid>] [--dry-run]",
      "example: node workspace/tools/dreamina_canvas_from_json.mjs --json test_story12/第一章_雨日書籤.json"
    ]);
  }

  const storyFile = resolve(String(jsonArg));
  const storyDir = dirname(storyFile);
  const base = basename(storyFile).replace(/\.json$/i, "");
  const outputDir = resolve(String(args.output ?? join(storyDir, "output", base)));
  const refsDir = join(outputDir, "refs");
  const stateFile = join(outputDir, "canvas_state.json");
  const reportFile = join(outputDir, "canvas_report.json");
  const metadata = readJson(join(storyDir, `${base}.metadata.json`), {});
  const story = readJson(storyFile, null);
  if (!story || !Array.isArray(story.references) || !Array.isArray(story.shots)) {
    usage(`${storyFile} must have references[] and shots[]`, ["see test_story12/第一章_雨日書籤.json for the expected shape"]);
  }

  const dryRun = boolArg(args, "dry-run", false);
  const verify = boolArg(args, "verify", true);
  const modelWanted = String(args.model ?? "dreamina_happywan");
  const mode = String(args.mode ?? "m2v");
  const ratioWanted = String(args.ratio ?? "16:9");
  const resolutionWanted = String(args.resolution ?? "480p");
  const onlyShots = listArg(args, "shots");
  const rawPrompt = boolArg(args, "raw-prompt", false);
  const wantMusic = boolArg(args, "music", true);
  const musicModelWanted = args["music-model"] && args["music-model"] !== true ? String(args["music-model"]) : null;

  const state = dryRun
    ? { version: 1, refs: {}, elements: {}, shots: {}, music: {} }
    : readJson(stateFile, null) ?? { version: 1, refs: {}, elements: {}, shots: {}, music: {} };
  state.version = 1;
  state.refs ??= {};
  state.elements ??= {};
  state.shots ??= {};
  state.music ??= {};

  const refById = new Map(story.references.map((r) => [r.id, r]));

  // ---- pair characters with voices
  const pairOverride = new Map();
  for (const item of listArg(args, "pairs")) {
    const [c, a] = item.split("=").map((s) => s.trim());
    if (!c || !a) usage(`bad --pairs entry: ${item}`, ["expected char_id=audio_id"]);
    pairOverride.set(c, a);
  }
  const pairs = resolvePairs(story.references, pairOverride);

  // ---- model spec (read-only query; even dry-run needs it to clamp durations)
  let spec;
  try {
    spec = loadVideoSpec(modelWanted, mode);
  } catch (e) {
    if (dryRun) {
      spec = { model: modelWanted, name: mode, flags: [{ flag: "--duration", min: 4, max: 30, step: 1 }], references: null };
      console.warn(`[warn] ${e.message} (dry-run continues with a generic 4-30s duration rule)`);
    } else {
      throw e;
    }
  }
  const durationFlag = flagOf(spec, "--duration");
  const ratio = resolveOption(spec, "--ratio", ratioWanted);
  const resolution = resolveOption(spec, "--resolution", resolutionWanted);
  const promptFlag = flagOf(spec, "--prompt");
  const promptMax = Number.isFinite(promptFlag?.maxLength) ? promptFlag.maxLength : 20000;

  // ---- canvas
  let createdCanvas = false;
  if (!dryRun) {
    const wantedPid = args["project-id"] && args["project-id"] !== true ? String(args["project-id"]) : null;
    if (wantedPid) {
      if (state.projectId && state.projectId !== wantedPid) {
        console.log(`[info] switching canvas ${state.projectId} -> ${wantedPid}; cached node ids are dropped`);
        state.refs = {};
        state.elements = {};
        state.shots = {};
      }
      state.projectId = wantedPid;
    } else if (!state.projectId) {
      const name = String(args["canvas-name"] ?? metadata.name ?? base);
      const data = cli(["canvas", "create", name]);
      state.projectId = data.project.projectId;
      state.webUrl = data.project.webUrl;
      state.canvasName = data.project.name;
      createdCanvas = true;
      console.log(`canvas created: ${name} (${state.projectId})`);
    }
    if (!state.webUrl) {
      try {
        const list = cli(["canvas", "ls"]);
        const hit = list.items.find((it) => it.projectId === state.projectId);
        if (hit) {
          state.webUrl = hit.webUrl;
          state.canvasName = hit.name;
        }
      } catch {
        /* non-fatal */
      }
    }
    if (!state.canvasName) state.canvasName = String(args["canvas-name"] ?? metadata.name ?? base);
    writeJson(stateFile, state);

    // ---- drop cached node ids that no longer exist on the canvas (plus their dependents)
    if (verify && !createdCanvas) {
      const ids = new Set();
      for (const r of Object.values(state.refs)) ids.add(r.nodeId);
      for (const e of Object.values(state.elements)) ids.add(e.nodeId);
      for (const s of Object.values(state.shots)) ids.add(s.nodeId);
      for (const m of Object.values(state.music)) ids.add(m.nodeId);
      if (state.timeline?.nodeId) ids.add(state.timeline.nodeId);
      ids.delete(undefined);
      if (ids.size) {
        // node show accepts at most 20 ids per call
        const found = new Set();
        const all = [...ids];
        for (let i = 0; i < all.length; i += 20) {
          const showArgs = ["node", "show", "--project-id", state.projectId];
          for (const id of all.slice(i, i + 20)) showArgs.push("--node-id", id);
          const shown = cli(showArgs);
          for (const n of shown.nodes ?? []) {
            if (n.result === "FOUND") found.add(n.node?.nodeId ?? n.nodeId);
          }
        }
        const gone = new Set([...ids].filter((id) => !found.has(id)));
        if (gone.size) {
          for (const [k, v] of Object.entries(state.refs)) if (gone.has(v.nodeId)) delete state.refs[k];
          for (const [k, v] of Object.entries(state.elements)) if (gone.has(v.nodeId) || gone.has(v.main) || gone.has(v.voice)) delete state.elements[k];
          for (const [k, v] of Object.entries(state.shots)) {
            if (gone.has(v.nodeId) || (v.refs ?? []).some((r) => gone.has(r.nodeId))) delete state.shots[k];
          }
          for (const [k, v] of Object.entries(state.music)) if (gone.has(v.nodeId)) delete state.music[k];
          if (state.timeline?.nodeId && gone.has(state.timeline.nodeId)) delete state.timeline;
          console.log(`[info] ${gone.size} cached node(s) disappeared from canvas; they will be recreated`);
          writeJson(stateFile, state);
        }
      }
    }
  } else {
    state.projectId = state.projectId ?? "dry-run";
  }

  // ---- layout cursors continue after whatever already exists
  const layout = {
    refY: 0,
    elemY: 0,
    videoCount: 0,
    musicY: 0,
    ref(mediaType) {
      const h = mediaType === "audio" ? 340 : 420;
      const pos = { x: 0, y: this.refY };
      this.refY += h + 40;
      return pos;
    },
    elem() {
      const pos = { x: 460, y: this.elemY };
      this.elemY += 470;
      return pos;
    },
    video() {
      const i = this.videoCount++;
      const cols = 4;
      return { x: 980 + (i % cols) * 380, y: Math.floor(i / cols) * 660 };
    },
    music() {
      const pos = { x: 2500, y: this.musicY };
      this.musicY += 380;
      return pos;
    }
  };
  for (const r of Object.values(state.refs)) {
    if (r.layout) layout.refY = Math.max(layout.refY, r.layout.y + r.layout.height + 40);
  }
  for (const e of Object.values(state.elements)) {
    if (e.layout) layout.elemY = Math.max(layout.elemY, e.layout.y + e.layout.height + 40);
  }
  layout.videoCount = Object.keys(state.shots).length;
  for (const m of Object.values(state.music)) {
    if (m.layout) layout.musicY = Math.max(layout.musicY, m.layout.y + m.layout.height + 40);
  }

  // ---- 1) reference media -> resource -> image/audio node
  // env 參考圖：只建立 image node。有圖片就上傳成 resource 並附在 node 上，同時把 ref.prompt
  // 寫成 image node 的 t2i 提示詞草稿（--mode t2i，不帶 --run 不會生成、不扣點）；
  // 圖片還不存在時略過上傳，image node 仍會帶著提示詞建立。
  const refPlan = [];
  for (const ref of story.references) {
    const mediaType = mediaTypeOf(ref);
    const env = isEnvRef(ref);
    const envPrompt = env ? String(ref.prompt ?? "").trim() : "";
    const file = resolveRefFile(ref, refsDir, metadata, { optional: env });
    let entry = state.refs[ref.id];

    if (entry && (entry.file ?? null) !== (file ?? null)) {
      console.log(`[info] ${ref.id}: selected file changed, re-uploading (${file ? basename(file) : "no image"})`);
      entry = null;
      delete state.refs[ref.id];
    }

    if (dryRun) {
      refPlan.push({
        id: ref.id,
        mediaType,
        file: file ? basename(file) : null,
        resourceId: entry?.resourceId ?? (file ? "(upload)" : null),
        nodeId: entry?.nodeId ?? "(create)",
        ...(env ? { env: true, uploaded: Boolean(file), prompt: envPrompt } : {})
      });
      continue;
    }

    if (!entry) {
      let resourceId = null;
      let sourceProjectId = null;
      if (file) {
        const up = cli(["resource", "upload", "--project-id", state.projectId, "--file", file, "--name", ref.id]);
        resourceId = up.resourceId;
        sourceProjectId = up.sourceProjectId;
        console.log(`uploaded ${ref.id} (${mediaType}): ${basename(file)} -> ${resourceId}`);
      } else if (env) {
        console.log(`[info] ${ref.id}: env image not found yet, skipping upload (image node carries the prompt only)`);
      }
      entry = {
        id: ref.id,
        mediaType,
        file: file ?? null,
        resourceId,
        ...(sourceProjectId ? { sourceProjectId } : {}),
        ...(env ? { prompt: envPrompt } : {})
      };
      state.refs[ref.id] = entry;
      writeJson(stateFile, state);
    }
    if (!entry.nodeId) {
      const pos = layout.ref(mediaType);
      const createArgs = [
        "node", "create", mediaType,
        "--project-id", state.projectId,
        "--title", ref.id
      ];
      if (entry.resourceId) {
        createArgs.push("--resource-id", entry.resourceId, "--import-kind", "local_upload");
      }
      if (env && envPrompt) {
        createArgs.push("--mode", "t2i", "--prompt", envPrompt);
      }
      createArgs.push("--x", String(pos.x), "--y", String(pos.y));
      const data = cli(createArgs);
      entry.nodeId = data.node.nodeId;
      entry.layout = data.node.layout ?? null;
      if (env) entry.prompt = envPrompt;
      writeJson(stateFile, state);
      console.log(`created ${mediaType} node ${ref.id}: ${entry.nodeId}${env ? ` (env, ${entry.resourceId ? "image uploaded" : "no image yet"}, prompt ${envPrompt ? "set" : "empty"})` : ""}`);
    } else if (env && (entry.prompt ?? "") !== envPrompt) {
      // 提示詞有改就同步到 image node；空字串代表清除生成草稿。
      const editArgs = ["node", "edit", "image", "--project-id", state.projectId, "--node-id", entry.nodeId];
      if (envPrompt) editArgs.push("--mode", "t2i", "--prompt", envPrompt);
      else editArgs.push("--clear-generation");
      cli(editArgs);
      entry.prompt = envPrompt;
      writeJson(stateFile, state);
      console.log(`updated env image node prompt ${ref.id}: ${entry.nodeId}`);
    }
    refPlan.push({
      id: ref.id,
      mediaType,
      file: file ? basename(file) : null,
      resourceId: entry.resourceId ?? null,
      nodeId: entry.nodeId,
      ...(env ? { env: true, uploaded: Boolean(file), prompt: envPrompt } : {})
    });
  }

  // env 參考圖不再建立 element node；舊版留下的 env element 快取丟掉（畫布上的舊節點不刪）。
  for (const ref of story.references) {
    if (!isEnvRef(ref) || !state.elements[ref.id]) continue;
    console.log(`[info] ${ref.id}: env reference no longer uses an element node; dropping cached element ${state.elements[ref.id].nodeId}`);
    delete state.elements[ref.id];
    if (!dryRun) writeJson(stateFile, state);
  }

  // ---- 2) characters -> element node (main image + voice audio)
  const ctx = {
    refById,
    mediaByRefId: new Map(Object.entries(state.refs).filter(([, v]) => v.nodeId).map(([k, v]) => [k, v])),
    elementByRefId: new Map(),
    elementByVoiceId: new Map()
  };
  if (dryRun) {
    for (const r of refPlan) ctx.mediaByRefId.set(r.id, { nodeId: `(${r.mediaType}:${r.id})` });
  }
  const elementPlan = [];
  for (const ref of story.references) {
    // env 只當 image node 用，不建立 element node。
    if (kindOf(ref) !== "image" || isEnvRef(ref)) continue;
    const media = state.refs[ref.id];
    const voiceId = pairs.get(ref.id) ?? null;
    const voice = voiceId ? state.refs[voiceId] : null;
    const description = String(ref.prompt ?? "").trim();

    let entry = state.elements[ref.id];

    if (dryRun) {
      const pseudo = { nodeId: `(element:${ref.id})` };
      ctx.elementByRefId.set(ref.id, pseudo);
      if (voiceId) ctx.elementByVoiceId.set(voiceId, pseudo);
      elementPlan.push({ id: ref.id, title: ref.id, main: media?.nodeId ?? "(image node)", voice: voice?.nodeId ?? null, voiceRefId: voiceId, nodeId: entry?.nodeId ?? "(create)" });
      continue;
    }

    if (entry && (entry.main !== media.nodeId || (entry.voice ?? null) !== (voice?.nodeId ?? null))) {
      const editArgs = [
        "node", "edit", "element",
        "--project-id", state.projectId,
        "--node-id", entry.nodeId,
        "--main", media.nodeId
      ];
      if (voice) editArgs.push("--voice", voice.nodeId);
      else editArgs.push("--clear-voice");
      cli(editArgs);
      entry.main = media.nodeId;
      entry.voice = voice?.nodeId ?? null;
      entry.voiceRefId = voiceId;
      writeJson(stateFile, state);
      console.log(`updated element ${ref.id}: ${entry.nodeId}`);
    } else if (!entry) {
      const pos = layout.elem();
      const cmdArgs = [
        "node", "create", "element",
        "--project-id", state.projectId,
        "--title", ref.id,
        "--description", description,
        "--main", media.nodeId,
        "--x", String(pos.x), "--y", String(pos.y)
      ];
      if (voice) cmdArgs.push("--voice", voice.nodeId);
      const data = cli(cmdArgs);
      entry = { nodeId: data.node.nodeId, title: ref.id, main: media.nodeId, voice: voice?.nodeId ?? null, voiceRefId: voiceId, layout: data.node.layout ?? null };
      state.elements[ref.id] = entry;
      writeJson(stateFile, state);
      console.log(`created element ${ref.id}: ${entry.nodeId} (main ${media.nodeId}${voice ? `, voice ${voice.nodeId}` : ""})`);
    }
    ctx.elementByRefId.set(ref.id, entry);
    if (voiceId) ctx.elementByVoiceId.set(voiceId, entry);
    elementPlan.push({ id: ref.id, title: ref.id, main: entry.main, voice: entry.voice ?? null, voiceRefId: voiceId, nodeId: entry.nodeId });
  }

  // ---- 3) shots -> video nodes wired to the elements
  let t2vSpecCache;
  function t2vSpecFor() {
    if (t2vSpecCache !== undefined) return t2vSpecCache;
    try {
      t2vSpecCache = loadVideoSpec(modelWanted, "t2v");
    } catch {
      t2vSpecCache = null;
    }
    return t2vSpecCache;
  }

  const shotPlan = [];
  for (const shot of story.shots) {
    if (onlyShots.length && !onlyShots.includes(shot.id)) continue;

    const plan = buildShotPlan(shot, ctx, { rawPrompt });
    const warnings = [...plan.warnings];

    // a mode that needs references cannot be used by a shot with none (e.g. pure scene shots):
    // fall back to t2v for that shot alone when the model offers it
    let shotSpec = spec;
    let shotMode = mode;
    let attachedRefs = plan.refs;
    const minRefs = spec.references?.min ?? 0;
    if (plan.refs.length < minRefs) {
      const alt = mode === "t2v" ? null : t2vSpecFor();
      if (alt && plan.refs.length >= (alt.references?.min ?? 0) && plan.refs.length <= (alt.references?.max ?? 99)) {
        shotSpec = alt;
        shotMode = "t2v";
        attachedRefs = [];
        warnings.push(`shot has ${plan.refs.length} reference(s) but ${spec.model}/${mode} needs at least ${minRefs}; using ${shotMode} for this shot`);
      } else {
        warnings.push(`shot has ${plan.refs.length} reference(s) but ${spec.model}/${mode} needs at least ${minRefs}`);
      }
    }

    const requestedDuration = Number(shot.duration ?? 5);
    const dur = resolveDuration(shotSpec, requestedDuration);
    if (dur.note) warnings.push(dur.note);
    if (ratio.note) warnings.push(ratio.note);
    if (resolution.note) warnings.push(resolution.note);
    if (plan.prompt.length > promptMax) warnings.push(`prompt is ${plan.prompt.length} chars, model allows ${promptMax}`);

    if (shotSpec.references) {
      const min = shotSpec.references.min ?? 0;
      const max = shotSpec.references.max ?? 99;
      if (attachedRefs.length < min || attachedRefs.length > max) {
        warnings.push(`reference count ${attachedRefs.length} outside ${shotSpec.model}/${shotSpec.name} range ${min}-${max}`);
      }
    }

    let entry = state.shots[shot.id];

    if (dryRun) {
      shotPlan.push({
        id: shot.id,
        title: shot.id,
        nodeId: entry?.nodeId ?? "(create)",
        mode: shotMode,
        duration: dur.seconds,
        requestedDuration,
        refs: attachedRefs.map((r) => ({ sourceId: r.sourceId, kind: r.kind, role: r.role, nodeId: r.nodeId })),
        prompt: plan.prompt,
        promptLength: plan.prompt.length,
        warnings
      });
      continue;
    }

    const refNodeIds = attachedRefs.map((r) => r.nodeId);
    const refArgs = refNodeIds.flatMap((id) => ["--ref", `node:${id}`]);
    const genArgs = [
      "--mode", shotMode,
      "--model", shotSpec.model,
      "--prompt", plan.prompt,
      ...refArgs,
      "--duration", String(dur.seconds),
      "--ratio", ratio.value,
      "--resolution", resolution.value
    ];

    const same = entry
      && entry.prompt === plan.prompt
      && entry.duration === dur.seconds
      && entry.model === shotSpec.model
      && entry.mode === shotMode
      && entry.ratio === ratio.value
      && entry.resolution === resolution.value
      && JSON.stringify((entry.refs ?? []).map((r) => r.nodeId)) === JSON.stringify(refNodeIds);

    if (entry && same) {
      // already wired exactly like this
    } else if (entry) {
      cli(["node", "edit", "video", "--project-id", state.projectId, "--node-id", entry.nodeId, ...genArgs]);
      entry = { ...entry, mode: shotMode, model: shotSpec.model, prompt: plan.prompt, duration: dur.seconds, requestedDuration, ratio: ratio.value, resolution: resolution.value, refs: attachedRefs.map((r) => ({ sourceId: r.sourceId, kind: r.kind, role: r.role, nodeId: r.nodeId })), warnings };
      state.shots[shot.id] = entry;
      writeJson(stateFile, state);
      console.log(`updated video node ${shot.id}: ${entry.nodeId}`);
    } else {
      const pos = layout.video();
      const data = cli([
        "node", "create", "video",
        "--project-id", state.projectId,
        "--title", shot.id,
        ...genArgs,
        "--x", String(pos.x), "--y", String(pos.y)
      ]);
      entry = {
        nodeId: data.node.nodeId,
        title: shot.id,
        mode: shotMode,
        model: shotSpec.model,
        prompt: plan.prompt,
        promptLength: plan.prompt.length,
        duration: dur.seconds,
        requestedDuration,
        ratio: ratio.value,
        resolution: resolution.value,
        refs: attachedRefs.map((r) => ({ sourceId: r.sourceId, kind: r.kind, role: r.role, nodeId: r.nodeId })),
        warnings,
        layout: data.node.layout ?? null
      };
      state.shots[shot.id] = entry;
      writeJson(stateFile, state);
      console.log(`created video node ${shot.id}: ${entry.nodeId} (${shotMode}, ${dur.seconds}s, refs: ${entry.refs.map((r) => r.sourceId).join(", ") || "none"})`);
    }

    shotPlan.push({
      id: shot.id,
      title: shot.id,
      nodeId: entry.nodeId,
      mode: entry.mode ?? shotMode,
      duration: entry.duration,
      requestedDuration,
      refs: entry.refs,
      prompt: plan.prompt,
      promptLength: plan.prompt.length,
      warnings
    });
  }

  // ---- 3b) music: shots with music_prompt / music_duration -> audio node (mode music, not run)
  const musicPlan = [];
  if (wantMusic) {
    const musicShots = story.shots.filter((shot) => {
      if (onlyShots.length && !onlyShots.includes(shot.id)) return false;
      const p = String(shot.music_prompt ?? "").trim();
      const d = Number(shot.music_duration ?? 0);
      return p.length > 0 || (Number.isFinite(d) && d > 0);
    });
    if (musicShots.length) {
      let musicSpec = null;
      try {
        musicSpec = loadMusicSpec(musicModelWanted);
      } catch (e) {
        if (!dryRun) throw e;
        console.warn(`[warn] cannot query audio models: ${e.message}`);
      }
      for (const shot of musicShots) {
        const prompt = String(shot.music_prompt ?? "").trim();
        const requestedDuration = Number(shot.music_duration ?? 0);
        const warnings = [];
        const title = `${shot.id} music`;

        if (!prompt) {
          warnings.push("music_prompt is empty; music node skipped");
          musicPlan.push({ shotId: shot.id, title, nodeId: state.music[shot.id]?.nodeId ?? null, skipped: true, prompt, duration: requestedDuration, warnings });
          continue;
        }
        if (!musicSpec) {
          warnings.push("no audio model with mode=music in `model ls --type audio`; pass --music-model <id> to create music nodes");
          musicPlan.push({ shotId: shot.id, title, nodeId: state.music[shot.id]?.nodeId ?? null, skipped: true, prompt, duration: requestedDuration, warnings });
          continue;
        }

        const shotDur = Number(shot.duration ?? 0);
        const wantedDur = requestedDuration > 0 ? requestedDuration : (shotDur > 0 ? shotDur : 30);
        if (!(requestedDuration > 0)) warnings.push(`music_duration is 0/empty; using ${wantedDur}s`);
        if (musicSpec.note) warnings.push(musicSpec.note);
        const dur = musicSpec.spec ? resolveDuration(musicSpec.spec, wantedDur) : { seconds: wantedDur, note: null };
        if (dur.note) warnings.push(dur.note);

        let entry = state.music[shot.id];
        const same = entry
          && entry.title === title
          && entry.prompt === prompt
          && entry.duration === dur.seconds
          && entry.model === musicSpec.model;

        if (dryRun) {
          musicPlan.push({ shotId: shot.id, title, nodeId: entry?.nodeId ?? "(create)", model: musicSpec.model, prompt, duration: dur.seconds, requestedDuration, warnings });
          continue;
        }

        // --duration is intentionally not passed: minimax_music_3 rejects params.duration_ms
        // ("The field params.duration_ms is not accepted by the current specification.").
        // NOTE: CLI v1.5.2 still injects its own default (durationSeconds: 30) for mode=music.
        const genArgs = ["--mode", "music", "--model", musicSpec.model, "--prompt", prompt];
        if (entry && same) {
          // already configured exactly like this
        } else {
          try {
            if (entry) {
              cli(["node", "edit", "audio", "--project-id", state.projectId, "--node-id", entry.nodeId, "--title", title, ...genArgs]);
              entry = { ...entry, title, model: musicSpec.model, prompt, duration: dur.seconds, requestedDuration, warnings };
              state.music[shot.id] = entry;
              writeJson(stateFile, state);
              console.log(`updated music node ${shot.id}: ${entry.nodeId}`);
            } else {
              const pos = layout.music();
              const data = cli([
                "node", "create", "audio",
                "--project-id", state.projectId,
                "--title", title,
                ...genArgs,
                "--x", String(pos.x), "--y", String(pos.y)
              ]);
              entry = {
                nodeId: data.node.nodeId,
                shotId: shot.id,
                title,
                model: musicSpec.model,
                prompt,
                duration: dur.seconds,
                requestedDuration,
                warnings,
                layout: data.node.layout ?? null
              };
              state.music[shot.id] = entry;
              writeJson(stateFile, state);
              console.log(`created music node ${shot.id}: ${entry.nodeId} (${musicSpec.model}, ${dur.seconds}s)`);
            }
          } catch (e) {
            // keep building the rest of the canvas even if the music model is refused
            warnings.push(`music node failed: ${e.message}`);
            console.warn(`[warn] music node ${shot.id} failed — ${e.message}`);
            musicPlan.push({ shotId: shot.id, title, nodeId: entry?.nodeId ?? null, model: musicSpec.model, prompt, duration: dur.seconds, requestedDuration, skipped: true, warnings });
            continue;
          }
        }

        musicPlan.push({
          shotId: shot.id,
          title: entry.title,
          nodeId: entry.nodeId,
          model: entry.model,
          prompt: entry.prompt,
          duration: entry.duration,
          requestedDuration,
          warnings
        });
      }
    }
  }

  // ---- 4) timeline: every shot video node as a visual clip, in story order
  const wantTimeline = boolArg(args, "timeline", true);
  const timelineTitle = String(args["timeline-title"] ?? `${metadata.name ?? base} timeline`);
  let timelinePlan = null;
  if (wantTimeline) {
    const ordered = dryRun
      ? shotPlan.map((s) => ({ id: s.id, nodeId: s.nodeId }))
      : story.shots.filter((s) => state.shots[s.id]?.nodeId).map((s) => ({ id: s.id, nodeId: state.shots[s.id].nodeId }));
    const clipShotIds = ordered.map((o) => o.id);
    const clipNodeIds = ordered.map((o) => o.nodeId);

    if (clipNodeIds.length) {
      if (dryRun) {
        timelinePlan = { nodeId: state.timeline?.nodeId ?? "(create)", title: timelineTitle, status: "planned", clipShotIds, clipNodeIds, warnings: [] };
      } else {
        let entry = state.timeline ?? null;
        const same = entry && entry.title === timelineTitle && JSON.stringify(entry.clipNodeIds) === JSON.stringify(clipNodeIds);
        const retry = entry && entry.status === "pending";
        if (entry && same && !retry) {
          timelinePlan = { ...entry, clipShotIds };
        } else {
          const clipArgs = clipNodeIds.flatMap((id) => ["--clip", id]);
          const existed = Boolean(entry?.nodeId);
          try {
            let data;
            if (existed) {
              data = cli(["node", "edit", "timeline", "--project-id", state.projectId, "--node-id", entry.nodeId, "--title", timelineTitle, ...clipArgs]);
            } else {
              const pos = timelinePosition(state);
              data = cli(["node", "create", "timeline", "--project-id", state.projectId, "--title", timelineTitle, ...clipArgs, "--x", String(pos.x), "--y", String(pos.y)]);
            }
            entry = { nodeId: data.node.nodeId, title: timelineTitle, status: "success", clipShotIds, clipNodeIds, layout: data.node.layout ?? entry?.layout ?? null, warnings: [] };
            console.log(`${existed ? "updated" : "created"} timeline ${timelineTitle}: ${entry.nodeId} (${clipNodeIds.length} clips)`);
          } catch (e) {
            if (!isMediaNotReady(e)) throw e;
            entry = { nodeId: entry?.nodeId ?? null, title: timelineTitle, status: "pending", clipShotIds, clipNodeIds, layout: entry?.layout ?? null, warnings: [`timeline not built yet: ${e.message}`] };
            console.log(`[warn] timeline pending — ${e.message} (render the shot nodes first, then re-run this script)`);
          }
          state.timeline = entry;
          writeJson(stateFile, state);
          timelinePlan = { ...entry };
        }
      }
    }
  }

  // ---- report
  const report = {
    generatedAt: new Date().toISOString(),
    storyJson: storyFile,
    outputDir,
    dryRun,
    projectId: state.projectId,
    webUrl: state.webUrl ?? null,
    canvasName: state.canvasName ?? null,
    model: spec.model,
    mode,
    rawPrompt,
    ratio: ratio.value,
    resolution: resolution.value,
    counts: {
      references: story.references.length,
      images: story.references.filter((r) => kindOf(r) === "image").length,
      envs: story.references.filter((r) => isEnvRef(r)).length,
      audios: story.references.filter((r) => kindOf(r) === "audio").length,
      elements: elementPlan.length,
      shots: shotPlan.length,
      music: musicPlan.length
    },
    refs: refPlan,
    elements: elementPlan,
    shots: Object.fromEntries(shotPlan.map((s) => [s.id, s])),
    music: musicPlan,
    timeline: timelinePlan
  };

  if (!dryRun) {
    writeJson(reportFile, report);
    writeJson(stateFile, state);
  }

  // ---- summary
  const lines = [];
  lines.push("");
  lines.push(`canvas: ${report.canvasName ?? "(dry-run)"} — ${report.projectId}`);
  if (report.webUrl) lines.push(`url:    ${report.webUrl}`);
  lines.push(`model:  ${spec.model} / ${mode} / ${ratio.value} / ${resolution.value}${rawPrompt ? " / raw-prompt" : ""}`);
  lines.push(`refs:   ${report.counts.images} image (${report.counts.envs} env), ${report.counts.audios} audio`);
  for (const r of refPlan) lines.push(`  - ${r.id} (${r.mediaType}${r.env ? ", env" : ""}): ${r.file ?? "(no file)"}`);
  lines.push(`elements: ${elementPlan.map((e) => `${e.id}${e.voiceRefId ? `(voice ${e.voiceRefId})` : ""}`).join(", ") || "(none)"}`);
  lines.push(`shots:  ${shotPlan.length} video node(s)${dryRun ? " (planned)" : ""}`);
  for (const s of shotPlan) {
    const clamp = s.duration !== s.requestedDuration ? ` [duration ${s.requestedDuration}->${s.duration}]` : "";
    const modeTag = s.mode && s.mode !== mode ? ` [${s.mode}]` : "";
    const refs = s.refs.map((r) => `${r.sourceId}->${r.nodeId}`).join(", ") || "none";
    lines.push(`  - ${s.id}: ${s.duration}s${modeTag}, refs: ${refs}${clamp}`);
    for (const w of s.warnings) lines.push(`      ! ${w}`);
  }
  if (musicPlan.length) {
    lines.push(`music:  ${musicPlan.length} node(s)${dryRun ? " (planned)" : ""}`);
    for (const m of musicPlan) {
      const head = m.skipped ? "(skipped)" : `${m.nodeId} ${m.duration}s${m.model ? ` ${m.model}` : ""}`;
      lines.push(`  - ${m.shotId}: ${head}`);
      for (const w of m.warnings) lines.push(`      ! ${w}`);
    }
  }
  if (timelinePlan) {
    const t = timelinePlan;
    lines.push(`timeline: ${t.title} — ${t.nodeId ?? "(pending)"} [${t.status}] ${t.clipNodeIds?.length ?? 0} clip(s): ${(t.clipShotIds ?? []).join(" -> ")}`);
    for (const w of t.warnings ?? []) lines.push(`      ! ${w}`);
  }
  if (!dryRun) lines.push(`report: ${reportFile}`);
  lines.push("");
  console.log(lines.join("\n"));
}

try {
  main();
} catch (e) {
  console.error(`\n[error] ${e.message}`);
  process.exit(1);
}
