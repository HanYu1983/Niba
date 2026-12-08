import path from 'node:path';
import { runProcess } from './ffmpeg.mjs';
import { pathExists } from './fsUtils.mjs';

/**
 * 從工具輸出中取出最後一段可解析的 JSON。
 * workspace/tools/* 會先印人看的進度，最後再印一段 JSON 摘要，中間也可能夾著 JSON。
 */
export function parseLastJson(text) {
  const source = String(text || '');
  let last = null;
  let index = 0;

  while (index < source.length) {
    const start = source.indexOf('{', index);
    if (start < 0) break;
    const end = matchBrace(source, start);
    if (end < 0) {
      index = start + 1;
      continue;
    }
    try {
      last = JSON.parse(source.slice(start, end + 1));
      index = end + 1;
    } catch {
      index = start + 1;
    }
  }

  return last;
}

/** 從 start 的 '{' 找到配對的 '}'，字串內的括號不算。找不到回 -1。 */
function matchBrace(source, start) {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < source.length; i += 1) {
    const char = source[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
      continue;
    }
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }

  return -1;
}

/**
 * 叫用 workspace/tools 下的腳本（node <toolsDir>/<script> ...args）。
 * 回傳 stdout / stderr 與最後一段 JSON 摘要。
 */
export async function runToolScript(config, script, args, { timeoutMs = 0, allowNonZero = false } = {}) {
  const scriptPath = path.join(config.toolsDir, script);
  if (!(await pathExists(scriptPath))) {
    throw new Error(`找不到工具腳本：${scriptPath}（請確認 config.tools.dir）`);
  }

  const { stdout, stderr, exitCode } = await runProcess(config.nodePath, [scriptPath, ...args], {
    cwd: config.workspaceDir,
    timeoutMs,
    allowNonZero,
  });

  return { stdout, stderr, exitCode, summary: parseLastJson(stdout) };
}

/** 把參數陣列組成可讀的一行指令，方便寫進錯誤訊息或日誌。 */
export function describeToolCall(script, args) {
  const quote = (value) => (/\s/.test(value) ? `"${value}"` : value);
  return `node workspace/tools/${script} ${args.map(quote).join(' ')}`.trim();
}
