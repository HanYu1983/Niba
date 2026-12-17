/**
 * Generate references from a plain story.json `references` list.
 *
 *   type: "audio" (or missing) -> t2v_prompt_to_audio.mjs  → <output>/<id>/<t2v_...>.wav
 *   any other type             -> z_image_t2i              → <output>/<id>/plate_00001.png
 *
 * Audio refs are prompts describing a person speaking; t2v generates a clip and extracts a
 * clean WAV from it, which r2v can then attach to MiniMax H3's ref_audio slots.
 *
 *   node workspace/tools/generate_refs_from_json.mjs --json ./test_story5/story.json --output ./test_story5/output/refs
 *   node workspace/tools/generate_refs_from_json.mjs --json ./test_story10/chapter2-storyboard.json \
 *        --output ./test_story10/output/refs --id ref_audio_ada
 *
 * `--id` may be repeated or comma separated. Without it every `references` entry is generated.
 * Existing files are skipped unless --force.
 *
 * Options: --json <file> (or the first positional arg), --id <id...>, --output <dir>,
 *          --force, --dry-run, --audio-duration <sec>, --no-report,
 *          (image only) --width, --height, --steps, --cfg, --shift, --seed,
 *          --model, --clip, --vae, --timeout_sec.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { runTool } from "../../comfyui_mcp/runner.mjs";
import { boolArg, listArg, numArg, parseArgs, usage } from "../lib/args.mjs";

const IMAGE_RE = /\.(png|jpe?g|webp)$/i;
const AUDIO_RE = /\.(wav|mp3|m4a|flac|ogg|aac)$/i;
const T2V_SCRIPT = fileURLToPath(new URL("./t2v_prompt_to_audio.mjs", import.meta.url));

const args = parseArgs();
const jsonArg = args.json ?? args._[0];
const outputArg = args.output ?? args.out;

if (!jsonArg || jsonArg === true) {
  usage("missing --json <story.json>", [
    "usage: node workspace/tools/generate_refs_from_json.mjs --json <story.json> --output <dir> [--id <ref_id>]",
    "example: node workspace/tools/generate_refs_from_json.mjs --json ./test_story5/story.json --output ./test_story5/output/refs"
  ]);
}
if (!outputArg || outputArg === true) {
  usage("missing --output <dir>", ["the download root is required; files land in <output>/<reference.id>/"]);
}

const jsonFile = resolve(String(jsonArg));
const outputRoot = resolve(String(outputArg));

let story;
try {
  story = JSON.parse(readFileSync(jsonFile, "utf8"));
} catch (e) {
  usage(`cannot read ${jsonFile}: ${e.message}`, ["--json must point to a readable JSON file"]);
}
if (!Array.isArray(story?.references)) {
  usage(`${jsonFile} has no references[] array`, ["expected a top-level \"references\": [{ id, prompt, type? }]"]);
}
const refsConfig = story.refs ?? {}; // story.json overrides defaults; explicit CLI flags win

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

const MODEL = String(args.model ?? refsConfig.model ?? "moodyRealMix_zitV7.safetensors");
const CLIP = String(args.clip ?? refsConfig.clip ?? "qwen_3_4b.safetensors");
const VAE = String(args.vae ?? refsConfig.vae ?? "ae.safetensors");
const WIDTH = numArg(args, "width", 832);
const HEIGHT = numArg(args, "height", 1024);
const STEPS = numArg(args, "steps", 8);
const SHIFT = numArg(args, "shift", 3);
const TIMEOUT = numArg(args, "timeout_sec", 900);
const SEED = args.seed === undefined ? undefined : numArg(args, "seed", null);
const CFG = numArg(args, "cfg", 1);
// 6-12s of clean speech is what the reference-audio checks recommend; 7s lands in that range.
const AUDIO_DURATION = numArg(args, "audio-duration", Number(refsConfig.audioDuration ?? 7));

const kindOf = (ref) => (String(ref?.type ?? "").toLowerCase() === "audio" ? "audio" : "image");

/** Keep ids as simple folder names; never let a JSON id escape the output root. */
function folderFor(id) {
  const safe = String(id).replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^\.+/, "");
  if (!safe || safe === "." || safe === "..") throw new Error(`unsafe reference id: ${JSON.stringify(id)}`);
  return resolve(outputRoot, safe);
}

const existingFiles = (dir, kind) =>
  existsSync(dir) ? readdirSync(dir).filter((f) => (kind === "audio" ? AUDIO_RE : IMAGE_RE).test(f)) : [];

/** t2v_prompt_to_audio writes into <dir>/video/; find the newest audio it produced. */
function newestAudioRecursive(dir, depth = 0) {
  if (depth > 2 || !existsSync(dir)) return null;
  const found = [];
  for (const name of readdirSync(dir)) {
    const path = resolve(dir, name);
    let stat;
    try {
      stat = statSync(path);
    } catch {
      continue;
    }
    if (stat.isDirectory()) {
      const nested = newestAudioRecursive(path, depth + 1);
      if (nested) found.push({ path: nested, mtime: statSync(nested).mtimeMs });
    } else if (AUDIO_RE.test(name)) {
      found.push({ path, mtime: stat.mtimeMs });
    }
  }
  found.sort((a, b) => b.mtime - a.mtime);
  return found[0]?.path ?? null;
}

const todo = [];
const skipped = [];
for (const ref of targets) {
  const id = ref?.id;
  if (!id || typeof ref.prompt !== "string" || !ref.prompt.trim()) {
    skipped.push({ id: id ?? null, reason: "missing id or prompt" });
    continue;
  }
  const kind = kindOf(ref);
  const destDir = folderFor(id);
  if (!force && existingFiles(destDir, kind).length) {
    skipped.push({ id, type: kind, reason: "already generated", dir: destDir });
    continue;
  }
  todo.push({ ref, destDir, kind });
}

console.log(
  JSON.stringify(
    {
      json: jsonFile,
      output: outputRoot,
      references: targets.length,
      queued: todo.length,
      image_refs: todo.filter((t) => t.kind === "image").length,
      audio_refs: todo.filter((t) => t.kind === "audio").length,
      skipped: skipped.length,
      model: MODEL,
      size: `${WIDTH}x${HEIGHT}`,
      audio_duration: AUDIO_DURATION,
      ...(dryRun ? { dry_run: true } : {})
    },
    null,
    2
  )
);

if (dryRun) {
  for (const { ref, destDir, kind } of todo) {
    const target = kind === "audio" ? `${destDir}/<t2v_...>.wav (t2v_prompt_to_audio)` : `${destDir}/plate`;
    console.log(`${ref.id} [${kind}] -> ${target}`);
  }
  process.exitCode = skipped.length ? 1 : 0;
} else {
  mkdirSync(outputRoot, { recursive: true });

  const report = [];
  for (const [i, { ref, destDir, kind }] of todo.entries()) {
    const tag = `[${i + 1}/${todo.length}] ${ref.id}`;
    mkdirSync(destDir, { recursive: true });
    const started = Date.now();
    try {
      let row;
      if (kind === "audio") {
        const runReport = resolve(destDir, "audio_run.json");
        const childArgs = [
          T2V_SCRIPT,
          ref.prompt.trim(),
          "--output",
          destDir,
          "--duration",
          String(AUDIO_DURATION),
          "--report",
          runReport
        ];
        const child = spawnSync(process.execPath, childArgs, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
        if (child.stdout) process.stdout.write(child.stdout);
        if (child.stderr) process.stderr.write(child.stderr);
        if (child.status !== 0) throw new Error(`t2v_prompt_to_audio.mjs failed (${child.status})`);
        const generated = newestAudioRecursive(destDir);
        if (!generated) throw new Error("t2v finished but no audio file was produced");
        // Copy to the top level keeping t2v's own timestamped name, so each run adds a new
        // version that the editor UI can list and let the user pick (never overwrite).
        const audioFile = resolve(destDir, basename(generated));
        if (resolve(generated) !== audioFile) copyFileSync(generated, audioFile);
        const runInfo = existsSync(runReport) ? JSON.parse(readFileSync(runReport, "utf8")) : null;
        row = {
          id: ref.id,
          type: "audio",
          tool: "t2v_prompt_to_audio",
          status: "success",
          dir: destDir,
          seconds: Math.round((Date.now() - started) / 100) / 10,
          files: [audioFile],
          ...(runInfo?.prompt_id ? { prompt_id: runInfo.prompt_id } : {})
        };
      } else {
        const result = await runTool(
          "z_image_t2i",
          {
            prompt: ref.prompt.trim(),
            width: WIDTH,
            height: HEIGHT,
            steps: STEPS,
            cfg: CFG,
            shift: SHIFT,
            sampler_name: "res_multistep",
            scheduler: "simple",
            unet_name: MODEL,
            clip_name: CLIP,
            vae_name: VAE,
            filename_prefix: "plate",
            seed: SEED
          },
          {
            label: { project: "story_refs", json: jsonFile, ref_id: ref.id, model: MODEL },
            output_dir: destDir,
            wait: true,
            timeout_sec: TIMEOUT
          }
        );
        row = {
          id: ref.id,
          type: "image",
          tool: "z_image_t2i",
          status: result.status,
          dir: destDir,
          seconds: Math.round((Date.now() - started) / 100) / 10,
          files: (result.files ?? []).map((f) => f.path),
          ...(result.prompt_id ? { prompt_id: result.prompt_id } : {})
        };
      }
      report.push(row);
      console.log(`${tag} ${row.type} ${row.status} ${row.seconds}s ${row.files[0] ?? ""}`);
    } catch (e) {
      report.push({ id: ref.id, type: kind, status: "failed", dir: destDir, error: e.message });
      console.error(`${tag} FAILED ${e.message}`);
    }
  }

  const failed = report.filter((r) => r.status !== "success");
  if (writeReport) {
    const reportFile = resolve(outputRoot, "refs_report.json");
    writeFileSync(
      reportFile,
      JSON.stringify(
        { json: jsonFile, generated_at: new Date().toISOString(), model: MODEL, audio_duration: AUDIO_DURATION, skipped, runs: report },
        null,
        2
      ) + "\n",
      "utf8"
    );
    console.log(JSON.stringify({ finished: report.length, failed: failed.map((f) => f.id), report: reportFile }, null, 2));
  } else {
    console.log(JSON.stringify({ finished: report.length, failed: failed.map((f) => f.id) }, null, 2));
  }
  // process.exitCode, not process.exit(): pending fetch sockets can abort stdout flushing on Windows.
  process.exitCode = failed.length || skipped.length ? 1 : 0;
}
