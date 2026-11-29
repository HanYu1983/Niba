import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, readdir, rm, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createPixelStudioServer } from "../src/server.js";

function textMeta(result: any): any {
  const item = (result.content ?? []).find((entry: any) => entry.type === "text");
  assert.ok(item, "expected a text content block");
  return JSON.parse(item.text);
}

function hasImage(result: any): boolean {
  return (result.content ?? []).some((entry: any) => entry.type === "image" && entry.mimeType === "image/png");
}

test("pixel studio MCP server end-to-end", async (t) => {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createPixelStudioServer();
  await server.connect(serverTransport);

  const client = new Client({ name: "pixel-studio-test", version: "1.0.0" });
  await client.connect(clientTransport);

  const exportedPath = join(tmpdir(), `pixel-studio-test-${process.pid}-${Date.now()}.png`);
  t.after(async () => {
    if (existsSync(exportedPath)) await unlink(exportedPath);
    await client.close().catch(() => {});
    await server.close().catch(() => {});
  });

  const toolList = await client.listTools();
  const names = toolList.tools.map((tool) => tool.name);
  for (const expected of [
    "create_canvas",
    "list_canvases",
    "get_info",
    "draw_pixels",
    "draw_shape",
    "transform_canvas",
    "get_pixels",
    "undo",
    "redo",
    "export_image",
    "view_image",
  ]) {
    assert.ok(names.includes(expected), `missing tool ${expected}`);
  }

  const created = await client.callTool({
    name: "create_canvas",
    arguments: {
      width: 16,
      height: 16,
      bg_color: "#ffffff",
      palette: { skin: "#ffcd75", ink: "#1a1c2c" },
      preview: true,
    },
  });
  assert.equal(created.isError, undefined);
  const createdMeta = textMeta(created);
  assert.equal(createdMeta.width, 16);
  assert.equal(createdMeta.version, 1);
  assert.deepEqual(createdMeta.palette.sort(), ["ink", "skin"]);
  assert.ok(hasImage(created), "create_canvas preview should return an image");
  assert.ok(existsSync(createdMeta.previewPath));
  const imageId = createdMeta.imageId as string;
  assert.match(imageId, /^img_[0-9a-f]{8}$/);

  const listing = await client.callTool({ name: "list_canvases", arguments: {} });
  assert.equal(textMeta(listing).count, 1);

  const drawn = await client.callTool({
    name: "draw_pixels",
    arguments: {
      image_id: imageId,
      ascii: {
        rows: ["XX.", "XXX"],
        legend: { X: "skin", ".": "transparent" },
        x: 2,
        y: 2,
      },
    },
  });
  const drawnMeta = textMeta(drawn);
  assert.equal(drawnMeta.drawn, 5);
  assert.equal(drawnMeta.version, 2);
  assert.equal(drawnMeta.skippedOutOfBounds, 0);

  const readBack = await client.callTool({
    name: "get_pixels",
    arguments: { image_id: imageId, x: 2, y: 2, width: 3, height: 2 },
  });
  const readMeta = textMeta(readBack);
  assert.deepEqual(readMeta.bbox, { x: 2, y: 2, width: 3, height: 2 });
  assert.equal(readMeta.transparentChar, ".");
  assert.deepEqual(readMeta.rows, ["001", "000"]);
  assert.equal(readMeta.legend["0"], "#FFCD75");
  assert.equal(readMeta.legend["1"], "#FFFFFF");
  assert.equal(readMeta.distinctColors, 2);

  const shaped = await client.callTool({
    name: "draw_shape",
    arguments: {
      image_id: imageId,
      shape: { kind: "line", x0: 0, y0: 15, x1: 15, y1: 0, color: "ink" },
    },
  });
  assert.equal(textMeta(shaped).version, 3);

  const transformed = await client.callTool({
    name: "transform_canvas",
    arguments: { image_id: imageId, ops: [{ op: "scale_nearest", factor: 2 }] },
  });
  const transformedMeta = textMeta(transformed);
  assert.equal(transformedMeta.width, 32);
  assert.equal(transformedMeta.height, 32);
  assert.equal(transformedMeta.version, 4);

  const undone = await client.callTool({ name: "undo", arguments: { image_id: imageId } });
  assert.equal(textMeta(undone).width, 16);
  assert.equal(textMeta(undone).version, 3);

  const redone = await client.callTool({ name: "redo", arguments: { image_id: imageId } });
  assert.equal(textMeta(redone).width, 32);
  assert.equal(textMeta(redone).version, 4);

  const viewed = await client.callTool({
    name: "view_image",
    arguments: { image_id: imageId, max_size: 64 },
  });
  assert.ok(hasImage(viewed));
  assert.ok(existsSync(textMeta(viewed).previewPath));

  const exported = await client.callTool({
    name: "export_image",
    arguments: { image_id: imageId, path: exportedPath },
  });
  const exportMeta = textMeta(exported);
  assert.equal(exportMeta.path, exportedPath);
  assert.equal(exportMeta.width, 32);
  assert.ok(exportMeta.bytes > 0);
  const png = await readFile(exportedPath);
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);

  const badColor = await client.callTool({
    name: "draw_pixels",
    arguments: { image_id: imageId, pixels: [{ x: 0, y: 0, color: "not-a-color" }] },
  });
  assert.equal(badColor.isError, true);

  const badCanvas = await client.callTool({
    name: "get_info",
    arguments: { image_id: "img_deadbeef" },
  });
  assert.equal(badCanvas.isError, true);
});

test("animation tools: frames, shift_rect, contact sheet and exports", async (t) => {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createPixelStudioServer();
  await server.connect(serverTransport);

  const client = new Client({ name: "pixel-studio-animation-test", version: "1.0.0" });
  await client.connect(clientTransport);

  const stamp = `${process.pid}-${Date.now()}`;
  const sheetPath = join(tmpdir(), `pixel-anim-sheet-${stamp}.png`);
  const gifPath = join(tmpdir(), `pixel-anim-${stamp}.gif`);
  const apngPath = join(tmpdir(), `pixel-anim-${stamp}.apng`);
  const framesDir = join(tmpdir(), `pixel-anim-frames-${stamp}`);
  t.after(async () => {
    for (const path of [sheetPath, gifPath, apngPath]) {
      if (existsSync(path)) await unlink(path);
    }
    await rm(framesDir, { recursive: true, force: true });
    await client.close().catch(() => {});
    await server.close().catch(() => {});
  });

  const names = (await client.listTools()).tools.map((tool) => tool.name);
  for (const expected of [
    "add_frame",
    "clone_frame",
    "select_frame",
    "shift_rect",
    "render_contact_sheet",
    "export_animation",
  ]) {
    assert.ok(names.includes(expected), `missing tool ${expected}`);
  }

  const created = await client.callTool({
    name: "create_canvas",
    arguments: { width: 8, height: 8, palette: { skin: "#ffcd75", ink: "#1a1c2c" } },
  });
  const imageId = textMeta(created).imageId as string;
  assert.equal(textMeta(created).frameCount, 1);

  const leg = await client.callTool({
    name: "draw_shape",
    arguments: {
      image_id: imageId,
      shape: { kind: "rect", x: 3, y: 5, width: 2, height: 2, color: "skin", fill: true },
    },
  });
  assert.equal(textMeta(leg).result.drawn, 4);

  const cloned = await client.callTool({
    name: "clone_frame",
    arguments: { image_id: imageId },
  });
  const clonedMeta = textMeta(cloned);
  assert.equal(clonedMeta.frameCount, 2);
  assert.equal(clonedMeta.activeFrame, 1);
  assert.equal(clonedMeta.frames[1].active, true);

  const shifted = await client.callTool({
    name: "shift_rect",
    arguments: { image_id: imageId, x: 3, y: 5, width: 2, height: 2, dx: 1, dy: 0 },
  });
  const shiftMeta = textMeta(shifted);
  assert.equal(shiftMeta.moved, 4);
  assert.equal(shiftMeta.cleared, 4);

  const added = await client.callTool({
    name: "add_frame",
    arguments: { image_id: imageId, duration_ms: 80 },
  });
  assert.equal(textMeta(added).frameCount, 3);
  assert.equal(textMeta(added).durationMs, 80);

  const beforeSelect = textMeta(added).version as number;
  const selected = await client.callTool({
    name: "select_frame",
    arguments: { image_id: imageId, index: 0 },
  });
  const selectMeta = textMeta(selected);
  assert.equal(selectMeta.activeFrame, 0);
  assert.equal(selectMeta.version, beforeSelect, "frame switching should not create an undo step");

  const info = await client.callTool({ name: "get_info", arguments: { image_id: imageId } });
  const infoMeta = textMeta(info);
  assert.equal(infoMeta.frames.length, 3);
  assert.equal(infoMeta.totalDurationMs, 100 + 100 + 80);

  const sheet = await client.callTool({
    name: "render_contact_sheet",
    arguments: { image_id: imageId, onion_skin: true },
  });
  const sheetMeta = textMeta(sheet);
  assert.ok(hasImage(sheet), "contact sheet should return an image");
  assert.equal(sheetMeta.layout.columns, 3);
  assert.ok(existsSync(sheetMeta.previewPath));

  const asciiSheet = await client.callTool({
    name: "get_pixels",
    arguments: { image_id: imageId, x: 3, y: 5, width: 4, height: 2 },
  });
  assert.equal(textMeta(asciiSheet).distinctColors, 1);

  const spriteSheet = await client.callTool({
    name: "export_animation",
    arguments: { image_id: imageId, format: "sprite_sheet", path: sheetPath, columns: 3, gap: 1, scale: 2 },
  });
  const spriteMeta = textMeta(spriteSheet);
  assert.equal(spriteMeta.sheetWidth, 3 * 16 + 2);
  assert.equal(spriteMeta.sheetHeight, 16);
  assert.deepEqual([...(await readFile(sheetPath)).subarray(0, 4)], [137, 80, 78, 71]);

  const gif = await client.callTool({
    name: "export_animation",
    arguments: { image_id: imageId, format: "gif", path: gifPath, scale: 4 },
  });
  assert.equal(textMeta(gif).bytes > 0, true);
  const gifBytes = await readFile(gifPath);
  assert.equal(gifBytes.toString("latin1", 0, 6), "GIF89a");

  const apng = await client.callTool({
    name: "export_animation",
    arguments: { image_id: imageId, format: "apng", path: apngPath },
  });
  assert.ok(textMeta(apng).bytes > 0);
  assert.ok((await readFile(apngPath)).toString("latin1").includes("acTL"));

  const sequence = await client.callTool({
    name: "export_animation",
    arguments: { image_id: imageId, format: "frames", path: framesDir },
  });
  const sequenceMeta = textMeta(sequence);
  assert.equal(sequenceMeta.files.length, 3);
  assert.deepEqual((await readdir(framesDir)).sort(), ["frame_00.png", "frame_01.png", "frame_02.png"]);

  const singleFrame = await client.callTool({
    name: "export_image",
    arguments: { image_id: imageId, frame: 1, path: `${sheetPath}.frame1.png` },
  });
  assert.equal(textMeta(singleFrame).frame, 1);
  await unlink(`${sheetPath}.frame1.png`);

  const badFrame = await client.callTool({
    name: "select_frame",
    arguments: { image_id: imageId, index: 9 },
  });
  assert.equal(badFrame.isError, true);
});

test("reference import, analysis, selection, project and atlas tools", async (t) => {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createPixelStudioServer();
  await server.connect(serverTransport);

  const client = new Client({ name: "pixel-studio-tools-test", version: "1.0.0" });
  await client.connect(clientTransport);

  const stamp = `${process.pid}-${Date.now()}`;
  const sourcePng = join(tmpdir(), `pixel-ref-${stamp}.png`);
  const sheetPng = join(tmpdir(), `pixel-sheet-${stamp}.png`);
  const atlasJson = join(tmpdir(), `pixel-atlas-${stamp}.json`);
  const atlasPng = atlasJson.replace(/\.json$/i, ".png");
  const projectJson = join(tmpdir(), `pixel-project-${stamp}.json`);
  const gifPath = join(tmpdir(), `pixel-pingpong-${stamp}.gif`);
  t.after(async () => {
    for (const path of [sourcePng, sheetPng, atlasJson, atlasPng, projectJson, gifPath]) {
      if (existsSync(path)) await unlink(path);
    }
    await client.close().catch(() => {});
    await server.close().catch(() => {});
  });

  const names = (await client.listTools()).tools.map((tool) => tool.name);
  for (const expected of [
    "import_image",
    "analyze_image",
    "extract_palette",
    "import_sprite_sheet",
    "edit_region",
    "recolor",
    "palette_ramp",
    "diff_frames",
    "lint",
    "delete_frame",
    "move_frame",
    "set_frame_duration",
    "set_frame_tag",
    "align_frames",
    "set_pivot",
    "set_palette_lock",
    "save_project",
    "load_project",
    "duplicate_canvas",
    "rename_canvas",
    "delete_canvas",
    "list_history",
    "undo_to",
  ]) {
    assert.ok(names.includes(expected), `missing tool ${expected}`);
  }

  const created = await client.callTool({
    name: "create_canvas",
    arguments: {
      width: 12,
      height: 12,
      bg_color: "#1a1c2c",
      palette: { ink: "#1a1c2c", skin: "#ffcd75" },
      name: "reference",
    },
  });
  const createdMeta = textMeta(created);
  assert.equal(createdMeta.name, "reference");
  assert.equal(createdMeta.paletteLocked, false);
  const referenceId = createdMeta.imageId as string;

  await client.callTool({
    name: "draw_pixels",
    arguments: {
      image_id: referenceId,
      ascii: { rows: ["XX.", "XXX", ".X."], legend: { X: "skin", ".": "transparent" }, x: 4, y: 4 },
    },
  });
  const exportedRef = await client.callTool({
    name: "export_image",
    arguments: { image_id: referenceId, path: sourcePng },
  });
  assert.equal(textMeta(exportedRef).path, sourcePng);

  const analyzed = await client.callTool({
    name: "analyze_image",
    arguments: { path: sourcePng, palette_size: 4, regions: true, ascii: true, preview: true },
  });
  const analyzedMeta = textMeta(analyzed);
  assert.equal(analyzedMeta.width, 12);
  assert.equal(analyzedMeta.height, 12);
  assert.ok(analyzedMeta.paletteHex.includes("#1A1C2C"));
  assert.ok(Array.isArray(analyzedMeta.regions));
  assert.ok(analyzedMeta.ascii.rows.length > 0);
  assert.ok(hasImage(analyzed));

  const paletteRes = await client.callTool({
    name: "extract_palette",
    arguments: { path: sourcePng, count: 2 },
  });
  assert.equal(textMeta(paletteRes).palette.length, 2);

  const imported = await client.callTool({
    name: "import_image",
    arguments: { path: sourcePng, max_size: 6, remove_bg: "auto", palette_size: 2, name: "draft", preview: true },
  });
  const importedMeta = textMeta(imported);
  assert.equal(importedMeta.width, 6);
  assert.equal(importedMeta.height, 6);
  assert.equal(importedMeta.name, "draft");
  assert.ok(importedMeta.palette.length <= 2);
  assert.equal(importedMeta.removedBackground, "#1A1C2C");
  assert.ok(hasImage(imported));
  const draftId = importedMeta.imageId as string;

  const locked = await client.callTool({
    name: "set_palette_lock",
    arguments: { image_id: draftId, locked: true },
  });
  assert.equal(textMeta(locked).paletteLocked, true);
  const lockedDraw = await client.callTool({
    name: "draw_pixels",
    arguments: { image_id: draftId, pixels: [{ x: 0, y: 0, color: "#0000ff" }] },
  });
  assert.equal(textMeta(lockedDraw).paletteLocked, true);
  const lockedRead = await client.callTool({
    name: "get_pixels",
    arguments: { image_id: draftId, x: 0, y: 0, width: 1, height: 1 },
  });
  const lockedReadMeta = textMeta(lockedRead);
  assert.equal(lockedReadMeta.distinctColors, 1);
  assert.notEqual(lockedReadMeta.legend["0"], "#0000FF");

  await client.callTool({ name: "set_palette_lock", arguments: { image_id: draftId, locked: false } });

  const ellipse = await client.callTool({
    name: "draw_shape",
    arguments: {
      image_id: draftId,
      shape: { kind: "ellipse", cx: 3, cy: 3, rx: 2, ry: 1, color: "#ffffff", fill: true },
      symmetry: "h",
    },
  });
  const ellipseMeta = textMeta(ellipse);
  assert.equal(ellipseMeta.kind, "ellipse");
  assert.equal(ellipseMeta.symmetry, "h");
  assert.equal(ellipseMeta.shapes, 2);
  assert.equal(ellipseMeta.results.length, 2);

  const polygon = await client.callTool({
    name: "draw_shape",
    arguments: {
      image_id: draftId,
      shape: { kind: "polygon", points: [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 2 }], color: "#ff00ff", fill: true },
    },
  });
  assert.equal(textMeta(polygon).kind, "polygon");

  const gradient = await client.callTool({
    name: "draw_shape",
    arguments: {
      image_id: draftId,
      shape: { kind: "gradient", x: 0, y: 0, width: 6, height: 6, from: "#000000", to: "#ffffff", direction: "radial", dither: true },
    },
  });
  assert.equal(textMeta(gradient).kind, "gradient");

  const dither = await client.callTool({
    name: "draw_shape",
    arguments: {
      image_id: draftId,
      shape: { kind: "dither", x: 0, y: 0, width: 4, height: 4, color_a: "#000000", color_b: "#ffffff", pattern: "bayer4", density: 0.4 },
    },
  });
  assert.equal(textMeta(dither).kind, "dither");

  const edited = await client.callTool({
    name: "edit_region",
    arguments: {
      image_id: draftId,
      x: 0,
      y: 0,
      width: 3,
      height: 3,
      ops: [{ op: "fill", color: "#112233" }, { op: "flip_h" }, { op: "outline", color: "#445566" }],
    },
  });
  const editedMeta = textMeta(edited);
  assert.equal(editedMeta.results.length, 1);
  assert.equal(editedMeta.results[0].length, 3);

  const recolored = await client.callTool({
    name: "recolor",
    arguments: { image_id: draftId, mapping: { "#112233": "#778899" }, all_frames: false },
  });
  assert.ok(textMeta(recolored).replaced >= 1);

  const ramp = await client.callTool({
    name: "palette_ramp",
    arguments: { base: "#804020", steps: 4, image_id: draftId, register: true, prefix: "wood" },
  });
  const rampMeta = textMeta(ramp);
  assert.equal(rampMeta.ramp.length, 4);
  assert.deepEqual(rampMeta.keys, ["wood0", "wood1", "wood2", "wood3"]);
  assert.ok(rampMeta.palette.includes("wood0"));

  const viewed = await client.callTool({
    name: "view_image",
    arguments: {
      image_id: draftId,
      region: { x: 0, y: 0, width: 4, height: 4 },
      grid: true,
      grid_size: 2,
      scale: 4,
    },
  });
  const viewedMeta = textMeta(viewed);
  assert.deepEqual(viewedMeta.region, { x: 0, y: 0, width: 4, height: 4 });
  assert.equal(viewedMeta.previewSize, "16x16");
  assert.ok(hasImage(viewed));

  const cloned1 = await client.callTool({ name: "clone_frame", arguments: { image_id: draftId } });
  assert.equal(textMeta(cloned1).frameCount, 2);
  await client.callTool({ name: "clone_frame", arguments: { image_id: draftId } });

  const tagged = await client.callTool({
    name: "set_frame_tag",
    arguments: { image_id: draftId, index: 1, tag: "idle" },
  });
  assert.equal(textMeta(tagged).tags["1"], "idle");

  const duration = await client.callTool({
    name: "set_frame_duration",
    arguments: { image_id: draftId, index: 1, duration_ms: 250 },
  });
  assert.equal(textMeta(duration).frames[1].durationMs, 250);

  const diff = await client.callTool({
    name: "diff_frames",
    arguments: { image_id: draftId, a: 0, b: 1, preview: true },
  });
  assert.equal(textMeta(diff).changed, 0);
  assert.ok(hasImage(diff));

  const moved = await client.callTool({
    name: "move_frame",
    arguments: { image_id: draftId, from: 2, to: 0 },
  });
  assert.equal(textMeta(moved).movedFrom, 2);
  assert.equal(textMeta(moved).frames.length, 3);

  const aligned = await client.callTool({
    name: "align_frames",
    arguments: { image_id: draftId, mode: "bottom" },
  });
  assert.equal(textMeta(aligned).offsets.length, 3);

  const linted = await client.callTool({
    name: "lint",
    arguments: { image_id: draftId, frame: 0, max_colors: 2, symmetry: "h" },
  });
  assert.ok(Array.isArray(textMeta(linted).issues));
  assert.equal(typeof textMeta(linted).clean, "boolean");

  const history = await client.callTool({ name: "list_history", arguments: { image_id: draftId } });
  assert.ok(textMeta(history).entries.length > 0);

  const undoneTo = await client.callTool({
    name: "undo_to",
    arguments: { image_id: draftId, label: "align_frames" },
  });
  assert.equal(textMeta(undoneTo).reached, true);

  const pivot = await client.callTool({
    name: "set_pivot",
    arguments: { image_id: draftId, pivot: { x: 3, y: 5 } },
  });
  assert.deepEqual(textMeta(pivot).pivot, { x: 3, y: 5 });

  const duplicate = await client.callTool({
    name: "duplicate_canvas",
    arguments: { image_id: draftId, name: "draft copy" },
  });
  const duplicateMeta = textMeta(duplicate);
  assert.equal(duplicateMeta.name, "draft copy");
  assert.deepEqual(duplicateMeta.pivot, { x: 3, y: 5 });
  const duplicateId = duplicateMeta.imageId as string;

  const renamed = await client.callTool({
    name: "rename_canvas",
    arguments: { image_id: duplicateId, name: "draft v2" },
  });
  assert.equal(textMeta(renamed).name, "draft v2");

  const deletedCanvas = await client.callTool({
    name: "delete_canvas",
    arguments: { image_id: duplicateId },
  });
  assert.equal(textMeta(deletedCanvas).removed, true);

  const deletedFrame = await client.callTool({
    name: "delete_frame",
    arguments: { image_id: draftId, index: 2 },
  });
  const deletedFrameMeta = textMeta(deletedFrame);
  assert.equal(deletedFrameMeta.deletedFrame, 2);
  assert.equal(deletedFrameMeta.frames.length, 2);

  const saved = await client.callTool({ name: "save_project", arguments: { path: projectJson } });
  assert.ok(textMeta(saved).canvases >= 1);
  assert.ok(existsSync(projectJson));

  const loaded = await client.callTool({
    name: "load_project",
    arguments: { path: projectJson, replace: true },
  });
  const loadedMeta = textMeta(loaded);
  assert.equal(loadedMeta.replaced, true);
  assert.equal(loadedMeta.count, textMeta(saved).canvases);
  assert.ok(loadedMeta.canvases.some((entry: any) => entry.name === "draft"));

  const sheetExport = await client.callTool({
    name: "export_animation",
    arguments: { image_id: draftId, format: "sprite_sheet", path: sheetPng, columns: 2 },
  });
  assert.equal(textMeta(sheetExport).columns, 2);

  const sheetImport = await client.callTool({
    name: "import_sprite_sheet",
    arguments: {
      path: sheetPng,
      frame_width: importedMeta.width,
      frame_height: importedMeta.height,
      columns: 2,
      count: 2,
      name: "sliced",
    },
  });
  const sheetImportMeta = textMeta(sheetImport);
  assert.equal(sheetImportMeta.frameCount, 2);
  assert.equal(sheetImportMeta.name, "sliced");
  const slicedId = sheetImportMeta.imageId as string;

  const atlas = await client.callTool({
    name: "export_animation",
    arguments: { image_id: draftId, format: "atlas", path: atlasJson },
  });
  const atlasMeta = textMeta(atlas);
  assert.equal(atlasMeta.path, atlasJson);
  assert.equal(atlasMeta.imagePath, atlasPng);
  assert.ok(existsSync(atlasJson));
  assert.ok(existsSync(atlasPng));
  const atlasFile = JSON.parse(await readFile(atlasJson, "utf8"));
  assert.equal(atlasFile.frames.length, atlasMeta.frameCount);
  assert.equal(atlasFile.frameWidth, importedMeta.width);

  await client.callTool({ name: "clone_frame", arguments: { image_id: slicedId } });
  const pingPong = await client.callTool({
    name: "export_animation",
    arguments: { image_id: slicedId, format: "gif", path: gifPath, ping_pong: true },
  });
  assert.equal(textMeta(pingPong).pingPong, true);
  assert.equal(textMeta(pingPong).frameCount, 4);
  assert.ok((await readFile(gifPath)).toString("latin1", 0, 6) === "GIF89a");
});
