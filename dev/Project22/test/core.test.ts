import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { buildSheet } from "../src/animation/sheet.js";
import {
  colorHistogram,
  connectedRegions,
  diffCanvases,
  extractPalette,
  lintCanvas,
  opaqueBounds,
  quantizeColors,
} from "../src/core/analysis.js";
import { parseColor, rgbaToHex } from "../src/core/color.js";
import {
  alignFrames,
  ditherRegion,
  drawEllipse,
  drawGradient,
  drawPolygon,
  editRegion,
  mirrorPoint,
  paletteRamp,
  stampCanvas,
} from "../src/core/ops.js";
import { PixelCanvas } from "../src/core/pixelCanvas.js";
import {
  applyPalette,
  blendCanvas,
  checkerboard,
  copyPaste,
  crop,
  flipHorizontal,
  flipVertical,
  outline,
  replaceColor,
  resizeNearest,
  rotate,
  shiftRect,
} from "../src/core/transforms.js";
import { encodeAPNG } from "../src/io/apng.js";
import { encodeGIF } from "../src/io/gif.js";
import { padCanvas, removeBackground, resizeBox, splitSpriteSheet, trimCanvas } from "../src/io/import.js";
import { CanvasStore } from "../src/store/canvasStore.js";

const RED = [255, 0, 0, 255] as const;
const BLUE = [0, 0, 255, 255] as const;
const TRANSPARENT = [0, 0, 0, 0] as const;

test("color parsing supports hex, functional, arrays, objects and palettes", () => {
  assert.deepEqual(parseColor("#f00"), [255, 0, 0, 255]);
  assert.deepEqual(parseColor("#ff000080"), [255, 0, 0, 128]);
  assert.deepEqual(parseColor("rgba(0, 0, 255, 0.5)"), [0, 0, 255, 128]);
  assert.deepEqual(parseColor([1, 2, 3]), [1, 2, 3, 255]);
  assert.deepEqual(parseColor({ r: 1, g: 2, b: 3, a: 4 }), [1, 2, 3, 4]);
  assert.deepEqual(parseColor("skin", new Map([["skin", [255, 205, 117, 255] as [number, number, number, number]]])), [
    255,
    205,
    117,
    255,
  ]);
  assert.deepEqual(parseColor("transparent"), [0, 0, 0, 0]);
  assert.equal(rgbaToHex([255, 0, 0, 255]), "#FF0000");
  assert.equal(rgbaToHex([255, 0, 0, 128]), "#FF000080");
  assert.throws(() => parseColor("#12"), /Invalid hex/);
  assert.throws(() => parseColor("not-a-color"), /Unknown color/);
});

test("drawLine draws inclusive endpoints and skips out-of-bounds pixels", () => {
  const canvas = new PixelCanvas(8, 8);
  const result = canvas.drawLine(0, 0, 7, 7, [...RED]);
  assert.equal(result.drawn, 8);
  assert.equal(result.skipped, 0);
  assert.deepEqual(canvas.getPixel(7, 7), [...RED]);

  const clipped = canvas.drawLine(-2, 0, 2, 0, [...BLUE]);
  assert.equal(clipped.drawn, 3);
  assert.equal(clipped.skipped, 2);
});

test("drawRect outline leaves the interior untouched, fill covers it", () => {
  const canvas = new PixelCanvas(6, 6);
  canvas.drawRect(1, 1, 4, 4, [...RED], false, 1);
  assert.deepEqual(canvas.getPixel(1, 1), [...RED]);
  assert.deepEqual(canvas.getPixel(2, 2), [...TRANSPARENT]);

  canvas.drawRect(1, 1, 4, 4, [...BLUE], true);
  assert.deepEqual(canvas.getPixel(2, 2), [...BLUE]);
});

test("drawCircle fills the disc and clips to the canvas", () => {
  const canvas = new PixelCanvas(11, 11);
  canvas.drawCircle(5, 5, 4, [...RED], { fill: true });
  assert.deepEqual(canvas.getPixel(5, 5), [...RED]);
  assert.deepEqual(canvas.getPixel(5, 9), [...RED]);
  assert.deepEqual(canvas.getPixel(0, 0), [...TRANSPARENT]);

  const clipped = new PixelCanvas(5, 5);
  const result = clipped.drawCircle(0, 0, 10, [...BLUE], { fill: true });
  assert.ok(result.drawn > 0);
  assert.ok(result.skipped > 0);
});

test("floodFill respects borders and survives large canvases", () => {
  const canvas = new PixelCanvas(32, 32);
  canvas.drawRect(0, 0, 32, 32, [...BLUE], false, 1);
  const filled = canvas.floodFill(1, 1, [...RED]);
  assert.equal(filled, 30 * 30);
  assert.deepEqual(canvas.getPixel(15, 15), [...RED]);
  assert.deepEqual(canvas.getPixel(0, 0), [...BLUE]);
  assert.equal(canvas.floodFill(1, 1, [...RED]), 0);

  const big = new PixelCanvas(512, 512);
  assert.equal(big.floodFill(0, 0, [...BLUE]), 512 * 512);
});

test("drawAscii paints sprites and rejects unknown characters without mutating", () => {
  const canvas = new PixelCanvas(5, 5);
  const result = canvas.drawAscii(
    ["XX", "X."],
    new Map([
      ["X", [...RED] as [number, number, number, number]],
      [".", null],
    ]),
    1,
    1,
  );
  assert.equal(result.drawn, 3);
  assert.deepEqual(canvas.getPixel(1, 1), [...RED]);
  assert.deepEqual(canvas.getPixel(3, 2), [...TRANSPARENT]);

  const before = canvas.cloneData();
  assert.throws(
    () => canvas.drawAscii(["XO"], new Map([["X", [...RED] as [number, number, number, number]]])),
    /Unknown ASCII/,
  );
  assert.deepEqual(canvas.cloneData(), before);
});

test("outline adds a 1px border around opaque pixels only", () => {
  const canvas = new PixelCanvas(5, 5);
  canvas.setPixel(2, 2, [...RED]);
  const drawn = outline(canvas, [...BLUE], true);
  assert.equal(drawn, 8);
  assert.deepEqual(canvas.getPixel(1, 1), [...BLUE]);
  assert.deepEqual(canvas.getPixel(2, 2), [...RED]);
  assert.deepEqual(canvas.getPixel(0, 0), [...TRANSPARENT]);
});

test("replaceColor and applyPalette rewrite pixels", () => {
  const canvas = new PixelCanvas(2, 1);
  canvas.setPixel(0, 0, [255, 0, 0, 255]);
  canvas.setPixel(1, 0, [100, 0, 0, 255]);
  assert.equal(replaceColor(canvas, [255, 0, 0, 255], [...BLUE]), 1);
  assert.deepEqual(canvas.getPixel(0, 0), [...BLUE]);

  const changed = applyPalette(canvas, [
    [0, 0, 255, 255],
    [255, 0, 0, 255],
  ]);
  assert.equal(changed, 1);
  assert.deepEqual(canvas.getPixel(1, 0), [...RED]);
});

test("resizeNearest, flips and rotation keep pixels hard-edged", () => {
  const source = new PixelCanvas(2, 2);
  source.setPixel(0, 0, [...RED]);
  source.setPixel(1, 1, [...BLUE]);

  const scaled = resizeNearest(source, 4, 4);
  assert.deepEqual(scaled.getPixel(1, 1), [...RED]);
  assert.deepEqual(scaled.getPixel(2, 2), [...BLUE]);
  assert.deepEqual(scaled.getPixel(0, 0), [...RED]);

  const row = new PixelCanvas(2, 1);
  row.setPixel(0, 0, [...RED]);
  row.setPixel(1, 0, [...BLUE]);
  flipHorizontal(row);
  assert.deepEqual(row.getPixel(0, 0), [...BLUE]);
  flipVertical(row);
  assert.deepEqual(row.getPixel(0, 0), [...BLUE]);
  rotate(row, 90);
  assert.equal(row.width, 1);
  assert.equal(row.height, 2);
  assert.deepEqual(row.getPixel(0, 0), [...BLUE]);
  assert.deepEqual(row.getPixel(0, 1), [...RED]);
});

test("crop and copyPaste work with flips and overlap", () => {
  const canvas = new PixelCanvas(4, 4);
  canvas.setPixel(0, 0, [...RED]);
  canvas.setPixel(1, 0, [...BLUE]);

  const cropped = crop(canvas, { x: 1, y: 0, width: 2, height: 2 });
  assert.equal(cropped.canvas.width, 2);
  assert.deepEqual(cropped.canvas.getPixel(0, 0), [...BLUE]);

  const result = copyPaste(canvas, { x: 0, y: 0, width: 2, height: 1 }, 2, 3, true, false);
  assert.equal(result.copied, 2);
  assert.deepEqual(canvas.getPixel(2, 3), [...BLUE]);
  assert.deepEqual(canvas.getPixel(3, 3), [...RED]);
});

test("store tracks versions, undo/redo and rolls back failed mutations", () => {
  const store = new CanvasStore();
  const record = store.create(4, 4, [255, 0, 0, 255], new Map(), {});
  assert.equal(record.version, 1);

  const first = store.mutate(record.id, "dot", (rec) => rec.canvas.setPixel(0, 0, [...BLUE]));
  assert.equal(first.record.version, 2);
  assert.deepEqual(first.record.canvas.getPixel(0, 0), [...BLUE]);

  const undone = store.undo(record.id);
  assert.equal(undone.record.version, 1);
  assert.deepEqual(undone.record.canvas.getPixel(0, 0), [...RED]);

  const redone = store.redo(record.id);
  assert.equal(redone.record.version, 2);
  assert.deepEqual(redone.record.canvas.getPixel(0, 0), [...BLUE]);

  const resized = store.mutate(record.id, "resize", (rec) => {
    rec.canvas = resizeNearest(rec.canvas, 8, 8);
  });
  assert.equal(resized.record.canvas.width, 8);
  const afterUndo = store.undo(record.id);
  assert.equal(afterUndo.record.canvas.width, 4);

  const before = record.canvas.cloneData();
  assert.throws(
    () =>
      store.mutate(record.id, "boom", (rec) => {
        rec.canvas.setPixel(1, 1, [...BLUE]);
        throw new Error("boom");
      }),
    /boom/,
  );
  assert.deepEqual(record.canvas.cloneData(), before);
  assert.equal(record.version, 2);
});

test("shiftRect moves opaque pixels, can clear or keep the source", () => {
  const canvas = new PixelCanvas(6, 4);
  canvas.fillRect(1, 1, 2, 1, [...RED]);

  const moved = shiftRect(canvas, { x: 1, y: 1, width: 2, height: 1 }, 2, 1, [0, 0, 0, 0]);
  assert.equal(moved.moved, 2);
  assert.equal(moved.cleared, 2);
  assert.deepEqual(canvas.getPixel(1, 1), [...TRANSPARENT]);
  assert.deepEqual(canvas.getPixel(3, 2), [...RED]);
  assert.deepEqual(canvas.getPixel(4, 2), [...RED]);

  const kept = shiftRect(canvas, { x: 3, y: 2, width: 2, height: 1 }, 0, 1, null);
  assert.equal(kept.moved, 2);
  assert.equal(kept.cleared, 0);
  assert.deepEqual(canvas.getPixel(3, 2), [...RED]);
  assert.deepEqual(canvas.getPixel(3, 3), [...RED]);

  const empty = shiftRect(canvas, { x: 0, y: 0, width: 3, height: 1 }, 0, 3, [0, 0, 0, 0]);
  assert.equal(empty.moved, 0);
  assert.throws(() => shiftRect(canvas, { x: 20, y: 20, width: 2, height: 2 }, 1, 0, null), /does not overlap/);
});

test("blendCanvas composites with opacity and checkerboard alternates", () => {
  const dst = new PixelCanvas(2, 1);
  const src = new PixelCanvas(2, 1, [255, 255, 255, 255]);
  blendCanvas(dst, src, 0, 0, 0.5);
  assert.deepEqual(dst.getPixel(0, 0), [255, 255, 255, 128]);

  const board = new PixelCanvas(4, 4);
  checkerboard(board, 2, [...RED], [...BLUE]);
  assert.deepEqual(board.getPixel(0, 0), [...RED]);
  assert.deepEqual(board.getPixel(2, 0), [...BLUE]);
  assert.deepEqual(board.getPixel(0, 2), [...BLUE]);
  assert.deepEqual(board.getPixel(2, 2), [...RED]);
});

test("buildSheet lays frames on a grid and can ghost the previous frame", () => {
  const red = new PixelCanvas(2, 2, [255, 0, 0, 255]);
  const blue = new PixelCanvas(2, 2, [0, 0, 255, 255]);

  const sheet = buildSheet(
    [
      { canvas: red, durationMs: 100 },
      { canvas: blue, durationMs: 100 },
    ],
    { columns: 2, scale: 2, gap: 1, background: [0, 0, 0, 0] },
  );
  assert.deepEqual(sheet.layout, {
    columns: 2,
    rows: 1,
    cellWidth: 4,
    cellHeight: 4,
    gap: 1,
    scale: 2,
    width: 9,
    height: 4,
  });
  assert.deepEqual(sheet.cells[1], { index: 1, x: 5, y: 0 });
  assert.deepEqual(sheet.canvas.getPixel(0, 0), [255, 0, 0, 255]);
  assert.deepEqual(sheet.canvas.getPixel(5, 0), [0, 0, 255, 255]);
  assert.deepEqual(sheet.canvas.getPixel(4, 0), [...TRANSPARENT]);

  const first = new PixelCanvas(2, 1);
  first.setPixel(0, 0, [...RED]);
  const ghosted = buildSheet(
    [
      { canvas: first, durationMs: 100 },
      { canvas: new PixelCanvas(2, 1), durationMs: 100 },
    ],
    { columns: 2, gap: 0, background: [0, 0, 0, 0], onionSkin: true, onionOpacity: 0.5 },
  );
  assert.deepEqual(ghosted.canvas.getPixel(2, 0), [255, 0, 0, 128]);

  assert.throws(
    () =>
      buildSheet([
        { canvas: new PixelCanvas(2, 2), durationMs: 100 },
        { canvas: new PixelCanvas(3, 3), durationMs: 100 },
      ]),
    /must match/,
  );
});

test("encodeGIF writes a looping GIF89a at the frame size", () => {
  const red = new PixelCanvas(4, 4, [255, 0, 0, 255]);
  const blue = new PixelCanvas(4, 4, [0, 0, 255, 255]);
  const gif = encodeGIF(
    [
      { canvas: red, durationMs: 100 },
      { canvas: blue, durationMs: 120 },
    ],
    true,
  );

  assert.equal(gif.toString("latin1", 0, 6), "GIF89a");
  assert.equal(gif.readUInt16LE(6), 4);
  assert.equal(gif.readUInt16LE(8), 4);
  assert.ok(gif.includes(Buffer.from("NETSCAPE2.0", "latin1")), "looping extension should be present");
  assert.equal(gif[gif.length - 1], 0x3b);
  assert.ok(gif.length > 50);
});

test("encodeAPNG emits acTL/fcTL/fdAT in order", () => {
  const chunkTypes = (buffer: Buffer): string[] => {
    const types: string[] = [];
    let offset = 8;
    while (offset + 8 <= buffer.length) {
      const length = buffer.readUInt32BE(offset);
      types.push(buffer.toString("latin1", offset + 4, offset + 8));
      offset += 12 + length;
    }
    return types;
  };

  const apng = encodeAPNG(
    [new PixelCanvas(2, 2, [255, 0, 0, 255]), new PixelCanvas(2, 2, [0, 0, 255, 255])],
    [100, 120],
    true,
  );
  assert.deepEqual([...apng.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.deepEqual(chunkTypes(apng), ["IHDR", "acTL", "fcTL", "IDAT", "fcTL", "fdAT", "IEND"]);
});

test("store frames: clone, insert, undo and per-frame durations", () => {
  const store = new CanvasStore();
  const record = store.create(2, 2, [0, 0, 0, 0], new Map(), {});
  assert.equal(record.frameCount, 1);
  assert.equal(record.durationMs, 100);

  const added = store.addFrame(record.id, { durationMs: 80 });
  assert.equal(added.record.frameCount, 2);
  assert.equal(added.record.activeFrame, 1);
  assert.equal(added.record.durationMs, 80);
  assert.equal(record.totalDurationMs, 180);

  store.mutate(record.id, "dot", (rec) => rec.canvas.setPixel(0, 0, [...RED]));
  const cloned = store.cloneFrame(record.id, { from: 1 });
  assert.equal(cloned.record.frameCount, 3);
  assert.equal(cloned.record.activeFrame, 2);
  assert.equal(cloned.record.durationMs, 80);
  assert.deepEqual(cloned.record.canvas.getPixel(0, 0), [...RED]);

  store.undo(record.id);
  assert.equal(record.frameCount, 2);
  store.undo(record.id);
  assert.deepEqual(record.frames[1]!.canvas.getPixel(0, 0), [...TRANSPARENT]);
  store.undo(record.id);
  assert.equal(record.frameCount, 1);

  const version = record.version;
  store.selectFrame(record.id, 0);
  assert.equal(record.version, version, "switching frames must not create an undo step");
  assert.equal(store.selectFrame(record.id, 0, 60).durationMs, 60);
  assert.equal(record.version, version + 1);

  assert.throws(() => store.addFrame(record.id, { at: 5 }), /out of range/);
  assert.throws(() => store.selectFrame(record.id, 3), /out of range/);
});

test("analysis: histogram, bounds, palette, regions, diff and lint", () => {
  const canvas = new PixelCanvas(8, 8);
  canvas.fillRect(1, 1, 3, 3, [...RED]);
  canvas.setPixel(5, 5, [...BLUE]);

  const histogram = colorHistogram(canvas);
  assert.equal(histogram[0]!.hex, "#FF0000");
  assert.equal(histogram[0]!.count, 9);
  const exact = extractPalette(canvas, 2);
  assert.equal(exact.length, 2);
  assert.deepEqual(exact[0], [...RED]);
  assert.deepEqual(exact[1], [...BLUE]);
  const merged = extractPalette(canvas, 1);
  assert.equal(merged.length, 1);
  assert.ok(merged[0]![0]! > merged[0]![2]!, "single-entry palette averages the red-dominant histogram");
  assert.deepEqual(opaqueBounds(canvas), { x: 1, y: 1, width: 5, height: 5 });

  const regions = connectedRegions(canvas, { minArea: 1 });
  assert.equal(regions.length, 2);
  assert.deepEqual(regions[0]!.area, 9);
  assert.deepEqual(regions[1]!.area, 1);

  const same = diffCanvases(canvas, canvas);
  assert.equal(same.changed, 0);
  const changed = new PixelCanvas(8, 8);
  changed.fillRect(1, 1, 3, 3, [...RED]);
  changed.setPixel(5, 5, [...RED]);
  const diff = diffCanvases(canvas, changed);
  assert.equal(diff.changed, 1);
  assert.deepEqual(diff.bbox, { x: 5, y: 5, width: 1, height: 1 });

  const issues = lintCanvas(canvas, { maxColors: 1, symmetry: "h" });
  assert.ok(issues.some((issue) => issue.type === "palette_overflow"));
  assert.ok(issues.some((issue) => issue.type === "isolated_pixels"));
  assert.ok(issues.some((issue) => issue.type === "asymmetry"));

  const histogram2 = colorHistogram(canvas);
  assert.equal(quantizeColors(histogram2, 1).length, 1);
});

test("ops: symmetry, ellipse, polygon, gradient, dither and region edits", () => {
  assert.deepEqual(mirrorPoint({ x: 1, y: 2 }, 8, 8, "both"), [
    { x: 1, y: 2 },
    { x: 6, y: 2 },
    { x: 1, y: 5 },
    { x: 6, y: 5 },
  ]);

  const canvas = new PixelCanvas(16, 16);
  drawEllipse(canvas, 8, 8, 4, 2, [...RED], true);
  assert.deepEqual(canvas.getPixel(8, 8), [...RED]);
  assert.deepEqual(canvas.getPixel(8, 10), [...RED]);
  assert.deepEqual(canvas.getPixel(8, 11), [...TRANSPARENT]);

  drawPolygon(
    canvas,
    [
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 0, y: 5 },
    ],
    [...BLUE],
    true,
  );
  assert.deepEqual(canvas.getPixel(1, 1), [...BLUE]);

  drawGradient(canvas, { x: 0, y: 0, width: 4, height: 1 }, [...RED], [...BLUE], "horizontal", false);
  assert.deepEqual(canvas.getPixel(0, 0), [...RED]);
  assert.deepEqual(canvas.getPixel(3, 0), [...BLUE]);

  const dithered = new PixelCanvas(4, 4);
  ditherRegion(dithered, { x: 0, y: 0, width: 4, height: 4 }, [...RED], [...BLUE], "checker", 0.5);
  assert.deepEqual(dithered.getPixel(0, 0), [...BLUE]);
  assert.deepEqual(dithered.getPixel(1, 0), [...RED]);

  const region = new PixelCanvas(4, 2);
  region.setPixel(0, 0, [...RED]);
  editRegion(region, { x: 0, y: 0, width: 2, height: 1 }, { op: "flip_h" });
  assert.deepEqual(region.getPixel(1, 0), [...RED]);
  editRegion(region, { x: 2, y: 0, width: 2, height: 1 }, { op: "fill", color: [...BLUE] });
  assert.deepEqual(region.getPixel(2, 0), [...BLUE]);

  const ramp = paletteRamp([128, 128, 128, 255], 5);
  assert.equal(ramp.length, 5);
  assert.ok(ramp[0]![0]! < ramp[4]![0]!);
});

test("alignFrames aligns feet and horizontal centres", () => {
  const first = new PixelCanvas(8, 8);
  first.fillRect(2, 2, 2, 2, [...RED]);
  const second = new PixelCanvas(8, 8);
  second.fillRect(4, 5, 2, 2, [...BLUE]);

  const aligned = alignFrames([first, second], "bottom");
  assert.deepEqual(aligned.offsets, [
    { frame: 0, dx: 1, dy: 3 },
    { frame: 1, dx: -1, dy: 0 },
  ]);
  assert.deepEqual(aligned.frames[0]!.getPixel(3, 5), [...RED]);
  assert.deepEqual(aligned.frames[1]!.getPixel(3, 5), [...BLUE]);
});

test("import helpers: box resize, background removal, split, trim and pad", () => {
  const red = new PixelCanvas(8, 8, [...RED]);
  const small = resizeBox(red, 4, 4);
  assert.equal(small.width, 4);
  assert.equal(small.height, 4);
  assert.deepEqual(small.getPixel(0, 0), [...RED]);

  const art = new PixelCanvas(5, 5, [0, 0, 0, 255]);
  art.fillRect(1, 1, 3, 3, [...RED]);
  art.setPixel(2, 2, [0, 0, 0, 255]);
  removeBackground(art, [0, 0, 0, 255], 0, true);
  assert.deepEqual(art.getPixel(0, 0), [...TRANSPARENT]);
  assert.deepEqual(art.getPixel(1, 1), [...RED]);
  assert.deepEqual(art.getPixel(2, 2), [0, 0, 0, 255], "interior same-colour pixels survive edges-only removal");

  const sheet = new PixelCanvas(4, 2);
  sheet.fillRect(0, 0, 2, 2, [...RED]);
  sheet.fillRect(2, 0, 2, 2, [...BLUE]);
  const frames = splitSpriteSheet(sheet, { frameWidth: 2, frameHeight: 2, columns: 2, rows: 1 });
  assert.equal(frames.length, 2);
  assert.deepEqual(frames[0]!.getPixel(0, 0), [...RED]);
  assert.deepEqual(frames[1]!.getPixel(0, 0), [...BLUE]);

  const padded = padCanvas(frames[0]!, 4, 4, 1, 1);
  assert.deepEqual(padded.getPixel(1, 1), [...RED]);
  const trimmed = trimCanvas(padded);
  assert.equal(trimmed.width, 2);
  assert.equal(trimmed.height, 2);
});

test("store: frame reorder/tags, undoTo, duplicate and project round-trip", async (t) => {
  const store = new CanvasStore();
  const record = store.create(4, 4, [0, 0, 0, 0], new Map(), {}, "hero");
  store.mutate(record.id, "dot", (rec) => rec.canvas.setPixel(0, 0, [...RED]));
  store.cloneFrame(record.id);
  store.setFrameTag(record.id, 1, "idle");
  store.setFrameDuration(record.id, 1, 250);
  store.moveFrame(record.id, 1, 0);
  assert.equal(record.frameTags[0], "idle");
  assert.equal(record.durationMs, 250);

  const undone = store.undoTo(record.id, { label: "set_frame_duration" });
  assert.equal(undone.reached, true);
  assert.equal(record.frameCount, 2);

  const duplicate = store.duplicate(record.id, "copy");
  assert.equal(duplicate.name, "copy");
  assert.equal(duplicate.frameCount, 2);
  assert.deepEqual(duplicate.canvas.getPixel(0, 0), [...RED]);

  const path = join(tmpdir(), `pixel-project-${process.pid}-${Date.now()}.json`);
  t.after(async () => {
    if (existsSync(path)) await unlink(path);
  });
  await store.saveProject(path, [record.id]);
  const other = new CanvasStore();
  const loaded = await other.loadProject(path, true);
  assert.equal(loaded.canvases.length, 1);
  assert.equal(loaded.canvases[0]!.name, "hero");
  assert.equal(loaded.canvases[0]!.frameCount, 2);
  assert.deepEqual(loaded.canvases[0]!.canvas.getPixel(0, 0), [...RED]);
});

test("stampCanvas copies with optional transparent skipping", () => {
  const dst = new PixelCanvas(3, 3);
  const src = new PixelCanvas(2, 2);
  src.setPixel(0, 0, [...RED]);
  assert.equal(stampCanvas(dst, src, 1, 1, true).drawn, 1);
  assert.deepEqual(dst.getPixel(1, 1), [...RED]);
  assert.deepEqual(dst.getPixel(2, 2), [...TRANSPARENT]);
});
