import fs from 'node:fs/promises';
import path from 'node:path';
import { resolveVideoDir } from '../config.mjs';
import { runProcess } from '../lib/ffmpeg.mjs';
import { ensureDir, formatStamp, uniqueFileName } from '../lib/fsUtils.mjs';
import { normalizeSize } from '../sizes.mjs';

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function hashString(value) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function wrapText(value, maxUnits = 46, maxLines = 16) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  const lines = [];
  let current = '';
  let units = 0;
  for (const char of text) {
    const width = char.charCodeAt(0) > 0x2e80 ? 2 : 1;
    if (units + width > maxUnits && current) {
      lines.push(current);
      current = '';
      units = 0;
      if (lines.length >= maxLines) break;
    }
    current += char;
    units += width;
  }
  if (current && lines.length < maxLines) lines.push(current);
  if (lines.length === maxLines && text.length > lines.join('').length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, -1)}…`;
  }
  return lines.length ? lines : [''];
}

/** Mock 參考圖：產生可直接被瀏覽器顯示的 SVG 佔位圖。 */
export async function generateMockRefImage({ project, reference, config }) {
  const dir = path.join(project.refsDir, reference.id);
  await ensureDir(dir);

  const fileName = await uniqueFileName(dir, `mock_${formatStamp()}`, '.svg');
  const filePath = path.join(dir, fileName);

  const width = Math.max(256, Math.round(config.mock.imageWidth));
  const height = Math.max(256, Math.round(config.mock.imageHeight));
  const hue = hashString(reference.id) % 360;
  const promptLines = wrapText(reference.prompt, 42, 18);
  const lineHeight = Math.round(height / 34);
  const startY = Math.round(height * 0.46);
  const promptText = promptLines
    .map((line, index) => `<tspan x="${Math.round(width / 2)}" y="${startY + index * lineHeight}">${escapeXml(line)}</tspan>`)
    .join('');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="hsl(${hue}, 38%, 24%)"/>
      <stop offset="100%" stop-color="hsl(${(hue + 40) % 360}, 42%, 10%)"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bg)"/>
  <circle cx="${Math.round(width * 0.82)}" cy="${Math.round(height * 0.16)}" r="${Math.round(width * 0.28)}" fill="hsl(${(hue + 180) % 360}, 60%, 60%)" opacity="0.12"/>
  <text x="${Math.round(width / 2)}" y="${Math.round(height * 0.12)}" text-anchor="middle" font-family="'Noto Sans TC','Microsoft JhengHei',Arial,sans-serif" font-size="${Math.round(height / 30)}" fill="#cbd5e1" letter-spacing="0.2em">MOCK REFERENCE</text>
  <text x="${Math.round(width / 2)}" y="${Math.round(height * 0.24)}" text-anchor="middle" font-family="'Noto Sans TC','Microsoft JhengHei',Arial,sans-serif" font-size="${Math.round(height / 14)}" font-weight="700" fill="#f8fafc">${escapeXml(reference.id)}</text>
  <text x="${Math.round(width / 2)}" y="${Math.round(height * 0.32)}" text-anchor="middle" font-family="'Noto Sans TC','Microsoft JhengHei',Arial,sans-serif" font-size="${Math.round(height / 34)}" fill="#94a3b8">${escapeXml(reference.type)}</text>
  <text text-anchor="middle" font-family="'Noto Sans TC','Microsoft JhengHei',Arial,sans-serif" font-size="${Math.round(height / 40)}" fill="#e2e8f0">${promptText}</text>
  <text x="${Math.round(width / 2)}" y="${height - Math.round(height * 0.05)}" text-anchor="middle" font-family="Arial,sans-serif" font-size="${Math.round(height / 46)}" fill="#64748b">${escapeXml(project.key)}</text>
</svg>
`;

  await fs.writeFile(filePath, svg, 'utf8');
  return { fileName, filePath };
}

/** Mock 視頻：用 ffmpeg 產生一段帶靜音音軌的純色影片（落在指定尺寸的資料夾）。 */
export async function generateMockShotVideo({ project, shot, config, sizeKey }) {
  const size = normalizeSize(sizeKey, config.generation.video.defaultSize);
  const dir = path.join(resolveVideoDir(config, project, size.key), shot.id);
  await ensureDir(dir);

  const fileName = await uniqueFileName(dir, `mock_${formatStamp()}`, '.mp4');
  const filePath = path.join(dir, fileName);
  // Mock 也照請求尺寸輸出，方便驗證「每個尺寸一套環境」的隔離是否正確。
  const width = Math.max(64, Math.round(size.width || config.mock.videoWidth));
  const height = Math.max(64, Math.round(size.height || config.mock.videoHeight));
  const duration = Math.min(60, Math.max(1, Math.round(shot.duration) || 1));
  const hue = hashString(shot.id) % 360;
  const color = `0x${Math.floor((hue / 360) * 0xffffff).toString(16).padStart(6, '0').slice(0, 6)}`;

  const args = [
    '-y',
    '-hide_banner',
    '-loglevel', 'error',
    '-f', 'lavfi',
    '-i', `color=c=${color}:s=${width}x${height}:r=24:d=${duration}`,
    '-f', 'lavfi',
    '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
    '-t', String(duration),
    '-shortest',
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '64k',
    '-movflags', '+faststart',
    filePath,
  ];

  await runProcess(config.ffmpegPath, args, { cwd: project.folderPath, timeoutMs: 10 * 60 * 1000 });
  return { fileName, filePath };
}
