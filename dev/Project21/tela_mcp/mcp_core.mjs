/**
 * tela MCP server — drive the local `tela` binary from the ComfyUI templates
 * in ./workflow.
 *
 * The templates are graphs, tela is a CLI: a tool call reads the graph, takes
 * the numbers out of it, and builds a `tela render` command line. Nothing is
 * sampled here.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { GraphError } from "./graph.mjs";
import { TelaError } from "./tela.mjs";
import {
  VERSION,
  cancelJob,
  inspectJob,
  metadataPath,
  planTool,
  readMetadata,
  runTool,
  status,
  telaSettings,
  updateMetadata
} from "./runner.mjs";
import { coverage, listWorkflows } from "./workflows.mjs";

const ok = (obj) => ({ content: [{ type: "text", text: JSON.stringify(obj, null, 2) }] });

function errorResult(e) {
  const known = e instanceof TelaError || e instanceof GraphError;
  return {
    isError: true,
    content: [
      {
        type: "text",
        text: JSON.stringify(
          {
            error: e.message,
            ...(known ? e.details ?? {} : { type: e.name ?? "Error" }),
            ...(known ? {} : { stack: String(e.stack ?? "").split("\n").slice(0, 4) })
          },
          null,
          2
        )
      }
    ]
  };
}

async function guard(fn) {
  try {
    return ok(await fn());
  } catch (e) {
    if (e instanceof TelaError || e instanceof GraphError) return errorResult(e);
    return errorResult(e);
  }
}

/* ------------------------------------------------------------------ schemas */

const RUN_OPTS = {
  wait: z
    .boolean()
    .optional()
    .describe("default true: block until the process exits; false returns the job_id immediately"),
  timeout_sec: z
    .number()
    .positive()
    .optional()
    .describe("blocking budget; default metadata.tela.timeout_sec (1800). A timeout is NOT a failure — the render keeps going"),
  label: z
    .record(z.string())
    .optional()
    .describe('tags stored in the job ledger, e.g. { "project": "ch04", "block_id": "b012" }'),
  refresh: z.boolean().optional().describe("re-read metadata and re-run tela doctor before building the plan")
};

const TEMPLATE_INPUT = {
  workflow: z
    .string()
    .describe(
      'template file in ./workflow, without or with .json, or a tool alias: minimax_t2v | minimax_r2v | comfy_image. Call tela_workflows to list them.'
    ),
  prompt: z.string().optional().describe("overrides the template's prompt node"),
  negative_prompt: z.string().optional().describe("only sent when cfg > 1.0"),
  size: z.string().optional().describe('pass-through size, e.g. "512x768" or "0.92mp" (wins over width/height)'),
  width: z.number().int().positive().optional().describe("rounded up to a multiple of 32"),
  height: z.number().int().positive().optional(),
  frames: z.number().int().positive().optional().describe("must be 1 or 17k+5; anything else is rounded up"),
  duration_sec: z.number().positive().optional().describe("quantised to 17k+5 frames at the template's fps"),
  seed: z.number().int().optional().describe("-1 for random"),
  steps: z.number().int().positive().optional(),
  sampler: z.enum(["lcm", "euler", "piflow"]).optional(),
  cfg: z.number().positive().optional(),
  turbo: z
    .boolean()
    .optional()
    .describe("true enables the template's Lightning LoRA (and its step count), false disables it"),
  lora: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .describe('LoRA file names or "none"; a bare name is searched in the model roots'),
  refs: z
    .array(z.union([z.string(), z.object({ path: z.string(), size: z.string().optional() })]))
    .optional()
    .describe("ordered reference images/videos for r2v; mutually exclusive with first_frame/last_frame"),
  first_frame: z.string().optional().describe("FL2VA first keyframe; pass the same path twice for a loop"),
  last_frame: z.string().optional(),
  audio: z
    .union([z.enum(["forced", "generate", "none"]), z.string(), z.boolean()])
    .optional()
    .describe("generate = lip-sync audio from the prompt; none = silent"),
  checkpoint: z.string().optional().describe("override the template's UNET (needed for substitutions)"),
  output: z.string().optional().describe("file name or path, relative to output_dir when not absolute"),
  output_dir: z.string().optional().describe("override metadata.tela.output_dir for this call"),
  quant: z.array(z.string()).optional().describe('repeatable, e.g. ["dit=nvfp4a8", "attn=fp4"]'),
  vram_budget: z.string().optional().describe("auto | 6gb..24gb | <N>mb"),
  window_frames: z.number().int().optional().describe("long-form windows; auto-set to 124 when frames > 124"),
  window_overlap: z.number().int().optional(),
  window_blend: z.string().optional().describe("auto | average | pin[:carry] | warmup[:steps[:carry]]"),
  extra_args: z.array(z.string()).optional().describe("raw tela flags appended verbatim"),
  allow_substitute: z
    .boolean()
    .optional()
    .describe("required for non-MiniMax templates (sdxl_t2i, z_image_turbo, first_frame, last_frame) — renders them with a MiniMax-H3 image checkpoint"),
  fold: z.enum(["fold", "branch", "ref"]).optional().describe("LoRA fold mode; auto: branch on 4-bit checkpoints")
};

/* ------------------------------------------------------------------ server */

export function createMcpServer() {
  const server = new McpServer({ name: "tela", version: VERSION });

  /* ---------------------------------------------------------------- status */

  server.registerTool(
    "tela_status",
    {
      title: "tela_status",
      description:
        "Is tela usable, and what can it render? Runs `tela doctor --json` and reports the binary, version, GPU " +
        "(compute capability, free VRAM), host RAM, ffmpeg, every model root and checkpoint it found, which " +
        "critical weight files exist, and whether each workflow template can run.",
      inputSchema: {
        refresh: z.boolean().optional().describe("default true: re-run doctor")
      }
    },
    async ({ refresh }) => guard(() => status({ refresh: refresh !== false }))
  );

  /* ---------------------------------------------------------------- templates */

  server.registerTool(
    "tela_workflows",
    {
      title: "tela_workflows",
      description:
        "List the ComfyUI templates in ./workflow and how each maps onto tela: native (MiniMax-H3 Ref2VA/FL2VA), " +
        "substitute (non-MiniMax image graphs — rendered with an H3 image checkpoint), or unsupported (no tela stage). " +
        "Each entry shows the extracted defaults: checkpoint, size, frames, seed, steps, sampler, LoRA, references.",
      inputSchema: {}
    },
    async () => guard(async () => ({ ...coverage(), templates: listWorkflows() }))
  );

  /* ---------------------------------------------------------------- plan */

  server.registerTool(
    "tela_plan",
    {
      title: "tela_plan",
      description:
        "Dry run: turn a template plus overrides into the exact `tela render` command line, without spawning it. " +
        "Shows the resolved plan (checkpoint, size, frames, steps, sampler, cfg, LoRA spec, refs, output path), " +
        "what was overridden, what was substituted, and every warning. Use this to check a call is sane before a " +
        "30-minute render.",
      inputSchema: { ...TEMPLATE_INPUT, refresh: RUN_OPTS.refresh }
    },
    async (args) => guard(() => planTool(args))
  );

  /* ---------------------------------------------------------------- render */

  server.registerTool(
    "tela_render",
    {
      title: "tela_render",
      description:
        "Render with tela using a ComfyUI template. Reads the graph, maps it onto `tela render` (checkpoint, size, " +
        "17k+5 frames, seed, steps, sampler, LoRA, refs, first/last frame, audio), records a job, spawns the process " +
        "and streams its log to jobs/logs/<job_id>.log. Returns output path, byte size, stage timings and warnings. " +
        "A timeout leaves the render running — poll with tela_job.",
      inputSchema: { ...TEMPLATE_INPUT, ...RUN_OPTS }
    },
    async (args) => guard(() => runTool(args))
  );

  /* ---------------------------------------------------------------- jobs */

  server.registerTool(
    "tela_job",
    {
      title: "tela_job",
      description:
        "Inspect the job ledger. With job_id: full record, whether the process is still alive, the log tail and " +
        "whether the output file exists. Without job_id: list recent jobs, filterable by status / tool / workflow / label.",
      inputSchema: {
        job_id: z.string().optional(),
        status: z
          .union([z.string(), z.array(z.string())])
          .optional()
          .describe("submitted | running | success | error | timeout | cancelled"),
        tool: z.string().optional(),
        workflow: z.string().optional(),
        label: z.record(z.string()).optional(),
        limit: z.number().int().positive().optional().describe("default 20"),
        lines: z.number().int().positive().optional().describe("log tail size when job_id is given (default 20)")
      }
    },
    async (args) => guard(() => inspectJob(args))
  );

  server.registerTool(
    "tela_cancel",
    {
      title: "tela_cancel",
      description: "Kill the tela process behind a job (taskkill on Windows). Partial output is left on disk.",
      inputSchema: { job_id: z.string() }
    },
    async (args) => guard(() => cancelJob(args))
  );

  /* ---------------------------------------------------------------- metadata */

  server.registerTool(
    "tela_metadata_get",
    {
      title: "tela_metadata_get",
      description:
        "Read metadata.json: binary path, model roots, output directory, default timeout and the env passed to tela.",
      inputSchema: {}
    },
    async () =>
      guard(async () => {
        const { file, exists, data } = readMetadata();
        return { file, exists, settings: telaSettings(data) };
      })
  );

  server.registerTool(
    "tela_metadata_set",
    {
      title: "tela_metadata_set",
      description:
        "Update metadata.json (only the keys you pass). Paths: bin (empty = auto), models (TELA_MODELS), " +
        "comfyui_models (COMFYUI_MODELS, read-only fallback), output_dir, timeout_sec, auto_window.",
      inputSchema: {
        bin: z.string().optional(),
        models: z.string().optional(),
        comfyui_models: z.string().optional(),
        output_dir: z.string().optional(),
        timeout_sec: z.number().positive().optional(),
        auto_window: z.boolean().optional(),
        crf: z.number().int().min(0).max(51).optional(),
        overwrite: z.boolean().optional()
      }
    },
    async (args) =>
      guard(async () => {
        const patch = {};
        for (const [k, v] of Object.entries(args)) if (v !== undefined) patch[k] = v;
        if (!Object.keys(patch).length) {
          throw new TelaError("nothing to update", { keys: ["bin", "models", "comfyui_models", "output_dir", "timeout_sec", "auto_window", "crf", "overwrite"] });
        }
        const { file, data } = updateMetadata(patch);
        return { file, settings: telaSettings(data) };
      })
  );

  return server;
}

export { metadataPath };
