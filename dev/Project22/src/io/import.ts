import { readFile } from "node:fs/promises";
import { PNG } from "pngjs";
import { RGBA, colorsEqual } from "../core/color.js";
import { extractPalette, opaqueBounds } from "../core/analysis.js";
import { PixelCanvas } from "../core/pixelCanvas.js";
import { applyPalette } from "../core/transforms.js";

export interface DecodedImage {
  canvas: PixelCanvas;
  sourceWidth: number;
  sourceHeight: number;
}

/** Read a PNG file into a fresh RGBA canvas. */
export async function readPNG(path: string): Promise<DecodedImage> {
  const buffer = await readFile(path);
  const png = PNG.sync.read(buffer);
  const canvas = new PixelCanvas(png.width, png.height);
  canvas.data.set(png.data);
  return { canvas, sourceWidth: png.width, sourceHeight: png.height };
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/**
 * Area-average downscale (good for turning a reference image into a pixel
 * draft). Upscaling is refused: the source is returned unchanged.
 */
export function resizeBox(source: PixelCanvas, maxWidth: number, maxHeight: number): PixelCanvas {
  if (maxWidth < 1 || maxHeight < 1) throw new Error("Target size must be positive.");
  if (source.width <= maxWidth && source.height <= maxHeight) {
    const copy = new PixelCanvas(source.width, source.height);
    copy.data.set(source.data);
    return copy;
  }

  const scale = Math.min(maxWidth / source.width, maxHeight / source.height);
  const targetWidth = Math.max(1, Math.round(source.width * scale));
  const targetHeight = Math.max(1, Math.round(source.height * scale));
  const target = new PixelCanvas(targetWidth, targetHeight);

  const scaleX = source.width / targetWidth;
  const scaleY = source.height / targetHeight;

  for (let ty = 0; ty < targetHeight; ty++) {
    const sy0 = Math.floor(ty * scaleY);
    const sy1 = Math.max(sy0 + 1, Math.min(source.height, Math.ceil((ty + 1) * scaleY)));
    for (let tx = 0; tx < targetWidth; tx++) {
      const sx0 = Math.floor(tx * scaleX);
      const sx1 = Math.max(sx0 + 1, Math.min(source.width, Math.ceil((tx + 1) * scaleX)));

      let r = 0;
      let g = 0;
      let b = 0;
      let alphaSum = 0;
      let samples = 0;
      for (let sy = sy0; sy < sy1; sy++) {
        for (let sx = sx0; sx < sx1; sx++) {
          const i = (sy * source.width + sx) * 4;
          const alpha = source.data[i + 3]!;
          r += source.data[i]! * alpha;
          g += source.data[i + 1]! * alpha;
          b += source.data[i + 2]! * alpha;
          alphaSum += alpha;
          samples++;
        }
      }

      if (alphaSum === 0 || samples === 0) {
        target.setPixel(tx, ty, [0, 0, 0, 0]);
      } else {
        target.setPixel(tx, ty, [
          clampByte(r / alphaSum),
          clampByte(g / alphaSum),
          clampByte(b / alphaSum),
          clampByte(alphaSum / samples),
        ]);
      }
    }
  }
  return target;
}

/** Most common colour among the four corners (used for "remove_bg":"auto"). */
export function autoBackgroundColor(canvas: PixelCanvas): RGBA {
  const corners: RGBA[] = [
    canvas.getPixel(0, 0)!,
    canvas.getPixel(canvas.width - 1, 0)!,
    canvas.getPixel(0, canvas.height - 1)!,
    canvas.getPixel(canvas.width - 1, canvas.height - 1)!,
  ];
  let best = corners[0]!;
  let bestCount = 0;
  for (const corner of corners) {
    const count = corners.filter((other) => colorsEqual(other, corner, 8)).length;
    if (count > bestCount) {
      bestCount = count;
      best = corner;
    }
  }
  return [...best] as RGBA;
}

/**
 * Remove a background colour. With `edgesOnly`, only pixels connected to the
 * border through matching colours are cleared (keeps interior same-colour art).
 */
export function removeBackground(
  canvas: PixelCanvas,
  color: RGBA,
  tolerance = 0,
  edgesOnly = true,
): number {
  let removed = 0;
  if (!edgesOnly) {
    for (let i = 0; i < canvas.data.length; i += 4) {
      const pixel: RGBA = [canvas.data[i]!, canvas.data[i + 1]!, canvas.data[i + 2]!, canvas.data[i + 3]!];
      if (!colorsEqual(pixel, color, tolerance)) continue;
      canvas.data[i] = 0;
      canvas.data[i + 1] = 0;
      canvas.data[i + 2] = 0;
      canvas.data[i + 3] = 0;
      removed++;
    }
    return removed;
  }

  const { width, height, data } = canvas;
  const visited = new Uint8Array(width * height);
  const stack: number[] = [];
  const matches = (index: number): boolean => {
    const i = index * 4;
    return colorsEqual([data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!], color, tolerance);
  };
  for (let x = 0; x < width; x++) {
    if (matches(x)) stack.push(x);
    if (matches((height - 1) * width + x)) stack.push((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    if (matches(y * width)) stack.push(y * width);
    if (matches(y * width + width - 1)) stack.push(y * width + width - 1);
  }

  while (stack.length > 0) {
    const index = stack.pop()!;
    if (visited[index] || !matches(index)) continue;
    visited[index] = 1;
    const byte = index * 4;
    data[byte] = 0;
    data[byte + 1] = 0;
    data[byte + 2] = 0;
    data[byte + 3] = 0;
    removed++;

    const x = index % width;
    if (x > 0) stack.push(index - 1);
    if (x < width - 1) stack.push(index + 1);
    if (index >= width) stack.push(index - width);
    if (index < width * (height - 1)) stack.push(index + width);
  }
  return removed;
}

export interface QuantizeResult {
  canvas: PixelCanvas;
  palette: RGBA[];
  changed: number;
}

/** Quantise a canvas to at most `count` colours (alpha is preserved). */
export function quantizeCanvas(canvas: PixelCanvas, count: number): QuantizeResult {
  const palette = extractPalette(canvas, count);
  const copy = new PixelCanvas(canvas.width, canvas.height);
  copy.data.set(canvas.data);
  const changed = applyPalette(copy, palette);
  return { canvas: copy, palette, changed };
}

/** Crop to the artwork bounds, optionally keeping padding. */
export function trimCanvas(canvas: PixelCanvas, padding = 0): PixelCanvas {
  const bounds = opaqueBounds(canvas);
  if (!bounds) {
    const copy = new PixelCanvas(canvas.width, canvas.height);
    copy.data.set(canvas.data);
    return copy;
  }
  const pad = Math.max(0, Math.floor(padding));
  const x0 = Math.max(0, bounds.x - pad);
  const y0 = Math.max(0, bounds.y - pad);
  const x1 = Math.min(canvas.width, bounds.x + bounds.width + pad);
  const y1 = Math.min(canvas.height, bounds.y + bounds.height + pad);
  const target = new PixelCanvas(x1 - x0, y1 - y0);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      target.setPixel(x - x0, y - y0, canvas.getPixel(x, y)!);
    }
  }
  return target;
}

export function padCanvas(
  canvas: PixelCanvas,
  width: number,
  height: number,
  offsetX = 0,
  offsetY = 0,
  background: RGBA = [0, 0, 0, 0],
): PixelCanvas {
  if (width < canvas.width || height < canvas.height) {
    throw new Error(`Padding target ${width}x${height} is smaller than the ${canvas.width}x${canvas.height} image.`);
  }
  const target = new PixelCanvas(width, height, background);
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      target.setPixel(offsetX + x, offsetY + y, canvas.getPixel(x, y)!);
    }
  }
  return target;
}

export interface SheetSplitOptions {
  frameWidth: number;
  frameHeight: number;
  columns?: number;
  rows?: number;
  count?: number;
  offsetX?: number;
  offsetY?: number;
  gap?: number;
}

/** Slice an existing sprite sheet into individual frame canvases. */
export function splitSpriteSheet(canvas: PixelCanvas, options: SheetSplitOptions): PixelCanvas[] {
  const { frameWidth, frameHeight } = options;
  if (frameWidth < 1 || frameHeight < 1) throw new Error("frame_width and frame_height must be positive.");
  const offsetX = options.offsetX ?? 0;
  const offsetY = options.offsetY ?? 0;
  const gap = Math.max(0, options.gap ?? 0);
  const columns = Math.max(1, options.columns ?? Math.floor((canvas.width - offsetX + gap) / (frameWidth + gap)));
  const rows = Math.max(1, options.rows ?? Math.floor((canvas.height - offsetY + gap) / (frameHeight + gap)));
  const count = Math.max(1, Math.min(options.count ?? columns * rows, columns * rows));

  const frames: PixelCanvas[] = [];
  for (let index = 0; index < count; index++) {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const x = offsetX + column * (frameWidth + gap);
    const y = offsetY + row * (frameHeight + gap);
    if (x + frameWidth > canvas.width || y + frameHeight > canvas.height) {
      throw new Error(
        `Frame ${index} at (${x},${y}) ${frameWidth}x${frameHeight} is outside the ${canvas.width}x${canvas.height} sheet.`,
      );
    }
    const frame = new PixelCanvas(frameWidth, frameHeight);
    for (let fy = 0; fy < frameHeight; fy++) {
      for (let fx = 0; fx < frameWidth; fx++) {
        frame.setPixel(fx, fy, canvas.getPixel(x + fx, y + fy)!);
      }
    }
    frames.push(frame);
  }
  return frames;
}
