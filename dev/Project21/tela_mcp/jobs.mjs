/**
 * jobs.mjs — one JSON file per render, written before the process starts.
 *
 * A render is a local process: if the MCP server dies, the child can keep
 * running (it is a GPU job, not a request). The ledger is what makes that
 * survivable — pid, log path, argv and the resolved plan land on disk first.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));

export function jobsRoot() {
  return process.env.TELA_MCP_JOBS || path.join(HERE, "jobs");
}

export function logsRoot() {
  return path.join(jobsRoot(), "logs");
}

export function promptsRoot() {
  return path.join(jobsRoot(), "prompts");
}

export function logPath(id) {
  return path.join(logsRoot(), `${id}.log`);
}

export function promptPath(id, kind = "prompt") {
  return path.join(promptsRoot(), `${id}.${kind}.txt`);
}

export function newJobId() {
  const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
  return `t${stamp}-${Math.random().toString(16).slice(2, 8)}`;
}

function ensure(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function jobFile(id) {
  return path.join(jobsRoot(), `${id}.json`);
}

export function writeJob(record) {
  ensure(jobsRoot());
  const file = jobFile(record.job_id);
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(record, null, 2)}\n`, "utf8");
  fs.renameSync(tmp, file);
  return file;
}

export function readJob(id) {
  const file = jobFile(id);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

export function updateJob(id, patch) {
  const current = readJob(id);
  if (!current) return null;
  const next = { ...current, ...patch, updated_at: new Date().toISOString() };
  writeJob(next);
  return next;
}

export function listJobs({ status, tool, workflow, label, limit = 20 } = {}) {
  if (!fs.existsSync(jobsRoot())) return [];
  const wanted = status ? (Array.isArray(status) ? status : [status]) : null;
  const rows = [];
  for (const name of fs.readdirSync(jobsRoot())) {
    if (!name.endsWith(".json")) continue;
    const rec = readJob(name.slice(0, -5));
    if (!rec) continue;
    if (wanted && !wanted.includes(rec.status)) continue;
    if (tool && rec.tool !== tool) continue;
    if (workflow && rec.workflow !== workflow) continue;
    if (label && !Object.entries(label).every(([k, v]) => rec.label?.[k] === v)) continue;
    rows.push(rec);
  }
  rows.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return rows.slice(0, Math.max(1, Number(limit) || 20));
}

/** Last n lines of the render log, cheaply. */
export function tailLog(id, lines = 40) {
  const file = logPath(id);
  if (!fs.existsSync(file)) return { file, exists: false, lines: [] };
  const text = fs.readFileSync(file, "utf8");
  const all = text.split(/\r?\n/).filter((l) => l.trim());
  return { file, exists: true, bytes: Buffer.byteLength(text), lines: all.slice(-Math.max(1, lines)) };
}

export function writePrompt(id, text, kind = "prompt") {
  ensure(promptsRoot());
  const file = promptPath(id, kind);
  fs.writeFileSync(file, text, "utf8");
  return file;
}
