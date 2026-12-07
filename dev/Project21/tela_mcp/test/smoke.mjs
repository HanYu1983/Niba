/**
 * smoke.mjs — no GPU, no tela process, no network.
 *
 * Covers: template discovery, graph extraction (including the 17k+5 math node),
 * plan/argv building, refusals (unsupported + substitute gate), the job ledger,
 * the CLI parser, and the whole MCP surface over an in-memory transport.
 *
 *   node test/smoke.mjs
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(HERE);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "tela-mcp-smoke-"));

process.env.TELA_MCP_JOBS = path.join(TMP, "jobs");
process.env.TELA_MCP_METADATA = path.join(TMP, "metadata.json");
process.env.TELA_MCP_WORKFLOW_DIR = path.join(ROOT, "workflow");

const {
  buildArgv,
  buildPlan,
  coverage,
  isValidFrames,
  listWorkflows,
  quantiseFrames,
  findWorkflow
} = await import("../workflows.mjs");
const { evalExpression, pymod } = await import("../graph.mjs");
const { TelaError } = await import("../tela.mjs");
const jobs = await import("../jobs.mjs");
const { parseArgs } = await import("../cli.mjs");

const settings = {
  models: "C:\\fake\\tela\\models",
  comfyuiModels: "",
  outputDir: path.join(TMP, "out"),
  autoWindow: true,
  imageCheckpoint: "minimax_h3_image_pruned_int8_convrot.safetensors"
};

let passed = 0;
let failed = 0;
const results = [];

function check(name, fn) {
  try {
    fn();
    passed += 1;
    results.push(`  ok   ${name}`);
  } catch (e) {
    failed += 1;
    results.push(`  FAIL ${name}\n       ${e.message.split("\n")[0]}`);
  }
}

async function checkAsync(name, fn) {
  try {
    await fn();
    passed += 1;
    results.push(`  ok   ${name}`);
  } catch (e) {
    failed += 1;
    results.push(`  FAIL ${name}\n       ${e.message.split("\n")[0]}`);
  }
}

/* ---------------------------------------------------------------- templates */

const all = listWorkflows();

check("discovers all 8 workflow templates", () => assert.equal(all.length, 8));

const t2v = findWorkflow("video_minimax_h3_t2v.json");
const r2v = findWorkflow("minimax_r2v");
const sdxl = findWorkflow("workflow_sdxl_t2i");

check("t2v is native fl2va", () => {
  assert.equal(t2v.family, "fl2va");
  assert.equal(t2v.portable, true);
  assert.equal(t2v.weights.checkpoint, "minimax_h3_fl2va_pruned_int8_convrot.safetensors");
});

check("t2v duration 12s -> 294 frames (17k+5)", () => assert.equal(t2v.defaults.frames, 294));
check("t2v steps switch is 20 / 8", () => {
  assert.equal(t2v.steps_switch.default, 20);
  assert.equal(t2v.steps_switch.turbo, 8);
});
check("t2v knows its turbo LoRA and that it is off", () => {
  assert.match(t2v.defaults.loras.join(" "), /fl2v_turbo_8step/);
  assert.match(t2v.defaults.loras.join(" "), /\(off\)/);
});

check("r2v duration 5s -> 124 frames", () => assert.equal(r2v.defaults.frames, 124));
check("r2v steps switch is 20 / 4", () => assert.equal(r2v.steps_switch.turbo, 4));
check("r2v exposes 3 reference slots", () => {
  assert.equal(r2v.defaults.ref_slots, 3);
  assert.equal(r2v.defaults.refs, 0); // the template's slots are blank until filled
});

check("sdxl is a substitute, not native", () => {
  assert.equal(sdxl.portable, "substitute");
  assert.equal(sdxl.family, "comfy_image");
});

check("coverage splits native / substitute / unsupported", () => {
  const c = coverage();
  assert.deepEqual(c.native.sort(), ["video_minimax_h3_r2v.json", "video_minimax_h3_t2v.json"]);
  assert.equal(c.substitute.length, 4);
  assert.equal(c.unsupported.length, 2);
  assert.match(c.unsupported.map((u) => u.workflow).join(), /llm_qwen3_5_text_gen/);
});

check("aliases resolve", () => {
  assert.equal(findWorkflow("minimax_t2v").workflow, "video_minimax_h3_t2v.json");
  assert.equal(findWorkflow("video_minimax_h3_t2v").workflow, "video_minimax_h3_t2v.json");
});

check("unknown workflow throws with the known list", () => {
  assert.throws(() => findWorkflow("nope"), (e) => e instanceof TelaError && e.details.known.length === 8);
});

/* ---------------------------------------------------------------- frames */

check("quantiseFrames", () => {
  assert.equal(quantiseFrames(1), 1);
  assert.equal(quantiseFrames(5), 5);
  assert.equal(quantiseFrames(73), 73);
  assert.equal(quantiseFrames(120), 124);
  assert.equal(quantiseFrames(288), 294);
  assert.equal(quantiseFrames(74), 90);
});

check("isValidFrames", () => {
  assert.equal(isValidFrames(1), true);
  assert.equal(isValidFrames(5), true);
  assert.equal(isValidFrames(73), true);
  assert.equal(isValidFrames(294), true);
  assert.equal(isValidFrames(6), false);
  assert.equal(isValidFrames(124), true);
});

check("pymod matches Python for negatives", () => {
  assert.equal(pymod(-11, 17), 6);
  assert.equal(pymod(288, 17), 16);
});

check("the template's own math node evaluates to 294", () => {
  const expr = "max(5, round(a * 24)) + (5 - (max(5, round(a * 24)) % 17)) % 17";
  assert.equal(evalExpression(expr, { a: 12 }), 294);
  assert.equal(evalExpression(expr, { a: 5 }), 124);
});

/* ---------------------------------------------------------------- plans */

check("t2v plan builds the expected argv", () => {
  const plan = buildPlan({ workflow: "minimax_t2v", prompt: "a cup", frames: 73 }, settings);
  assert.equal(plan.size, "512x512");
  assert.equal(plan.frames, 73);
  assert.equal(plan.mode, "native");
  const argv = buildArgv(plan, { promptFile: "p.txt" });
  assert.equal(argv[0], "render");
  assert.ok(argv.includes("--checkpoint"));
  assert.ok(argv.includes("--spark"));
  assert.equal(argv[argv.indexOf("--prompt") + 1], "@p.txt");
  assert.equal(argv[argv.indexOf("--frames") + 1], "73");
  assert.equal(argv[argv.indexOf("--seed") + 1], "757358688076805");
});

check("t2v turbo switches the LoRA on and the steps to 8", () => {
  const plan = buildPlan({ workflow: "minimax_t2v", prompt: "a cup", turbo: true }, settings);
  assert.equal(plan.steps, 8);
  assert.equal(plan.loras.length, 1);
  assert.match(plan.loras[0].spec, /fl2v_turbo_8step.*:1$/);
});

check("t2v 294 frames auto-windows", () => {
  const plan = buildPlan({ workflow: "minimax_t2v", prompt: "a cup" }, settings);
  assert.equal(plan.frames, 294);
  assert.equal(plan.window_frames, 124);
  assert.ok(plan.auto_applied.length === 1);
});

check("size rounds to a multiple of 32", () => {
  const plan = buildPlan({ workflow: "minimax_t2v", prompt: "x", width: 1000, height: 1000 }, settings);
  assert.equal(plan.size, "992x992");
  assert.match(plan.warnings.join(), /rounded/);
});

check("frames get quantised up with a warning", () => {
  const plan = buildPlan({ workflow: "minimax_t2v", prompt: "x", frames: 74 }, settings);
  assert.equal(plan.frames, 90);
  assert.match(plan.warnings.join(), /17k\+5/);
});

check("empty prompt is refused", () => {
  assert.throws(
    () => buildPlan({ workflow: "workflow_sdxl_t2i", allow_substitute: true }, settings),
    (e) => e instanceof TelaError && /prompt is empty/.test(e.message)
  );
});

check("unsupported template is refused with a reason", () => {
  assert.throws(
    () => buildPlan({ workflow: "llm_qwen3_5_text_gen", prompt: "x" }, settings),
    (e) => e instanceof TelaError && /cannot run on tela/.test(e.message) && Boolean(e.details.reason)
  );
});

check("substitution needs an explicit opt-in", () => {
  assert.throws(
    () => buildPlan({ workflow: "workflow_sdxl_t2i", prompt: "x" }, settings),
    (e) => e instanceof TelaError && /allow_substitute/.test(JSON.stringify(e.details))
  );
});

check("substitution swaps in the image checkpoint and forces frames=1", () => {
  const plan = buildPlan({ workflow: "workflow_sdxl_t2i", prompt: "x", allow_substitute: true }, settings);
  assert.equal(plan.checkpoint, "minimax_h3_image_pruned_int8_convrot.safetensors");
  assert.equal(plan.frames, 1);
  assert.equal(plan.cfg, 1);
  assert.match(plan.output, /\.png$/);
  assert.ok(plan.substitutions.length >= 2);
});

check("duration_sec drives the frame count", () => {
  const plan = buildPlan({ workflow: "minimax_r2v", prompt: "x", duration_sec: 5 }, settings);
  assert.equal(plan.frames, 124);
  const plan2 = buildPlan({ workflow: "minimax_r2v", prompt: "x", duration_sec: 3 }, settings);
  assert.equal(plan2.frames, 73);
});

check("refs accept strings and objects, and survive argv", () => {
  const fake = path.join(TMP, "ref.png");
  fs.writeFileSync(fake, "x");
  const plan = buildPlan(
    { workflow: "minimax_r2v", prompt: "x", refs: [fake, { path: fake, size: "0.5mp" }] },
    settings
  );
  assert.equal(plan.refs.length, 2);
  const argv = buildArgv(plan, { promptFile: "p.txt" });
  assert.equal(argv.filter((a) => a === "--ref").length, 2);
  assert.ok(argv.includes(`${path.resolve(fake)}:0.5mp`));
});

check("first/last frame drops refs and floors frames at 5", () => {
  const fake = path.join(TMP, "frame.png");
  fs.writeFileSync(fake, "x");
  const plan = buildPlan(
    { workflow: "minimax_t2v", prompt: "x", frames: 5, first_frame: fake, refs: [fake] },
    settings
  );
  assert.equal(plan.first_frame, path.resolve(fake));
  assert.equal(plan.refs.length, 0);
});

check("output extension follows the render kind", () => {
  const still = buildPlan({ workflow: "workflow_first_frame", prompt: "x", allow_substitute: true, frames: 1 }, settings);
  assert.match(still.output, /\.png$/);
  const video = buildPlan({ workflow: "minimax_t2v", prompt: "x", output: "clip.mp4" }, settings);
  assert.match(video.output, /clip\.mp4$/);
});

check("quant and extra args are passed through verbatim", () => {
  const plan = buildPlan(
    { workflow: "minimax_t2v", prompt: "x", quant: ["dit=nvfp4a8"], extra_args: ["--gpu-limit", "90"] },
    settings
  );
  const argv = buildArgv(plan, { promptFile: "p" });
  assert.equal(argv[argv.indexOf("--quant") + 1], "dit=nvfp4a8");
  assert.ok(argv.includes("--gpu-limit"));
});

/* ---------------------------------------------------------------- jobs */

const id = jobs.newJobId();
jobs.writeJob({ job_id: id, status: "running", created_at: new Date().toISOString(), tool: "minimax_t2v", workflow: "x", label: { b: "1" }, pid: 999999 });

check("job ledger round-trips", () => {
  assert.equal(jobs.readJob(id).status, "running");
  jobs.updateJob(id, { status: "success", elapsed_ms: 1000 });
  assert.equal(jobs.readJob(id).status, "success");
  assert.equal(jobs.listJobs({ status: "success" }).length, 1);
  assert.equal(jobs.listJobs({ status: "running" }).length, 0);
  assert.equal(jobs.listJobs({ label: { b: "1" } }).length, 1);
  assert.equal(jobs.listJobs({ label: { b: "2" } }).length, 0);
});

check("log tail is line-based", () => {
  fs.mkdirSync(path.dirname(jobs.logPath(id)), { recursive: true });
  fs.writeFileSync(jobs.logPath(id), "a\nb\nc\n");
  assert.deepEqual(jobs.tailLog(id, 2).lines, ["b", "c"]);
});

/* ---------------------------------------------------------------- cli */

check("cli parser: types, repeats, --k=v", () => {
  const { flags, positional } = parseArgs([
    "minimax_t2v",
    "--prompt",
    "hello world",
    "--frames",
    "73",
    "--turbo",
    "--ref",
    "a.png",
    "--ref",
    "b.png",
    "--size=512x768",
    "--wait=false"
  ]);
  assert.equal(positional[0], "minimax_t2v");
  assert.equal(flags.prompt, "hello world");
  assert.equal(flags.frames, 73);
  assert.equal(flags.turbo, true);
  assert.deepEqual(flags.ref, ["a.png", "b.png"]);
  assert.equal(flags.size, "512x768");
  assert.equal(flags.wait, false);
});

/* ---------------------------------------------------------------- mcp */

const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
const { InMemoryTransport } = await import("@modelcontextprotocol/sdk/inMemory.js");
const { createMcpServer } = await import("../mcp_core.mjs");

const TOOL_NAMES = [
  "tela_status",
  "tela_workflows",
  "tela_plan",
  "tela_render",
  "tela_job",
  "tela_cancel",
  "tela_metadata_get",
  "tela_metadata_set"
];

await checkAsync("mcp exposes all 8 tools", async () => {
  const [ct, st] = InMemoryTransport.createLinkedPair();
  const server = createMcpServer();
  await server.connect(st);
  const client = new Client({ name: "smoke", version: "0" });
  await client.connect(ct);
  const { tools } = await client.listTools();
  const names = tools.map((t) => t.name).sort();
  assert.deepEqual(names, [...TOOL_NAMES].sort());
  await client.close();
  await server.close();
});

await checkAsync("mcp tela_workflows answers over the transport", async () => {
  const [ct, st] = InMemoryTransport.createLinkedPair();
  const server = createMcpServer();
  await server.connect(st);
  const client = new Client({ name: "smoke", version: "0" });
  await client.connect(ct);
  const res = await client.callTool({ name: "tela_workflows", arguments: {} });
  const body = JSON.parse(res.content[0].text);
  assert.equal(body.workflows, 8);
  assert.equal(body.templates.length, 8);
  await client.close();
  await server.close();
});

await checkAsync("mcp errors come back as isError with details", async () => {
  const [ct, st] = InMemoryTransport.createLinkedPair();
  const server = createMcpServer();
  await server.connect(st);
  const client = new Client({ name: "smoke", version: "0" });
  await client.connect(ct);
  const res = await client.callTool({
    name: "tela_plan",
    arguments: { workflow: "llm_qwen3_5_text_gen", prompt: "x" }
  });
  assert.equal(res.isError, true);
  const body = JSON.parse(res.content[0].text);
  assert.match(body.error, /cannot run on tela/);
  assert.ok(body.reason);
  await client.close();
  await server.close();
});

/* ---------------------------------------------------------------- report */

fs.rmSync(TMP, { recursive: true, force: true });

process.stdout.write(`${results.join("\n")}\n\n${passed} passed, ${failed} failed\n`);
process.exit(failed === 0 ? 0 : 1);
