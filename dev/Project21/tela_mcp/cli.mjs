/**
 * cli.mjs — the same surface without MCP, for scripting and for smoke tests.
 *
 *   node cli.mjs --status
 *   node cli.mjs --workflows
 *   node cli.mjs --plan video_minimax_h3_t2v --prompt "..." --frames 73
 *   node cli.mjs video_minimax_h3_t2v --prompt "..." --turbo --wait
 *   node cli.mjs --jobs --job-status timeout
 *   node cli.mjs --job <job_id> --lines 40
 *   node cli.mjs --cancel <job_id>
 *
 * Exit code: 0 success, 2 still running (timeout), 1 error.
 */

import { cancelJob, inspectJob, planTool, readMetadata, runTool, status, telaSettings, updateMetadata } from "./runner.mjs";
import { coverage, listWorkflows } from "./workflows.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";

function coerce(raw) {
  if (raw === "true") return true;
  if (raw === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
  if (/^[\[{]/.test(raw)) {
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  }
  return raw;
}

export function parseArgs(argv) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) {
      positional.push(token);
      continue;
    }
    const body = token.slice(2);
    const eq = body.indexOf("=");
    let key;
    let value;
    if (eq > 0) {
      key = body.slice(0, eq);
      value = coerce(body.slice(eq + 1));
    } else {
      key = body;
      const next = argv[i + 1];
      if (next != null && !next.startsWith("--")) {
        value = coerce(next);
        i += 1;
      } else {
        value = true;
      }
    }
    if (key in flags) {
      flags[key] = Array.isArray(flags[key]) ? [...flags[key], value] : [flags[key], value];
    } else {
      flags[key] = value;
    }
  }
  return { flags, positional };
}

function out(obj) {
  process.stdout.write(`${JSON.stringify(obj, null, 2)}\n`);
}

function exitCode(result) {
  if (result?.status === "timeout") return 2;
  if (result?.isError || result?.error) return 1;
  return 0;
}

async function main() {
  const { flags, positional } = parseArgs(process.argv.slice(2));

  if (flags.help || flags.h) {
    process.stdout.write(
      [
        "tela-mcp cli",
        "  --status                 run tela doctor and list what can render",
        "  --workflows              template -> tela mapping",
        "  --plan <workflow>        print the tela argv, do not run",
        "  --jobs                   job ledger (--job-status, --tool, --limit)",
        "  --job <id> [--lines n]   one job + log tail",
        "  --cancel <id>            kill a render",
        "  --metadata | --set k=v   read / patch metadata.json",
        "  <workflow> [flags]       render (see --workflows for names)",
        ""
      ].join("\n")
    );
    return 0;
  }

  if (flags.status) {
    out(await status({ refresh: flags.refresh !== false }));
    return 0;
  }

  if (flags.workflows) {
    out({ ...coverage(), templates: listWorkflows() });
    return 0;
  }

  if (flags.plan) {
    out(await planTool({ workflow: String(flags.plan), ...flags }));
    return 0;
  }

  if (flags.jobs) {
    out(
      await inspectJob({
        status: flags["job-status"] ?? flags.jobStatus,
        tool: flags.tool,
        workflow: flags.workflow,
        label: flags.label,
        limit: flags.limit
      })
    );
    return 0;
  }

  if (flags.job) {
    const result = await inspectJob({ job_id: String(flags.job), lines: flags.lines });
    out(result);
    return exitCode(result);
  }

  if (flags.cancel) {
    out(await cancelJob({ job_id: String(flags.cancel) }));
    return 0;
  }

  if (flags.metadata) {
    const { file, exists, data } = readMetadata();
    out({ file, exists, settings: telaSettings(data) });
    return 0;
  }

  if (flags.set) {
    const patch = {};
    for (const pair of [].concat(flags.set)) {
      const [k, ...rest] = String(pair).split("=");
      if (!k || !rest.length) continue;
      patch[k] = coerce(rest.join("="));
    }
    out(await updateMetadata(patch));
    return 0;
  }

  const workflow = positional[0] ?? flags.workflow;
  if (!workflow) {
    process.stderr.write("nothing to do: pass a workflow name or --status / --workflows / --jobs\n");
    return 1;
  }

  const result = await runTool({ workflow: String(workflow), ...flags });
  out(result);
  if (!result.output_exists && result.status === "success") return 1;
  return exitCode(result);
}

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (invokedDirectly) {
  main().catch((e) => {
    process.stderr.write(`${JSON.stringify({ error: e.message, ...(e.details ?? {}) }, null, 2)}\n`);
    process.exit(1);
  });
}
