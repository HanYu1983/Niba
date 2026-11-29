import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { RGBA } from "../core/color.js";
import { PixelCanvas } from "../core/pixelCanvas.js";
import { encodePNG, makePreview, PreviewResult } from "../io/codec.js";

export const MAX_DIMENSION = 1024;
export const MAX_CANVASES = 16;
export const MAX_FRAMES = 64;
export const MAX_FRAME_BYTES = 64 * 1024 * 1024;
export const DEFAULT_FRAME_MS = 100;
export const MAX_FRAME_MS = 10000;
export const UNDO_DEPTH = 24;
export const HISTORY_BYTE_BUDGET = 48 * 1024 * 1024;
export const PREVIEW_DIR = join(tmpdir(), "mcp-pixel-studio");

export interface Frame {
  canvas: PixelCanvas;
  durationMs: number;
}

interface FrameState {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  durationMs: number;
}

interface Snapshot {
  version: number;
  frames: FrameState[];
  activeFrame: number;
  label: string;
}

export interface Pivot {
  x: number;
  y: number;
}

function trimToBudget(history: Snapshot[]): void {
  const bytes = (snapshot: Snapshot) => {
    let total = 0;
    for (const frame of snapshot.frames) total += frame.data.byteLength;
    return total;
  };
  while (history.length > 1) {
    let total = 0;
    for (const snapshot of history) total += bytes(snapshot);
    if (total <= HISTORY_BYTE_BUDGET) return;
    history.shift();
  }
}

/**
 * One addressable image: a list of equally sized frames sharing a single named
 * palette. `canvas` always points at the active frame so existing drawing code
 * keeps working unchanged.
 */
export class CanvasRecord {
  readonly id: string;
  readonly createdAt: Date;
  name?: string;
  version = 1;
  frames: Frame[];
  activeFrame = 0;
  palette: Map<string, RGBA>;
  paletteSource: Record<string, unknown>;
  background: RGBA;
  paletteLocked = false;
  pivot?: Pivot;
  frameTags: Record<number, string> = {};
  history: Snapshot[] = [];
  redoStack: Snapshot[] = [];

  constructor(
    id: string,
    width: number,
    height: number,
    background: RGBA,
    palette: Map<string, RGBA>,
    paletteSource: Record<string, unknown>,
    name?: string,
  ) {
    this.id = id;
    this.createdAt = new Date();
    this.name = name;
    this.background = [...background] as RGBA;
    this.palette = palette;
    this.paletteSource = paletteSource;
    this.frames = [{ canvas: new PixelCanvas(width, height, background), durationMs: DEFAULT_FRAME_MS }];
  }

  get canvas(): PixelCanvas {
    return this.frames[this.activeFrame]!.canvas;
  }

  set canvas(value: PixelCanvas) {
    this.frames[this.activeFrame]!.canvas = value;
  }

  get durationMs(): number {
    return this.frames[this.activeFrame]!.durationMs;
  }

  set durationMs(ms: number) {
    this.frames[this.activeFrame]!.durationMs = ms;
  }

  get frameCount(): number {
    return this.frames.length;
  }

  get totalDurationMs(): number {
    return this.frames.reduce((sum, frame) => sum + frame.durationMs, 0);
  }
}

export interface PreviewFile extends PreviewResult {
  path: string;
}

export interface AddFrameOptions {
  at?: number;
  durationMs?: number;
  background?: RGBA;
  activate?: boolean;
}

export interface CloneFrameOptions {
  from?: number;
  at?: number;
  durationMs?: number;
  activate?: boolean;
}

export interface SerializedFrame {
  data: string;
  durationMs: number;
}

export interface SerializedCanvas {
  id: string;
  name?: string;
  width: number;
  height: number;
  background: RGBA;
  palette: Array<[string, RGBA]>;
  paletteSource: Record<string, unknown>;
  paletteLocked: boolean;
  pivot?: Pivot;
  activeFrame: number;
  frameTags: Record<string, string>;
  frames: SerializedFrame[];
  createdAt: string;
  version: number;
}

export interface ProjectFile {
  format: "mcp-pixel-studio-project";
  version: 1;
  createdAt: string;
  canvases: SerializedCanvas[];
}

function captureFrame(frame: Frame): FrameState {
  return {
    width: frame.canvas.width,
    height: frame.canvas.height,
    data: frame.canvas.cloneData(),
    durationMs: frame.durationMs,
  };
}

function restoreFrame(state: FrameState): Frame {
  const canvas = new PixelCanvas(1, 1);
  canvas.restoreState(state.width, state.height, state.data);
  return { canvas, durationMs: state.durationMs };
}

function copyCanvas(source: PixelCanvas): PixelCanvas {
  const copy = new PixelCanvas(1, 1);
  copy.restoreState(source.width, source.height, source.cloneData());
  return copy;
}

function newId(existing: ReadonlyMap<string, CanvasRecord>): string {
  let id = `img_${randomBytes(4).toString("hex")}`;
  while (existing.has(id)) id = `img_${randomBytes(4).toString("hex")}`;
  return id;
}

export class CanvasStore {
  private records = new Map<string, CanvasRecord>();

  create(
    width: number,
    height: number,
    background: RGBA,
    palette: Map<string, RGBA>,
    paletteSource: Record<string, unknown>,
    name?: string,
  ): CanvasRecord {
    if (width < 1 || height < 1 || width > MAX_DIMENSION || height > MAX_DIMENSION) {
      throw new Error(`Canvas size must be between 1x1 and ${MAX_DIMENSION}x${MAX_DIMENSION}, got ${width}x${height}.`);
    }
    this.assertCapacity(1);

    const record = new CanvasRecord(newId(this.records), width, height, background, new Map(palette), {
      ...paletteSource,
    }, name);
    this.records.set(record.id, record);
    return record;
  }

  createFromCanvas(
    canvas: PixelCanvas,
    background: RGBA,
    palette: Map<string, RGBA>,
    paletteSource: Record<string, unknown>,
    name?: string,
  ): CanvasRecord {
    const record = this.create(canvas.width, canvas.height, background, palette, paletteSource, name);
    record.frames[0]!.canvas = canvas;
    return record;
  }

  createFromFrames(
    frames: PixelCanvas[],
    background: RGBA,
    palette: Map<string, RGBA>,
    paletteSource: Record<string, unknown>,
    name?: string,
    durationMs = DEFAULT_FRAME_MS,
  ): CanvasRecord {
    if (frames.length === 0) throw new Error("At least one frame is required.");
    if (frames.length > MAX_FRAMES) throw new Error(`Frame limit reached (${MAX_FRAMES}).`);
    const width = frames[0]!.width;
    const height = frames[0]!.height;
    for (let i = 1; i < frames.length; i++) {
      if (frames[i]!.width !== width || frames[i]!.height !== height) {
        throw new Error(`Frame ${i} is a different size; all frames must match.`);
      }
    }
    const record = this.create(width, height, background, palette, paletteSource, name);
    record.frames = frames.map((canvas) => ({ canvas, durationMs }));
    record.activeFrame = 0;
    return record;
  }

  get(id: string): CanvasRecord {
    const record = this.records.get(id);
    if (record) return record;
    const active = [...this.records.keys()];
    throw new Error(
      `Unknown image_id "${id}". Active canvases: ${active.length ? active.join(", ") : "none - call create_canvas first"}.`,
    );
  }

  has(id: string): boolean {
    return this.records.has(id);
  }

  list(): CanvasRecord[] {
    return [...this.records.values()];
  }

  duplicate(id: string, name?: string): CanvasRecord {
    const source = this.get(id);
    this.assertCapacity(1);
    const record = new CanvasRecord(
      newId(this.records),
      source.canvas.width,
      source.canvas.height,
      source.background,
      new Map(source.palette),
      { ...source.paletteSource },
      name ?? (source.name ? `${source.name} copy` : undefined),
    );
    record.frames = source.frames.map((frame) => ({
      canvas: copyCanvas(frame.canvas),
      durationMs: frame.durationMs,
    }));
    record.activeFrame = source.activeFrame;
    record.paletteLocked = source.paletteLocked;
    record.pivot = source.pivot ? { ...source.pivot } : undefined;
    record.frameTags = { ...source.frameTags };
    this.records.set(record.id, record);
    return record;
  }

  rename(id: string, name: string | null): CanvasRecord {
    const record = this.get(id);
    record.name = name && name.trim() ? name.trim() : undefined;
    return record;
  }

  remove(id: string): boolean {
    this.get(id);
    return this.records.delete(id);
  }

  clear(): void {
    this.records.clear();
  }

  private assertCapacity(adding: number): void {
    if (this.records.size + adding > MAX_CANVASES) {
      throw new Error(
        `Canvas limit reached (${MAX_CANVASES}). Reuse an existing image_id, delete one with delete_canvas, or restart the MCP server to clear the store.`,
      );
    }
  }

  /**
   * Run a mutation with an undo checkpoint covering every frame. On error the
   * record is restored and no history entry or version bump is kept.
   */
  mutate<T>(id: string, label: string, fn: (record: CanvasRecord) => T): { result: T; record: CanvasRecord } {
    const record = this.get(id);
    const snapshot: Snapshot = {
      version: record.version,
      frames: record.frames.map(captureFrame),
      activeFrame: record.activeFrame,
      label,
    };

    let result: T;
    try {
      result = fn(record);
    } catch (error) {
      this.restoreFrom(record, snapshot);
      throw error;
    }

    record.history.push(snapshot);
    if (record.history.length > UNDO_DEPTH) record.history.shift();
    trimToBudget(record.history);
    record.redoStack.length = 0;
    record.version += 1;
    return { result, record };
  }

  private restoreFrom(record: CanvasRecord, snapshot: Snapshot): void {
    record.frames = snapshot.frames.map(restoreFrame);
    record.activeFrame = Math.min(snapshot.activeFrame, record.frames.length - 1);
    record.version = snapshot.version;
  }

  undo(id: string, steps = 1): { record: CanvasRecord; labels: string[] } {
    const record = this.get(id);
    if (record.history.length === 0) {
      throw new Error(`Canvas ${id} has no undo history (version ${record.version}).`);
    }

    const labels: string[] = [];
    const count = Math.min(Math.max(1, Math.floor(steps)), record.history.length);
    for (let i = 0; i < count; i++) {
      const snapshot = record.history.pop()!;
      labels.push(snapshot.label);
      record.redoStack.push({
        version: record.version,
        frames: record.frames.map(captureFrame),
        activeFrame: record.activeFrame,
        label: snapshot.label,
      });
      this.restoreFrom(record, snapshot);
    }
    if (record.redoStack.length > UNDO_DEPTH) {
      record.redoStack.splice(0, record.redoStack.length - UNDO_DEPTH);
    }
    trimToBudget(record.redoStack);
    return { record, labels };
  }

  redo(id: string, steps = 1): { record: CanvasRecord; labels: string[] } {
    const record = this.get(id);
    if (record.redoStack.length === 0) {
      throw new Error(`Canvas ${id} has no redo history.`);
    }

    const labels: string[] = [];
    const count = Math.min(Math.max(1, Math.floor(steps)), record.redoStack.length);
    for (let i = 0; i < count; i++) {
      const snapshot = record.redoStack.pop()!;
      labels.push(snapshot.label);
      record.history.push({
        version: record.version,
        frames: record.frames.map(captureFrame),
        activeFrame: record.activeFrame,
        label: snapshot.label,
      });
      this.restoreFrom(record, snapshot);
    }
    if (record.history.length > UNDO_DEPTH) {
      record.history.splice(0, record.history.length - UNDO_DEPTH);
    }
    trimToBudget(record.history);
    return { record, labels };
  }

  /** Undo repeatedly until the given label has been undone (or the target version is reached). */
  undoTo(
    id: string,
    target: { label?: string; version?: number },
  ): { record: CanvasRecord; labels: string[]; reached: boolean } {
    const record = this.get(id);
    const labels: string[] = [];
    let reached = false;
    while (record.history.length > 0) {
      const next = record.history[record.history.length - 1]!;
      if (target.version !== undefined && next.version < target.version) break;
      const { labels: undone } = this.undo(id, 1);
      labels.push(...undone);
      if (target.label !== undefined && undone[0] === target.label) {
        reached = true;
        break;
      }
      if (target.version !== undefined && record.version <= target.version) {
        reached = true;
        break;
      }
    }
    return { record, labels, reached };
  }

  history(id: string): { currentVersion: number; entries: Array<{ version: number; label: string }> } {
    const record = this.get(id);
    return {
      currentVersion: record.version,
      entries: record.history.map((snapshot) => ({ version: snapshot.version, label: snapshot.label })),
    };
  }

  addFrame(id: string, options: AddFrameOptions = {}): { record: CanvasRecord; index: number } {
    const { result, record } = this.mutate(id, "add_frame", (rec) => {
      const index = this.resolveInsertIndex(rec, options.at);
      this.assertFrameBudget(rec, 1);
      rec.frames.splice(index, 0, {
        canvas: new PixelCanvas(rec.canvas.width, rec.canvas.height, options.background ?? rec.background),
        durationMs: options.durationMs ?? DEFAULT_FRAME_MS,
      });
      rec.frameTags = shiftTags(rec.frameTags, index, 1);
      if (options.activate ?? true) rec.activeFrame = index;
      return index;
    });
    return { record, index: result };
  }

  cloneFrame(id: string, options: CloneFrameOptions = {}): { record: CanvasRecord; index: number } {
    const { result, record } = this.mutate(id, "clone_frame", (rec) => {
      const sourceIndex = options.from ?? rec.activeFrame;
      const source = rec.frames[sourceIndex];
      if (!source) {
        throw new Error(`Frame ${sourceIndex} does not exist; this canvas has frames 0..${rec.frameCount - 1}.`);
      }
      const index = this.resolveInsertIndex(rec, options.at ?? sourceIndex + 1);
      this.assertFrameBudget(rec, 1);
      rec.frames.splice(index, 0, { canvas: copyCanvas(source.canvas), durationMs: options.durationMs ?? source.durationMs });
      rec.frameTags = shiftTags(rec.frameTags, index, 1);
      if (options.activate ?? true) rec.activeFrame = index;
      return index;
    });
    return { record, index: result };
  }

  deleteFrame(id: string, index: number): CanvasRecord {
    return this.mutate(id, "delete_frame", (rec) => {
      this.assertFrameIndex(rec, index);
      if (rec.frameCount <= 1) throw new Error("A canvas must keep at least one frame.");
      rec.frames.splice(index, 1);
      rec.frameTags = shiftTags(rec.frameTags, index, -1, index);
      if (rec.activeFrame >= rec.frameCount) rec.activeFrame = rec.frameCount - 1;
      else if (rec.activeFrame > index) rec.activeFrame -= 1;
    }).record;
  }

  moveFrame(id: string, from: number, to: number): CanvasRecord {
    return this.mutate(id, "move_frame", (rec) => {
      this.assertFrameIndex(rec, from);
      if (!Number.isInteger(to) || to < 0 || to >= rec.frameCount) {
        throw new Error(`Target frame ${to} is out of range; use 0..${rec.frameCount - 1}.`);
      }
      if (from === to) return;
      const [frame] = rec.frames.splice(from, 1);
      rec.frames.splice(to, 0, frame!);

      const tagList = rec.frames.map((_, i) => rec.frameTags[i] ?? null);
      const [tag] = tagList.splice(from, 1);
      tagList.splice(to, 0, tag ?? null);
      rec.frameTags = {};
      tagList.forEach((value, i) => {
        if (value) rec.frameTags[i] = value;
      });

      if (rec.activeFrame === from) rec.activeFrame = to;
      else if (from < rec.activeFrame && to >= rec.activeFrame) rec.activeFrame -= 1;
      else if (from > rec.activeFrame && to <= rec.activeFrame) rec.activeFrame += 1;
    }).record;
  }

  setFrameTag(id: string, index: number, tag: string | null): CanvasRecord {
    return this.mutate(id, "set_frame_tag", (rec) => {
      this.assertFrameIndex(rec, index);
      if (tag && tag.trim()) rec.frameTags[index] = tag.trim();
      else delete rec.frameTags[index];
    }).record;
  }

  selectFrame(id: string, index: number, durationMs?: number): CanvasRecord {
    const record = this.get(id);
    this.assertFrameIndex(record, index);
    if (durationMs === undefined) {
      record.activeFrame = index;
      return record;
    }
    return this.mutate(id, "select_frame", (rec) => {
      rec.activeFrame = index;
      rec.frames[index]!.durationMs = durationMs;
    }).record;
  }

  setFrameDuration(id: string, index: number, durationMs: number): CanvasRecord {
    const record = this.get(id);
    this.assertFrameIndex(record, index);
    return this.mutate(id, "set_frame_duration", (rec) => {
      rec.frames[index]!.durationMs = durationMs;
    }).record;
  }

  setPivot(id: string, pivot: Pivot | null): CanvasRecord {
    return this.mutate(id, "set_pivot", (rec) => {
      rec.pivot = pivot ? { x: pivot.x, y: pivot.y } : undefined;
    }).record;
  }

  setPaletteLocked(id: string, locked: boolean): CanvasRecord {
    return this.mutate(id, "set_palette_lock", (rec) => {
      rec.paletteLocked = locked;
    }).record;
  }

  private assertFrameIndex(record: CanvasRecord, index: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= record.frameCount) {
      throw new Error(`Frame index ${index} is out of range; this canvas has frames 0..${record.frameCount - 1}.`);
    }
  }

  private resolveInsertIndex(record: CanvasRecord, at?: number): number {
    const index = at ?? record.frameCount;
    if (!Number.isInteger(index) || index < 0 || index > record.frameCount) {
      throw new Error(`Insert position ${index} is out of range; use 0..${record.frameCount} (${record.frameCount} = append).`);
    }
    return index;
  }

  private assertFrameBudget(record: CanvasRecord, adding: number): void {
    if (record.frameCount + adding > MAX_FRAMES) {
      throw new Error(`Frame limit reached (${MAX_FRAMES}). Remove frames or start a new canvas.`);
    }
    let bytes = 0;
    for (const frame of record.frames) bytes += frame.canvas.data.byteLength;
    const frameBytes = record.canvas.width * record.canvas.height * 4 * adding;
    if (bytes + frameBytes > MAX_FRAME_BYTES) {
      throw new Error(
        `Adding a frame would exceed the per-canvas frame budget (${Math.round(MAX_FRAME_BYTES / 1024 / 1024)} MB). ` +
          "Use a smaller canvas or fewer frames.",
      );
    }
  }

  async savePreview(record: CanvasRecord, maxSize: number): Promise<PreviewFile> {
    const preview = makePreview(record.canvas, maxSize);
    await mkdir(PREVIEW_DIR, { recursive: true });
    const path = join(PREVIEW_DIR, `${record.id}-v${record.version}.png`);
    await writeFile(path, preview.png);
    return { ...preview, path };
  }

  async saveCanvasPreview(canvas: PixelCanvas, maxSize: number, name: string): Promise<PreviewFile> {
    const preview = makePreview(canvas, maxSize);
    await mkdir(PREVIEW_DIR, { recursive: true });
    const path = join(PREVIEW_DIR, `${name}.png`);
    await writeFile(path, preview.png);
    return { ...preview, path };
  }

  async saveExactPreview(canvas: PixelCanvas, name: string): Promise<PreviewFile> {
    const png = encodePNG(canvas);
    await mkdir(PREVIEW_DIR, { recursive: true });
    const path = join(PREVIEW_DIR, `${name}.png`);
    await writeFile(path, png);
    return { png, width: canvas.width, height: canvas.height, scaleFactor: 1, path };
  }

  serialize(ids?: string[]): ProjectFile {
    const selected = ids && ids.length > 0 ? ids.map((id) => this.get(id)) : this.list();
    return {
      format: "mcp-pixel-studio-project",
      version: 1,
      createdAt: new Date().toISOString(),
      canvases: selected.map(serializeCanvas),
    };
  }

  async saveProject(path: string, ids?: string[]): Promise<{ path: string; canvases: number; bytes: number }> {
    const project = this.serialize(ids);
    const json = JSON.stringify(project);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, json, "utf8");
    return { path, canvases: project.canvases.length, bytes: Buffer.byteLength(json) };
  }

  async loadProject(path: string, replace = false): Promise<{ canvases: CanvasRecord[]; replaced: boolean }> {
    const json = await readFile(path, "utf8");
    const parsed = JSON.parse(json) as Partial<ProjectFile>;
    if (parsed.format !== "mcp-pixel-studio-project" || parsed.version !== 1 || !Array.isArray(parsed.canvases)) {
      throw new Error(`"${path}" is not an mcp-pixel-studio project file.`);
    }
    if (replace) this.records.clear();
    this.assertCapacity(parsed.canvases.length);

    const restored: CanvasRecord[] = [];
    for (const data of parsed.canvases) {
      const record = deserializeCanvas(data, this.records);
      this.records.set(record.id, record);
      restored.push(record);
    }
    return { canvases: restored, replaced: replace };
  }
}

function shiftTags(
  tags: Record<number, string>,
  index: number,
  delta: number,
  removeAt?: number,
): Record<number, string> {
  const next: Record<number, string> = {};
  for (const [key, value] of Object.entries(tags)) {
    const position = Number(key);
    if (removeAt !== undefined && position === removeAt) continue;
    const shifted = position >= index ? position + delta : position;
    if (shifted >= 0) next[shifted] = value;
  }
  return next;
}

function serializeCanvas(record: CanvasRecord): SerializedCanvas {
  return {
    id: record.id,
    name: record.name,
    width: record.canvas.width,
    height: record.canvas.height,
    background: [...record.background] as RGBA,
    palette: [...record.palette.entries()].map(([key, value]) => [key, [...value] as RGBA]),
    paletteSource: { ...record.paletteSource },
    paletteLocked: record.paletteLocked,
    pivot: record.pivot ? { ...record.pivot } : undefined,
    activeFrame: record.activeFrame,
    frameTags: Object.fromEntries(Object.entries(record.frameTags).map(([key, value]) => [key, value])),
    frames: record.frames.map((frame) => ({
      data: Buffer.from(frame.canvas.data.buffer, frame.canvas.data.byteOffset, frame.canvas.data.byteLength).toString(
        "base64",
      ),
      durationMs: frame.durationMs,
    })),
    createdAt: record.createdAt.toISOString(),
    version: record.version,
  };
}

function deserializeCanvas(data: SerializedCanvas, existing: ReadonlyMap<string, CanvasRecord>): CanvasRecord {
  if (!data || typeof data !== "object") throw new Error("Invalid canvas entry in project file.");
  const width = Number(data.width);
  const height = Number(data.height);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new Error(`Invalid canvas size ${String(data.width)}x${String(data.height)} in project file.`);
  }
  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    throw new Error(`Canvas ${width}x${height} exceeds the ${MAX_DIMENSION}px limit.`);
  }
  if (!Array.isArray(data.frames) || data.frames.length === 0) {
    throw new Error("A project canvas needs at least one frame.");
  }
  if (data.frames.length > MAX_FRAMES) throw new Error(`A project canvas has more than ${MAX_FRAMES} frames.`);

  const palette = new Map<string, RGBA>();
  for (const entry of data.palette ?? []) {
    if (!Array.isArray(entry) || entry.length !== 2) continue;
    const [key, value] = entry;
    if (typeof key !== "string" || !Array.isArray(value) || value.length !== 4) continue;
    palette.set(key, [Number(value[0]), Number(value[1]), Number(value[2]), Number(value[3])] as RGBA);
  }

  let id = typeof data.id === "string" && data.id ? data.id : newId(existing);
  if (existing.has(id)) id = newId(existing);

  const record = new CanvasRecord(
    id,
    width,
    height,
    (data.background ?? [0, 0, 0, 0]) as RGBA,
    palette,
    data.paletteSource ?? {},
    data.name,
  );
  record.frames = data.frames.map((frame, index) => {
    const buffer = Buffer.from(frame.data, "base64");
    if (buffer.byteLength !== width * height * 4) {
      throw new Error(
        `Frame ${index} has ${buffer.byteLength} bytes; expected ${width * height * 4} for ${width}x${height}.`,
      );
    }
    const canvas = new PixelCanvas(1, 1);
    const bytes = new Uint8ClampedArray(buffer.byteLength);
    bytes.set(buffer);
    canvas.restoreState(width, height, bytes);
    return { canvas, durationMs: Number(frame.durationMs) || DEFAULT_FRAME_MS };
  });
  record.activeFrame = Math.max(0, Math.min(record.frames.length - 1, Number(data.activeFrame) || 0));
  record.paletteLocked = Boolean(data.paletteLocked);
  record.pivot = data.pivot ? { x: Number(data.pivot.x), y: Number(data.pivot.y) } : undefined;
  record.frameTags = {};
  for (const [key, value] of Object.entries(data.frameTags ?? {})) {
    const index = Number(key);
    if (Number.isInteger(index) && index >= 0 && index < record.frames.length && typeof value === "string") {
      record.frameTags[index] = value;
    }
  }
  record.version = Number(data.version) || 1;
  return record;
}
