import { extname, isAbsolute, join, resolve } from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult, ImageContent, TextContent } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { autoColumns, autoScale, buildSheet } from "./animation/sheet.js";
import {
  canvasStats,
  colorHistogram,
  connectedRegions,
  diffCanvases,
  extractPalette,
  lintCanvas,
  nearestColor,
  quantizeColors,
  renderAscii,
} from "./core/analysis.js";
import { RGBA, isTransparentInput, parseColor, rgbaToHex } from "./core/color.js";
import {
  alignFrames,
  ditherRegion,
  drawEllipse,
  drawGradient,
  drawPolygon,
  editRegion,
  mirrorPoint,
  mirrorRect,
  paletteRamp,
  type GradientDirection,
  type RegionOp,
  type SymmetryMode,
} from "./core/ops.js";
import { PixelCanvas } from "./core/pixelCanvas.js";
import {
  applyPalette,
  blendCanvas,
  copyPaste,
  crop,
  flipHorizontal,
  flipVertical,
  outline,
  replaceColor,
  resizeNearest,
  rotate,
  shiftRect,
  type Rect,
} from "./core/transforms.js";
import { encodeAPNG } from "./io/apng.js";
import { encodePNG, writeFileBuffer, writePNGFile } from "./io/codec.js";
import { encodeGIF } from "./io/gif.js";
import {
  autoBackgroundColor,
  quantizeCanvas,
  readPNG,
  removeBackground,
  resizeBox,
  splitSpriteSheet,
  trimCanvas,
} from "./io/import.js";
import {
  CanvasRecord,
  CanvasStore,
  MAX_CANVASES,
  MAX_DIMENSION,
  MAX_FRAME_MS,
  MAX_FRAMES,
  PREVIEW_DIR,
} from "./store/canvasStore.js";

const COORD_MIN = -4096;
const COORD_MAX = 4096;
const MAX_PIXEL_READ_AREA = 16384;
const MAX_EXPORT_SIDE = 4096;
const ASCII_LEGEND_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

const coordSchema = z.number().int().min(COORD_MIN).max(COORD_MAX);
const positiveSizeSchema = z.number().int().min(1).max(MAX_DIMENSION * 4);

const colorSchema = z
  .union([
    z.string(),
    z.array(z.number().int().min(0).max(255)).min(3).max(4),
    z.object({
      r: z.number().int().min(0).max(255),
      g: z.number().int().min(0).max(255),
      b: z.number().int().min(0).max(255),
      a: z.number().int().min(0).max(255).optional(),
    }),
  ])
  .describe(
    'Color as "#RGB"/"#RRGGBB"/"#RRGGBBAA" (or without "#"), "rgb(255,0,0)"/"rgba(255,0,0,0.5)", ' +
      'a named color (e.g. "red", "transparent"), a canvas palette key, an [r,g,b] / [r,g,b,a] array, ' +
      'or an {"r":255,"g":0,"b":0,"a":255} object.',
  );

const paletteSchema = z
  .record(z.string(), colorSchema)
  .describe('Named palette, e.g. {"skin":"#ffcd75","outline":"#1a1c2c"}. Entries may reference earlier keys.');

const imageIdSchema = z.string().describe("Canvas id returned by create_canvas (e.g. img_1a2b3c4d).");
const previewSchema = z
  .boolean()
  .optional()
  .describe("When true, also return a scaled PNG thumbnail so you can visually check the result. Costs tokens; use sparingly.");

interface Metadata {
  imageId: string;
  name: string | null;
  width: number;
  height: number;
  version: number;
  undoDepth: number;
  redoDepth: number;
  palette: string[];
  paletteLocked: boolean;
  pivot: { x: number; y: number } | null;
  frameCount: number;
  activeFrame: number;
  durationMs: number;
}

function canvasMeta(record: CanvasRecord): Metadata {
  return {
    imageId: record.id,
    name: record.name ?? null,
    width: record.canvas.width,
    height: record.canvas.height,
    version: record.version,
    undoDepth: record.history.length,
    redoDepth: record.redoStack.length,
    palette: Object.keys(record.paletteSource),
    paletteLocked: record.paletteLocked,
    pivot: record.pivot ? { ...record.pivot } : null,
    frameCount: record.frameCount,
    activeFrame: record.activeFrame,
    durationMs: record.durationMs,
  };
}

function frameList(record: CanvasRecord): Record<string, unknown> {
  return {
    totalDurationMs: record.totalDurationMs,
    frames: record.frames.map((frame, index) => ({
      index,
      durationMs: frame.durationMs,
      active: index === record.activeFrame,
    })),
  };
}

function requireFrame(record: CanvasRecord, index: number): void {
  if (!Number.isInteger(index) || index < 0 || index >= record.frameCount) {
    throw new Error(`Frame index ${index} is out of range; this canvas has frames 0..${record.frameCount - 1}.`);
  }
}

function resolveFileOutput(
  input: string | undefined,
  fallbackName: string,
  defaultExt: string,
  allowedExts: string[] = [defaultExt],
): string {
  if (!input) return join(PREVIEW_DIR, fallbackName);
  let candidate = input;
  if (!extname(candidate)) candidate += defaultExt;
  if (!allowedExts.includes(extname(candidate).toLowerCase())) {
    throw new Error(`Output path must end with ${allowedExts.join(" or ")}.`);
  }
  return isAbsolute(candidate) ? candidate : resolve(process.cwd(), candidate);
}

function resolveDirOutput(input: string | undefined, fallbackName: string): string {
  if (!input) return join(PREVIEW_DIR, fallbackName);
  return isAbsolute(input) ? input : resolve(process.cwd(), input);
}

function resolveJsonOutput(input: string | undefined, fallbackName: string): string {
  let candidate = input ?? join(PREVIEW_DIR, fallbackName);
  if (!isAbsolute(candidate)) candidate = resolve(process.cwd(), candidate);
  if (!extname(candidate)) candidate += ".json";
  if (extname(candidate).toLowerCase() !== ".json") throw new Error("Atlas output must end with .json.");
  return candidate;
}

async function respond(
  store: CanvasStore,
  record: CanvasRecord,
  payload: Record<string, unknown>,
  preview: boolean,
  previewMaxSize = 384,
  previewCanvas?: PixelCanvas,
  previewTag?: string,
): Promise<CallToolResult> {
  const meta: Record<string, unknown> = { ...canvasMeta(record), ...payload };
  let image: ImageContent | undefined;

  if (preview) {
    const file = previewCanvas
      ? await store.saveCanvasPreview(previewCanvas, previewMaxSize, previewTag ?? `${record.id}-v${record.version}`)
      : await store.savePreview(record, previewMaxSize);
    meta.previewPath = file.path;
    meta.previewSize = `${file.width}x${file.height}`;
    image = { type: "image", data: file.png.toString("base64"), mimeType: "image/png" };
  }

  const content: Array<TextContent | ImageContent> = [{ type: "text", text: JSON.stringify(meta) }];
  if (image) content.push(image);
  return { content };
}

function mergePalette(record: CanvasRecord, extra?: Record<string, unknown>): Map<string, RGBA> {
  const palette = new Map(record.palette);
  if (!extra) return palette;
  for (const [key, value] of Object.entries(extra)) {
    const name = key.trim();
    if (!name) throw new Error("Palette keys must be non-empty strings.");
    palette.set(name, parseColor(value, palette));
  }
  return palette;
}

const symmetrySchema = z
  .enum(["h", "v", "both"])
  .optional()
  .describe('Mirror every stroke: "h" left/right, "v" top/bottom, "both" four-way. Default: no mirroring.');

const rectSchema = {
  x: coordSchema,
  y: coordSchema,
  width: positiveSizeSchema,
  height: positiveSizeSchema,
};

function paletteValues(record: CanvasRecord): RGBA[] {
  return [...record.palette.values()];
}

function snapColor(record: CanvasRecord, color: RGBA): RGBA {
  if (!record.paletteLocked || record.palette.size === 0 || color[3] === 0) return color;
  return nearestColor(color, paletteValues(record));
}

function frameStats(record: CanvasRecord) {
  return record.frames.map((frame, index) => {
    const stats = canvasStats(frame.canvas, 32);
    return {
      index,
      durationMs: frame.durationMs,
      tag: record.frameTags[index] ?? null,
      bbox: stats.bbox,
      opaquePixels: stats.opaquePixels,
      transparentPixels: stats.transparentPixels,
      partialAlphaPixels: stats.partialAlphaPixels,
      distinctColors: stats.distinctColors,
    };
  });
}

function paletteHexList(colors: RGBA[]): string[] {
  return colors.map((color) => rgbaToHex(color));
}

function resolveInputPath(input: string | undefined, fallbackName: string): string {
  if (!input) return join(PREVIEW_DIR, fallbackName);
  return isAbsolute(input) ? input : resolve(process.cwd(), input);
}

function drawGridLines(canvas: PixelCanvas, cell: number, color: RGBA): void {
  const step = Math.max(1, Math.floor(cell));
  for (let x = 0; x < canvas.width; x += step) {
    for (let y = 0; y < canvas.height; y++) canvas.setPixel(x, y, color);
  }
  for (let y = 0; y < canvas.height; y += step) {
    for (let x = 0; x < canvas.width; x++) canvas.setPixel(x, y, color);
  }
}

const shapeInputSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("line"),
    x0: coordSchema,
    y0: coordSchema,
    x1: coordSchema,
    y1: coordSchema,
    color: colorSchema,
  }),
  z.object({
    kind: z.literal("rect"),
    x: coordSchema,
    y: coordSchema,
    width: positiveSizeSchema,
    height: positiveSizeSchema,
    color: colorSchema,
    fill: z.boolean().optional(),
    stroke_width: z.number().int().min(1).max(64).optional(),
  }),
  z.object({
    kind: z.literal("circle"),
    cx: coordSchema,
    cy: coordSchema,
    radius: z.number().int().min(0).max(4096),
    color: colorSchema,
    fill: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("ellipse"),
    cx: coordSchema,
    cy: coordSchema,
    rx: z.number().int().min(0).max(4096),
    ry: z.number().int().min(0).max(4096),
    color: colorSchema,
    fill: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("polygon"),
    points: z
      .array(z.object({ x: coordSchema, y: coordSchema }))
      .min(2)
      .max(256)
      .describe("Polygon vertices in order; the last point connects back to the first."),
    color: colorSchema,
    fill: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("gradient"),
    x: coordSchema,
    y: coordSchema,
    width: positiveSizeSchema,
    height: positiveSizeSchema,
    from: colorSchema,
    to: colorSchema,
    direction: z.enum(["horizontal", "vertical", "diagonal", "radial"]).optional(),
    dither: z.boolean().optional().describe("Use a 4x4 Bayer dither between the two colours instead of blending."),
  }),
  z.object({
    kind: z.literal("dither"),
    x: coordSchema,
    y: coordSchema,
    width: positiveSizeSchema,
    height: positiveSizeSchema,
    color_a: colorSchema,
    color_b: colorSchema,
    pattern: z.enum(["checker", "bayer4", "bayer8", "noise"]).optional(),
    density: z.number().min(0).max(1).optional().describe("Coverage of color_b (default 0.5)."),
  }),
  z.object({
    kind: z.literal("flood_fill"),
    x: coordSchema,
    y: coordSchema,
    color: colorSchema,
    tolerance: z.number().int().min(0).max(255).optional(),
  }),
]);

type ShapeInput = z.infer<typeof shapeInputSchema>;

function shapeMirrors(shape: ShapeInput, width: number, height: number, symmetry?: SymmetryMode): ShapeInput[] {
  if (!symmetry) return [shape];
  const out: ShapeInput[] = [shape];
  const push = (candidate: ShapeInput) => {
    if (!out.some((entry) => JSON.stringify(entry) === JSON.stringify(candidate))) out.push(candidate);
  };
  const horizontal = symmetry === "h" || symmetry === "both";
  const vertical = symmetry === "v" || symmetry === "both";

  switch (shape.kind) {
    case "line": {
      const x0 = horizontal ? width - 1 - shape.x0 : shape.x0;
      const x1 = horizontal ? width - 1 - shape.x1 : shape.x1;
      const y0 = vertical ? height - 1 - shape.y0 : shape.y0;
      const y1 = vertical ? height - 1 - shape.y1 : shape.y1;
      if (horizontal) push({ ...shape, x0, x1, y0: shape.y0, y1: shape.y1 });
      if (vertical) push({ ...shape, x0: shape.x0, x1: shape.x1, y0, y1 });
      if (horizontal && vertical) push({ ...shape, x0, x1, y0, y1 });
      break;
    }
    case "rect":
    case "gradient":
    case "dither": {
      for (const rect of mirrorRect(shape, width, height, symmetry)) {
        if (rect.x !== shape.x || rect.y !== shape.y) push({ ...shape, x: rect.x, y: rect.y });
      }
      break;
    }
    case "circle":
    case "ellipse": {
      const cx = horizontal ? width - 1 - shape.cx : shape.cx;
      const cy = vertical ? height - 1 - shape.cy : shape.cy;
      if (horizontal) push({ ...shape, cx, cy: shape.cy });
      if (vertical) push({ ...shape, cx: shape.cx, cy });
      if (horizontal && vertical) push({ ...shape, cx, cy });
      break;
    }
    case "polygon": {
      const mirrored = (flipX: boolean, flipY: boolean): ShapeInput => ({
        ...shape,
        points: shape.points.map((point) => ({
          x: flipX ? width - 1 - point.x : point.x,
          y: flipY ? height - 1 - point.y : point.y,
        })),
      });
      if (horizontal) push(mirrored(true, false));
      if (vertical) push(mirrored(false, true));
      if (horizontal && vertical) push(mirrored(true, true));
      break;
    }
    case "flood_fill": {
      const x = horizontal ? width - 1 - shape.x : shape.x;
      const y = vertical ? height - 1 - shape.y : shape.y;
      if (horizontal) push({ ...shape, x, y: shape.y });
      if (vertical) push({ ...shape, x: shape.x, y });
      if (horizontal && vertical) push({ ...shape, x, y });
      break;
    }
  }
  return out;
}

const transformOpSchema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("scale_nearest"),
    width: z.number().int().min(1).max(MAX_DIMENSION).optional(),
    height: z.number().int().min(1).max(MAX_DIMENSION).optional(),
    factor: z.number().min(0.05).max(16).optional(),
  }),
  z.object({ op: z.literal("flip_h") }),
  z.object({ op: z.literal("flip_v") }),
  z.object({
    op: z.literal("rotate"),
    degrees: z.union([z.literal(90), z.literal(180), z.literal(270)]),
  }),
  z.object({
    op: z.literal("outline"),
    color: colorSchema,
    diagonal: z.boolean().optional(),
  }),
  z.object({
    op: z.literal("replace_color"),
    from: colorSchema,
    to: colorSchema,
    tolerance: z.number().int().min(0).max(255).optional(),
  }),
  z.object({
    op: z.literal("apply_palette"),
    colors: z.array(colorSchema).min(1).max(256),
  }),
  z.object({
    op: z.literal("crop"),
    x: coordSchema,
    y: coordSchema,
    width: positiveSizeSchema,
    height: positiveSizeSchema,
  }),
  z.object({
    op: z.literal("copy_paste"),
    x: coordSchema,
    y: coordSchema,
    width: positiveSizeSchema,
    height: positiveSizeSchema,
    dst_x: coordSchema,
    dst_y: coordSchema,
    flip_h: z.boolean().optional(),
    flip_v: z.boolean().optional(),
  }),
]);

const regionOpSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("fill"), color: colorSchema }),
  z.object({ op: z.literal("clear") }),
  z.object({ op: z.literal("flip_h") }),
  z.object({ op: z.literal("flip_v") }),
  z.object({
    op: z.literal("rotate"),
    degrees: z.union([z.literal(90), z.literal(180), z.literal(270)]),
  }),
  z.object({
    op: z.literal("outline"),
    color: colorSchema,
    diagonal: z.boolean().optional(),
  }),
  z.object({
    op: z.literal("replace_color"),
    from: colorSchema,
    to: colorSchema,
    tolerance: z.number().int().min(0).max(255).optional(),
  }),
  z.object({
    op: z.literal("shift"),
    dx: z.number().int().min(COORD_MIN).max(COORD_MAX),
    dy: z.number().int().min(COORD_MIN).max(COORD_MAX),
    clear: z.union([z.literal("keep"), colorSchema]).optional(),
  }),
  z.object({
    op: z.literal("scale"),
    width: z.number().int().min(1).max(4096),
    height: z.number().int().min(1).max(4096),
    dst_x: coordSchema.optional(),
    dst_y: coordSchema.optional(),
    clear: z.boolean().optional().describe("Clear the source rectangle before stamping the scaled copy."),
  }),
]);

const INSTRUCTIONS = `Server-side pixel-art studio. Canvases live in server memory and are addressed by image_id; pixel data never travels over the wire unless you ask for it.

Workflow: create_canvas -> draw_pixels / draw_shape / transform_canvas -> view_image (visual check, optional) -> export_image.
- Coordinates are 0-based; (0,0) is the TOP-LEFT corner. x grows right, y grows down.
- Colors: #RGB, #RRGGBB, #RRGGBBAA, rgb()/rgba(), named colors, palette keys, or [r,g,b,a].
- Prefer ASCII matrices (draw_pixels.ascii) or batch pixel lists over one call per pixel.
- Out-of-bounds pixels are skipped and reported, never fatal.
- Each mutating call creates one undo checkpoint (version + 1); use undo / redo. list_history and undo_to jump back by label or version.
- preview:true attaches a downscaled PNG thumbnail; view_image does the same without mutating.
- draw_pixels/draw_shape accept symmetry ("h"/"v"/"both") to mirror strokes across the canvas centre.
- draw_shape also supports ellipse, polygon, gradient (linear/radial, optional dither) and dither fills.
- edit_region applies selection-style ops (fill, clear, flip, rotate, outline, replace_color, shift, scale) to one rectangle in one checkpoint.
- set_palette_lock snaps every later colour to the nearest canvas-palette entry.

Reference work: import_image loads a PNG (downscale, background removal, quantise, trim); analyze_image reports bbox, palette, regions and ASCII; extract_palette returns a limited palette; import_sprite_sheet slices an existing sheet into frames. view_image accepts region, grid, underlay_path and scale for tracing.

Animation: a canvas holds 1..${MAX_FRAMES} equally sized frames sharing one palette. Drawing tools always edit the ACTIVE frame.
- Build a cycle by drawing frame 0, then clone_frame, then edit only the parts that move (shift_rect for limbs).
- select_frame switches the editing cursor (no undo checkpoint unless you pass duration_ms).
- view_image with onion_skin:true ghosts the previous frame so you can check alignment.
- render_contact_sheet returns every frame on one image for a continuity check.
- diff_frames compares two frames; lint flags palette overflow, isolated pixels, edge contact and asymmetry; align_frames lines frames up.
- Tag frames with set_frame_tag and store a pivot with set_pivot for engine metadata.
- export_animation writes a sprite sheet, atlas (PNG + JSON), GIF, APNG or a PNG sequence; ping_pong builds a back-and-forth cycle.
- save_project/load_project persist frames, palettes, tags and pivots as JSON; duplicate_canvas/rename_canvas/delete_canvas manage slots.`;

export function createPixelStudioServer(store: CanvasStore = new CanvasStore()): McpServer {
  const server = new McpServer(
    { name: "mcp-pixel-studio", version: "0.1.0" },
    { instructions: INSTRUCTIONS },
  );

  server.registerTool(
    "create_canvas",
    {
      title: "Create canvas",
      description:
        "Create a new blank RGBA canvas and return its image_id. Dimensions are capped at " +
        `${MAX_DIMENSION}x${MAX_DIMENSION}; up to ${MAX_CANVASES} canvases may be open. ` +
        'bg_color defaults to transparent; pass e.g. "#1a1c2c" for a solid background. ' +
        "An optional named palette can be passed and referenced later by key. " +
        "palette_lock snaps every later drawing colour to the nearest palette entry.",
      inputSchema: {
        width: z.number().int().min(1).max(MAX_DIMENSION),
        height: z.number().int().min(1).max(MAX_DIMENSION),
        bg_color: colorSchema.optional(),
        palette: paletteSchema.optional(),
        palette_lock: z.boolean().optional().describe("Snap all later drawing colours to the nearest palette entry."),
        name: z.string().min(1).max(80).optional().describe("Human-readable label shown by list_canvases."),
        preview: previewSchema,
      },
    },
    async (args) => {
      const palette = new Map<string, RGBA>();
      const paletteSource = args.palette ?? {};
      for (const [key, value] of Object.entries(paletteSource)) {
        const name = key.trim();
        if (!name) throw new Error("Palette keys must be non-empty strings.");
        palette.set(name, parseColor(value, palette));
      }
      const bg = args.bg_color === undefined ? ([0, 0, 0, 0] as RGBA) : parseColor(args.bg_color, palette);
      const record = store.create(args.width, args.height, bg, palette, paletteSource, args.name);
      record.paletteLocked = args.palette_lock ?? false;

      const paletteHex = Object.fromEntries([...palette.entries()].map(([key, value]) => [key, rgbaToHex(value)]));
      return respond(store, record, { bgColor: rgbaToHex(bg), paletteHex }, args.preview ?? false);
    },
  );

  server.registerTool(
    "list_canvases",
    {
      title: "List canvases",
      description: "List all canvases currently held in server memory (image_id, size, version, undo depth).",
      inputSchema: {},
    },
    async () => {
      const canvases = store.list().map((record) => ({
        ...canvasMeta(record),
        createdAt: record.createdAt.toISOString(),
      }));
      const content: TextContent[] = [{ type: "text", text: JSON.stringify({ count: canvases.length, canvases }) }];
      return { content };
    },
  );

  server.registerTool(
    "get_info",
    {
      title: "Get canvas info",
      description:
        "Return metadata for one canvas: size, version, palette keys, undo/redo depth, frame count and per-frame durations, " +
        "plus per-frame stats (bounding box, opaque pixel count, distinct colours) and frame tags. Does not modify it.",
      inputSchema: {
        image_id: imageIdSchema,
        preview: previewSchema,
      },
    },
    async (args) => {
      const record = store.get(args.image_id);
      return respond(
        store,
        record,
        {
          createdAt: record.createdAt.toISOString(),
          ...frameList(record),
          frameStats: frameStats(record),
          tags: Object.fromEntries(Object.entries(record.frameTags)),
          totalDurationMs: record.totalDurationMs,
        },
        args.preview ?? false,
      );
    },
  );

  server.registerTool(
    "draw_pixels",
    {
      title: "Draw pixels (batch or ASCII)",
      description:
        "Paint pixels in ONE undo checkpoint. Two input modes can be combined:\n" +
        '- pixels: [{x,y,color}] batch list; out-of-bounds points are skipped and counted.\n' +
        '- ascii: {rows:["..XX..",".X..X.","XXXXXX"], legend:{".":"transparent","X":"#ff5500"}, x?, y?}. ' +
        "Rows may use any single characters; every character must appear in legend. Without legend, only " +
        '"." and " " are accepted (transparent). Legend values may be palette keys or "transparent". ' +
        "ASCII matrices are the most token-efficient way to draw sprites. " +
        "Pass symmetry to mirror every point across the canvas centre (great for faces and symmetrical props).",
      inputSchema: {
        image_id: imageIdSchema,
        pixels: z
          .array(z.object({ x: coordSchema, y: coordSchema, color: colorSchema }))
          .max(20000)
          .optional()
          .describe("Batch pixel list. Prefer runs/ASCII for large areas."),
        ascii: z
          .object({
            rows: z
              .array(z.string().max(4096))
              .min(1)
              .max(1024)
              .describe("Character rows, top to bottom. May be ragged."),
            legend: z
              .record(z.string(), colorSchema)
              .optional()
              .describe('Single-character keys mapped to colors, e.g. {".":"transparent","X":"#ff5500"}.'),
            x: coordSchema.optional(),
            y: coordSchema.optional(),
          })
          .optional()
          .describe("Character-matrix drawing with optional top-left origin (default 0,0)."),
        palette: paletteSchema.optional().describe("Additional named colors for this call only (merged with the canvas palette)."),
        symmetry: symmetrySchema,
        preview: previewSchema,
      },
    },
    async (args) => {
      if ((!args.pixels || args.pixels.length === 0) && !args.ascii) {
        throw new Error("Provide at least one of `pixels` or `ascii`.");
      }
      const record = store.get(args.image_id);
      const palette = mergePalette(record, args.palette);
      const basePixels: Array<{ x: number; y: number; color: RGBA; source: "pixels" | "ascii" }> = [];

      for (const pixel of args.pixels ?? []) {
        basePixels.push({
          x: pixel.x,
          y: pixel.y,
          color: snapColor(record, parseColor(pixel.color, palette)),
          source: "pixels",
        });
      }

      let asciiWidth = 0;
      let asciiHeight = 0;
      if (args.ascii) {
        const colors = new Map<string, RGBA | null>();
        if (args.ascii.legend) {
          for (const [char, value] of Object.entries(args.ascii.legend)) {
            if (Array.from(char).length !== 1) {
              throw new Error(`Legend key ${JSON.stringify(char)} must be a single character.`);
            }
            colors.set(char, isTransparentInput(value) ? null : snapColor(record, parseColor(value, palette)));
          }
        } else {
          colors.set(".", null);
          colors.set(" ", null);
        }

        const matrix = args.ascii.rows.map((row) => Array.from(row));
        const unknown = new Set<string>();
        for (const row of matrix) for (const char of row) if (!colors.has(char)) unknown.add(char);
        if (unknown.size > 0) {
          const list = [...unknown].map((char) => JSON.stringify(char)).join(", ");
          throw new Error(
            `Unknown ASCII character(s) ${list}. Every character in rows must be defined in legend (use "." for transparent when no legend is given).`,
          );
        }

        asciiWidth = Math.max(0, ...matrix.map((row) => row.length));
        asciiHeight = matrix.length;
        const originX = args.ascii.x ?? 0;
        const originY = args.ascii.y ?? 0;
        for (let row = 0; row < matrix.length; row++) {
          for (let col = 0; col < matrix[row]!.length; col++) {
            const color = colors.get(matrix[row]![col]!);
            if (!color) continue;
            basePixels.push({ x: originX + col, y: originY + row, color, source: "ascii" });
          }
        }
      }

      const symmetry = args.symmetry as SymmetryMode | undefined;
      const pixels = symmetry
        ? basePixels.flatMap((pixel) =>
            mirrorPoint(pixel, record.canvas.width, record.canvas.height, symmetry).map((point) => ({
              ...pixel,
              x: point.x,
              y: point.y,
            })),
          )
        : basePixels;

      const { result, record: updated } = store.mutate(record.id, "draw_pixels", (rec) => {
        let pixelsDrawn = 0;
        let asciiDrawn = 0;
        let skipped = 0;
        for (const pixel of pixels) {
          if (rec.canvas.setPixel(pixel.x, pixel.y, pixel.color)) {
            if (pixel.source === "ascii") asciiDrawn++;
            else pixelsDrawn++;
          } else {
            skipped++;
          }
        }
        return { pixelsDrawn, asciiDrawn, skipped, asciiWidth, asciiHeight };
      });

      return respond(
        store,
        updated,
        {
          drawn: result.pixelsDrawn + result.asciiDrawn,
          pixelsDrawn: result.pixelsDrawn,
          asciiDrawn: result.asciiDrawn,
          skippedOutOfBounds: result.skipped,
          asciiSize: result.asciiWidth ? { width: result.asciiWidth, height: result.asciiHeight } : null,
          symmetry: symmetry ?? null,
          mirroredPixels: pixels.length - basePixels.length,
        },
        args.preview ?? false,
      );
    },
  );

  server.registerTool(
    "draw_shape",
    {
      title: "Draw shape",
      description:
        "Draw one geometric shape in a single undo checkpoint. kind is one of:\n" +
        '- "line" {x0,y0,x1,y1,color}: Bresenham 1px line.\n' +
        '- "rect" {x,y,width,height,color,fill?,stroke_width?}: outline (stroke_width, default 1) or filled.\n' +
        '- "circle" {cx,cy,radius,color,fill?}: outline or filled circle.\n' +
        '- "ellipse" {cx,cy,rx,ry,color,fill?}: outline or filled ellipse.\n' +
        '- "polygon" {points:[{x,y}...],color,fill?}: outline or scanline-filled polygon.\n' +
        '- "gradient" {x,y,width,height,from,to,direction?,dither?}: linear/radial gradient.\n' +
        '- "dither" {x,y,width,height,color_a,color_b,pattern?,density?}: patterned two-colour fill.\n' +
        '- "flood_fill" {x,y,color,tolerance?}: iterative paint bucket (tolerance 0-255 per channel).\n' +
        "Parts outside the canvas are clipped/skipped and reported. symmetry mirrors the shape.",
      inputSchema: {
        image_id: imageIdSchema,
        shape: shapeInputSchema,
        symmetry: symmetrySchema,
        preview: previewSchema,
      },
    },
    async (args) => {
      const record = store.get(args.image_id);
      const symmetry = args.symmetry as SymmetryMode | undefined;
      const shapes = shapeMirrors(args.shape, record.canvas.width, record.canvas.height, symmetry);

      const { result, record: updated } = store.mutate(record.id, `draw_${args.shape.kind}`, (rec) => {
        const results: unknown[] = [];
        for (const shape of shapes) {
          const color = "color" in shape ? snapColor(rec, parseColor(shape.color, rec.palette)) : undefined;
          switch (shape.kind) {
            case "line":
              results.push(rec.canvas.drawLine(shape.x0, shape.y0, shape.x1, shape.y1, color!));
              break;
            case "rect":
              results.push(
                rec.canvas.drawRect(
                  shape.x,
                  shape.y,
                  shape.width,
                  shape.height,
                  color!,
                  shape.fill ?? false,
                  shape.stroke_width ?? 1,
                ),
              );
              break;
            case "circle":
              results.push(rec.canvas.drawCircle(shape.cx, shape.cy, shape.radius, color!, { fill: shape.fill ?? false }));
              break;
            case "ellipse":
              results.push(drawEllipse(rec.canvas, shape.cx, shape.cy, shape.rx, shape.ry, color!, shape.fill ?? false));
              break;
            case "polygon":
              results.push(drawPolygon(rec.canvas, shape.points, color!, shape.fill ?? false));
              break;
            case "gradient":
              results.push(
                drawGradient(
                  rec.canvas,
                  { x: shape.x, y: shape.y, width: shape.width, height: shape.height },
                  snapColor(rec, parseColor(shape.from, rec.palette)),
                  snapColor(rec, parseColor(shape.to, rec.palette)),
                  (shape.direction ?? "horizontal") as GradientDirection,
                  shape.dither ?? false,
                ),
              );
              break;
            case "dither":
              results.push(
                ditherRegion(
                  rec.canvas,
                  { x: shape.x, y: shape.y, width: shape.width, height: shape.height },
                  snapColor(rec, parseColor(shape.color_a, rec.palette)),
                  snapColor(rec, parseColor(shape.color_b, rec.palette)),
                  shape.pattern ?? "checker",
                  shape.density ?? 0.5,
                ),
              );
              break;
            case "flood_fill":
              results.push({ filled: rec.canvas.floodFill(shape.x, shape.y, color!, shape.tolerance ?? 0) });
              break;
          }
        }
        return results;
      });

      return respond(
        store,
        updated,
        {
          kind: args.shape.kind,
          symmetry: symmetry ?? null,
          shapes: shapes.length,
          result: result[0] ?? null,
          results: result,
        },
        args.preview ?? false,
      );
    },
  );

  server.registerTool(
    "transform_canvas",
    {
      title: "Transform canvas",
      description:
        "Apply one or more whole-canvas operations in order, as a single undo checkpoint. Supported ops:\n" +
        '- {"op":"scale_nearest","width"|"height"|"factor"} nearest-neighbour resize (no blur).\n' +
        '- {"op":"flip_h"} / {"op":"flip_v"}\n' +
        '- {"op":"rotate","degrees":90|180|270} clockwise.\n' +
        '- {"op":"outline","color","diagonal"?} add a 1px outline around opaque pixels (repeat for thicker).\n' +
        '- {"op":"replace_color","from","to","tolerance"?}\n' +
        '- {"op":"apply_palette","colors":[...]} quantize RGB to the nearest palette color, keeping alpha.\n' +
        '- {"op":"crop","x","y","width","height"} replaces the canvas with the cropped region.\n' +
        '- {"op":"copy_paste","x","y","width","height","dst_x","dst_y","flip_h"?,"flip_v"?}.',
      inputSchema: {
        image_id: imageIdSchema,
        ops: z.array(transformOpSchema).min(1).max(32),
        preview: previewSchema,
      },
    },
    async (args) => {
      const record = store.get(args.image_id);

      const { result, record: updated } = store.mutate(record.id, "transform_canvas", (rec) => {
        const results: Array<Record<string, unknown>> = [];

        for (const op of args.ops) {
          switch (op.op) {
            case "scale_nearest": {
              let targetWidth: number;
              let targetHeight: number;
              if (op.factor !== undefined) {
                if (op.width !== undefined || op.height !== undefined) {
                  throw new Error("scale_nearest accepts either factor or width/height, not both.");
                }
                targetWidth = Math.round(rec.canvas.width * op.factor);
                targetHeight = Math.round(rec.canvas.height * op.factor);
              } else {
                if (op.width === undefined && op.height === undefined) {
                  throw new Error("scale_nearest needs factor or at least one of width/height.");
                }
                targetWidth = op.width ?? rec.canvas.width;
                targetHeight = op.height ?? rec.canvas.height;
              }
              if (
                targetWidth < 1 ||
                targetHeight < 1 ||
                targetWidth > MAX_DIMENSION ||
                targetHeight > MAX_DIMENSION
              ) {
                throw new Error(
                  `scale_nearest target ${targetWidth}x${targetHeight} is outside 1x1..${MAX_DIMENSION}x${MAX_DIMENSION}.`,
                );
              }
              rec.frames.forEach((frame) => {
                frame.canvas = resizeNearest(frame.canvas, targetWidth, targetHeight);
              });
              results.push({ op: op.op, width: targetWidth, height: targetHeight, frames: rec.frameCount });
              break;
            }
            case "flip_h":
              flipHorizontal(rec.canvas);
              results.push({ op: op.op });
              break;
            case "flip_v":
              flipVertical(rec.canvas);
              results.push({ op: op.op });
              break;
            case "rotate":
              rec.frames.forEach((frame) => rotate(frame.canvas, op.degrees));
              results.push({
                op: op.op,
                degrees: op.degrees,
                width: rec.canvas.width,
                height: rec.canvas.height,
                frames: rec.frameCount,
              });
              break;
            case "outline": {
              const drawn = outline(rec.canvas, parseColor(op.color, rec.palette), op.diagonal ?? true);
              results.push({ op: op.op, drawn });
              break;
            }
            case "replace_color": {
              const replaced = replaceColor(
                rec.canvas,
                parseColor(op.from, rec.palette),
                parseColor(op.to, rec.palette),
                op.tolerance ?? 0,
              );
              results.push({ op: op.op, replaced });
              break;
            }
            case "apply_palette": {
              const colors = op.colors.map((entry) => parseColor(entry, rec.palette));
              const changed = applyPalette(rec.canvas, colors);
              results.push({ op: op.op, changed, paletteSize: colors.length });
              break;
            }
            case "crop": {
              let croppedWidth = 0;
              let croppedHeight = 0;
              for (const frame of rec.frames) {
                const cropped = crop(frame.canvas, {
                  x: op.x,
                  y: op.y,
                  width: op.width,
                  height: op.height,
                });
                frame.canvas = cropped.canvas;
                croppedWidth = cropped.width;
                croppedHeight = cropped.height;
              }
              results.push({
                op: op.op,
                width: croppedWidth,
                height: croppedHeight,
                frames: rec.frameCount,
              });
              break;
            }
            case "copy_paste": {
              const copied = copyPaste(
                rec.canvas,
                { x: op.x, y: op.y, width: op.width, height: op.height },
                op.dst_x,
                op.dst_y,
                op.flip_h ?? false,
                op.flip_v ?? false,
              );
              results.push({ op: op.op, ...copied });
              break;
            }
          }
        }
        return results;
      });

      return respond(store, updated, { ops: result }, args.preview ?? false);
    },
  );

  server.registerTool(
    "import_image",
    {
      title: "Import reference image",
      description:
        "Load a PNG from disk as a new editable canvas. Useful for tracing a reference or turning an existing " +
        "illustration into a pixel-art draft. Options: max_size (area-average downscale), resample, remove_bg " +
        '("auto" samples a corner; or a colour), palette_size (median-cut quantisation), trim and padding.',
      inputSchema: {
        path: z.string().min(1).describe("PNG path (absolute, or relative to the server working directory)."),
        name: z.string().min(1).max(80).optional(),
        max_size: z.number().int().min(1).max(MAX_DIMENSION).optional().describe("Longest side after import."),
        resample: z.enum(["area", "nearest"]).optional().describe("Downscale filter (default area-average)."),
        remove_bg: z
          .union([z.literal("auto"), colorSchema])
          .optional()
          .describe('Make a background colour transparent. "auto" picks the most common corner colour.'),
        bg_tolerance: z.number().int().min(0).max(255).optional().describe("Per-channel background tolerance (default 0)."),
        edges_only: z.boolean().optional().describe("Only clear background connected to the border (default true)."),
        palette_size: z.number().int().min(2).max(256).optional().describe("Quantise to this many colours."),
        trim: z.boolean().optional().describe("Crop transparent margins after import."),
        padding: z.number().int().min(0).max(64).optional().describe("Padding kept around the trimmed artwork."),
        preview: previewSchema,
      },
    },
    async (args) => {
      const sourcePath = resolveInputPath(args.path, "import.png");
      const decoded = await readPNG(sourcePath);
      let canvas = decoded.canvas;

      if (args.max_size !== undefined) {
        const longest = Math.max(canvas.width, canvas.height);
        if (longest > args.max_size) {
          if ((args.resample ?? "area") === "nearest") {
            const scale = args.max_size / longest;
            canvas = resizeNearest(
              canvas,
              Math.max(1, Math.round(canvas.width * scale)),
              Math.max(1, Math.round(canvas.height * scale)),
            );
          } else {
            canvas = resizeBox(canvas, args.max_size, args.max_size);
          }
        }
      }

      let removedBackground: string | null = null;
      if (args.remove_bg !== undefined) {
        const bg = args.remove_bg === "auto" ? autoBackgroundColor(canvas) : parseColor(args.remove_bg);
        removeBackground(canvas, bg, args.bg_tolerance ?? 0, args.edges_only ?? true);
        removedBackground = rgbaToHex(bg);
      }

      let palette: RGBA[] = [];
      if (args.palette_size !== undefined) {
        const quantized = quantizeCanvas(canvas, args.palette_size);
        canvas = quantized.canvas;
        palette = quantized.palette;
      }

      if (args.trim) canvas = trimCanvas(canvas, args.padding ?? 0);

      const paletteMap = new Map<string, RGBA>();
      const paletteSource: Record<string, string> = {};
      palette.forEach((color, index) => {
        const key = `c${index}`;
        paletteMap.set(key, color);
        paletteSource[key] = rgbaToHex(color);
      });

      const record = store.createFromCanvas(canvas, [0, 0, 0, 0], paletteMap, paletteSource, args.name);
      return respond(
        store,
        record,
        {
          sourcePath,
          sourceSize: `${decoded.sourceWidth}x${decoded.sourceHeight}`,
          importedSize: `${canvas.width}x${canvas.height}`,
          removedBackground,
          palette: paletteHexList(palette),
        },
        args.preview ?? false,
      );
    },
  );

  server.registerTool(
    "analyze_image",
    {
      title: "Analyze image",
      description:
        "Inspect a PNG on disk or an existing canvas: size, artwork bounding box, opaque/transparent pixel counts, " +
        "dominant palette with counts, connected regions, and an optional character-matrix preview. Does not mutate anything.",
      inputSchema: {
        path: z.string().min(1).optional().describe("PNG path to inspect."),
        image_id: imageIdSchema.optional(),
        frame: z.number().int().min(0).max(MAX_FRAMES - 1).optional(),
        palette_size: z.number().int().min(1).max(256).optional().describe("Number of dominant colours (default 12)."),
        regions: z.boolean().optional().describe("Include connected-component bounding boxes."),
        min_region_area: z.number().int().min(1).max(1000000).optional(),
        ascii: z.boolean().optional().describe("Include a character-matrix rendering."),
        ascii_max_width: z.number().int().min(4).max(256).optional(),
        preview: previewSchema,
      },
    },
    async (args) => {
      if (!args.path && !args.image_id) throw new Error("Provide either `path` or `image_id`.");
      let canvas: PixelCanvas;
      let record: CanvasRecord | undefined;
      let source: string;
      if (args.image_id) {
        record = store.get(args.image_id);
        const frameIndex = args.frame ?? record.activeFrame;
        requireFrame(record, frameIndex);
        canvas = record.frames[frameIndex]!.canvas;
        source = `${record.id} frame ${frameIndex}`;
      } else {
        canvas = (await readPNG(resolveInputPath(args.path, "analyze.png"))).canvas;
        source = resolveInputPath(args.path, "analyze.png");
      }

      const stats = canvasStats(canvas, args.palette_size ?? 12);
      const meta: Record<string, unknown> = {
        source,
        width: canvas.width,
        height: canvas.height,
        bbox: stats.bbox,
        opaquePixels: stats.opaquePixels,
        transparentPixels: stats.transparentPixels,
        partialAlphaPixels: stats.partialAlphaPixels,
        distinctColors: stats.distinctColors,
        palette: stats.palette.map((entry) => ({ hex: entry.hex, count: entry.count })),
        paletteHex: stats.palette.map((entry) => entry.hex),
      };
      if (args.regions) {
        meta.regions = connectedRegions(canvas, { minArea: args.min_region_area ?? 4 });
      }
      if (args.ascii) {
        meta.ascii = renderAscii(canvas, { maxWidth: args.ascii_max_width ?? 48, maxColors: 48 });
      }

      if (record) {
        return respond(store, record, meta, args.preview ?? false);
      }
      const content: Array<TextContent | ImageContent> = [{ type: "text", text: JSON.stringify(meta) }];
      if (args.preview) {
        const file = await store.saveCanvasPreview(canvas, 384, `analyze-${Date.now()}`);
        meta.previewPath = file.path;
        meta.previewSize = `${file.width}x${file.height}`;
        content[0] = { type: "text", text: JSON.stringify(meta) };
        content.push({ type: "image", data: file.png.toString("base64"), mimeType: "image/png" });
      }
      return { content };
    },
  );

  server.registerTool(
    "extract_palette",
    {
      title: "Extract palette",
      description:
        "Return the dominant colours of a PNG or canvas as hex values (median-cut). Handy for feeding a limited " +
        "palette into create_canvas or transform_canvas.apply_palette.",
      inputSchema: {
        path: z.string().min(1).optional(),
        image_id: imageIdSchema.optional(),
        frame: z.number().int().min(0).max(MAX_FRAMES - 1).optional(),
        count: z.number().int().min(1).max(256).optional().describe("Palette size (default 8)."),
      },
    },
    async (args) => {
      if (!args.path && !args.image_id) throw new Error("Provide either `path` or `image_id`.");
      let canvas: PixelCanvas;
      if (args.image_id) {
        const record = store.get(args.image_id);
        const frameIndex = args.frame ?? record.activeFrame;
        requireFrame(record, frameIndex);
        canvas = record.frames[frameIndex]!.canvas;
      } else {
        canvas = (await readPNG(resolveInputPath(args.path, "palette.png"))).canvas;
      }
      const colors = extractPalette(canvas, args.count ?? 8);
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({ count: colors.length, palette: paletteHexList(colors) }),
          },
        ],
      };
    },
  );

  server.registerTool(
    "import_sprite_sheet",
    {
      title: "Import sprite sheet",
      description:
        "Slice an existing PNG sprite sheet into frames on a new canvas. frame_width/frame_height define one cell; " +
        "columns/rows/count/offset/gap control the grid. Optional background removal and palette quantisation apply to the whole sheet.",
      inputSchema: {
        path: z.string().min(1),
        frame_width: z.number().int().min(1).max(MAX_DIMENSION),
        frame_height: z.number().int().min(1).max(MAX_DIMENSION),
        columns: z.number().int().min(1).max(MAX_FRAMES).optional(),
        rows: z.number().int().min(1).max(MAX_FRAMES).optional(),
        count: z.number().int().min(1).max(MAX_FRAMES).optional(),
        offset_x: z.number().int().min(0).max(MAX_DIMENSION).optional(),
        offset_y: z.number().int().min(0).max(MAX_DIMENSION).optional(),
        gap: z.number().int().min(0).max(64).optional(),
        remove_bg: z.union([z.literal("auto"), colorSchema]).optional(),
        bg_tolerance: z.number().int().min(0).max(255).optional(),
        edges_only: z.boolean().optional(),
        palette_size: z.number().int().min(2).max(256).optional(),
        name: z.string().min(1).max(80).optional(),
        preview: previewSchema,
      },
    },
    async (args) => {
      const sourcePath = resolveInputPath(args.path, "sheet.png");
      const sheet = (await readPNG(sourcePath)).canvas;

      if (args.remove_bg !== undefined) {
        const bg = args.remove_bg === "auto" ? autoBackgroundColor(sheet) : parseColor(args.remove_bg);
        removeBackground(sheet, bg, args.bg_tolerance ?? 0, args.edges_only ?? true);
      }

      let frames = splitSpriteSheet(sheet, {
        frameWidth: args.frame_width,
        frameHeight: args.frame_height,
        columns: args.columns,
        rows: args.rows,
        count: args.count,
        offsetX: args.offset_x,
        offsetY: args.offset_y,
        gap: args.gap,
      });

      let palette: RGBA[] = [];
      if (args.palette_size !== undefined) {
        const merged = new Map<string, { color: RGBA; hex: string; count: number }>();
        for (const frame of frames) {
          for (const entry of colorHistogram(frame)) {
            const existing = merged.get(entry.hex);
            if (existing) existing.count += entry.count;
            else merged.set(entry.hex, { color: entry.color, hex: entry.hex, count: entry.count });
          }
        }
        palette = quantizeColors([...merged.values()], args.palette_size);
        for (const frame of frames) applyPalette(frame, palette);
      }

      const paletteMap = new Map<string, RGBA>();
      const paletteSource: Record<string, string> = {};
      palette.forEach((color, index) => {
        const key = `c${index}`;
        paletteMap.set(key, color);
        paletteSource[key] = rgbaToHex(color);
      });

      const record = store.createFromFrames(frames, [0, 0, 0, 0], paletteMap, paletteSource, args.name);
      return respond(
        store,
        record,
        {
          sourcePath,
          sheetSize: `${sheet.width}x${sheet.height}`,
          frameSize: `${args.frame_width}x${args.frame_height}`,
          frameCount: frames.length,
          palette: paletteHexList(palette),
          ...frameList(record),
        },
        args.preview ?? false,
      );
    },
  );

  server.registerTool(
    "edit_region",
    {
      title: "Edit region (selection)",
      description:
        "Apply selection-style edits to one rectangle of the active frame (or every frame): fill, clear, flip_h, flip_v, " +
        "rotate 90/180/270, outline, replace_color, shift, or scale. All ops in one call share a single undo checkpoint.",
      inputSchema: {
        image_id: imageIdSchema,
        ...rectSchema,
        ops: z.array(regionOpSchema).min(1).max(32),
        all_frames: z.boolean().optional().describe("Apply to every frame instead of only the active one."),
        preview: previewSchema,
      },
    },
    async (args) => {
      const record = store.get(args.image_id);
      const region: Rect = { x: args.x, y: args.y, width: args.width, height: args.height };
      const ops: RegionOp[] = args.ops.map((op): RegionOp => {
        switch (op.op) {
          case "fill":
            return { op: "fill", color: snapColor(record, parseColor(op.color, record.palette)) };
          case "clear":
            return { op: "clear" };
          case "flip_h":
            return { op: "flip_h" };
          case "flip_v":
            return { op: "flip_v" };
          case "rotate":
            return { op: "rotate", degrees: op.degrees };
          case "outline":
            return {
              op: "outline",
              color: snapColor(record, parseColor(op.color, record.palette)),
              diagonal: op.diagonal,
            };
          case "replace_color":
            return {
              op: "replace_color",
              from: parseColor(op.from, record.palette),
              to: snapColor(record, parseColor(op.to, record.palette)),
              tolerance: op.tolerance,
            };
          case "shift":
            return {
              op: "shift",
              dx: op.dx,
              dy: op.dy,
              clear: op.clear === "keep" ? null : parseColor(op.clear ?? "transparent", record.palette),
            };
          case "scale":
            return {
              op: "scale",
              width: op.width,
              height: op.height,
              dstX: op.dst_x,
              dstY: op.dst_y,
              clear: op.clear,
            };
        }
      });

      const { result, record: updated } = store.mutate(record.id, "edit_region", (rec) => {
        const targets = args.all_frames ? rec.frames : [rec.frames[rec.activeFrame]!];
        return targets.map((frame) => ops.map((op) => editRegion(frame.canvas, region, op)));
      });
      return respond(store, updated, { region, allFrames: args.all_frames ?? false, results: result }, args.preview ?? false);
    },
  );

  server.registerTool(
    "recolor",
    {
      title: "Recolor",
      description:
        "Replace colours across a canvas (all frames by default). Keys may be palette keys or hex values; values may be " +
        "any colour. Example: {\"robe\":\"#2b4a8a\",\"#B83A3A\":\"#1a1a1f\"}. Great for palette swaps and day/night variants.",
      inputSchema: {
        image_id: imageIdSchema,
        mapping: z.record(z.string(), colorSchema).describe("old colour (palette key or hex) -> new colour."),
        tolerance: z.number().int().min(0).max(255).optional(),
        all_frames: z.boolean().optional().describe("Apply to every frame (default true)."),
        preview: previewSchema,
      },
    },
    async (args) => {
      const record = store.get(args.image_id);
      const pairs = Object.entries(args.mapping).map(([from, to]) => ({
        from: parseColor(from, record.palette),
        to: snapColor(record, parseColor(to, record.palette)),
      }));
      if (pairs.length === 0) throw new Error("mapping must contain at least one entry.");

      const { result, record: updated } = store.mutate(record.id, "recolor", (rec) => {
        const targets = args.all_frames === false ? [rec.canvas] : rec.frames.map((frame) => frame.canvas);
        return targets.map((canvas) => {
          let replaced = 0;
          for (const pair of pairs) replaced += replaceColor(canvas, pair.from, pair.to, args.tolerance ?? 0);
          return replaced;
        });
      });
      return respond(
        store,
        updated,
        { replaced: result.reduce((sum, value) => sum + value, 0), perFrame: result },
        args.preview ?? false,
      );
    },
  );

  server.registerTool(
    "palette_ramp",
    {
      title: "Generate palette ramp",
      description:
        "Build a dark-to-light ramp around a base colour. With image_id + register, the ramp is added to that canvas " +
        "palette as <prefix>0..n-1 so later draw calls can reference it by key.",
      inputSchema: {
        base: colorSchema,
        steps: z.number().int().min(2).max(32).optional().describe("Number of ramp entries (default 5)."),
        darkness: z.number().min(0).max(1).optional().describe("How dark the low end is (default 0.35)."),
        lightness: z.number().min(0).max(1).optional().describe("How light the high end is (default 0.55)."),
        image_id: imageIdSchema.optional(),
        prefix: z.string().min(1).max(24).optional(),
        register: z.boolean().optional().describe("Add the ramp to the canvas palette (needs image_id)."),
        preview: previewSchema,
      },
    },
    async (args) => {
      const base = parseColor(args.base);
      const colors = paletteRamp(base, args.steps ?? 5, args.darkness ?? 0.35, args.lightness ?? 0.55);
      const hex = paletteHexList(colors);

      if (args.register && args.image_id) {
        const record = store.get(args.image_id);
        const prefix = args.prefix ?? "ramp";
        const { record: updated } = store.mutate(record.id, "palette_ramp", (rec) => {
          colors.forEach((color, index) => {
            const key = `${prefix}${index}`;
            rec.palette.set(key, color);
            rec.paletteSource[key] = rgbaToHex(color);
          });
        });
        return respond(store, updated, { base: rgbaToHex(base), ramp: hex, keys: colors.map((_, i) => `${prefix}${i}`) }, args.preview ?? false);
      }

      return {
        content: [{ type: "text" as const, text: JSON.stringify({ base: rgbaToHex(base), ramp: hex }) }],
      };
    },
  );

  server.registerTool(
    "diff_frames",
    {
      title: "Diff frames",
      description:
        "Compare two frames pixel by pixel. Returns the changed-pixel count and bounding box, and can attach a diff " +
        "image with changed pixels highlighted. Useful for catching unintended drift between animation frames.",
      inputSchema: {
        image_id: imageIdSchema,
        a: z.number().int().min(0).max(MAX_FRAMES - 1),
        b: z.number().int().min(0).max(MAX_FRAMES - 1),
        preview: previewSchema,
      },
    },
    async (args) => {
      const record = store.get(args.image_id);
      requireFrame(record, args.a);
      requireFrame(record, args.b);
      const diff = diffCanvases(record.frames[args.a]!.canvas, record.frames[args.b]!.canvas);
      const meta: Record<string, unknown> = { ...canvasMeta(record), a: args.a, b: args.b, changed: diff.changed, bbox: diff.bbox };
      const content: Array<TextContent | ImageContent> = [{ type: "text", text: JSON.stringify(meta) }];
      if (args.preview) {
        const file = await store.saveCanvasPreview(diff.canvas, 384, `${record.id}-diff-${args.a}-${args.b}`);
        meta.previewPath = file.path;
        content[0] = { type: "text", text: JSON.stringify(meta) };
        content.push({ type: "image", data: file.png.toString("base64"), mimeType: "image/png" });
      }
      return { content };
    },
  );

  server.registerTool(
    "lint",
    {
      title: "Lint pixel art",
      description:
        "Check a frame for common pixel-art problems: palette overflow, off-palette pixels, partial alpha, isolated " +
        "pixels, artwork touching the canvas edge, and symmetry errors. Returns a list of issues (empty means clean).",
      inputSchema: {
        image_id: imageIdSchema,
        frame: z.number().int().min(0).max(MAX_FRAMES - 1).optional(),
        max_colors: z.number().int().min(1).max(256).optional(),
        palette: z.array(colorSchema).max(256).optional().describe("Allowed colours (default: the canvas palette)."),
        symmetry: z.enum(["h", "v", "both"]).optional(),
        isolated: z.boolean().optional(),
        edge: z.boolean().optional(),
        partial_alpha: z.boolean().optional(),
        preview: previewSchema,
      },
    },
    async (args) => {
      const record = store.get(args.image_id);
      const frameIndex = args.frame ?? record.activeFrame;
      requireFrame(record, frameIndex);
      const allowed = args.palette
        ? args.palette.map((entry) => parseColor(entry, record.palette))
        : args.max_colors === undefined && record.palette.size > 0
          ? paletteValues(record)
          : undefined;
      const issues = lintCanvas(record.frames[frameIndex]!.canvas, {
        maxColors: args.max_colors,
        palette: allowed,
        symmetry: args.symmetry,
        isolated: args.isolated,
        edge: args.edge,
        partialAlpha: args.partial_alpha,
      });
      return respond(store, record, { frame: frameIndex, issues, clean: issues.length === 0 }, args.preview ?? false);
    },
  );

  server.registerTool(
    "delete_frame",
    {
      title: "Delete frame",
      description: "Remove one frame and shift the remaining frames down. A canvas always keeps at least one frame.",
      inputSchema: {
        image_id: imageIdSchema,
        index: z.number().int().min(0).max(MAX_FRAMES - 1),
        preview: previewSchema,
      },
    },
    async (args) => {
      const updated = store.deleteFrame(args.image_id, args.index);
      return respond(store, updated, { deletedFrame: args.index, ...frameList(updated) }, args.preview ?? false);
    },
  );

  server.registerTool(
    "move_frame",
    {
      title: "Move frame",
      description: "Reorder frames by moving `from` to `to`. Frame tags and the active-frame cursor follow the move.",
      inputSchema: {
        image_id: imageIdSchema,
        from: z.number().int().min(0).max(MAX_FRAMES - 1),
        to: z.number().int().min(0).max(MAX_FRAMES - 1),
        preview: previewSchema,
      },
    },
    async (args) => {
      const updated = store.moveFrame(args.image_id, args.from, args.to);
      return respond(store, updated, { movedFrom: args.from, movedTo: args.to, ...frameList(updated) }, args.preview ?? false);
    },
  );

  server.registerTool(
    "set_frame_duration",
    {
      title: "Set frame duration",
      description: `Set one frame's playback duration in milliseconds (1..${MAX_FRAME_MS}).`,
      inputSchema: {
        image_id: imageIdSchema,
        index: z.number().int().min(0).max(MAX_FRAMES - 1),
        duration_ms: z.number().int().min(1).max(MAX_FRAME_MS),
        preview: previewSchema,
      },
    },
    async (args) => {
      const updated = store.setFrameDuration(args.image_id, args.index, args.duration_ms);
      return respond(store, updated, frameList(updated), args.preview ?? false);
    },
  );

  server.registerTool(
    "set_frame_tag",
    {
      title: "Tag frame",
      description:
        'Attach a label such as "idle" or "attack" to a frame (stored in project files and atlas metadata). ' +
        "Pass tag:null to clear it.",
      inputSchema: {
        image_id: imageIdSchema,
        index: z.number().int().min(0).max(MAX_FRAMES - 1),
        tag: z.string().min(1).max(40).nullable(),
        preview: previewSchema,
      },
    },
    async (args) => {
      const updated = store.setFrameTag(args.image_id, args.index, args.tag);
      return respond(
        store,
        updated,
        { tags: Object.fromEntries(Object.entries(updated.frameTags)), ...frameList(updated) },
        args.preview ?? false,
      );
    },
  );

  server.registerTool(
    "align_frames",
    {
      title: "Align frames",
      description:
        'Translate every frame so the artwork lines up: "bottom" aligns feet and horizontal centres (usual for ' +
        'walk/idle), "top"/"left"/"right" align that edge, "center" centres the bbox. reference optionally pins one frame.',
      inputSchema: {
        image_id: imageIdSchema,
        mode: z.enum(["bottom", "top", "left", "right", "center"]),
        reference: z.number().int().min(0).max(MAX_FRAMES - 1).optional(),
        preview: previewSchema,
      },
    },
    async (args) => {
      const record = store.get(args.image_id);
      const { offsets, frames } = alignFrames(
        record.frames.map((frame) => frame.canvas),
        args.mode,
        args.reference,
      );
      const { record: updated } = store.mutate(record.id, "align_frames", (rec) => {
        frames.forEach((canvas, index) => {
          rec.frames[index]!.canvas = canvas;
        });
      });
      return respond(store, updated, { mode: args.mode, offsets }, args.preview ?? false);
    },
  );

  server.registerTool(
    "set_pivot",
    {
      title: "Set pivot",
      description:
        "Store an origin/pivot point (usually the feet) for engine metadata. Pass pivot:null to clear it. " +
        "The pivot is included in project files and atlas export.",
      inputSchema: {
        image_id: imageIdSchema,
        pivot: z.object({ x: z.number(), y: z.number() }).nullable(),
        preview: previewSchema,
      },
    },
    async (args) => {
      const updated = store.setPivot(args.image_id, args.pivot);
      return respond(store, updated, {}, args.preview ?? false);
    },
  );

  server.registerTool(
    "set_palette_lock",
    {
      title: "Set palette lock",
      description:
        "When locked, every colour passed to draw_pixels/draw_shape is snapped to the nearest canvas-palette entry. " +
        "Useful for enforcing a strict limited palette.",
      inputSchema: {
        image_id: imageIdSchema,
        locked: z.boolean(),
        preview: previewSchema,
      },
    },
    async (args) => {
      const updated = store.setPaletteLocked(args.image_id, args.locked);
      return respond(store, updated, {}, args.preview ?? false);
    },
  );

  server.registerTool(
    "save_project",
    {
      title: "Save project",
      description:
        "Serialise one or more canvases (frames, palettes, tags, pivots) to a JSON project file. Undo history is not saved. " +
        "Defaults to all canvases and the OS temp directory.",
      inputSchema: {
        path: z.string().min(1).optional(),
        image_ids: z.array(imageIdSchema).min(1).max(MAX_CANVASES).optional(),
      },
    },
    async (args) => {
      let filePath = args.path
        ? isAbsolute(args.path)
          ? args.path
          : resolve(process.cwd(), args.path)
        : join(PREVIEW_DIR, `pixel-studio-project-${Date.now()}.json`);
      if (!extname(filePath)) filePath += ".json";
      if (extname(filePath).toLowerCase() !== ".json") throw new Error("Project files must end with .json.");
      const saved = await store.saveProject(filePath, args.image_ids);
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({ path: saved.path, canvases: saved.canvases, bytes: saved.bytes }),
          },
        ],
      };
    },
  );

  server.registerTool(
    "load_project",
    {
      title: "Load project",
      description:
        "Restore canvases from a save_project JSON file. replace:true clears the current canvas store first; " +
        "otherwise the project is added alongside existing canvases (subject to the 16-canvas limit).",
      inputSchema: {
        path: z.string().min(1),
        replace: z.boolean().optional(),
        preview: previewSchema,
      },
    },
    async (args) => {
      const filePath = isAbsolute(args.path) ? args.path : resolve(process.cwd(), args.path);
      const loaded = await store.loadProject(filePath, args.replace ?? false);
      const canvases = loaded.canvases.map((record) => ({ ...canvasMeta(record), name: record.name ?? null }));
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({ path: filePath, replaced: loaded.replaced, count: canvases.length, canvases }),
          },
        ],
      };
    },
  );

  server.registerTool(
    "duplicate_canvas",
    {
      title: "Duplicate canvas",
      description: "Copy a canvas (all frames, palette, tags, pivot) into a new image_id.",
      inputSchema: {
        image_id: imageIdSchema,
        name: z.string().min(1).max(80).optional(),
        preview: previewSchema,
      },
    },
    async (args) => {
      const copy = store.duplicate(args.image_id, args.name);
      return respond(store, copy, { duplicatedFrom: args.image_id }, args.preview ?? false);
    },
  );

  server.registerTool(
    "rename_canvas",
    {
      title: "Rename canvas",
      description: "Set or clear the human-readable label of a canvas (pass name:null to clear).",
      inputSchema: {
        image_id: imageIdSchema,
        name: z.string().min(1).max(80).nullable(),
      },
    },
    async (args) => {
      const record = store.rename(args.image_id, args.name);
      return {
        content: [{ type: "text" as const, text: JSON.stringify(canvasMeta(record)) }],
      };
    },
  );

  server.registerTool(
    "delete_canvas",
    {
      title: "Delete canvas",
      description: "Remove a canvas from server memory to free one of the 16 slots. Export anything you want to keep first.",
      inputSchema: {
        image_id: imageIdSchema,
      },
    },
    async (args) => {
      const deleted = store.remove(args.image_id);
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({ deleted: args.image_id, removed: deleted, remaining: store.list().map((r) => r.id) }),
          },
        ],
      };
    },
  );

  server.registerTool(
    "list_history",
    {
      title: "List undo history",
      description: "List the undo checkpoints (version + operation label) for a canvas, oldest first.",
      inputSchema: {
        image_id: imageIdSchema,
      },
    },
    async (args) => {
      const history = store.history(args.image_id);
      return {
        content: [{ type: "text" as const, text: JSON.stringify(history) }],
      };
    },
  );

  server.registerTool(
    "undo_to",
    {
      title: "Undo to label/version",
      description:
        "Undo repeatedly until the most recent operation with the given label has been undone, or until the canvas " +
        "version is at most `version`. Returns every undone label and whether the target was reached.",
      inputSchema: {
        image_id: imageIdSchema,
        label: z.string().min(1).optional(),
        version: z.number().int().min(1).optional(),
        preview: previewSchema,
      },
    },
    async (args) => {
      if (args.label === undefined && args.version === undefined) {
        throw new Error("Provide label or version.");
      }
      const { record, labels, reached } = store.undoTo(args.image_id, {
        label: args.label,
        version: args.version,
      });
      return respond(store, record, { undone: labels, reached }, args.preview ?? false);
    },
  );

  server.registerTool(
    "get_pixels",
    {
      title: "Read pixels",
      description:
        "Read a rectangular region and return it as a compact character matrix (default) or run-length hex. " +
        `Regions are limited to ${MAX_PIXEL_READ_AREA} pixels (e.g. 128x128). ` +
        'ASCII mode returns {legend:{"0":"#FF0000"}, rows:["0000",".00."]}, where "." means fully transparent. ' +
        'Use format "hex_rle" for images with more than 61 distinct colors.',
      inputSchema: {
        image_id: imageIdSchema,
        x: z.number().int().min(0).max(MAX_DIMENSION - 1).optional(),
        y: z.number().int().min(0).max(MAX_DIMENSION - 1).optional(),
        width: z.number().int().min(1).max(MAX_DIMENSION).optional(),
        height: z.number().int().min(1).max(MAX_DIMENSION).optional(),
        format: z.enum(["ascii", "hex_rle"]).optional(),
      },
    },
    async (args) => {
      const record = store.get(args.image_id);
      const canvas = record.canvas;
      const x = args.x ?? 0;
      const y = args.y ?? 0;
      const width = args.width ?? canvas.width - x;
      const height = args.height ?? canvas.height - y;

      const x0 = Math.max(0, x);
      const y0 = Math.max(0, y);
      const x1 = Math.min(canvas.width, x + width);
      const y1 = Math.min(canvas.height, y + height);
      if (x1 <= x0 || y1 <= y0) {
        throw new Error(
          `Requested region (${x},${y} ${width}x${height}) is empty; the canvas is ${canvas.width}x${canvas.height}.`,
        );
      }

      const actualWidth = x1 - x0;
      const actualHeight = y1 - y0;
      const area = actualWidth * actualHeight;
      if (area > MAX_PIXEL_READ_AREA) {
        throw new Error(
          `Requested region is ${actualWidth}x${actualHeight} (${area} px); the maximum is ${MAX_PIXEL_READ_AREA} px. ` +
            "Read a smaller bbox.",
        );
      }

      const format = args.format ?? "ascii";
      const bbox = { x: x0, y: y0, width: actualWidth, height: actualHeight };

      if (format === "hex_rle") {
        const rows: Array<Array<{ color: string; count: number }>> = [];
        const seen = new Set<string>();
        for (let yy = y0; yy < y1; yy++) {
          const runs: Array<{ color: string; count: number }> = [];
          for (let xx = x0; xx < x1; xx++) {
            const pixel = canvas.getPixel(xx, yy)!;
            const key = pixel[3] === 0 ? "#00000000" : rgbaToHex(pixel);
            seen.add(key);
            const last = runs[runs.length - 1];
            if (last && last.color === key) last.count++;
            else runs.push({ color: key, count: 1 });
          }
          rows.push(runs);
        }
        return respond(store, record, { bbox, format, rows, distinctColors: seen.size }, false);
      }

      const legend: Record<string, string> = {};
      const charByColor = new Map<string, string>();
      let nextChar = 0;
      const rows: string[] = [];

      for (let yy = y0; yy < y1; yy++) {
        let row = "";
        for (let xx = x0; xx < x1; xx++) {
          const pixel = canvas.getPixel(xx, yy)!;
          if (pixel[3] === 0) {
            row += ".";
            continue;
          }
          const key = rgbaToHex(pixel);
          let char = charByColor.get(key);
          if (!char) {
            if (nextChar >= ASCII_LEGEND_CHARS.length) {
              throw new Error(
                `Region contains more than ${ASCII_LEGEND_CHARS.length} distinct colors; use format "hex_rle" or a smaller bbox.`,
              );
            }
            char = ASCII_LEGEND_CHARS[nextChar++]!;
            charByColor.set(key, char);
            legend[char] = key;
          }
          row += char;
        }
        rows.push(row);
      }

      return respond(
        store,
        record,
        { bbox, format, transparentChar: ".", legend, rows, distinctColors: charByColor.size },
        false,
      );
    },
  );

  server.registerTool(
    "undo",
    {
      title: "Undo",
      description:
        "Revert the last N mutations (default 1). History depth is 24 checkpoints (bounded by a 48 MB snapshot budget for large canvases). Returns restored version and the undone operation labels.",
      inputSchema: {
        image_id: imageIdSchema,
        steps: z.number().int().min(1).max(24).optional(),
        preview: previewSchema,
      },
    },
    async (args) => {
      const { record, labels } = store.undo(args.image_id, args.steps ?? 1);
      return respond(store, record, { undone: labels }, args.preview ?? false);
    },
  );

  server.registerTool(
    "redo",
    {
      title: "Redo",
      description: "Re-apply previously undone mutations (default 1).",
      inputSchema: {
        image_id: imageIdSchema,
        steps: z.number().int().min(1).max(24).optional(),
        preview: previewSchema,
      },
    },
    async (args) => {
      const { record, labels } = store.redo(args.image_id, args.steps ?? 1);
      return respond(store, record, { redone: labels }, args.preview ?? false);
    },
  );

  server.registerTool(
    "view_image",
    {
      title: "View image",
      description:
        "Return a PNG thumbnail (nearest-neighbour, default max 384px; small sprites are upscaled) plus its temp file path, " +
        "so you can visually inspect the canvas without mutating it. " +
        "Pass frame to inspect a specific frame. onion_skin:true ghosts the previous frame underneath at 35% so you can check limb alignment. " +
        "region crops before rendering, grid overlays pixel guides, underlay_path blends a reference PNG underneath, " +
        "and scale forces an exact integer upscale.",
      inputSchema: {
        image_id: imageIdSchema,
        frame: z.number().int().min(0).max(MAX_FRAMES - 1).optional().describe("Frame to render (default: the active frame)."),
        onion_skin: z
          .boolean()
          .optional()
          .describe("Composite the previous frame underneath at low opacity (ignored for frame 0)."),
        region: z
          .object({ x: coordSchema, y: coordSchema, width: positiveSizeSchema, height: positiveSizeSchema })
          .optional()
          .describe("Crop to this rectangle before rendering (canvas coordinates)."),
        grid: z.boolean().optional().describe("Overlay a 1px grid to check pixel alignment."),
        grid_size: z.number().int().min(1).max(128).optional().describe("Grid cell size in canvas pixels (default 8)."),
        grid_color: colorSchema.optional().describe('Grid line colour (default "#FFFFFF59").'),
        underlay_path: z.string().min(1).optional().describe("Reference PNG blended underneath the artwork."),
        underlay_opacity: z.number().min(0.05).max(1).optional().describe("Underlay opacity (default 0.35)."),
        underlay_offset_x: coordSchema.optional(),
        underlay_offset_y: coordSchema.optional(),
        underlay_fit: z.enum(["stretch", "none"]).optional().describe("Resize the underlay to the canvas (default stretch)."),
        scale: z.number().int().min(1).max(16).optional().describe("Force an exact integer upscale instead of max_size fitting."),
        max_size: z.number().int().min(16).max(1024).optional().describe("Longest side in pixels (default 384)."),
      },
    },
    async (args) => {
      const record = store.get(args.image_id);
      const frameIndex = args.frame ?? record.activeFrame;
      requireFrame(record, frameIndex);
      const onion = args.onion_skin ?? false;

      let canvas = record.frames[frameIndex]!.canvas;
      if (onion && frameIndex > 0) {
        const composed = new PixelCanvas(canvas.width, canvas.height);
        blendCanvas(composed, record.frames[frameIndex - 1]!.canvas, 0, 0, 0.35);
        blendCanvas(composed, canvas, 0, 0, 1);
        canvas = composed;
      }

      if (args.underlay_path) {
        const underlay = (await readPNG(resolveInputPath(args.underlay_path, "underlay.png"))).canvas;
        const fitted =
          (args.underlay_fit ?? "stretch") === "stretch"
            ? resizeNearest(underlay, canvas.width, canvas.height)
            : underlay;
        const composed = new PixelCanvas(canvas.width, canvas.height);
        blendCanvas(composed, fitted, args.underlay_offset_x ?? 0, args.underlay_offset_y ?? 0, args.underlay_opacity ?? 0.35);
        blendCanvas(composed, canvas, 0, 0, 1);
        canvas = composed;
      }

      if (args.region) {
        canvas = crop(canvas, args.region).canvas;
      }

      const scale = args.scale;
      if (scale && scale > 1) {
        const width = canvas.width * scale;
        const height = canvas.height * scale;
        if (width > MAX_EXPORT_SIDE || height > MAX_EXPORT_SIDE) {
          throw new Error(`scale ${scale} would make the view ${width}x${height}; maximum side is ${MAX_EXPORT_SIDE}px.`);
        }
        canvas = resizeNearest(canvas, width, height);
      }

      if (args.grid) {
        const cell = (args.grid_size ?? 8) * (scale && scale > 1 ? scale : 1);
        drawGridLines(canvas, cell, parseColor(args.grid_color ?? "#FFFFFF59", record.palette));
      }

      const name = `${record.id}-v${record.version}-f${frameIndex}${onion ? "-onion" : ""}${args.region ? "-crop" : ""}${args.grid ? "-grid" : ""}`;
      const file =
        scale && scale > 1
          ? await store.saveExactPreview(canvas, name)
          : await store.saveCanvasPreview(canvas, args.max_size ?? 384, name);
      const meta = {
        ...canvasMeta(record),
        viewedFrame: frameIndex,
        onionSkin: onion && frameIndex > 0,
        region: args.region ?? null,
        grid: args.grid ? { size: args.grid_size ?? 8, color: rgbaToHex(parseColor(args.grid_color ?? "#FFFFFF59", record.palette)) } : null,
        underlayPath: args.underlay_path ?? null,
        scale: scale ?? null,
        previewPath: file.path,
        previewSize: `${file.width}x${file.height}`,
      };
      const content: Array<TextContent | ImageContent> = [
        { type: "text", text: JSON.stringify(meta) },
        { type: "image", data: file.png.toString("base64"), mimeType: "image/png" },
      ];
      return { content };
    },
  );

  server.registerTool(
    "export_image",
    {
      title: "Export PNG",
      description:
        "Encode the canvas as a PNG file on disk. Returns the absolute path and byte size. " +
        "Relative paths resolve against the server process working directory; a missing .png extension is added. " +
        "Existing files at that path are overwritten. Without a path, the file is written to the OS temp directory.",
      inputSchema: {
        image_id: imageIdSchema,
        frame: z.number().int().min(0).max(MAX_FRAMES - 1).optional().describe("Frame to export (default: the active frame)."),
        path: z.string().min(1).optional().describe("Destination path (PNG). Defaults to a temp file."),
        scale: z
          .number()
          .int()
          .min(1)
          .max(16)
          .optional()
          .describe("Integer nearest-neighbour upscale applied before encoding (default 1)."),
        preview: previewSchema,
      },
    },
    async (args) => {
      const record = store.get(args.image_id);
      const frameIndex = args.frame ?? record.activeFrame;
      requireFrame(record, frameIndex);
      const source = record.frames[frameIndex]!.canvas;
      const scale = args.scale ?? 1;
      const targetWidth = source.width * scale;
      const targetHeight = source.height * scale;
      if (targetWidth > MAX_EXPORT_SIDE || targetHeight > MAX_EXPORT_SIDE) {
        throw new Error(
          `Export at scale ${scale} would be ${targetWidth}x${targetHeight}; maximum side is ${MAX_EXPORT_SIDE}px.`,
        );
      }
      const output = scale === 1 ? source : resizeNearest(source, targetWidth, targetHeight);
      const png = encodePNG(output);

      let filePath: string;
      if (args.path) {
        let candidate = args.path;
        if (!extname(candidate)) candidate += ".png";
        if (extname(candidate).toLowerCase() !== ".png") {
          throw new Error("Only PNG export is supported; the path must end with .png.");
        }
        filePath = isAbsolute(candidate) ? candidate : resolve(process.cwd(), candidate);
      } else {
        filePath = join(PREVIEW_DIR, `${record.id}-v${record.version}-f${frameIndex}.png`);
      }

      await writePNGFile(filePath, png);
      return respond(
        store,
        record,
        {
          path: filePath,
          frame: frameIndex,
          width: output.width,
          height: output.height,
          scale,
          bytes: png.byteLength,
        },
        args.preview ?? false,
        384,
        source,
        `${record.id}-v${record.version}-f${frameIndex}`,
      );
    },
  );

  server.registerTool(
    "add_frame",
    {
      title: "Add frame",
      description:
        "Append or insert a blank frame and make it active. All frames share the canvas palette and dimensions, " +
        `so a cycle stays consistent. Up to ${MAX_FRAMES} frames per canvas; duration_ms is 1..${MAX_FRAME_MS} (default 100). ` +
        "Use clone_frame instead when the new frame should start from an existing pose.",
      inputSchema: {
        image_id: imageIdSchema,
        at: z
          .number()
          .int()
          .min(0)
          .max(MAX_FRAMES)
          .optional()
          .describe("Insert position (default: append at the end). 0 inserts before the first frame."),
        duration_ms: z.number().int().min(1).max(MAX_FRAME_MS).optional(),
        bg_color: colorSchema.optional().describe("Fill for the new frame; defaults to the canvas background (usually transparent)."),
        activate: z.boolean().optional().describe("Make the new frame the active one (default true)."),
        preview: previewSchema,
      },
    },
    async (args) => {
      const record = store.get(args.image_id);
      const background = args.bg_color === undefined ? undefined : parseColor(args.bg_color, record.palette);
      const { record: updated, index } = store.addFrame(args.image_id, {
        at: args.at,
        durationMs: args.duration_ms,
        background,
        activate: args.activate ?? true,
      });
      return respond(store, updated, { addedFrame: index, ...frameList(updated) }, args.preview ?? false);
    },
  );

  server.registerTool(
    "clone_frame",
    {
      title: "Clone frame",
      description:
        "Duplicate an existing frame (default: the active one) and insert the copy right after it. " +
        "This is the core loop for animation: clone, then move only the limbs that change with shift_rect or draw_pixels, " +
        "so the character's body and colours cannot drift between frames.",
      inputSchema: {
        image_id: imageIdSchema,
        from: z.number().int().min(0).max(MAX_FRAMES - 1).optional().describe("Source frame (default: the active frame)."),
        at: z.number().int().min(0).max(MAX_FRAMES).optional().describe("Insert position (default: right after the source)."),
        duration_ms: z
          .number()
          .int()
          .min(1)
          .max(MAX_FRAME_MS)
          .optional()
          .describe("Duration of the copy (default: same as the source frame)."),
        activate: z.boolean().optional().describe("Make the copy the active frame (default true)."),
        preview: previewSchema,
      },
    },
    async (args) => {
      const { record: updated, index } = store.cloneFrame(args.image_id, {
        from: args.from,
        at: args.at,
        durationMs: args.duration_ms,
        activate: args.activate ?? true,
      });
      return respond(store, updated, { clonedFrame: index, ...frameList(updated) }, args.preview ?? false);
    },
  );

  server.registerTool(
    "select_frame",
    {
      title: "Select frame",
      description:
        "Move the editing cursor to another frame. Switching is not an undoable edit; " +
        "pass duration_ms to also set that frame's playback duration (which does create an undo checkpoint). " +
        "Every drawing tool operates on the active frame.",
      inputSchema: {
        image_id: imageIdSchema,
        index: z.number().int().min(0).max(MAX_FRAMES - 1),
        duration_ms: z.number().int().min(1).max(MAX_FRAME_MS).optional(),
        preview: previewSchema,
      },
    },
    async (args) => {
      const record = store.get(args.image_id);
      requireFrame(record, args.index);
      const updated = store.selectFrame(args.image_id, args.index, args.duration_ms);
      return respond(store, updated, frameList(updated), args.preview ?? false);
    },
  );

  server.registerTool(
    "shift_rect",
    {
      title: "Shift region",
      description:
        "Move the opaque pixels of a rectangle by (dx, dy) inside the active frame. " +
        'clear controls what stays behind: "transparent" (default) empties the selection, "keep" stamps a copy without ' +
        "clearing, or a colour fills the vacated area. Transparent pixels inside the selection are not copied, so moving " +
        "an arm over the torso does not punch holes in it. Ideal for one-pixel limb offsets in a walk cycle.",
      inputSchema: {
        image_id: imageIdSchema,
        x: coordSchema,
        y: coordSchema,
        width: positiveSizeSchema,
        height: positiveSizeSchema,
        dx: z.number().int().min(COORD_MIN).max(COORD_MAX).describe("Horizontal offset in pixels (may be negative)."),
        dy: z.number().int().min(COORD_MIN).max(COORD_MAX).describe("Vertical offset in pixels (may be negative)."),
        clear: z
          .union([z.literal("keep"), colorSchema])
          .optional()
          .describe('What to leave in the vacated area: "transparent" (default), "keep", or a colour.'),
        preview: previewSchema,
      },
    },
    async (args) => {
      const record = store.get(args.image_id);
      const clear: RGBA | null =
        args.clear === "keep" ? null : parseColor(args.clear ?? "transparent", record.palette);

      const { result, record: updated } = store.mutate(record.id, "shift_rect", (rec) =>
        shiftRect(
          rec.canvas,
          { x: args.x, y: args.y, width: args.width, height: args.height },
          args.dx,
          args.dy,
          clear,
        ),
      );

      return respond(
        store,
        updated,
        { dx: args.dx, dy: args.dy, clear: args.clear === "keep" ? "keep" : rgbaToHex(clear!), ...result },
        args.preview ?? false,
      );
    },
  );

  server.registerTool(
    "render_contact_sheet",
    {
      title: "Render contact sheet",
      description:
        "Layout every frame on one image so you can judge motion continuity at a glance. " +
        'Frames sit on a checkerboard by default. onion_skin:true ghosts each frame\'s predecessor under it, ' +
        "which makes position drift obvious. Returns the image plus the grid layout; nothing is written to the canvas store.",
      inputSchema: {
        image_id: imageIdSchema,
        columns: z.number().int().min(1).max(MAX_FRAMES).optional().describe("Frames per row (default: single row up to 6, otherwise a near-square grid)."),
        scale: z.number().int().min(1).max(16).optional().describe("Integer upscale (default: chosen to fit max_size)."),
        gap: z.number().int().min(0).max(64).optional().describe("Spacing between cells in output pixels (default 2)."),
        background: z
          .union([z.literal("checker"), colorSchema])
          .optional()
          .describe('Backdrop: "checker" (default) or a colour.'),
        onion_skin: z.boolean().optional(),
        onion_opacity: z.number().min(0.05).max(1).optional().describe("Ghost opacity for onion skin (default 0.35)."),
        max_size: z.number().int().min(64).max(1024).optional().describe("Longest side of the returned preview (default 640)."),
      },
    },
    async (args) => {
      const record = store.get(args.image_id);
      const columns = Math.min(record.frameCount, args.columns ?? autoColumns(record.frameCount));
      const gap = args.gap ?? 2;
      const rows = Math.ceil(record.frameCount / columns);
      const maxSize = args.max_size ?? 640;
      const scale =
        args.scale ?? autoScale(record.canvas.width, record.canvas.height, columns, rows, gap, maxSize);
      const background =
        args.background === undefined || args.background === "checker"
          ? ("checker" as const)
          : parseColor(args.background, record.palette);

      const sheet = buildSheet(record.frames, {
        columns,
        gap,
        scale,
        background,
        onionSkin: args.onion_skin ?? false,
        onionOpacity: args.onion_opacity,
      });
      const file = await store.saveCanvasPreview(
        sheet.canvas,
        maxSize,
        `${record.id}-sheet-v${record.version}`,
      );
      const meta = {
        ...canvasMeta(record),
        layout: sheet.layout,
        totalDurationMs: record.totalDurationMs,
        onionSkin: args.onion_skin ?? false,
        previewPath: file.path,
        previewSize: `${file.width}x${file.height}`,
      };
      const content: Array<TextContent | ImageContent> = [
        { type: "text", text: JSON.stringify(meta) },
        { type: "image", data: file.png.toString("base64"), mimeType: "image/png" },
      ];
      return { content };
    },
  );

  server.registerTool(
    "export_animation",
    {
      title: "Export animation",
      description:
        "Write the frame sequence to disk. format:\n" +
        '- "sprite_sheet": one PNG grid; columns defaults to a single row, gap spaces the cells.\n' +
        '- "atlas": a PNG sheet plus a JSON atlas (frame rects, durations, tags, pivot) for game engines.\n' +
        '- "gif": looping GIF89a, 1-bit transparency, exact palette while the art uses <=255 colours.\n' +
        '- "apng": animated PNG, keeps 8-bit alpha (use this for soft edges or semi-transparent ghosts).\n' +
        '- "frames": one PNG per frame in the given directory.\n' +
        "path defaults to the OS temp directory; relative paths resolve against the server working directory. " +
        "scale is an integer nearest-neighbour upscale applied to every frame before encoding. " +
        "ping_pong duplicates the sequence in reverse (good for idle/bounce cycles).",
      inputSchema: {
        image_id: imageIdSchema,
        format: z.enum(["sprite_sheet", "atlas", "gif", "apng", "frames"]),
        path: z
          .string()
          .min(1)
          .optional()
          .describe("Output file (sprite_sheet/atlas/gif/apng) or directory (frames). Defaults to the OS temp directory."),
        scale: z.number().int().min(1).max(16).optional().describe("Integer upscale per frame (default 1)."),
        columns: z.number().int().min(1).max(MAX_FRAMES).optional().describe("sprite_sheet/atlas only: frames per row (default: one row)."),
        gap: z.number().int().min(0).max(64).optional().describe("sprite_sheet/atlas only: spacing in output pixels (default 0)."),
        loop: z.boolean().optional().describe("gif/apng only: loop forever (default true)."),
        background: colorSchema.optional().describe('sprite_sheet/atlas only: gap fill, default "transparent".'),
        ping_pong: z.boolean().optional().describe("Append the sequence in reverse for a back-and-forth cycle."),
      },
    },
    async (args) => {
      const record = store.get(args.image_id);
      const scale = args.scale ?? 1;
      const frameWidth = record.canvas.width * scale;
      const frameHeight = record.canvas.height * scale;
      if (frameWidth > MAX_EXPORT_SIDE || frameHeight > MAX_EXPORT_SIDE) {
        throw new Error(
          `Export at scale ${scale} would make each frame ${frameWidth}x${frameHeight}; maximum side is ${MAX_EXPORT_SIDE}px.`,
        );
      }

      const forward = record.frames.map((frame, index) => ({
        canvas: frame.canvas,
        durationMs: frame.durationMs,
        tag: record.frameTags[index] ?? null,
      }));
      const sequence =
        args.ping_pong && forward.length > 1
          ? [...forward, ...forward.slice(1, -1).reverse()]
          : forward;
      const scaled = sequence.map((entry) =>
        scale === 1 ? entry.canvas : resizeNearest(entry.canvas, frameWidth, frameHeight),
      );

      const scaledPivot = record.pivot ? { x: record.pivot.x * scale, y: record.pivot.y * scale } : null;
      const base = {
        format: args.format,
        scale,
        frameWidth,
        frameHeight,
        frameCount: sequence.length,
        durationsMs: sequence.map((entry) => entry.durationMs),
        totalDurationMs: sequence.reduce((sum, entry) => sum + entry.durationMs, 0),
        pingPong: args.ping_pong ?? false,
        pivot: scaledPivot,
      };

      if (args.format === "sprite_sheet" || args.format === "atlas") {
        const columns = args.columns ?? (args.format === "atlas" ? autoColumns(sequence.length) : sequence.length);
        const gap = args.gap ?? 0;
        const background =
          args.background === undefined ? ([0, 0, 0, 0] as RGBA) : parseColor(args.background, record.palette);
        const sheet = buildSheet(
          scaled.map((canvas, index) => ({ canvas, durationMs: sequence[index]!.durationMs })),
          { columns, gap, scale: 1, background },
        );
        const atlasFrames = sheet.cells.map((cell, index) => ({
          index,
          x: cell.x,
          y: cell.y,
          width: frameWidth,
          height: frameHeight,
          durationMs: sequence[index]!.durationMs,
          tag: sequence[index]!.tag,
        }));
        const atlas = {
          imageWidth: sheet.layout.width,
          imageHeight: sheet.layout.height,
          frameWidth,
          frameHeight,
          columns: sheet.layout.columns,
          rows: sheet.layout.rows,
          gap: sheet.layout.gap,
          pivot: scaledPivot,
          frames: atlasFrames,
        };

        if (args.format === "atlas") {
          const jsonPath = resolveJsonOutput(args.path, `${record.id}-atlas.json`);
          const imagePath = jsonPath.replace(/\.json$/i, ".png");
          const imagePng = encodePNG(sheet.canvas);
          await writePNGFile(imagePath, imagePng);
          const payload = { image: imagePath, ...atlas };
          const json = Buffer.from(JSON.stringify(payload, null, 2), "utf8");
          await writeFileBuffer(jsonPath, json);
          return respond(
            store,
            record,
            {
              ...base,
              path: jsonPath,
              imagePath,
              bytes: json.byteLength,
              imageBytes: imagePng.byteLength,
              ...atlas,
            },
            false,
          );
        }

        const filePath = resolveFileOutput(args.path, `${record.id}-sheet.png`, ".png");
        const png = encodePNG(sheet.canvas);
        await writePNGFile(filePath, png);
        return respond(
          store,
          record,
          {
            ...base,
            path: filePath,
            bytes: png.byteLength,
            sheetWidth: sheet.layout.width,
            sheetHeight: sheet.layout.height,
            columns: sheet.layout.columns,
            rows: sheet.layout.rows,
            spacing: sheet.layout.gap,
            atlas,
          },
          false,
        );
      }

      if (args.format === "frames") {
        const directory = resolveDirOutput(args.path, `${record.id}-frames`);
        const files: string[] = [];
        for (let i = 0; i < scaled.length; i++) {
          const filePath = join(directory, `frame_${String(i).padStart(2, "0")}.png`);
          await writePNGFile(filePath, encodePNG(scaled[i]!));
          files.push(filePath);
        }
        return respond(store, record, { ...base, directory, files }, false);
      }

      const durations = sequence.map((entry) => entry.durationMs);
      const loop = args.loop ?? true;
      const buffer =
        args.format === "gif"
          ? encodeGIF(scaled.map((canvas, index) => ({ canvas, durationMs: durations[index]! })), loop)
          : encodeAPNG(scaled, durations, loop);
      const filePath =
        args.format === "apng"
          ? resolveFileOutput(args.path, `${record.id}.png`, ".png", [".png", ".apng"])
          : resolveFileOutput(args.path, `${record.id}.${args.format}`, `.${args.format}`);
      await writeFileBuffer(filePath, buffer);
      return respond(store, record, { ...base, path: filePath, bytes: buffer.byteLength, loop }, false);
    },
  );

  return server;
}
