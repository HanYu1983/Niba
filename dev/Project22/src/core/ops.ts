import { RGBA } from "./color.js";
import { PixelCanvas } from "./pixelCanvas.js";
import { Rect, crop, flipHorizontal, flipVertical, resizeNearest, rotate, shiftRect } from "./transforms.js";

export type SymmetryMode = "h" | "v" | "both";

export interface Point {
  x: number;
  y: number;
}

export interface StampResult {
  drawn: number;
  skipped: number;
}

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const BAYER8 = [
  [0, 32, 8, 40, 2, 34, 10, 42],
  [48, 16, 56, 24, 50, 18, 58, 26],
  [12, 44, 4, 36, 14, 46, 6, 38],
  [60, 28, 52, 20, 62, 30, 54, 22],
  [3, 35, 11, 43, 1, 33, 9, 41],
  [51, 19, 59, 27, 49, 17, 57, 25],
  [15, 47, 7, 39, 13, 45, 5, 37],
  [63, 31, 55, 23, 61, 29, 53, 21],
];

function mirrorValue(value: number, size: number, axis?: number): number {
  const centre = axis ?? (size - 1) / 2;
  return Math.round(2 * centre - value);
}

export function mirrorX(x: number, width: number, axis?: number): number {
  return mirrorValue(x, width, axis);
}

export function mirrorY(y: number, height: number, axis?: number): number {
  return mirrorValue(y, height, axis);
}

export function mirrorPoint(point: Point, width: number, height: number, mode: SymmetryMode): Point[] {
  const points: Point[] = [point];
  if (mode === "h" || mode === "both") points.push({ x: mirrorX(point.x, width), y: point.y });
  if (mode === "v" || mode === "both") points.push({ x: point.x, y: mirrorY(point.y, height) });
  if (mode === "both") points.push({ x: mirrorX(point.x, width), y: mirrorY(point.y, height) });
  return points;
}

export function mirrorRect(rect: Rect, width: number, height: number, mode: SymmetryMode): Rect[] {
  const rects: Rect[] = [rect];
  const mirroredX = width - rect.x - rect.width;
  const mirroredY = height - rect.y - rect.height;
  if (mode === "h" || mode === "both") rects.push({ ...rect, x: mirroredX });
  if (mode === "v" || mode === "both") rects.push({ ...rect, y: mirroredY });
  if (mode === "both") rects.push({ ...rect, x: mirroredX, y: mirroredY });
  return rects;
}

/** Copy `src` onto `dst` at (x, y). Transparent source pixels can be skipped. */
export function stampCanvas(
  dst: PixelCanvas,
  src: PixelCanvas,
  x: number,
  y: number,
  skipTransparent = true,
): StampResult {
  let drawn = 0;
  let skipped = 0;
  const offsetX = Math.round(x);
  const offsetY = Math.round(y);
  for (let sy = 0; sy < src.height; sy++) {
    for (let sx = 0; sx < src.width; sx++) {
      const si = (sy * src.width + sx) * 4;
      if (skipTransparent && src.data[si + 3] === 0) continue;
      const color: RGBA = [src.data[si]!, src.data[si + 1]!, src.data[si + 2]!, src.data[si + 3]!];
      if (dst.setPixel(offsetX + sx, offsetY + sy, color)) drawn++;
      else skipped++;
    }
  }
  return { drawn, skipped };
}

/** Return a new canvas with the artwork translated by (dx, dy). */
export function translateCanvas(source: PixelCanvas, dx: number, dy: number): PixelCanvas {
  const target = new PixelCanvas(source.width, source.height);
  stampCanvas(target, source, dx, dy, false);
  return target;
}

export function drawEllipse(
  canvas: PixelCanvas,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: RGBA,
  fill = false,
): { drawn: number; skipped: number } {
  const radiusX = Math.abs(Math.round(rx));
  const radiusY = Math.abs(Math.round(ry));
  if (radiusX === 0 && radiusY === 0) {
    return canvas.setPixel(cx, cy, color) ? { drawn: 1, skipped: 0 } : { drawn: 0, skipped: 1 };
  }
  if (radiusX === 0 || radiusY === 0) {
    return canvas.drawLine(cx - radiusX, cy - radiusY, cx + radiusX, cy + radiusY, color);
  }

  const inside = (x: number, y: number): boolean => {
    const dx = (x - cx) / radiusX;
    const dy = (y - cy) / radiusY;
    return dx * dx + dy * dy <= 1;
  };

  let drawn = 0;
  let skipped = 0;
  const paint = (x: number, y: number) => {
    if (canvas.setPixel(x, y, color)) drawn++;
    else skipped++;
  };

  for (let y = cy - radiusY; y <= cy + radiusY; y++) {
    for (let x = cx - radiusX; x <= cx + radiusX; x++) {
      if (!inside(x, y)) continue;
      if (!fill) {
        const edge = !inside(x + 1, y) || !inside(x - 1, y) || !inside(x, y + 1) || !inside(x, y - 1);
        if (!edge) continue;
      }
      paint(x, y);
    }
  }
  return { drawn, skipped };
}

export function drawPolygon(
  canvas: PixelCanvas,
  points: Point[],
  color: RGBA,
  fill = false,
): { drawn: number; skipped: number } {
  if (points.length < 2) throw new Error("A polygon needs at least 2 points.");
  let drawn = 0;
  let skipped = 0;

  if (fill && points.length >= 3) {
    let minY = Infinity;
    let maxY = -Infinity;
    for (const point of points) {
      if (point.y < minY) minY = point.y;
      if (point.y > maxY) maxY = point.y;
    }
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      const scan = y + 0.5;
      const crossings: number[] = [];
      for (let i = 0; i < points.length; i++) {
        const a = points[i]!;
        const b = points[(i + 1) % points.length]!;
        if ((a.y <= scan && b.y > scan) || (b.y <= scan && a.y > scan)) {
          crossings.push(a.x + ((scan - a.y) / (b.y - a.y)) * (b.x - a.x));
        }
      }
      crossings.sort((left, right) => left - right);
      for (let i = 0; i + 1 < crossings.length; i += 2) {
        const start = Math.round(crossings[i]!);
        const end = Math.round(crossings[i + 1]!);
        for (let x = start; x <= end; x++) {
          if (canvas.setPixel(x, y, color)) drawn++;
          else skipped++;
        }
      }
    }
  }

  for (let i = 0; i < points.length; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    const line = canvas.drawLine(a.x, a.y, b.x, b.y, color);
    drawn += line.drawn;
    skipped += line.skipped;
  }
  return { drawn, skipped };
}

export type GradientDirection = "horizontal" | "vertical" | "diagonal" | "radial";

function lerpColor(from: RGBA, to: RGBA, t: number): RGBA {
  return [
    Math.round(from[0] + (to[0] - from[0]) * t),
    Math.round(from[1] + (to[1] - from[1]) * t),
    Math.round(from[2] + (to[2] - from[2]) * t),
    Math.round(from[3] + (to[3] - from[3]) * t),
  ];
}

function bayerThreshold(x: number, y: number, size: 4 | 8): number {
  const matrix = size === 4 ? BAYER4 : BAYER8;
  return (matrix[y % size]![x % size]! + 0.5) / (size * size);
}

export function drawGradient(
  canvas: PixelCanvas,
  rect: Rect,
  from: RGBA,
  to: RGBA,
  direction: GradientDirection,
  dither = false,
): { drawn: number; skipped: number } {
  const x0 = Math.max(0, Math.floor(rect.x));
  const y0 = Math.max(0, Math.floor(rect.y));
  const x1 = Math.min(canvas.width, Math.ceil(rect.x + rect.width));
  const y1 = Math.min(canvas.height, Math.ceil(rect.y + rect.height));
  if (x1 <= x0 || y1 <= y0) return { drawn: 0, skipped: 0 };

  const width = Math.max(1, x1 - x0 - 1);
  const height = Math.max(1, y1 - y0 - 1);
  const cx = (x0 + x1 - 1) / 2;
  const cy = (y0 + y1 - 1) / 2;
  const maxRadius = Math.max(1, Math.hypot(width / 2, height / 2));

  let drawn = 0;
  let skipped = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      let t: number;
      if (direction === "horizontal") t = (x - x0) / width;
      else if (direction === "vertical") t = (y - y0) / height;
      else if (direction === "diagonal") t = (x - x0 + (y - y0)) / (width + height);
      else t = Math.min(1, Math.hypot(x - cx, y - cy) / maxRadius);

      const color = dither ? (t > bayerThreshold(x, y, 4) ? to : from) : lerpColor(from, to, t);
      if (canvas.setPixel(x, y, color)) drawn++;
      else skipped++;
    }
  }
  return { drawn, skipped };
}

export type DitherPattern = "checker" | "bayer4" | "bayer8" | "noise";

function noiseValue(x: number, y: number): number {
  const value = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

export function ditherRegion(
  canvas: PixelCanvas,
  rect: Rect,
  colorA: RGBA,
  colorB: RGBA,
  pattern: DitherPattern,
  density = 0.5,
): { drawn: number; skipped: number } {
  const x0 = Math.max(0, Math.floor(rect.x));
  const y0 = Math.max(0, Math.floor(rect.y));
  const x1 = Math.min(canvas.width, Math.ceil(rect.x + rect.width));
  const y1 = Math.min(canvas.height, Math.ceil(rect.y + rect.height));
  const amount = Math.max(0, Math.min(1, density));
  let drawn = 0;
  let skipped = 0;

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      let threshold: number;
      if (pattern === "checker") threshold = (x + y) % 2 === 0 ? 0.25 : 0.75;
      else if (pattern === "bayer4") threshold = bayerThreshold(x, y, 4);
      else if (pattern === "bayer8") threshold = bayerThreshold(x, y, 8);
      else threshold = noiseValue(x, y);
      const color = threshold < amount ? colorB : colorA;
      if (canvas.setPixel(x, y, color)) drawn++;
      else skipped++;
    }
  }
  return { drawn, skipped };
}

/** Brighten (amount > 0) or darken (amount < 0) the opaque pixels of a region. */
export function shadeRegion(canvas: PixelCanvas, rect: Rect, amount: number): number {
  const x0 = Math.max(0, Math.floor(rect.x));
  const y0 = Math.max(0, Math.floor(rect.y));
  const x1 = Math.min(canvas.width, Math.ceil(rect.x + rect.width));
  const y1 = Math.min(canvas.height, Math.ceil(rect.y + rect.height));
  const value = Math.max(-1, Math.min(1, amount));
  let changed = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * canvas.width + x) * 4;
      if (canvas.data[i + 3] === 0) continue;
      for (let c = 0; c < 3; c++) {
        const current = canvas.data[i + c]!;
        const next =
          value < 0 ? Math.round(current * (1 + value)) : Math.round(current + (255 - current) * value);
        if (next !== current) {
          canvas.data[i + c] = next;
          if (c === 2) changed++;
        }
      }
    }
  }
  return changed;
}

/** Blend the opaque pixels of a region toward `color` by `strength` (0..1). */
export function tintRegion(canvas: PixelCanvas, rect: Rect, color: RGBA, strength: number): number {
  const x0 = Math.max(0, Math.floor(rect.x));
  const y0 = Math.max(0, Math.floor(rect.y));
  const x1 = Math.min(canvas.width, Math.ceil(rect.x + rect.width));
  const y1 = Math.min(canvas.height, Math.ceil(rect.y + rect.height));
  const amount = Math.max(0, Math.min(1, strength));
  let changed = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * canvas.width + x) * 4;
      if (canvas.data[i + 3] === 0) continue;
      let touched = false;
      for (let c = 0; c < 3; c++) {
        const next = Math.round(canvas.data[i + c]! + (color[c]! - canvas.data[i + c]!) * amount);
        if (next !== canvas.data[i + c]) {
          canvas.data[i + c] = next;
          touched = true;
        }
      }
      if (touched) changed++;
    }
  }
  return changed;
}

/** Dark-to-light ramp around a base colour (useful for shading a limited palette). */
export function paletteRamp(base: RGBA, steps: number, darkness = 0.35, lightness = 0.55): RGBA[] {
  const count = Math.max(2, Math.floor(steps));
  const dark: RGBA = [
    Math.round(base[0] * (1 - darkness)),
    Math.round(base[1] * (1 - darkness)),
    Math.round(base[2] * (1 - darkness)),
    base[3],
  ];
  const light: RGBA = [
    Math.round(base[0] + (255 - base[0]) * lightness),
    Math.round(base[1] + (255 - base[1]) * lightness),
    Math.round(base[2] + (255 - base[2]) * lightness),
    base[3],
  ];
  return Array.from({ length: count }, (_, index) => lerpColor(dark, light, index / (count - 1)));
}

export type RegionOp =
  | { op: "fill"; color: RGBA }
  | { op: "clear" }
  | { op: "flip_h" }
  | { op: "flip_v" }
  | { op: "rotate"; degrees: 90 | 180 | 270 }
  | { op: "outline"; color: RGBA; diagonal?: boolean }
  | { op: "replace_color"; from: RGBA; to: RGBA; tolerance?: number }
  | { op: "shift"; dx: number; dy: number; clear?: RGBA | null }
  | { op: "scale"; width: number; height: number; dstX?: number; dstY?: number; clear?: boolean };

export interface RegionResult {
  op: string;
  drawn: number;
  skipped: number;
  cleared?: number;
  moved?: number;
}

/** Apply one selection-style edit to a rectangle of the active frame. */
export function editRegion(canvas: PixelCanvas, rect: Rect, op: RegionOp): RegionResult {
  switch (op.op) {
    case "fill": {
      const result = canvas.fillRect(rect.x, rect.y, rect.width, rect.height, op.color);
      return { op: op.op, drawn: result.drawn, skipped: result.skipped };
    }
    case "clear": {
      const result = canvas.fillRect(rect.x, rect.y, rect.width, rect.height, [0, 0, 0, 0]);
      return { op: op.op, drawn: 0, skipped: 0, cleared: result.drawn };
    }
    case "flip_h":
    case "flip_v": {
      const cropped = crop(canvas, rect);
      const piece = new PixelCanvas(cropped.canvas.width, cropped.canvas.height);
      piece.data.set(cropped.canvas.data);
      if (op.op === "flip_h") flipHorizontal(piece);
      else flipVertical(piece);
      const result = stampCanvas(canvas, piece, cropped.x, cropped.y, false);
      return { op: op.op, drawn: result.drawn, skipped: result.skipped };
    }
    case "rotate": {
      const cropped = crop(canvas, rect);
      const piece = new PixelCanvas(cropped.canvas.width, cropped.canvas.height);
      piece.data.set(cropped.canvas.data);
      rotate(piece, op.degrees);
      const result = stampCanvas(canvas, piece, cropped.x, cropped.y, false);
      return { op: op.op, drawn: result.drawn, skipped: result.skipped };
    }
    case "outline": {
      const cropped = crop(canvas, rect);
      const piece = new PixelCanvas(cropped.canvas.width, cropped.canvas.height);
      piece.data.set(cropped.canvas.data);
      const drawn = outlineLocal(piece, op.color, op.diagonal ?? true);
      const result = stampCanvas(canvas, piece, cropped.x, cropped.y, false);
      return { op: op.op, drawn, skipped: result.skipped };
    }
    case "replace_color": {
      const cropped = crop(canvas, rect);
      const piece = new PixelCanvas(cropped.canvas.width, cropped.canvas.height);
      piece.data.set(cropped.canvas.data);
      const replaced = replaceLocal(piece, op.from, op.to, op.tolerance ?? 0);
      stampCanvas(canvas, piece, cropped.x, cropped.y, false);
      return { op: op.op, drawn: replaced, skipped: 0 };
    }
    case "shift": {
      const result = shiftRect(canvas, rect, op.dx, op.dy, op.clear ?? null);
      return { op: op.op, drawn: 0, skipped: result.skipped, cleared: result.cleared, moved: result.moved };
    }
    case "scale": {
      if (op.width < 1 || op.height < 1) throw new Error("scale needs positive width and height.");
      const cropped = crop(canvas, rect);
      if (op.clear) canvas.fillRect(rect.x, rect.y, rect.width, rect.height, [0, 0, 0, 0]);
      const scaled = resizeNearest(cropped.canvas, op.width, op.height);
      const result = stampCanvas(canvas, scaled, op.dstX ?? cropped.x, op.dstY ?? cropped.y, true);
      return { op: op.op, drawn: result.drawn, skipped: result.skipped };
    }
  }
}

function outlineLocal(canvas: PixelCanvas, color: RGBA, diagonal: boolean): number {
  const alpha = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < alpha.length; i++) alpha[i] = canvas.data[i * 4 + 3]!;
  const offsets = diagonal
    ? [
        [-1, -1],
        [0, -1],
        [1, -1],
        [-1, 0],
        [1, 0],
        [-1, 1],
        [0, 1],
        [1, 1],
      ]
    : [
        [0, -1],
        [-1, 0],
        [1, 0],
        [0, 1],
      ];
  let drawn = 0;
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      if (alpha[y * canvas.width + x]) continue;
      let touches = false;
      for (const [dx, dy] of offsets) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= canvas.width || ny >= canvas.height) continue;
        if (alpha[ny * canvas.width + nx]) {
          touches = true;
          break;
        }
      }
      if (touches) {
        canvas.setPixel(x, y, color);
        drawn++;
      }
    }
  }
  return drawn;
}

function replaceLocal(canvas: PixelCanvas, from: RGBA, to: RGBA, tolerance: number): number {
  let replaced = 0;
  for (let i = 0; i < canvas.data.length; i += 4) {
    if (
      Math.abs(canvas.data[i]! - from[0]) <= tolerance &&
      Math.abs(canvas.data[i + 1]! - from[1]) <= tolerance &&
      Math.abs(canvas.data[i + 2]! - from[2]) <= tolerance &&
      Math.abs(canvas.data[i + 3]! - from[3]) <= tolerance
    ) {
      canvas.data[i] = to[0];
      canvas.data[i + 1] = to[1];
      canvas.data[i + 2] = to[2];
      canvas.data[i + 3] = to[3];
      replaced++;
    }
  }
  return replaced;
}

export type AlignMode = "bottom" | "top" | "left" | "right" | "center";

export interface AlignOffset {
  frame: number;
  dx: number;
  dy: number;
}

/**
 * Translate each frame so the artwork lines up. "bottom" aligns feet and
 * horizontal centres (the usual case for a walk cycle).
 */
export function alignFrames(
  frames: PixelCanvas[],
  mode: AlignMode,
  reference?: number,
): { offsets: AlignOffset[]; frames: PixelCanvas[] } {
  if (frames.length === 0) return { offsets: [], frames: [] };
  const width = frames[0]!.width;
  const height = frames[0]!.height;
  for (let i = 1; i < frames.length; i++) {
    if (frames[i]!.width !== width || frames[i]!.height !== height) {
      throw new Error(`Frame ${i} is a different size; all frames must match.`);
    }
  }

  const bounds = frames.map((frame) => {
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (frame.data[(y * width + x) * 4 + 3] === 0) continue;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
    return maxX < 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
  });

  const valid = bounds.filter((box): box is NonNullable<typeof box> => box !== null);
  if (valid.length === 0) return { offsets: frames.map((_, frame) => ({ frame, dx: 0, dy: 0 })), frames };

  const refBox = reference !== undefined && bounds[reference] ? bounds[reference]! : null;
  const anchorX = refBox ? refBox.x + refBox.width / 2 : width / 2;
  const anchorY = refBox ? refBox.y + refBox.height / 2 : height / 2;
  const unionLeft = Math.min(...valid.map((box) => box.x));
  const unionTop = Math.min(...valid.map((box) => box.y));
  const unionRight = Math.max(...valid.map((box) => box.x + box.width));
  const unionBottom = Math.max(...valid.map((box) => box.y + box.height));

  const offsets: AlignOffset[] = [];
  const moved: PixelCanvas[] = [];
  for (let i = 0; i < frames.length; i++) {
    const box = bounds[i];
    if (!box) {
      offsets.push({ frame: i, dx: 0, dy: 0 });
      moved.push(frames[i]!);
      continue;
    }
    let dx = 0;
    let dy = 0;
    switch (mode) {
      case "bottom":
        dx = Math.round(anchorX - (box.x + box.width / 2));
        dy = unionBottom - (box.y + box.height);
        break;
      case "top":
        dx = Math.round(anchorX - (box.x + box.width / 2));
        dy = unionTop - box.y;
        break;
      case "left":
        dx = unionLeft - box.x;
        dy = Math.round(anchorY - (box.y + box.height / 2));
        break;
      case "right":
        dx = unionRight - (box.x + box.width);
        dy = Math.round(anchorY - (box.y + box.height / 2));
        break;
      case "center":
        dx = Math.round(width / 2 - (box.x + box.width / 2));
        dy = Math.round(height / 2 - (box.y + box.height / 2));
        break;
    }
    offsets.push({ frame: i, dx, dy });
    moved.push(dx === 0 && dy === 0 ? frames[i]! : translateCanvas(frames[i]!, dx, dy));
  }

  return { offsets, frames: moved };
}
