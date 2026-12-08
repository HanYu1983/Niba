import { spawn } from 'node:child_process';

function tail(text, maxLines = 15) {
  const lines = String(text || '').trim().split(/\r?\n/);
  return lines.slice(-maxLines).join('\n');
}

/**
 * 執行外部程序（ffmpeg / ffprobe），收集輸出並在失敗時提供可讀錯誤。
 */
export function runProcess(command, args, { cwd, env, timeoutMs = 0, allowNonZero = false } = {}) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(command, args, {
        cwd,
        env: env ? { ...process.env, ...env } : process.env,
        windowsHide: true,
      });
    } catch (error) {
      reject(new Error(`無法執行 ${command}：${error.message}`));
      return;
    }

    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let timer = null;

    const append = (current, chunk) => {
      const next = current + chunk.toString();
      return next.length > 400_000 ? next.slice(-200_000) : next;
    };

    child.stdout.on('data', (chunk) => { stdout = append(stdout, chunk); });
    child.stderr.on('data', (chunk) => { stderr = append(stderr, chunk); });

    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        timedOut = true;
        child.kill('SIGKILL');
      }, timeoutMs);
      timer.unref?.();
    }

    child.on('error', (error) => {
      if (timer) clearTimeout(timer);
      reject(new Error(`無法執行 ${command}：${error.message}`));
    });

    child.on('close', (code, signal) => {
      if (timer) clearTimeout(timer);
      if (code === 0 || allowNonZero) {
        resolve({ stdout, stderr, exitCode: code });
        return;
      }
      const reason = timedOut
        ? `逾時（${timeoutMs}ms）`
        : signal
          ? `被訊號 ${signal} 中止`
          : `exit code ${code}`;
      reject(new Error(`${command} 執行失敗（${reason}）：\n${tail(stderr)}`));
    });
  });
}

/** ffmpeg concat demuxer 的路徑跳脫規則。 */
export function concatFileLine(filePath) {
  const normalized = String(filePath).replace(/\\/g, '/').replace(/'/g, "'\\''");
  return `file '${normalized}'`;
}
