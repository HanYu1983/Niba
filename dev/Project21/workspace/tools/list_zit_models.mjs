/**
 * List the Z-Image Turbo (`zit`) models ComfyUI can load.
 *
 *   node workspace/tools/list_zit_models.mjs
 *   node workspace/tools/list_zit_models.mjs --json
 *   node workspace/tools/list_zit_models.mjs --all
 *
 * Read-only: reads /object_info/UNETLoader. Nothing is submitted to the queue.
 *
 * Options: --url <url>           override the ComfyUI url from comfyui_mcp/metadata.json
 *          --timeout_sec <n>     HTTP timeout (default 20)
 *          --all                 list every UNET model, not only z-image turbo ones
 *          --json                only print the JSON summary
 */
import { comfyConfig } from "../lib/comfy.mjs";
import { boolArg, numArg, parseArgs } from "../lib/args.mjs";

const args = parseArgs();

/** `zit`, `z-image` and `zimage` all describe the same family (names often glue them to a prefix). */
const ZIT_RE = /zit|zimage|z[_-]image/i;

function comboOptions(info, node, field) {
  const def = info?.[node]?.input;
  const spec = def?.required?.[field] ?? def?.optional?.[field];
  if (!Array.isArray(spec)) return [];
  const [first, opts] = spec;
  // Legacy form: [["a.safetensors", "b.safetensors"], {...}]
  if (Array.isArray(first)) return first.map(String);
  // COMBO form: ["COMBO", { options: [...] }]
  if (Array.isArray(opts?.options)) return opts.options.map(String);
  if (Array.isArray(first?.options)) return first.options.map(String);
  return [];
}

async function fetchModels(url, timeoutSec) {
  const target = `${String(url).replace(/\/+$/, "")}/object_info/UNETLoader`;
  let res;
  try {
    res = await fetch(target, { signal: AbortSignal.timeout(timeoutSec * 1000) });
  } catch (error) {
    const reason = error?.name === "TimeoutError" ? `timed out after ${timeoutSec}s` : (error?.cause?.code ?? error?.message);
    throw new Error(`cannot reach ComfyUI at ${target}: ${reason}`);
  }
  if (!res.ok) throw new Error(`ComfyUI returned ${res.status} for /object_info/UNETLoader`);
  const info = await res.json();
  return comboOptions(info, "UNETLoader", "unet_name");
}

const settings = comfyConfig();
const url = args.url && args.url !== true ? String(args.url) : settings.url;
if (!url) {
  console.error("ComfyUI url is not configured; set comfyui.url in comfyui_mcp/metadata.json or pass --url");
  process.exit(1);
}

const timeoutSec = numArg(args, "timeout_sec", 20);
const listAll = boolArg(args, "all", false);
const jsonOnly = boolArg(args, "json", false);

let all;
try {
  all = await fetchModels(url, timeoutSec);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const models = all
  .filter((name) => listAll || ZIT_RE.test(name))
  .sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));

if (!jsonOnly) {
  console.log(
    listAll
      ? `ComfyUI UNET models: ${models.length}`
      : `ComfyUI Z-Image turbo models: ${models.length} of ${all.length} UNET models`,
  );
  for (const [i, name] of models.entries()) {
    console.log(`  ${String(i + 1).padStart(2, " ")}. ${name}`);
  }
  if (!models.length) {
    console.log(listAll ? "  (no UNET models reported)" : "  (no zit models found; pass --all to see every model)");
  }
}

console.log(
  JSON.stringify(
    {
      url,
      node: "UNETLoader",
      filter: listAll ? "all" : "zit",
      total: all.length,
      count: models.length,
      models,
    },
    null,
    2,
  ),
);
