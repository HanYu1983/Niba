/**
 * tela.mjs — the binary: where it lives, how it is spawned, what it reports.
 *
 * Local process, not HTTP: tela is a single C++/CUDA executable. A render is a
 * long-lived child process, so this module keeps the child handle (for cancel)
 * and streams both pipes line by line (for the log file and progress).
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export class TelaError extends Error {
  constructor(message, details) {
    super(message);
    this.name = "TelaError";
    this.details = details;
  }
}

const EXE = process.platform === "win32" ? "tela.exe" : "tela";

/** An explicit TELA_BIN, then ~/.local/bin, then PATH. */
export function defaultBin() {
  const candidates = [process.env.TELA_BIN, path.join(os.homedir(), ".local", "bin", EXE)];
  return candidates.find((p) => p && existsSync(p)) ?? "tela";
}

export function resolveBin(configured) {
  const bin = (configured ?? "").trim() || defaultBin();
  if (path.isAbsolute(bin) && !existsSync(bin)) {
    throw new TelaError(`tela binary not found: ${bin}`, { bin });
  }
  return bin;
}

/**
 * Spawn tela and keep the handle.
 *
 * `done` resolves when the process really exits — it does not reject on a
 * non-zero code, because a failed render is data (a log, an exit code), not an
 * exception. `lines` fills up as output arrives so a timeout can still return
 * whatever the render has printed so far.
 */
export function start(bin, argv, { env, cwd, onLine } = {}) {
  const child = spawn(bin, argv, {
    env: { ...process.env, ...(env ?? {}) },
    cwd,
    windowsHide: true,
    shell: false
  });

  const stdout = [];
  const stderr = [];
  const lines = [];
  const startedAt = Date.now();
  let pending = { out: "", err: "" };

  const feed = (chunk, sink, key) => {
    const text = pending[key] + chunk.toString("utf8");
    const parts = text.split(/\r?\n/);
    pending[key] = parts.pop() ?? "";
    for (const part of parts) {
      if (!part.trim()) continue;
      sink.push(part);
      lines.push(part);
      onLine?.(part);
    }
  };

  child.stdout?.on("data", (c) => feed(c, stdout, "out"));
  child.stderr?.on("data", (c) => feed(c, stderr, "err"));

  const done = new Promise((resolve, reject) => {
    child.once("error", (e) =>
      reject(new TelaError(`cannot start tela: ${e.message}`, { bin, argv }))
    );
    child.once("close", (code, signal) => {
      for (const key of ["out", "err"]) {
        if (pending[key]?.trim()) {
          lines.push(pending[key]);
          onLine?.(pending[key]);
          (key === "out" ? stdout : stderr).push(pending[key]);
          pending[key] = "";
        }
      }
      resolve({
        pid: child.pid,
        code,
        signal,
        lines,
        stdout: stdout.join("\n"),
        stderr: stderr.join("\n"),
        elapsedMs: Date.now() - startedAt
      });
    });
  });

  return { child, done, lines, pid: child.pid, startedAt };
}

/** Run to completion with a hard ceiling; used for doctor/version only. */
export async function exec(bin, argv, { env, cwd, timeoutMs = 120_000, onLine } = {}) {
  const handle = start(bin, argv, { env, cwd, onLine });
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => {
      kill(handle.pid);
      resolve({ ...handle, timedOut: true });
    }, timeoutMs);
  });
  try {
    const result = await Promise.race([handle.done, timeout]);
    if (result?.timedOut) {
      const partial = await Promise.race([handle.done, sleep(3000).then(() => null)]);
      return {
        ...(partial ?? {}),
        pid: handle.pid,
        lines: handle.lines,
        stdout: partial?.stdout ?? "",
        stderr: partial?.stderr ?? "",
        code: partial?.code ?? null,
        timedOut: true,
        elapsedMs: Date.now() - handle.startedAt
      };
    }
    return result;
  } finally {
    clearTimeout(timer);
  }
}

/** SIGKILL the whole tree (tela spawns no children, but ffmpeg might). */
export function kill(pid) {
  if (!pid) return false;
  try {
    if (process.platform === "win32") {
      spawn("taskkill", ["/PID", String(pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
    } else {
      process.kill(pid, "SIGKILL");
    }
    return true;
  } catch {
    return false;
  }
}

export function alive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
}

export function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * tela shells out to ffmpeg/ffprobe for reference probing and muxing. Winget
 * installs Gyan.FFmpeg as a *package*, not into WinGet\Links, so a process
 * started before the install (or from a launcher with a frozen PATH) cannot
 * see it. Find the directory once and prepend it to the child PATH.
 */
let mediaCache;

export function findMediaDir() {
  if (mediaCache !== undefined) return mediaCache;
  const exe = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  const probe = process.platform === "win32" ? "ffprobe.exe" : "ffprobe";
  const has = (dir) => Boolean(dir) && existsSync(path.join(dir, exe)) && existsSync(path.join(dir, probe));
  const candidates = [];

  for (const dir of String(process.env.PATH ?? process.env.Path ?? "").split(path.delimiter)) {
    if (dir) candidates.push(dir);
  }

  const winget = process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, "Microsoft", "WinGet", "Packages")
    : null;
  if (winget && existsSync(winget)) {
    try {
      for (const pkg of fs.readdirSync(winget)) {
        if (!/ffmpeg/i.test(pkg)) continue;
        const root = path.join(winget, pkg);
        try {
          for (const sub of fs.readdirSync(root)) candidates.push(path.join(root, sub, "bin"));
        } catch {
          /* package root that is not a directory */
        }
      }
    } catch {
      /* unreadable package cache */
    }
  }

  candidates.push(
    path.join(process.env.LOCALAPPDATA ?? "", "Microsoft", "WinGet", "Links"),
    path.join(process.env.ProgramFiles ?? "C:\\Program Files", "ffmpeg", "bin"),
    path.join(process.env.ProgramData ?? "C:\\ProgramData", "chocolatey", "bin"),
    path.join(os.homedir(), "scoop", "shims")
  );

  mediaCache = candidates.find(has) ?? null;
  return mediaCache;
}

/** Prepend the media dir to PATH, preserving the key case Windows actually uses. */
export function withMediaPath(env) {
  const dir = findMediaDir();
  if (!dir) return env;
  const key = Object.keys(process.env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";
  const current = env[key] ?? process.env[key] ?? "";
  const parts = current.split(path.delimiter).filter(Boolean);
  if (!parts.includes(dir)) parts.unshift(dir);
  return { ...env, [key]: parts.join(path.delimiter) };
}

export async function version(bin, env) {
  const r = await exec(bin, ["--version"], { env, timeoutMs: 30_000 });
  const line = r.lines.find((l) => /tela\s+\d/.test(l)) ?? r.stdout.trim();
  return { version: line, code: r.code };
}

/** `tela doctor --json`, tolerant of a banner before the object. */
export async function doctor(bin, env) {
  const r = await exec(bin, ["doctor", "--json"], { env, timeoutMs: 180_000 });
  const text = r.stdout || "";
  const from = text.indexOf("{");
  const to = text.lastIndexOf("}");
  if (from < 0 || to <= from) {
    return { ok: false, exit_code: r.code, raw: r.lines.slice(-40), error: "doctor did not return JSON" };
  }
  let parsed;
  try {
    parsed = JSON.parse(text.slice(from, to + 1));
  } catch (e) {
    return { ok: false, exit_code: r.code, raw: r.lines.slice(-40), error: `doctor JSON parse failed: ${e.message}` };
  }
  const checkpoints = parsed.models?.checkpoints ?? [];
  return {
    ok: r.code === 0,
    exit_code: r.code,
    abi_version: parsed.abi_version,
    gpu: parsed.gpu,
    host: parsed.host,
    media: parsed.media,
    cache: parsed.cache,
    assets: parsed.assets,
    checkpoints: checkpoints.map((c) => ({
      name: c.name,
      family: c.family,
      format: c.format,
      bytes: c.bytes,
      gb: Math.round((c.bytes / 1024 ** 3) * 100) / 100,
      capabilities: c.capabilities,
      source: c.source
    })),
    raw: parsed
  };
}
