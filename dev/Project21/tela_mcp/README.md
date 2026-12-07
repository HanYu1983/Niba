# tela-mcp

MCP server that drives the local **tela** binary (MiniMax-H3, `C:\Users\final\.local\bin\tela.exe`)
through the ComfyUI graph templates in `./workflow`. One render tool plus job/plan/status helpers.

```
dev\Project21\
├─ tela_mcp\                ← this server
│  ├─ workflow\*.json       ← API-format ComfyUI templates (the source of truth)
│  ├─ metadata.json         ← binary, model roots, output dir (gitignored)
│  └─ jobs\<job_id>.json    ← one record per render (gitignored)
└─ comfyui_mcp\             ← the same idea, for the remote ComfyUI box
```

## What this can and cannot do

`tela` is a single C++/CUDA executable. It **does not load ComfyUI graphs**, and it has no
stage for every node a graph can contain. So the templates are used as a **parameter
source**, not as an execution plan:

1. read the graph (API format),
2. follow the links to the numbers that matter — checkpoint, width/height, frame count,
   seed, steps, sampler, cfg, LoRA + strength, reference images, keyframes, audio,
3. build a `tela render` command line from them.

| Template | tela | Why |
|---|---|---|
| `video_minimax_h3_t2v.json` | **native** | `MiniMaxH3ImageToVideo` → `tela render` FL2VA |
| `video_minimax_h3_r2v.json` | **native** | `MiniMaxH3ReferenceToVideo` → `tela render` Ref2VA |
| `workflow_sdxl_t2i.json` | **substitute** | SDXL checkpoint; tela renders it with a MiniMax-H3 *image* checkpoint (`allow_substitute:true`) |
| `workflow_first_frame.json` | **substitute** | same SDXL graph, different seed/prefix |
| `workflow_last_frame.json` | **substitute** | same |
| `workflow_z_image_turbo.json` | **substitute** | z-image turbo; H3 image checkpoint instead |
| `llm_qwen3_5_text_gen.json` | **unsupported** | tela has no text/vision LM sampler — use the comfyui MCP |
| `utility-gan_upscaler.json` | **unsupported** | tela has no ESRGAN stage — use ffmpeg or ComfyUI |

Unsupported templates are refused with the reason and an alternative, not silently rerouted.
A substitute template is refused unless the call says `allow_substitute: true`, and the
result reports exactly what was swapped.

### Preserved exactly

prompt · width/height (rounded to a multiple of 32) · frame count · seed · LoRA file +
strength · reference order · first/last frame · audio on/off · checkpoint name.

Frame count deserves a note: tela accepts only `1` or `17k+5`. The MiniMax templates
compute exactly that with a `ComfyMathExpression`

```
max(5, round(a * 24)) + (5 - (max(5, round(a * 24)) % 17)) % 17
```

so this server evaluates the template's own expression (12 s → 294 frames, 5 s → 124) and
falls back to the same rounding only when you pass `frames` yourself.

### Approximated or dropped

| Graph input | On tela |
|---|---|
| `res_multistep`, `dpmpp_*`, `euler_ancestral` | `--sampler euler` (tela has lcm / euler / piflow only) |
| `cfg` from a `KSampler` | forced to `1.0` for H3 (single conditioning stream; negatives need `cfg > 1`) |
| SDXL negative branch, LoRA folds, `ResolutionSelector` | dropped / recomputed |
| `TextGenerate`, `UpscaleModelWithModel` | no tela equivalent |

Every call returns `warnings`, `notes`, `overrides` and `substitutions` so a diff between
"what the graph said" and "what tela was told" is never implicit.

## Layout

| File | Role |
|---|---|
| `workflow/*.json` | the graphs, saved from ComfyUI in API format |
| `graph.mjs` | graph reader: link following, `ComfyMathExpression` evaluator, switch/`ResolutionSelector` handling, family classification |
| `workflows.mjs` | template registry, `buildPlan` (overlays a call on a template), `buildArgv` |
| `tela.mjs` | binary discovery, spawn/stream/kill, `doctor --json`, ffmpeg PATH repair |
| `jobs.mjs` | the job ledger: `jobs/<job_id>.json` + `jobs/logs/<job_id>.log` + `jobs/prompts/` |
| `runner.mjs` | plan → spawn → wait/timeout → finalise; status; log parsing |
| `mcp_core.mjs` | MCP registration (8 tools) |
| `mcp_server_stdio.mjs` | stdio entry point |
| `cli.mjs` | the same surface without MCP |
| `test/smoke.mjs` | 36 checks, no GPU and no tela process |

## Setup

```powershell
cd dev\Project21\tela_mcp
npm install
```

`metadata.json` (gitignored; copy `metadata.example.json`):

```json
{
  "version": "1.0",
  "tela": {
    "bin": "C:\\Users\\final\\.local\\bin\\tela.exe",
    "models": "C:\\Users\\final\\.tela\\models",
    "comfyui_models": "C:\\Users\\final\\ComfyUI-Shared",
    "output_dir": "C:\\Users\\final\\tela-output",
    "timeout_sec": 1800,
    "auto_window": true
  }
}
```

- `models` → `TELA_MODELS` (write root, `tela refmod` target)
- `comfyui_models` → `COMFYUI_MODELS` (read-only fallback; point it at the ComfyUI **root**,
  its `models/` or a Windows-Portable root — tela figures out the rest)
- `output_dir` → `TELA_OUTPUT_DIR`
- `bin` empty → `TELA_BIN`, then `~/.local/bin/tela.exe`, then PATH

Register once in `../opencode.json`:

```json
{
  "mcp": {
    "tela": {
      "type": "local",
      "command": ["node", "F:\\han\\Niba\\dev\\Project21\\tela_mcp\\mcp_server_stdio.mjs"],
      "enabled": true
    }
  }
}
```

## Tools

| Tool | What it does |
|---|---|
| `tela_status` | `tela doctor --json`: version, GPU/cc/VRAM, host RAM, ffmpeg, model roots, checkpoints, critical weight files, per-template readiness |
| `tela_workflows` | templates ↔ tela mapping, extracted defaults, native / substitute / unsupported |
| `tela_plan` | dry run: the exact `tela render` argv, overrides, substitutions, warnings — nothing is spawned |
| `tela_render` | render one template, record a job, stream the log, return path + bytes + stage timings |
| `tela_job` | inspect one job (record, process alive, log tail, output exists) or list the ledger |
| `tela_cancel` | `taskkill` the render process |
| `tela_metadata_get` / `tela_metadata_set` | the settings above |

`tela_render` / `tela_plan` take a `workflow` (file name with or without `.json`, or the
alias `minimax_t2v` / `minimax_r2v` / `comfy_image`) plus any of:

```jsonc
{
  "workflow": "minimax_t2v",
  "prompt": "…",              // overrides the template's prompt node
  "negative_prompt": "…",     // only sent when cfg > 1
  "size": "512x768",          // or width/height (rounded to /32), or "0.92mp"
  "frames": 124,              // or duration_sec (quantised to 17k+5 at the template fps)
  "seed": -1,
  "steps": 8, "sampler": "euler", "cfg": 1.0,
  "turbo": true,              // enables the template's LoRA and its step count (t2v 8, r2v 4)
  "lora": ["pika_h3_flex_ref2va_comfy_bf16.safetensors"],   // or "none"
  "refs": ["face.png", {"path": "sheet.png", "size": "0.92mp"}],
  "first_frame": "a.png", "last_frame": "b.png",
  "audio": "generate",        // forced | generate | none | <path>
  "checkpoint": "minimax_h3_ref2va_pruned_int8_convrot.safetensors",
  "output": "swap.mp4", "output_dir": "D:\\out",
  "quant": ["dit=nvfp4a8", "attn=fp4"],
  "vram_budget": "12gb",
  "window_frames": 124, "window_overlap": 39, "window_blend": "warmup:4:5",
  "extra_args": ["--gpu-limit", "90"],
  "allow_substitute": false
}
```

### Run options

```jsonc
{
  "wait": true,          // false -> return the job_id at once
  "timeout_sec": 1800,   // blocking budget; a timeout is NOT an error
  "label": { "project": "ch04", "block_id": "b012" },
  "refresh": true        // re-run doctor before building the plan
}
```

### Typical call

```jsonc
// r2v: 3 reference plates, 4-step turbo LoRA, 5 s
{
  "workflow": "minimax_r2v",
  "prompt": "@./prompts/swing.txt",   // literal text, not a file — this is MCP
  "refs": ["refs/yuki.png", "refs/adelina.png", "refs/mei.png"],
  "duration_sec": 5,
  "turbo": true,
  "label": { "block_id": "b012" }
}
```

→ plan: `minimax_h3_ref2va_pruned_int8_convrot` · `352x608` · 124 frames · steps 4 ·
LoRA `minimax_h3_ref2v_turbo_4step_v0.1:1` · `--audio generate`.

```json
{
  "job_id": "t20261207051835-5bb19d",
  "status": "success",
  "output": "C:\\Users\\final\\tela-output\\video\\minimax_h3_r2v_20261207051835.mp4",
  "output_bytes": 1009140,
  "elapsed_sec": 372.5,
  "plan": { "size": "320x320", "frames": 5, "steps": 20, "sampler": "euler", "cfg": 1 },
  "summary": { "stages": { "prompt_ms": 228770, "sample_ms": 76538, "decode_ms": 61261 }, "output_mb": 0.02 },
  "warnings": [],
  "log_file": "…\\jobs\\logs\\t20261207051835-5bb19d.log"
}
```

## Job model

`jobs/<job_id>.json` is written **before** the process starts, with the resolved plan, the
argv, the pid and the log path. `status` moves `submitted → running → success | error |
timeout | cancelled`.

A timeout is deliberately not a failure and does not kill anything — the GPU keeps working:

```json
{ "status": "timeout", "timed_out": true, "job_id": "…", "hint": "poll with tela_job { job_id }" }
```

`tela_job` is the poll: it re-reads the record, checks whether the pid is alive, and tails
`jobs/logs/<job_id>.log`. The log is the raw `tela render` output, one line per line,
including the `[tela:perf]` lines, so a slow render explains itself.

Prompts are written to `jobs/prompts/<job_id>.prompt.txt` and passed as `--prompt @file`:
a long Chinese prompt through a Windows command line is a quoting hazard, a file is not.

## Notes on this box

- RTX 5060 Ti 16 GB, `sm_120`. The Comfy-Org **INT8** checkpoints (19.5 GB) run, but 16 GB
  forces streaming (`resident 24–27/50`), so cold start is 12–85 s and sampling is slower
  than NVFP4. Drop NVFP4 (`*-nvfp4.safetensors`, 12.8 GB) into `TELA_MODELS` to fix that.
- 32 GB RAM: the Qwen3-VL text encoder needs ~15 GB pinned. With ComfyUI/browser/Slack open
  you get `pinned_alloc_failed` and prompt encoding goes from <1 s to 3–4 minutes
  (`stages prompt_ms=228770`). Close the big ones, or add RAM.
- `.mp4` needs `minimax_h3_video_vae_int8_convrot.safetensors` in `$TELA_MODELS/vae/`
  (2.8 GB). ComfyUI's `minimax_h3_video_vae_fp16` is encoder-side only; without the int8
  decoder tela fails at the very end with `video VAE decoder not found`.
- ffmpeg: winget's `Gyan.FFmpeg` lands in `…\WinGet\Packages\Gyan.FFmpeg_*\ffmpeg-*\bin` and
  is **not** on PATH. `tela` shells out to ffmpeg/ffprobe, so `tela.mjs` finds that directory
  and prepends it to the child PATH (`media_dir` in `tela_status`). Without it `--ref` /
  `--first-frame` die mid-startup with `tela: ffprobe: CreateProcessW failed (win32 error 2)`,
  so `tela_render` refuses that combination up front and names the missing piece.

## Tests

```powershell
node test/smoke.mjs
```

36 checks: template coverage, every graph extraction (294/124 frames, 20/8 and 20/4 step
switches, LoRA gating), the 17k+5 quantiser and the expression evaluator, plan/argv building,
refusals (empty prompt, unsupported template, substitution gate), refs/keyframes, output
extension, quant/extra passthrough, the job ledger, the CLI parser, and the whole MCP surface
over an in-memory transport. `TELA_MCP_JOBS` / `TELA_MCP_METADATA` point the tests at temp
files, so the real `jobs/` and `metadata.json` are never touched.

## Batch tools (workspace/tools)

The story pipeline already had ComfyUI scripts; both now have a tela twin that keeps the same
CLI (same story.json, same folders, same `render_jobs.json` idea) and swaps the engine:

| script | input | output |
|---|---|---|
| `workspace/tools/generate_refs_from_json_tela.mjs` | `story.references[]` | `<output>/<ref.id>/plate.png` |
| `workspace/tools/generate_videos_from_json_tela.mjs` | `story.shots[]` | `<output>/<shot.id>/<prefix>_<shot.id>.mp4` |

```powershell
node workspace/tools/generate_refs_from_json_tela.mjs --json ./s/story.json --output ./s/output/refs --dry-run
node workspace/tools/generate_videos_from_json_tela.mjs --json ./s/story.json --output ./s/output/video --mode r2v --id shot_1_1
```

Differences from the ComfyUI versions: the checkpoint is always a MiniMax-H3 image (refs) or
video (shots) checkpoint, `story.refs.{model,clip,vae}` are reported as ignored, one render at a
time on the local GPU, `duration` becomes 17k+5 frames, and the seed defaults to a stable hash of
the id so a single shot can be re-rendered without changing its neighbours. `render_jobs.json` is
written the moment tela accepts a render, so an interrupted batch resumes by running the same
command again (finished shots are skipped unless `--force`). A per-shot timeout stops the batch
and leaves the render running — poll it with `tela_job` / `--job`.

## CLI

```powershell
node cli.mjs --status
node cli.mjs --workflows
node cli.mjs --plan minimax_t2v --prompt "…" --frames 73
node cli.mjs minimax_r2v --prompt "…" --ref a.png --ref b.png --turbo --duration 5
node cli.mjs --jobs                       # ledger, newest first
node cli.mjs --jobs --job-status timeout  # everything still owed
node cli.mjs --job <id> --lines 40
node cli.mjs --cancel <id>
node cli.mjs --metadata
node cli.mjs --set output_dir=D:\out
```

Exit code: `0` success, `2` still running (timeout), `1` error.
