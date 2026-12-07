/**
 * Generate reference plates from a plain story.json `references` list — tela edition.
 *
 * Same contract as generate_refs_from_json.mjs, but the engine is the local tela
 * binary instead of a ComfyUI z-image graph, so it needs no ComfyUI server.
 *
 *   node workspace/tools/generate_refs_from_json_tela.mjs --json ./test_story5/story.json --output ./test_story5/output/refs
 *   node workspace/tools/generate_refs_from_json_tela.mjs --json ./test_story5/story.json --id ref_xin_er --output ./test_story5/output/refs
 *   node workspace/tools/generate_refs_from_json_tela.mjs --json ./test_story5/story.json --id ref_xin_er,ref_mr_liang --output ./test_story5/output/refs --force
 *
 * `--id` may be repeated or comma separated. Without it every `references` entry is generated.
 * Each result lands in `<output>/<reference.id>/plate.png`.
 *
 * Differences from the ComfyUI version:
 *   - the checkpoint is a MiniMax-H3 *image* checkpoint (tela cannot load z-image /
 *     SDXL / Flux weights); `--model` exists only to pin which H3 file to use.
 *   - `story.refs.{model,clip,vae}` are z-image specific and are ignored (reported).
 *   - one image per run, generated sequentially on the local GPU.
 *   - the seed defaults to a stable hash of the reference id, so re-running one id
 *     reproduces it even when the batch changes.
 *
 * Options: --json <file> (or the first positional arg), --id <id...>, --output <dir>,
 *          --force, --dry-run, --width, --height, --steps, --seed, --workflow,
 *          --model <ckpt>, --timeout_sec, --no-report.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { planTool, runTool, runtime } from "../../tela_mcp/runner.mjs";
import { boolArg, listArg, numArg, parseArgs, usage } from "../lib/args.mjs";

const PLATE = "plate.png";
const IMAGE_RE = /\.(png|jpe?g|webp)$/i;

const args = parseArgs();
const jsonArg = args.json ?? args._[0];
const outputArg = args.output ?? args.out;

if (!jsonArg || jsonArg === true) {
  usage("missing --json <story.json>", [
    "usage: node workspace/tools/generate_refs_from_json_tela.mjs --json <story.json> --output <dir> [--id <ref_id>]",
    "example: node workspace/tools/generate_refs_from_json_tela.mjs --json ./test_story5/story.json --output ./test_story5/output/refs"
  ]);
}
if (!outputArg || outputArg === true) {
  usage("missing --output <dir>", ["the output root is required; images land in <output>/<reference.id>/plate.png"]);
}

const jsonFile = resolve(String(jsonArg));
const outputRoot = resolve(String(outputArg));

let story;
try {
  story = JSON.parse(readFileSync(jsonFile, "utf8").replace(/^\uFEFF/, ""));
} catch (e) {
  usage(`cannot read ${jsonFile}: ${e.message}`, ["--json must point to a readable JSON file"]);
}
if (!Array.isArray(story?.references)) {
  usage(`${jsonFile} has no references[] array`, ['expected a top-level "references": [{ id, prompt }]']);
}

const requestedIds = listArg(args, "id");
const availableIds = story.references.map((r) => r?.id).filter(Boolean);
const unknown = requestedIds.filter((id) => !availableIds.includes(id));
if (unknown.length) {
  usage(`unknown reference id(s): ${unknown.join(", ")}`, [`available: ${availableIds.join(", ") || "(none)"}`]);
}

const targets = requestedIds.length ? story.references.filter((r) => requestedIds.includes(r.id)) : story.references;
const force = boolArg(args, "force", false);
const dryRun = boolArg(args, "dry-run", false);
const writeReport = boolArg(args, "report", true);

const WORKFLOW = String(args.workflow ?? "workflow_z_image_turbo");
const WIDTH = numArg(args, "width", 832);
const HEIGHT = numArg(args, "height", 1024);
const STEPS = numArg(args, "steps", 20);
const TIMEOUT = numArg(args, "timeout_sec", 900);
const SEED = args.seed === undefined ? undefined : numArg(args, "seed", undefined);

const rt = await runtime({});
const CHECKPOINT = String(args.model ?? args.checkpoint ?? rt.imageCheckpoint ?? "");
if (!CHECKPOINT) {
  usage("no image checkpoint available", [
    "tela reported no image-capable checkpoint; run `tela doctor --json`",
    "or pass --model <minimax_h3_image_*.safetensors>"
  ]);
}

/** z-image knobs a tela render cannot honour. */
const ignoredRefsConfig = Object.fromEntries(
  ["model", "clip", "vae"].filter((k) => story.refs?.[k] !== undefined).map((k) => [k, story.refs[k]])
);

/** Keep ids as simple folder names; never let a JSON id escape the output root. */
function folderFor(id) {
  const safe = String(id).replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^\.+/, "");
  if (!safe || safe === "." || safe === "..") throw new Error(`unsafe reference id: ${JSON.stringify(id)}`);
  return resolve(outputRoot, safe);
}

/** Stable 31-bit seed per reference, so an id always renders the same plate. */
function seedFor(id) {
  if (SEED !== undefined) return SEED;
  let h = 2166136261;
  for (const ch of String(id)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 2147483647;
}

const existingPlates = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => IMAGE_RE.test(f)) : []);

const todo = [];
const skipped = [];
for (const ref of targets) {
  const id = ref?.id;
  if (!id || typeof ref.prompt !== "string" || !ref.prompt.trim()) {
    skipped.push({ id: id ?? null, reason: "missing id or prompt" });
    continue;
  }
  const destDir = folderFor(id);
  if (!force && existingPlates(destDir).length) {
    skipped.push({ id, reason: "already generated", dir: destDir });
    continue;
  }
  todo.push({ ref, destDir, seed: seedFor(id) });
}

console.log(
  JSON.stringify(
    {
      json: jsonFile,
      output: outputRoot,
      engine: "tela",
      references: targets.length,
      queued: todo.length,
      skipped: skipped.length,
      workflow: WORKFLOW,
      checkpoint: CHECKPOINT,
      size: `${WIDTH}x${HEIGHT}`,
      steps: STEPS,
      ...(Object.keys(ignoredRefsConfig).length ? { ignored_story_refs: ignoredRefsConfig } : {}),
      ...(dryRun ? { dry_run: true } : {})
    },
    null,
    2
  )
);

if (dryRun) {
  for (const { ref, destDir, seed } of todo) {
    try {
      const plan = await planTool({
        workflow: WORKFLOW,
        allow_substitute: true,
        checkpoint: CHECKPOINT,
        prompt: ref.prompt.trim(),
        width: WIDTH,
        height: HEIGHT,
        steps: STEPS,
        seed,
        output_dir: destDir,
        output: PLATE
      });
      console.log(`${ref.id} -> ${plan.command}`);
      for (const w of plan.warnings ?? []) console.log(`  ! ${w}`);
    } catch (e) {
      console.error(`${ref.id} PLAN FAILED ${e.message}`);
      process.exitCode = 1;
    }
  }
  if (!process.exitCode) process.exitCode = skipped.length ? 1 : 0;
} else {
  mkdirSync(outputRoot, { recursive: true });

  const report = [];
  for (const [i, { ref, destDir, seed }] of todo.entries()) {
    const tag = `[${i + 1}/${todo.length}] ${ref.id}`;
    mkdirSync(destDir, { recursive: true });
    const plateFile = resolve(destDir, PLATE);
    if (force && existsSync(plateFile)) rmSync(plateFile, { force: true });
    const started = Date.now();
    try {
      const result = await runTool({
        workflow: WORKFLOW,
        allow_substitute: true,
        checkpoint: CHECKPOINT,
        prompt: ref.prompt.trim(),
        width: WIDTH,
        height: HEIGHT,
        steps: STEPS,
        seed,
        output_dir: destDir,
        output: PLATE,
        timeout_sec: TIMEOUT,
        wait: true,
        label: { project: "story_refs", engine: "tela", json: jsonFile, ref_id: ref.id }
      });
      const ok = result.status === "success" && result.output_exists;
      report.push({
        id: ref.id,
        status: ok ? "success" : result.status,
        dir: destDir,
        seed,
        seconds: Math.round((Date.now() - started) / 100) / 10,
        job_id: result.job_id,
        files: result.output_exists ? [result.output] : [],
        ...(ok ? {} : { error: result.hint ?? result.status })
      });
      console.log(`${tag} ${ok ? "success" : result.status} ${report.at(-1).seconds}s ${result.output ?? ""}`);
      if (!ok && result.tail) console.error(result.tail.slice(-3).join("\n"));
    } catch (e) {
      report.push({ id: ref.id, status: "failed", dir: destDir, seed, error: e.message });
      console.error(`${tag} FAILED ${e.message}`);
    }
  }

  const failed = report.filter((r) => r.status !== "success");
  const summary = {
    finished: report.length,
    failed: failed.map((f) => f.id),
    skipped: skipped.map((s) => s.id)
  };
  if (writeReport) {
    const reportFile = resolve(outputRoot, "refs_report.json");
    writeFileSync(
      reportFile,
      `${JSON.stringify(
        {
          json: jsonFile,
          engine: "tela",
          generated_at: new Date().toISOString(),
          workflow: WORKFLOW,
          checkpoint: CHECKPOINT,
          size: `${WIDTH}x${HEIGHT}`,
          steps: STEPS,
          ...(Object.keys(ignoredRefsConfig).length ? { ignored_story_refs: ignoredRefsConfig } : {}),
          skipped,
          runs: report
        },
        null,
        2
      )}\n`,
      "utf8"
    );
    console.log(JSON.stringify({ ...summary, report: reportFile }, null, 2));
  } else {
    console.log(JSON.stringify(summary, null, 2));
  }
  // process.exitCode, not process.exit(): the runner keeps a log stream open.
  process.exitCode = failed.length || skipped.length ? 1 : 0;
}
