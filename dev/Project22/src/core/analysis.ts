import { RGBA, colorDistanceSq, rgbaToHex } from "./color.js";
import { PixelCanvas } from "./pixelCanvas.js";
import type { Rect } from "./transforms.js";

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ColorCount {
  color: RGBA;
  hex: string;
  count: number;
}

export interface RegionInfo extends Bounds {
  area: number;
  colors: number;
  dominantColor: string;
}

export interface CanvasStats {
  width: number;
  height: number;
  bbox: Bounds | null;
  opaquePixels: number;
  transparentPixels: number;
  partialAlphaPixels: number;
  distinctColors: number;
  palette: ColorCount[];
}

export interface DiffResult {
  changed: number;
  bbox: Bounds | null;
  canvas: PixelCanvas;
}

export interface LintIssue {
  type: string;
  message: string;
  count: number;
  bbox?: Bounds;
}

export interface LintOptions {
  maxColors?: number;
  palette?: RGBA[];
  symmetry?: "h" | "v" | "both";
  isolated?: boolean;
  edge?: boolean;
  partialAlpha?: boolean;
}

export interface AsciiResult {
  legend: Record<string, string>;
  rows: string[];
  width: number;
  height: number;
  truncated: boolean;
}

const ASCII_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

function packColor(color: RGBA): number {
  return ((color[0] * 256 + color[1]) * 256 + color[2]) * 256 + color[3];
}

function clampRegion(canvas: PixelCanvas, region?: Rect): Rect {
  if (!region) return { x: 0, y: 0, width: canvas.width, height: canvas.height };
  const x0 = Math.max(0, Math.floor(region.x));
  const y0 = Math.max(0, Math.floor(region.y));
  const x1 = Math.min(canvas.width, Math.ceil(region.x + region.width));
  const y1 = Math.min(canvas.height, Math.ceil(region.y + region.height));
  return { x: x0, y: y0, width: Math.max(0, x1 - x0), height: Math.max(0, y1 - y0) };
}

/** Exact colour histogram of opaque (alpha > 0) pixels, most frequent first. */
export function colorHistogram(canvas: PixelCanvas, region?: Rect): ColorCount[] {
  const rect = clampRegion(canvas, region);
  const counts = new Map<number, { color: RGBA; count: number }>();
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    for (let x = rect.x; x < rect.x + rect.width; x++) {
      const color = canvas.getPixel(x, y)!;
      if (color[3] === 0) continue;
      const key = packColor(color);
      const entry = counts.get(key);
      if (entry) entry.count++;
      else counts.set(key, { color, count: 1 });
    }
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || packColor(a.color) - packColor(b.color))
    .map((entry) => ({ color: entry.color, hex: rgbaToHex(entry.color), count: entry.count }));
}

/** Bounding box of every pixel with alpha >= threshold, or null when empty. */
export function opaqueBounds(canvas: PixelCanvas, threshold = 1): Bounds | null {
  let minX = canvas.width;
  let minY = canvas.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      if (canvas.data[(y * canvas.width + x) * 4 + 3]! < threshold) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

function weightedAverage(entries: ColorCount[]): RGBA {
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;
  let total = 0;
  for (const entry of entries) {
    const weight = entry.count;
    r += entry.color[0] * weight;
    g += entry.color[1] * weight;
    b += entry.color[2] * weight;
    a += entry.color[3] * weight;
    total += weight;
  }
  if (total === 0) return [0, 0, 0, 0];
  return [Math.round(r / total), Math.round(g / total), Math.round(b / total), Math.round(a / total)];
}

function boxRange(entries: ColorCount[], channel: number): number {
  let min = 255;
  let max = 0;
  for (const entry of entries) {
    const value = entry.color[channel]!;
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return max - min;
}

/**
 * Median-cut quantisation over an exact histogram. Returns at most `count`
 * colours, ordered from the largest cluster to the smallest.
 */
export function quantizeColors(histogram: ColorCount[], count: number): RGBA[] {
  if (histogram.length === 0) return [];
  if (count < 1) throw new Error("Palette size must be at least 1.");
  if (histogram.length <= count) return histogram.map((entry) => entry.color);

  let boxes: ColorCount[][] = [histogram.slice()];
  while (boxes.length < count) {
    let bestIndex = -1;
    let bestScore = -1;
    let bestChannel = 0;
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i]!;
      if (box.length < 2) continue;
      for (let channel = 0; channel < 3; channel++) {
        const range = boxRange(box, channel);
        if (range === 0) continue;
        const weight = box.reduce((sum, entry) => sum + entry.count, 0);
        const score = range * Math.sqrt(weight);
        if (score > bestScore) {
          bestScore = score;
          bestIndex = i;
          bestChannel = channel;
        }
      }
    }
    if (bestIndex < 0) break;

    const box = boxes[bestIndex]!;
    box.sort((a, b) => a.color[bestChannel]! - b.color[bestChannel]!);
    const total = box.reduce((sum, entry) => sum + entry.count, 0);
    let running = 0;
    let splitAt = 1;
    for (let i = 0; i < box.length - 1; i++) {
      running += box[i]!.count;
      splitAt = i + 1;
      if (running >= total / 2) break;
    }
    const left = box.slice(0, splitAt);
    const right = box.slice(splitAt);
    if (left.length === 0 || right.length === 0) {
      boxes.splice(bestIndex, 1);
      continue;
    }
    boxes.splice(bestIndex, 1, left, right);
  }

  return boxes
    .map((box) => ({ color: weightedAverage(box), count: box.reduce((sum, entry) => sum + entry.count, 0) }))
    .sort((a, b) => b.count - a.count)
    .map((entry) => entry.color);
}

/** Dominant colours of a canvas, quantised to `count` entries. */
export function extractPalette(canvas: PixelCanvas, count: number, region?: Rect): RGBA[] {
  return quantizeColors(colorHistogram(canvas, region), count);
}

/** Nearest palette colour (RGB distance), used for palette locking. */
export function nearestColor(color: RGBA, palette: RGBA[]): RGBA {
  if (palette.length === 0) return color;
  let best = palette[0]!;
  let bestDistance = Infinity;
  for (const candidate of palette) {
    const distance = colorDistanceSq(color[0], color[1], color[2], candidate);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = candidate;
    }
  }
  return [...best] as RGBA;
}

export function canvasStats(canvas: PixelCanvas, paletteLimit = 64): CanvasStats {
  const histogram = colorHistogram(canvas);
  let opaque = 0;
  let partial = 0;
  for (let i = 3; i < canvas.data.length; i += 4) {
    const alpha = canvas.data[i]!;
    if (alpha === 255) opaque++;
    else if (alpha > 0) partial++;
  }
  return {
    width: canvas.width,
    height: canvas.height,
    bbox: opaqueBounds(canvas),
    opaquePixels: opaque,
    transparentPixels: canvas.width * canvas.height - opaque - partial,
    partialAlphaPixels: partial,
    distinctColors: histogram.length,
    palette: histogram.slice(0, Math.max(1, paletteLimit)),
  };
}

/** Connected components of pixels with alpha >= threshold (4-neighbour). */
export function connectedRegions(
  canvas: PixelCanvas,
  options: { minArea?: number; threshold?: number } = {},
): RegionInfo[] {
  const minArea = Math.max(1, options.minArea ?? 1);
  const threshold = Math.max(1, options.threshold ?? 1);
  const { width, height, data } = canvas;
  const visited = new Uint8Array(width * height);
  const regions: RegionInfo[] = [];

  for (let sy = 0; sy < height; sy++) {
    for (let sx = 0; sx < width; sx++) {
      const start = sy * width + sx;
      if (visited[start] || data[start * 4 + 3]! < threshold) continue;

      const stack: number[] = [start];
      visited[start] = 1;
      let area = 0;
      let minX = sx;
      let maxX = sx;
      let minY = sy;
      let maxY = sy;
      const counts = new Map<number, number>();

      while (stack.length > 0) {
        const index = stack.pop()!;
        const x = index % width;
        const y = Math.floor(index / width);
        area++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;

        const byte = index * 4;
        const key = (data[byte]! << 16) | (data[byte + 1]! << 8) | data[byte + 2]!;
        counts.set(key, (counts.get(key) ?? 0) + 1);

        const neighbours = [x > 0 ? index - 1 : -1, x < width - 1 ? index + 1 : -1, index - width, index + width];
        for (const neighbour of neighbours) {
          if (neighbour < 0 || neighbour >= width * height || visited[neighbour]) continue;
          if (data[neighbour * 4 + 3]! < threshold) continue;
          visited[neighbour] = 1;
          stack.push(neighbour);
        }
      }

      if (area < minArea) continue;
      let dominant = 0;
      let dominantCount = -1;
      for (const [key, count] of counts) {
        if (count > dominantCount) {
          dominant = key;
          dominantCount = count;
        }
      }
      regions.push({
        x: minX,
        y: minY,
        width: maxX - minX + 1,
        height: maxY - minY + 1,
        area,
        colors: counts.size,
        dominantColor: `#${dominant.toString(16).padStart(6, "0").toUpperCase()}`,
      });
    }
  }

  return regions.sort((a, b) => b.area - a.area);
}

/** Pixel-wise difference between two equally sized canvases. */
export function diffCanvases(a: PixelCanvas, b: PixelCanvas): DiffResult {
  if (a.width !== b.width || a.height !== b.height) {
    throw new Error(`Cannot diff ${a.width}x${a.height} against ${b.width}x${b.height}; sizes must match.`);
  }
  const diff = new PixelCanvas(a.width, a.height);
  let changed = 0;
  let minX = a.width;
  let minY = a.height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < a.height; y++) {
    for (let x = 0; x < a.width; x++) {
      const i = (y * a.width + x) * 4;
      const different =
        a.data[i] !== b.data[i] ||
        a.data[i + 1] !== b.data[i + 1] ||
        a.data[i + 2] !== b.data[i + 2] ||
        a.data[i + 3] !== b.data[i + 3];
      if (!different) continue;
      changed++;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      diff.setPixel(x, y, [255, 64, 96, 255]);
    }
  }

  return {
    changed,
    bbox: maxX < 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
    canvas: diff,
  };
}

function alphaMask(canvas: PixelCanvas, threshold = 1): Uint8Array {
  const mask = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < mask.length; i++) mask[i] = canvas.data[i * 4 + 3]! >= threshold ? 1 : 0;
  return mask;
}

function maskBounds(mask: Uint8Array, width: number, height: number): Bounds | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  return maxX < 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

/** Common pixel-art mistakes: palette overflow, isolated pixels, drift, edge clipping. */
export function lintCanvas(canvas: PixelCanvas, options: LintOptions = {}): LintIssue[] {
  const issues: LintIssue[] = [];
  const stats = canvasStats(canvas, 1);
  const mask = alphaMask(canvas);
  const bbox = maskBounds(mask, canvas.width, canvas.height);

  if (options.maxColors !== undefined && stats.distinctColors > options.maxColors) {
    issues.push({
      type: "palette_overflow",
      message: `${stats.distinctColors} distinct colours; limit is ${options.maxColors}.`,
      count: stats.distinctColors - options.maxColors,
    });
  }

  if (options.palette && options.palette.length > 0) {
    const allowed = new Set(options.palette.map((color) => packColor(color)));
    let offPalette = 0;
    for (let i = 0; i < canvas.data.length; i += 4) {
      if (canvas.data[i + 3] === 0) continue;
      const key = packColor([canvas.data[i]!, canvas.data[i + 1]!, canvas.data[i + 2]!, canvas.data[i + 3]!]);
      if (!allowed.has(key)) offPalette++;
    }
    if (offPalette > 0) {
      issues.push({
        type: "off_palette",
        message: `${offPalette} pixels are outside the supplied palette.`,
        count: offPalette,
      });
    }
  }

  if (options.partialAlpha ?? true) {
    let partial = 0;
    for (let i = 3; i < canvas.data.length; i += 4) {
      if (canvas.data[i]! > 0 && canvas.data[i]! < 255) partial++;
    }
    if (partial > 0) {
      issues.push({
        type: "partial_alpha",
        message: `${partial} pixels have partial alpha; pixel art usually keeps alpha at 0 or 255.`,
        count: partial,
      });
    }
  }

  if (options.isolated ?? true) {
    let isolated = 0;
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        if (!mask[y * canvas.width + x]) continue;
        let neighbours = 0;
        if (x > 0 && mask[y * canvas.width + x - 1]) neighbours++;
        if (x < canvas.width - 1 && mask[y * canvas.width + x + 1]) neighbours++;
        if (y > 0 && mask[(y - 1) * canvas.width + x]) neighbours++;
        if (y < canvas.height - 1 && mask[(y + 1) * canvas.width + x]) neighbours++;
        if (neighbours === 0) isolated++;
      }
    }
    if (isolated > 0) {
      issues.push({ type: "isolated_pixels", message: `${isolated} opaque pixels have no 4-neighbour.`, count: isolated });
    }
  }

  if ((options.edge ?? true) && bbox) {
    const touches =
      bbox.x === 0 || bbox.y === 0 || bbox.x + bbox.width === canvas.width || bbox.y + bbox.height === canvas.height;
    if (touches) {
      issues.push({
        type: "touches_edge",
        message: "Artwork touches the canvas edge; it may be clipped when used as a sprite.",
        count: 1,
        bbox,
      });
    }
  }

  if (options.symmetry && options.symmetry !== undefined) {
    let mismatches = 0;
    const horizontal = options.symmetry === "h" || options.symmetry === "both";
    const vertical = options.symmetry === "v" || options.symmetry === "both";
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        if (!mask[y * canvas.width + x]) continue;
        if (horizontal && !mask[y * canvas.width + (canvas.width - 1 - x)]) mismatches++;
        if (vertical && !mask[(canvas.height - 1 - y) * canvas.width + x]) mismatches++;
      }
    }
    if (mismatches > 0) {
      issues.push({
        type: "asymmetry",
        message: `${mismatches} pixels have no mirror partner (${options.symmetry}).`,
        count: mismatches,
      });
    }
  }

  return issues;
}

/**
 * Character-matrix rendering of a region. If the region is wider than
 * `maxWidth`, it is downsampled with nearest-neighbour sampling. More than
 * 62 colours are quantised down so the legend stays readable.
 */
export function renderAscii(
  canvas: PixelCanvas,
  options: { region?: Rect; maxWidth?: number; maxColors?: number } = {},
): AsciiResult {
  const rect = clampRegion(canvas, options.region);
  if (rect.width === 0 || rect.height === 0) {
    return { legend: {}, rows: [], width: 0, height: 0, truncated: false };
  }

  const maxWidth = Math.max(1, options.maxWidth ?? rect.width);
  const step = Math.max(1, Math.ceil(rect.width / maxWidth));
  const width = Math.ceil(rect.width / step);
  const height = Math.ceil(rect.height / step);

  const sampled = new PixelCanvas(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      sampled.setPixel(x, y, canvas.getPixel(rect.x + x * step, rect.y + y * step)!);
    }
  }

  const maxColors = Math.max(2, options.maxColors ?? 62);
  const histogram = colorHistogram(sampled);
  const palette = quantizeColors(histogram, maxColors);
  const legend: Record<string, string> = {};
  const charByColor = new Map<number, string>();
  let next = 0;
  let truncated = false;
  const rows: string[] = [];

  for (let y = 0; y < height; y++) {
    let row = "";
    for (let x = 0; x < width; x++) {
      const color = sampled.getPixel(x, y)!;
      if (color[3] === 0) {
        row += ".";
        continue;
      }
      const snapped = nearestColor(color, palette);
      const key = packColor(snapped);
      let char = charByColor.get(key);
      if (!char) {
        if (next >= ASCII_CHARS.length) {
          truncated = true;
          row += "?";
          continue;
        }
        char = ASCII_CHARS[next++]!;
        charByColor.set(key, char);
        legend[char] = rgbaToHex(snapped);
      }
      row += char;
    }
    rows.push(row);
  }

  return { legend, rows, width, height, truncated };
}
