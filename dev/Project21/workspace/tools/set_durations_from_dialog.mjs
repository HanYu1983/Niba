/**
 * Recalculate story.json shot durations from shot.dialog character count.
 *
 *   node workspace/tools/set_durations_from_dialog.mjs .\test_story8\rhetoric_defense_stage2.json
 *   node workspace/tools/set_durations_from_dialog.mjs --json ... --output .\stage2.timed.json
 *   node workspace/tools/set_durations_from_dialog.mjs --json ... --rate 5 --min-duration 2 --dry-run
 *   node workspace/tools/set_durations_from_dialog.mjs --json ... --shot-id shot_03,shot_05
 *
 * Duration = max(min-duration, ceil(non-whitespace dialog chars / rate)).
 * Punctuation is counted as a pause proxy. Shots with an empty dialog keep their
 * existing duration untouched. The output defaults to the input JSON path.
 *
 * --shot-id / --shot-ids limits the recalculation to the listed shot ids
 * (comma-separated or repeated); other shots stay untouched. Unknown ids fail
 * with a usage error so callers never silently update nothing.
 *
 * Options: --json <file>, --output / --out <file|dir>, --rate <chars/sec>,
 *          --min-duration <sec>, --shot-id / --shot-ids <id[,id...]>, --dry-run.
 */
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";

import { boolArg, listArg, numArg, parseArgs, usage } from "../lib/args.mjs";

const DEFAULT_RATE = 5;
const DEFAULT_MIN_DURATION = 2;

const args = parseArgs();
const jsonArg = args.json ?? args._[0];
if (!jsonArg || jsonArg === true) {
  usage("missing --json <story.json>", [
    "usage: node workspace/tools/set_durations_from_dialog.mjs <story.json> [--output <file>] [--rate 5]"
  ]);
}

const jsonFile = resolve(String(jsonArg));
let story;
try {
  story = JSON.parse(readFileSync(jsonFile, "utf8"));
} catch (e) {
  usage(`cannot read ${jsonFile}: ${e.message}`, ["--json must point to a readable JSON file"]);
}
if (!Array.isArray(story?.shots)) {
  usage(`${jsonFile} has no shots[] array`, ["expected a top-level \"shots\": [{ id, dialog, duration }]"]);
}

const rate = numArg(args, "rate", DEFAULT_RATE);
if (!(rate > 0)) usage(`--rate must be a positive number, got ${JSON.stringify(rate)}`, ["example: --rate 5"]);
const minDuration = numArg(args, "min-duration", DEFAULT_MIN_DURATION);
if (!(minDuration > 0)) {
  usage(`--min-duration must be a positive number, got ${JSON.stringify(minDuration)}`, [
    "example: --min-duration 2"
  ]);
}
const dryRun = boolArg(args, "dry-run", false);
// 允許 --shot-id a,b 或 --shot-id a --shot-id b（parseArgs 對重複旗標只留最後一個，所以另外掃 argv 累積）。
const shotIdArgs = [];
for (let i = 2; i < process.argv.length; i++) {
  const raw = process.argv[i];
  if (raw === "--shot-id" || raw === "--shot-ids") {
    const next = process.argv[i + 1];
    if (next !== undefined && !next.startsWith("--")) shotIdArgs.push(next);
  } else if (raw.startsWith("--shot-id=") || raw.startsWith("--shot-ids=")) {
    shotIdArgs.push(raw.slice(raw.indexOf("=") + 1));
  }
}
const shotIds = [...new Set([
  ...shotIdArgs.flatMap((x) => String(x).split(",")),
  ...listArg(args, "shot-id"),
  ...listArg(args, "shot-ids"),
].map((x) => x.trim()).filter(Boolean))];

const knownShotIds = new Set(story.shots.map((shot) => String(shot?.id ?? "")));
const unknownShotIds = shotIds.filter((id) => !knownShotIds.has(id));
if (unknownShotIds.length) {
  const available = [...knownShotIds].filter(Boolean);
  const preview = available.slice(0, 20).join(", ") + (available.length > 20 ? ", ..." : "");
  usage(`unknown shot id: ${unknownShotIds.join(", ")}`, [
    `available shot ids: ${preview || "(none)"}`,
    "example: --shot-id shot_03,shot_05",
  ]);
}
const targetShotIds = new Set(shotIds);

const outputArg = args.output ?? args.out;
if (outputArg === true) usage("--output needs a file or directory path", ["example: --output .\\stage2.timed.json"]);
let outFile = jsonFile;
if (outputArg !== undefined) {
  const requested = resolve(String(outputArg));
  outFile = existsSync(requested) && statSync(requested).isDirectory() ? resolve(requested, basename(jsonFile)) : requested;
}

const charCount = (text) => [...String(text).replace(/\s+/gu, "")].length;

const updates = [];
let oldTotal = 0;
let newTotal = 0;
const shots = story.shots.map((shot) => {
  const id = String(shot?.id ?? "");
  const oldDuration = Number(shot?.duration);
  const dialog = String(shot?.dialog ?? "").trim();

  // 有指定 shot id 時只重算那些分鏡，其餘原樣保留（但總時長仍以整份劇本計算）。
  if (targetShotIds.size && !targetShotIds.has(id)) {
    if (Number.isFinite(oldDuration)) {
      oldTotal += oldDuration;
      newTotal += oldDuration;
    }
    return shot;
  }

  if (!dialog) {
    if (Number.isFinite(oldDuration)) {
      oldTotal += oldDuration;
      newTotal += oldDuration;
    }
    return shot;
  }

  const chars = charCount(dialog);
  const duration = Math.max(minDuration, Math.ceil(chars / rate - 1e-9));
  const changed = !Number.isFinite(oldDuration) || oldDuration !== duration;
  updates.push({ id, chars, old_duration: Number.isFinite(oldDuration) ? oldDuration : null, duration, changed });
  oldTotal += Number.isFinite(oldDuration) ? oldDuration : 0;
  newTotal += duration;
  return { ...shot, duration };
});

const changed = updates.filter((u) => u.changed);

console.log(
  JSON.stringify(
    {
      json: jsonFile,
      output: outFile,
      rate,
      min_duration: minDuration,
      shots: shots.length,
      ...(shotIds.length ? { shot_ids: shotIds, targeted: shotIds.length } : {}),
      with_dialog: updates.length,
      changed: changed.length,
      old_total_sec: Number(oldTotal.toFixed(3)),
      new_total_sec: Number(newTotal.toFixed(3)),
      ...(dryRun ? { dry_run: true } : {})
    },
    null,
    2
  )
);

for (const u of updates) {
  console.log(`${u.id} ${u.chars} chars ${u.old_duration ?? "-"}s -> ${u.duration}s`);
}

if (!dryRun) {
  writeFileSync(outFile, JSON.stringify({ ...story, shots }, null, 2) + "\n", "utf8");
}
