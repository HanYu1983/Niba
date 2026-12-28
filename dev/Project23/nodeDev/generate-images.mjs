/**
 * 批次讀取 elmDev/public/assets/image-manifest.json，將提示詞提交 ComfyUI 生圖。
 *
 * 提示詞五部件（manifest 拆開存放，生成時由此腳本重組）：
 *   - head：角色頭部／身份外貌（不含服裝）
 *   - outfit：服裝，每角色 5 個信任度階段（0-20／21-40／41-60／61-80／81-100，
 *     從陌生正式到親密隨性）
 *   - expression：表情／motion：動作／scene：場景（事件只寫這三項 + trustStage + heroineId）
 *   重組規則：
 *     avatar = photoPrefix + head + avatarFrame + portraitSuffix（無服裝）
 *     stand（每角色 5 張）= photoPrefix + head + outfit[stage] + standFrame + portraitSuffix
 *     event = cinematicPrefix + scene + head + outfit[trustStage] + motion + expression + eventSuffix
 *   前後綴與畫框常數來自 manifest.style；組合後完整 prompt 納入 input 指紋，改任一部件即重生成。
 *
 * 規則：
 *   - 角色（立繪／大頭像）：直幅 + 去背（birefnet）→ 輸出透明 PNG；stand 統一全身立繪
 *   - 場景：橫屏（16:9）→ 輸出一般背景圖
 *   - 事件圖：橫屏（16:9）含當事女主（依 trustStage 穿搭）與事件情境、不去背 → 輸出一般 PNG
 *   - 道具：正方形（1:1）+ 去背（birefnet）→ 輸出透明 PNG
 *   - 紋理：正方形（1:1）可無縫平鋪、不去背 → 輸出一般 PNG
 *   - UNET 模型依 manifest.unetModels[type] 指定（character／event／item／texture／scene），
 *     --unet 可全域覆寫；模型名稱納入 input 指紋，改模型會觸發重新生成
 *   - FaceDetailer：依 manifest.faceDetailer 對指定類型（預設 event）在基底生圖後
 *     針對偵測到的人臉局部重繪以強化五官清晰度；可 --no-face-detailer 關閉。
 *     啟用與否、promptSuffix、所有參數皆納入 input 指紋，變更會觸發重新生成
 *   - 輸出檔案寫入 manifest 中定義、相對於 assets 目錄的 path
 *
 * 用法：
 *   node generate-images.mjs                 # 全部生成（已存在且 input 未變會跳過）
 *   node generate-images.mjs --force         # 覆寫已存在的檔案
 *   node generate-images.mjs --only h_lin    # 只跑 id 含 h_lin 的項目
 *   node generate-images.mjs --path stand_5  # 只跑輸出路徑含 stand_5 的項目
 *   node generate-images.mjs --type scene    # 只跑場景（或 character、event、item、texture）
 *   node generate-images.mjs --dry-run       # 只列出待辦，不提交
 *   node generate-images.mjs --unet zit_v12.safetensors   # 指定 zit 系列 UNET 權重
 *   node generate-images.mjs --no-face-detailer          # 關閉 FaceDetailer 人臉強化
 *   node generate-images.mjs --url http://host:8000
 *
 * 變更偵測（image-generate-report.json）：
 *   每次成功生成後，把當時的 input（prompt、尺寸、去背、模型等）寫入 nodeDev/image-generate-report.json。
 *   再次執行時若某項目的 input 與 report 記錄不同，就會重新生成該項目（即使檔案已存在）。
 *
 * 生圖工作流：z-image / zit turbo（對應 comfyui_mcp 的 workflow_z_image_turbo.json）
 */

import { mkdir, readFile, writeFile, stat } from "node:fs/promises";
import { dirname, resolve, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { loadReport, inputChanged, saveReport, recordGenerated } from "./generate-report.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = resolve(HERE, "../elmDev/public/assets");
const MANIFEST_PATH = join(ASSETS_DIR, "image-manifest.json");
const REPORT_PATH = join(HERE, "image-generate-report.json");

// ---- CLI 參數 ----------------------------------------------------------------

const args = process.argv.slice(2);
function argValue(name, fallback = null) {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : fallback;
}
const OPT = {
  url: (argValue("--url") ?? process.env.COMFYUI_URL ?? "http://localhost:8000").replace(/\/+$/, ""),
  force: args.includes("--force"),
  dryRun: args.includes("--dry-run"),
  only: argValue("--only"),
  path: argValue("--path"),
  type: argValue("--type"),
  unet: argValue("--unet"),
  noFaceDetailer: args.includes("--no-face-detailer"),
  clientId: "project23-image-gen",
  pollMs: 1500,
  timeoutSec: Number(argValue("--timeout", "900"))
};

// ---- 工作流參數 --------------------------------------------------------------

// z-image / zit turbo 工作流（workflow_z_image_turbo.json）
const DEFAULT_UNET = "beretMixZIT_v50Bf16Fp8Int8.safetensors"; // manifest 未指定類型時的回退
const MODEL = {
  clip: "qwen_3_4b.safetensors",
  vae: "ae.safetensors",
  bgRemoval: "birefnet.safetensors"
};

// FaceDetailer 預設參數（已在 ev_lin_chat1 上驗證可行），manifest.faceDetailer.settings 可覆寫
const FD_DEFAULTS = {
  promptSuffix: ", sharp detailed face, crisp expressive eyes, refined facial features, clear skin texture, high resolution portrait details",
  settings: {
    detector: "bbox/face_yolov8m.pt",
    guideSize: 512,
    guideSizeFor: true,
    maxSize: 1024,
    steps: 8,
    cfg: 1,
    samplerName: "res_multistep",
    scheduler: "simple",
    denoise: 0.45,
    feather: 5,
    noiseMask: true,
    forceInpaint: true,
    bboxThreshold: 0.5,
    bboxDilation: 10,
    bboxCropFactor: 3,
    samDetectionHint: "center-1",
    samDilation: 0,
    samThreshold: 0.93,
    samBboxExpansion: 0,
    samMaskHintThreshold: 0.7,
    samMaskHintUseNegative: "False",
    dropSize: 10,
    wildcard: "",
    cycle: 1
  }
};

const SIZE = {
  stand: { width: 720, height: 1280 },  // 立繪：9:16 直幅全身
  avatar: { width: 768, height: 1024 }, // 大頭像：3:4 直幅
  scene: { width: 1280, height: 720 },  // 場景：16:9 橫屏
  event: { width: 1280, height: 720 },  // 事件圖：16:9 橫屏、含當事女主與情境
  item: { width: 768, height: 768 },    // 道具：1:1 正方形
  texture: { width: 512, height: 512 }  // 紋理：1:1 可平鋪
};

const SEED = () => Math.floor(Math.random() * 2 ** 48);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- ComfyUI HTTP ------------------------------------------------------------

async function api(pathname, { method = "GET", body, timeoutMs = 60_000 } = {}) {
  const url = OPT.url + pathname;
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs)
    });
  } catch (e) {
    throw new Error(`無法連線 ComfyUI (${url}): ${e?.cause?.code ?? e?.message}`);
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    throw new Error(`ComfyUI ${res.status} ${pathname}: ${JSON.stringify(data?.error ?? data?.node_errors ?? data).slice(0, 800)}`);
  }
  return data;
}

async function submit(workflow) {
  const res = await api("/prompt", {
    method: "POST",
    body: { prompt: workflow, client_id: OPT.clientId },
    timeoutMs: 60_000
  });
  if (!res?.prompt_id) throw new Error(`提交成功但無 prompt_id: ${JSON.stringify(res)}`);
  return res.prompt_id;
}

async function waitFor(promptId, label) {
  const deadline = Date.now() + OPT.timeoutSec * 1000;
  let missing = 0;
  for (;;) {
    const h = await api(`/history/${encodeURIComponent(promptId)}`);
    const entry = h?.[promptId];
    if (entry) {
      const status = entry.status ?? {};
      const errors = (status.messages ?? [])
        .filter((m) => m[0] === "execution_error")
        .map((m) => `${m[1]?.node_type}: ${m[1]?.exception_message}`);
      if (errors.length) throw new Error(`生成失敗 (${label}): ${errors.join(" | ")}`);
      if (status.status_str && status.status_str !== "success") {
        throw new Error(`生成中止 (${label}): ${status.status_str}`);
      }
      return entry;
    }
    const q = await api("/queue").catch(() => null);
    const running = q?.queue_running?.some((e) => e[1] === promptId);
    const pending = q?.queue_pending?.some((e) => e[1] === promptId);
    if (running || pending) {
      missing = 0;
      process.stdout.write(`\r  ⏳ ${label} ${running ? "生成中" : "排隊中"}…   `);
    } else if (++missing > 5) {
      throw new Error(`任務從佇列消失但無 history (${label})`);
    }
    if (Date.now() > deadline) throw new Error(`等待逾時 (${label}, ${OPT.timeoutSec}s)`);
    await sleep(OPT.pollMs);
  }
}

/** 從 history 的 SaveImage 輸出取出第一張圖並下載。 */
async function downloadFirstImage(entry, destPath, label) {
  let item = null;
  for (const outputs of Object.values(entry?.outputs ?? {})) {
    for (const value of Object.values(outputs ?? {})) {
      if (Array.isArray(value)) {
        const found = value.find((v) => v && typeof v.filename === "string");
        if (found) { item = found; break; }
      }
    }
    if (item) break;
  }
  if (!item) throw new Error(`history 中找不到圖片輸出 (${label}): ${JSON.stringify(entry?.outputs).slice(0, 500)}`);

  const query = new URLSearchParams({
    filename: item.filename,
    subfolder: item.subfolder ?? "",
    type: item.type ?? "output"
  });
  const res = await fetch(`${OPT.url}/view?${query}`, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`下載 /view 失敗 (${label}): HTTP ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  await mkdir(dirname(destPath), { recursive: true });
  await writeFile(destPath, bytes);
  return bytes.length;
}

// ---- 工作流組裝 --------------------------------------------------------------

/**
 * 以 z_image_turbo 為基底：
 *   1 UNETLoader / 2 CLIPLoader / 3 ModelSamplingAuraFlow / 4 VAELoader
 *   5 EmptySD3LatentImage / 6 CLIPTextEncode / 7 ConditioningZeroOut
 *   8 KSampler / 9 VAEDecode / 10 SaveImage
 * 角色／道具去背時額外串接：
 *   11 LoadBackgroundRemovalModel → 12 RemoveBackground → 14 InvertMask → 13 JoinImageWithAlpha → 10 SaveImage
 *   （RemoveBackground 的 MASK 為「背景=1」，需反轉成「前景=1」才能當 alpha）
 * 啟用 FaceDetailer 時在 VAEDecode 後串接（去背之前）：
 *   15 UltralyticsDetectorProvider → 16 CLIPTextEncode(強化臉部 prompt) → 17 FaceDetailer
 *   再將 17 的輸出交給去背或 SaveImage
 */
function buildWorkflow({ prompt, width, height, removeBackground, unet, faceDetailer }) {
  const wf = {
    "1": { class_type: "UNETLoader", inputs: { unet_name: unet, weight_dtype: "default" } },
    "2": { class_type: "CLIPLoader", inputs: { clip_name: MODEL.clip, type: "lumina2", device: "default" } },
    "3": { class_type: "ModelSamplingAuraFlow", inputs: { shift: 3, model: ["1", 0] } },
    "4": { class_type: "VAELoader", inputs: { vae_name: MODEL.vae } },
    "5": { class_type: "EmptySD3LatentImage", inputs: { width, height, batch_size: 1 } },
    "6": { class_type: "CLIPTextEncode", inputs: { clip: ["2", 0], text: prompt } },
    "7": { class_type: "ConditioningZeroOut", inputs: { conditioning: ["6", 0] } },
    "8": {
      class_type: "KSampler",
      inputs: {
        seed: SEED(), steps: 8, cfg: 1, sampler_name: "res_multistep",
        scheduler: "simple", denoise: 1,
        model: ["3", 0], positive: ["6", 0], negative: ["7", 0], latent_image: ["5", 0]
      }
    },
    "9": { class_type: "VAEDecode", inputs: { samples: ["8", 0], vae: ["4", 0] } },
    "10": { class_type: "SaveImage", inputs: { filename_prefix: "project23", images: ["9", 0] } }
  };

  let imageOut = ["9", 0];
  if (faceDetailer) {
    const s = faceDetailer.settings;
    wf["15"] = { class_type: "UltralyticsDetectorProvider", inputs: { model_name: s.detector } };
    wf["16"] = { class_type: "CLIPTextEncode", inputs: { clip: ["2", 0], text: prompt + faceDetailer.promptSuffix } };
    wf["17"] = {
      class_type: "FaceDetailer",
      inputs: {
        image: ["9", 0], model: ["3", 0], clip: ["2", 0], vae: ["4", 0],
        guide_size: s.guideSize, guide_size_for: s.guideSizeFor, max_size: s.maxSize,
        seed: SEED(), steps: s.steps, cfg: s.cfg, sampler_name: s.samplerName, scheduler: s.scheduler,
        positive: ["16", 0], negative: ["7", 0],
        denoise: s.denoise, feather: s.feather, noise_mask: s.noiseMask, force_inpaint: s.forceInpaint,
        bbox_threshold: s.bboxThreshold, bbox_dilation: s.bboxDilation, bbox_crop_factor: s.bboxCropFactor,
        sam_detection_hint: s.samDetectionHint, sam_dilation: s.samDilation, sam_threshold: s.samThreshold,
        sam_bbox_expansion: s.samBboxExpansion, sam_mask_hint_threshold: s.samMaskHintThreshold,
        sam_mask_hint_use_negative: s.samMaskHintUseNegative,
        drop_size: s.dropSize, bbox_detector: ["15", 0], wildcard: s.wildcard, cycle: s.cycle
      }
    };
    imageOut = ["17", 0];
    wf["10"].inputs.images = imageOut;
  }

  if (removeBackground) {
    wf["11"] = { class_type: "LoadBackgroundRemovalModel", inputs: { bg_removal_name: MODEL.bgRemoval } };
    wf["12"] = { class_type: "RemoveBackground", inputs: { bg_removal_model: ["11", 0], image: imageOut } };
    wf["14"] = { class_type: "InvertMask", inputs: { mask: ["12", 0] } };
    wf["13"] = { class_type: "JoinImageWithAlpha", inputs: { image: imageOut, alpha: ["14", 0] } };
    wf["10"].inputs.images = ["13", 0];
  }
  return wf;
}

/** 依任務類型決定 UNET：--unet 全域覆寫優先，其次 manifest.unetModels[type]，最後回退預設。 */
function unetFor(manifest, type) {
  return OPT.unet ?? manifest.unetModels?.[type] ?? DEFAULT_UNET;
}

/** 依 manifest.faceDetailer 決定此任務是否套用 FaceDetailer，回傳有效設定或 null。 */
function faceDetailerFor(manifest, task) {
  const cfg = manifest.faceDetailer;
  if (!cfg || OPT.noFaceDetailer) return null;
  if (!(cfg.enabledTypes ?? []).includes(task.type)) return null;
  const include = cfg.includeIds ?? [];
  const exclude = cfg.excludeIds ?? [];
  if (include.length > 0 && !include.includes(task.id)) return null;
  if (exclude.includes(task.id)) return null;
  const override = cfg.overrides?.[task.id] ?? {};
  return {
    promptSuffix: override.promptSuffix ?? cfg.promptSuffix ?? FD_DEFAULTS.promptSuffix,
    settings: { ...FD_DEFAULTS.settings, ...(cfg.settings ?? {}), ...(override.settings ?? {}) }
  };
}

/** 組合提示詞：把逗号分隔的非空片段接成一句，避免多餘的 ", "。 */
function joinParts(parts) {
  return parts
    .map((p) => String(p ?? "").trim().replace(/^,+|,+$/g, "").trim())
    .filter(Boolean)
    .join(", ");
}

/** 依 trustStage（1~5）取角色服裝提示詞；越界時回報錯誤。 */
function outfitAt(heroine, stage, label) {
  const outfit = (heroine.outfits ?? []).find((o) => o.stage === stage);
  if (!outfit) {
    throw new Error(`找不到 ${label} 的信任度階段 ${stage} 服裝（${heroine.id}）`);
  }
  return outfit;
}

/** 把 manifest 攤平成任務清單，並在此重組角色／事件提示詞。 */
function collectTasks(manifest) {
  const tasks = [];
  const style = manifest.style ?? {};
  const add = (task) => tasks.push({
    ...task,
    unet: unetFor(manifest, task.type),
    faceDetailer: faceDetailerFor(manifest, task)
  });

  // 角色的 head / outfits 索引，供事件圖依 heroineId + trustStage 取用
  const heroineById = new Map((manifest.heroines ?? []).map((h) => [h.id, h]));

  for (const h of manifest.heroines ?? []) {
    // 大頭像：只用 head 提示詞（無服裝）
    if (h.avatar?.path) {
      add({
        id: h.id,
        label: `${h.name}/大頭像`,
        type: "character",
        path: h.avatar.path,
        prompt: joinParts([style.photoPrefix, h.head, style.avatarFrame, style.portraitSuffix]),
        size: SIZE.avatar,
        parts: { head: h.head }
      });
    }
    // 全身立繪：head + 5 個信任度階段服裝 → 每角色 5 張
    const outfits = h.outfits ?? [];
    for (const outfit of outfits) {
      const stage = outfit.stage;
      const rawPath = h.stand?.pattern ?? h.stand?.path;
      if (!rawPath) throw new Error(`角色 ${h.id} 缺少 stand.path / stand.pattern`);
      const path = rawPath.replace("{stage}", String(stage));
      add({
        id: h.id,
        label: `${h.name}/立繪/階段${stage} ${outfit.label ?? ""}`.trim(),
        type: "character",
        path,
        prompt: joinParts([style.photoPrefix, h.head, outfit.prompt, h.standFrameOverride ?? style.standFrame, style.portraitSuffix]),
        size: SIZE.stand,
        stage,
        parts: { head: h.head, outfit: outfit.prompt, trustStage: stage, trustRange: outfit.range, standFrame: h.standFrameOverride ?? style.standFrame }
      });
    }
  }
  for (const s of manifest.scenes ?? []) {
    add({
      id: s.id,
      label: `${s.name}/場景`,
      type: "scene",
      path: s.path ?? `scenes/${s.id}.png`,
      prompt: s.prompt,
      size: SIZE.scene
    });
  }
  for (const ev of manifest.events ?? []) {
    const heroine = heroineById.get(ev.heroineId);
    if (!heroine) throw new Error(`事件 ${ev.id} 參照未知 heroineId: ${ev.heroineId}`);
    const outfit = outfitAt(heroine, ev.trustStage, ev.id);
    // 事件只寫 expression / motion / scene；head 與服裝由此腳本依 heroineId + trustStage 組合
    add({
      id: ev.id,
      label: `${ev.name}/事件圖/階段${ev.trustStage} ${outfit.label ?? ""}`.trim(),
      type: "event",
      path: ev.path ?? `events/${ev.id}.png`,
      prompt: joinParts([
        style.cinematicPrefix, ev.scene, heroine.head, outfit.prompt,
        ev.motion, ev.expression, style.eventSuffix
      ]),
      size: SIZE.event,
      stage: ev.trustStage,
      parts: {
        heroineId: ev.heroineId, head: heroine.head, outfit: outfit.prompt,
        trustStage: ev.trustStage, trustRange: outfit.range,
        scene: ev.scene, motion: ev.motion, expression: ev.expression
      }
    });
  }
  for (const it of manifest.items ?? []) {
    add({
      id: it.id,
      label: `${it.name}/道具`,
      type: "item",
      path: it.path ?? `items/${it.id}.png`,
      prompt: it.prompt,
      size: SIZE.item
    });
  }
  for (const tx of manifest.textures ?? []) {
    add({
      id: tx.id,
      label: `${tx.name}/紋理`,
      type: "texture",
      path: tx.path ?? `textures/${tx.id}.png`,
      prompt: tx.prompt,
      size: SIZE.texture
    });
  }
  return tasks;
}

/** 角色與道具都需要去背成透明 PNG；場景與紋理保留滿版。 */
function needsBgRemoval(type) {
  return type === "character" || type === "item";
}

function taskModeLabel(type) {
  return type === "character" ? "去背角色"
    : type === "item" ? "去背道具"
    : type === "texture" ? "平鋪紋理"
    : type === "event" ? "事件情境圖"
    : "橫屏場景";
}

function taskNote(t) {
  const base = needsBgRemoval(t.type) ? ", 去背" : t.type === "texture" ? ", 平鋪" : ", 橫屏";
  return base + (t.faceDetailer ? ", FaceDetailer" : "");
}

/** 決定一張圖生成結果的 input json（prompt 與所有影響 workflow 的參數）。 */
function taskInput(t) {
  const input = {
    prompt: t.prompt,
    width: t.size.width,
    height: t.size.height,
    removeBackground: needsBgRemoval(t.type),
    model: { unet: t.unet, ...MODEL }
  };
  if (t.faceDetailer) input.faceDetailer = t.faceDetailer;
  if (t.parts) input.parts = t.parts;
  return input;
}

/** report 的 key：用輸出相對路徑，唯一對應一張圖。 */
function taskKey(t) {
  return t.path;
}

/** 拒絕路徑遍歷，限制輸出在 ASSETS_DIR 之內。 */
function safeTarget(relPath) {
  const clean = String(relPath).replace(/\\/g, "/").replace(/^\/+/, "");
  if (clean === "" || clean.split("/").some((p) => p === ".." || p === ".")) {
    throw new Error(`不安全或空白的輸出路徑: ${relPath}`);
  }
  return resolve(ASSETS_DIR, ...clean.split("/"));
}

async function exists(p) {
  try { await stat(p); return true; } catch { return false; }
}

// ---- 主流程 ------------------------------------------------------------------

async function main() {
  const manifest = JSON.parse(await readFile(MANIFEST_PATH, "utf8"));
  const report = await loadReport(REPORT_PATH, "image-manifest.json");
  let tasks = collectTasks(manifest);

  if (OPT.only) tasks = tasks.filter((t) => t.id.includes(OPT.only));
  if (OPT.path) tasks = tasks.filter((t) => t.path.includes(OPT.path));
  if (OPT.type) tasks = tasks.filter((t) => t.type === OPT.type);

  if (tasks.length === 0) {
    console.log("沒有符合條件的任務。");
    return;
  }

  // 判斷每項是否為「input 已變更需重生成」
  const plan = [];
  for (const t of tasks) {
    const key = taskKey(t);
    const input = taskInput(t);
    const changed = inputChanged(report, key, input);
    const present = await exists(safeTarget(t.path));
    plan.push({ t, key, input, changed, present });
  }

  console.log(`ComfyUI: ${OPT.url}`);
  console.log(`Assets : ${ASSETS_DIR}`);
  console.log(`Report : ${REPORT_PATH}`);
  console.log(`待辦   : ${tasks.length} 項${OPT.only ? ` (only=${OPT.only})` : ""}${OPT.type ? ` (type=${OPT.type})` : ""}`);
  console.log("");

  if (OPT.dryRun) {
    for (const { t, changed, present } of plan) {
      let note = "";
      if (OPT.force) note = "，force";
      else if (changed) note = "，⚠ input 已變更→重新生成";
      else if (!present) note = "，檔案不存在";
      else note = "，跳過（未變）";
      console.log(`  [${t.type}] ${t.label} -> ${t.path} (${t.size.width}x${t.size.height}${taskNote(t)}, ${t.unet}${note})`);
    }
    return;
  }

  let ok = 0, skipped = 0, failed = 0, regenerated = 0, baselined = 0;
  for (let i = 0; i < plan.length; i++) {
    const { t, key, input, changed, present } = plan[i];
    const dest = safeTarget(t.path);
    const tag = `[${i + 1}/${plan.length}]`;
    const mode = taskModeLabel(t.type);

    if (!OPT.force && present && !changed) {
      // 檔案存在且 input 未變（或 report 尚無紀錄→建立基線）
      if (!report.items[key]) {
        report.items[key] = { id: t.id, label: t.label, type: t.type, path: t.path, input, generatedAt: null, note: "baseline（既有檔案，未重新生成）" };
        baselined++;
      }
      console.log(`${tag} ⏭  跳過（${report.items[key]?.note ? "建立基線" : "已存在且 input 未變"}）${t.label} -> ${t.path}`);
      skipped++;
      continue;
    }

    const reason = OPT.force ? "force" : changed ? "input 已變更" : "檔案不存在";
    const fdTag = t.faceDetailer ? ", 臉部強化" : "";
    console.log(`${tag} 🎨 ${t.label}  (${mode}, ${t.size.width}x${t.size.height}, ${t.unet}${fdTag}, ${reason}) -> ${t.path}`);
    try {
      const wf = buildWorkflow({
        prompt: t.prompt,
        width: t.size.width,
        height: t.size.height,
        removeBackground: needsBgRemoval(t.type),
        unet: t.unet,
        faceDetailer: t.faceDetailer
      });
      const promptId = await submit(wf);
      const entry = await waitFor(promptId, t.label);
      const bytes = await downloadFirstImage(entry, dest, t.label);
      await recordGenerated(report, REPORT_PATH, key, {
        id: t.id, label: t.label, type: t.type, path: t.path, input, bytes
      });
      console.log(`\r  ✅ ${t.label} 完成 (${(bytes / 1024).toFixed(0)} KB) -> ${t.path}      `);
      ok++;
      if (changed) regenerated++;
    } catch (e) {
      console.log(`\r  ❌ ${t.label} 失敗: ${e.message}`);
      failed++;
    }
  }

  await saveReport(report, REPORT_PATH);
  console.log("");
  console.log(`完成：成功 ${ok}（其中 input 變更重生成 ${regenerated}）、跳過 ${skipped}（含建立基線 ${baselined}）、失敗 ${failed}`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error("致命錯誤:", e.message);
  process.exitCode = 1;
});
