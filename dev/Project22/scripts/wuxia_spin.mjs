// Generates a 4-frame wuxia sword-draw spin animation through the pixel-studio MCP server.
// Run from the project root: node scripts/wuxia_spin.mjs
import { resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const W = 64;
const H = 64;
const OUT_DIR = resolve("doc");

const LEGEND = {
  ".": "transparent",
  k: "#14121C",
  h: "#241A2E",
  H: "#4A3A5E",
  s: "#F2C49B",
  S: "#D19A72",
  w: "#F2EAD8",
  W: "#CFC4AE",
  b: "#3B6FC4",
  B: "#24457F",
  r: "#C8323C",
  R: "#7E1B24",
  g: "#E8B13A",
  G: "#A8761F",
  t: "#DCE8F5",
  T: "#93A8BD",
  c: "#8FE6FF",
  C: "#EAFFFF",
  f: "#241F30",
  F: "#38324A",
};

const palette = Object.fromEntries(Object.entries(LEGEND).filter(([key]) => key !== "."));

const G = () => Array.from({ length: H }, () => Array(W).fill("."));
const P = (g, x, y, c) => {
  x = Math.round(x);
  y = Math.round(y);
  if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = c;
};
const R = (g, x, y, w, h, c) => {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) P(g, x + i, y + j, c);
};
const L = (g, x0, y0, x1, y1, c) => {
  x0 = Math.round(x0);
  y0 = Math.round(y0);
  x1 = Math.round(x1);
  y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  for (;;) {
    P(g, x0, y0, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
  }
};
const E = (g, cx, cy, rx, ry, c) => {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny <= 1) P(g, x, y, c);
    }
  }
};
const POLY = (g, pts, c) => {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) {
        xs.push(a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y));
      }
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      for (let x = Math.ceil(xs[i]); x <= Math.floor(xs[i + 1]); x++) P(g, x, y, c);
    }
  }
};
const OUTLINE = (g, c = "k") => {
  const out = g.map((row) => row.slice());
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (g[y][x] !== ".") continue;
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          if (g[ny][nx] !== "." && g[ny][nx] !== c) {
            near = true;
            break;
          }
        }
      }
      if (near) out[y][x] = c;
    }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g[y][x] = out[y][x];
};
const COMP = (dst, src) => {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (src[y][x] !== ".") dst[y][x] = src[y][x];
};
const ARC = (g, cx, cy, rx, ry, a0, a1, color, step = 1) => {
  for (let a = a0; a <= a1; a += step) {
    const r = (a * Math.PI) / 180;
    P(g, cx + Math.cos(r) * rx, cy + Math.sin(r) * ry, color);
  }
};
const BAND = (g, cx, cy, rx, ry, radii, a0, a1, color, step = 1) => {
  for (const radius of radii) ARC(g, cx, cy, rx * radius, ry * radius, a0, a1, color, step);
};
const QBEZ = (g, x0, y0, cx, cy, x1, y1, color, dash = 3, gap = 2) => {
  const steps = 120;
  for (let i = 0; i <= steps; i++) {
    if (i % (dash + gap) >= dash) continue;
    const t = i / steps;
    const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1;
    const y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1;
    P(g, x, y, color);
  }
};
const CRESCENT = (g, cx, cy, rx, ry, r0, r1, amax, color) => {
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const r = Math.sqrt(nx * nx + ny * ny);
      if (r < r0 || r > r1) continue;
      const ang = (Math.atan2(ny, nx) * 180) / Math.PI;
      if (Math.abs(ang) > amax) continue;
      P(g, x, y, color);
    }
  }
};

const ground = (scene) => {
  E(scene, 32, 55, 17, 5, "f");
  E(scene, 32, 54, 15, 3, "F");
};

// ---------------------------------------------------------------- frame 0
function frame0() {
  const s = G();
  // head (front)
  E(s, 32, 20, 10, 10, "h");
  E(s, 32, 22, 7, 7, "s");
  R(s, 24, 12, 17, 5, "h");
  POLY(s, [{ x: 23, y: 17 }, { x: 29, y: 17 }, { x: 26, y: 21 }], "h");
  POLY(s, [{ x: 40, y: 17 }, { x: 34, y: 17 }, { x: 37, y: 21 }], "h");
  R(s, 23, 18, 2, 8, "h");
  R(s, 40, 18, 2, 8, "h");
  E(s, 32, 10, 4, 4, "h");
  R(s, 30, 13, 5, 2, "g");
  R(s, 25, 16, 15, 2, "r");
  R(s, 39, 17, 5, 2, "r");
  R(s, 37, 20, 2, 6, "S");
  R(s, 27, 21, 2, 2, "k");
  R(s, 35, 21, 2, 2, "k");
  P(s, 27, 21, "w");
  P(s, 35, 21, "w");
  R(s, 26, 19, 3, 1, "k");
  R(s, 34, 19, 3, 1, "k");
  P(s, 31, 24, "S");
  P(s, 32, 24, "S");
  R(s, 30, 26, 3, 1, "R");
  R(s, 22, 22, 1, 3, "S");
  R(s, 41, 22, 1, 3, "S");
  R(s, 29, 28, 6, 3, "S");
  R(s, 33, 28, 2, 3, "S");

  // torso
  POLY(s, [{ x: 24, y: 31 }, { x: 40, y: 31 }, { x: 38, y: 43 }, { x: 26, y: 43 }], "w");
  POLY(s, [{ x: 36, y: 32 }, { x: 40, y: 31 }, { x: 38, y: 43 }, { x: 35, y: 43 }], "W");
  POLY(s, [{ x: 28, y: 31 }, { x: 36, y: 31 }, { x: 32, y: 38 }], "b");
  POLY(s, [{ x: 31, y: 31 }, { x: 33, y: 31 }, { x: 32, y: 35 }], "B");
  R(s, 26, 39, 12, 3, "r");
  R(s, 31, 39, 3, 3, "g");
  POLY(s, [{ x: 26, y: 42 }, { x: 38, y: 42 }, { x: 41, y: 47 }, { x: 23, y: 47 }], "w");
  R(s, 24, 46, 16, 1, "W");
  R(s, 25, 47, 14, 1, "b");

  // arms
  POLY(s, [{ x: 25, y: 32 }, { x: 28, y: 33 }, { x: 23, y: 40 }, { x: 18, y: 39 }, { x: 19, y: 35 }], "w");
  R(s, 19, 38, 4, 3, "w");
  P(s, 20, 40, "s");
  POLY(s, [{ x: 38, y: 32 }, { x: 41, y: 32 }, { x: 45, y: 37 }, { x: 42, y: 39 }, { x: 39, y: 36 }], "w");
  R(s, 42, 38, 3, 2, "w");
  P(s, 44, 40, "s");
  P(s, 43, 40, "s");

  // legs
  R(s, 27, 46, 4, 5, "B");
  R(s, 34, 46, 4, 5, "B");
  R(s, 26, 50, 5, 3, "k");
  R(s, 34, 50, 5, 3, "k");
  R(s, 26, 50, 5, 1, "G");
  R(s, 34, 50, 5, 1, "G");

  // scabbard + half-drawn sword
  L(s, 24, 42, 18, 52, "B");
  L(s, 23, 42, 17, 52, "B");
  P(s, 18, 52, "g");
  P(s, 17, 52, "g");
  P(s, 24, 42, "g");
  P(s, 23, 42, "g");
  L(s, 20, 39, 17, 36, "r");
  P(s, 18, 37, "g");
  P(s, 19, 37, "g");
  L(s, 17, 35, 10, 28, "t");
  L(s, 17, 36, 11, 29, "T");
  P(s, 12, 30, "C");
  P(s, 11, 29, "C");
  P(s, 9, 27, "c");
  P(s, 8, 26, "c");
  P(s, 7, 26, "c");

  OUTLINE(s);
  const scene = G();
  ground(scene);
  COMP(scene, s);
  return scene;
}

// ---------------------------------------------------------------- frame 1
function frame1() {
  const s = G();

  // head profile facing right
  E(s, 30, 20, 9, 10, "h");
  E(s, 35, 22, 6, 7, "s");
  P(s, 41, 22, "s");
  P(s, 42, 23, "s");
  P(s, 41, 23, "S");
  R(s, 34, 28, 5, 2, "S");
  R(s, 24, 12, 15, 5, "h");
  POLY(s, [{ x: 24, y: 17 }, { x: 31, y: 17 }, { x: 28, y: 21 }], "h");
  R(s, 23, 17, 2, 9, "h");
  R(s, 38, 17, 3, 3, "h");
  E(s, 29, 10, 4, 4, "h");
  R(s, 27, 13, 5, 2, "g");
  R(s, 24, 16, 14, 2, "r");
  R(s, 37, 17, 5, 2, "r");
  R(s, 36, 21, 2, 2, "k");
  P(s, 36, 21, "w");
  R(s, 35, 19, 3, 1, "k");
  P(s, 39, 26, "R");
  P(s, 40, 26, "R");
  P(s, 32, 22, "S");
  P(s, 32, 23, "S");
  R(s, 31, 28, 5, 3, "S");

  // torso side
  POLY(s, [{ x: 26, y: 31 }, { x: 37, y: 31 }, { x: 36, y: 43 }, { x: 28, y: 43 }], "w");
  POLY(s, [{ x: 34, y: 32 }, { x: 37, y: 31 }, { x: 36, y: 43 }, { x: 33, y: 43 }], "W");
  POLY(s, [{ x: 35, y: 31 }, { x: 37, y: 31 }, { x: 36, y: 39 }, { x: 34, y: 37 }], "b");
  R(s, 28, 39, 8, 3, "r");
  R(s, 33, 39, 2, 3, "g");
  POLY(s, [{ x: 28, y: 42 }, { x: 36, y: 42 }, { x: 38, y: 47 }, { x: 20, y: 48 }], "w");
  R(s, 21, 47, 16, 1, "W");
  R(s, 22, 48, 13, 1, "b");

  // arms
  POLY(s, [{ x: 35, y: 32 }, { x: 38, y: 31 }, { x: 44, y: 26 }, { x: 46, y: 28 }, { x: 40, y: 35 }, { x: 36, y: 35 }], "w");
  R(s, 43, 26, 4, 3, "w");
  P(s, 45, 27, "s");
  P(s, 46, 27, "s");
  POLY(s, [{ x: 27, y: 32 }, { x: 29, y: 33 }, { x: 24, y: 39 }, { x: 20, y: 38 }, { x: 22, y: 35 }], "w");
  R(s, 20, 38, 3, 2, "b");
  P(s, 19, 39, "s");

  // legs
  POLY(s, [{ x: 28, y: 45 }, { x: 32, y: 45 }, { x: 28, y: 52 }, { x: 24, y: 52 }], "B");
  R(s, 24, 50, 5, 3, "k");
  R(s, 24, 50, 5, 1, "G");
  POLY(s, [{ x: 33, y: 45 }, { x: 37, y: 45 }, { x: 41, y: 52 }, { x: 36, y: 52 }], "B");
  R(s, 36, 50, 6, 3, "k");
  R(s, 36, 50, 6, 1, "G");

  // raised sword
  L(s, 47, 25, 57, 12, "t");
  L(s, 47, 26, 57, 13, "T");
  P(s, 45, 27, "g");
  P(s, 46, 28, "g");
  L(s, 43, 29, 45, 27, "r");
  P(s, 55, 14, "C");
  P(s, 56, 13, "C");

  OUTLINE(s);
  const scene = G();
  ground(scene);
  // wind trails behind the character
  QBEZ(scene, 6, 50, 8, 26, 26, 14, "c", 4, 3);
  QBEZ(scene, 10, 50, 13, 30, 30, 19, "C", 3, 4);
  P(scene, 20, 16, "C");
  P(scene, 24, 14, "c");
  COMP(scene, s);
  return scene;
}

// ---------------------------------------------------------------- frame 2
function frame2() {
  const scene = G();
  ground(scene);

  // solid crescent sword wave behind the character
  CRESCENT(scene, 38, 32, 23, 20, 0.6, 1.0, 72, "c");
  CRESCENT(scene, 38, 32, 23, 20, 0.72, 0.86, 70, "C");
  CRESCENT(scene, 38, 32, 23, 20, 0.96, 1.0, 68, "C");
  P(scene, 61, 32, "C");
  P(scene, 58, 22, "C");
  P(scene, 58, 42, "C");
  P(scene, 46, 13, "C");
  P(scene, 46, 51, "C");
  P(scene, 50, 11, "c");
  P(scene, 50, 53, "c");
  P(scene, 55, 16, "C");
  P(scene, 55, 48, "C");

  const s = G();

  // back of head
  E(s, 32, 20, 10, 10, "h");
  R(s, 24, 12, 17, 5, "h");
  L(s, 26, 15, 26, 27, "H");
  L(s, 30, 14, 30, 28, "H");
  L(s, 34, 14, 34, 28, "H");
  L(s, 38, 15, 38, 27, "H");
  E(s, 32, 10, 4, 4, "h");
  R(s, 30, 13, 5, 2, "g");
  R(s, 25, 16, 15, 2, "r");
  R(s, 31, 17, 3, 2, "R");
  POLY(s, [{ x: 27, y: 18 }, { x: 21, y: 27 }, { x: 23, y: 28 }, { x: 29, y: 19 }], "r");
  POLY(s, [{ x: 37, y: 18 }, { x: 44, y: 26 }, { x: 42, y: 28 }, { x: 35, y: 19 }], "r");
  P(s, 32, 18, "g");
  R(s, 22, 21, 1, 4, "S");
  R(s, 41, 21, 1, 4, "S");
  R(s, 29, 28, 6, 3, "S");

  // torso back
  POLY(s, [{ x: 24, y: 31 }, { x: 40, y: 31 }, { x: 38, y: 43 }, { x: 26, y: 43 }], "w");
  POLY(s, [{ x: 35, y: 32 }, { x: 40, y: 31 }, { x: 38, y: 43 }, { x: 34, y: 43 }], "W");
  R(s, 27, 30, 10, 2, "b");
  R(s, 31, 30, 3, 2, "B");
  R(s, 26, 39, 12, 3, "r");
  R(s, 31, 39, 3, 3, "g");
  POLY(s, [{ x: 26, y: 42 }, { x: 38, y: 42 }, { x: 40, y: 47 }, { x: 20, y: 49 }], "w");
  R(s, 21, 48, 18, 1, "W");
  R(s, 22, 49, 15, 1, "b");

  // arms
  POLY(s, [{ x: 38, y: 32 }, { x: 41, y: 32 }, { x: 47, y: 34 }, { x: 47, y: 37 }, { x: 40, y: 36 }], "w");
  R(s, 46, 34, 3, 3, "w");
  P(s, 48, 35, "s");
  P(s, 48, 36, "s");
  POLY(s, [{ x: 26, y: 32 }, { x: 23, y: 33 }, { x: 17, y: 36 }, { x: 18, y: 39 }, { x: 25, y: 37 }], "w");
  R(s, 16, 36, 3, 3, "b");
  P(s, 16, 39, "s");

  // legs
  R(s, 27, 46, 4, 5, "B");
  R(s, 34, 46, 4, 5, "B");
  R(s, 25, 50, 6, 3, "k");
  R(s, 35, 50, 6, 3, "k");
  R(s, 25, 50, 6, 1, "G");
  R(s, 35, 50, 6, 1, "G");

  // sword sweeping right
  L(s, 48, 35, 57, 31, "t");
  L(s, 48, 36, 57, 32, "T");
  P(s, 47, 34, "g");
  P(s, 47, 35, "g");
  L(s, 45, 37, 47, 35, "r");

  OUTLINE(s);
  COMP(scene, s);
  return scene;
}

// ---------------------------------------------------------------- frame 3
function frame3() {
  const s = G();

  // head profile facing left
  E(s, 34, 20, 9, 10, "h");
  E(s, 29, 22, 6, 7, "s");
  P(s, 22, 22, "s");
  P(s, 21, 23, "s");
  P(s, 22, 23, "S");
  R(s, 29, 28, 5, 2, "S");
  R(s, 25, 12, 15, 5, "h");
  POLY(s, [{ x: 25, y: 17 }, { x: 32, y: 17 }, { x: 29, y: 21 }], "h");
  R(s, 39, 17, 2, 9, "h");
  R(s, 23, 17, 3, 3, "h");
  E(s, 35, 10, 4, 4, "h");
  R(s, 32, 13, 5, 2, "g");
  R(s, 26, 16, 14, 2, "r");
  R(s, 40, 17, 5, 2, "r");
  R(s, 26, 21, 2, 2, "k");
  P(s, 26, 21, "w");
  R(s, 25, 19, 3, 1, "k");
  P(s, 23, 26, "R");
  P(s, 22, 26, "R");
  P(s, 34, 22, "S");
  R(s, 31, 28, 5, 3, "S");

  // torso
  POLY(s, [{ x: 27, y: 31 }, { x: 38, y: 31 }, { x: 36, y: 43 }, { x: 28, y: 43 }], "w");
  POLY(s, [{ x: 34, y: 32 }, { x: 38, y: 31 }, { x: 36, y: 43 }, { x: 33, y: 43 }], "W");
  POLY(s, [{ x: 27, y: 31 }, { x: 29, y: 31 }, { x: 30, y: 39 }, { x: 28, y: 37 }], "b");
  R(s, 28, 39, 8, 3, "r");
  R(s, 31, 39, 2, 3, "g");
  POLY(s, [{ x: 28, y: 42 }, { x: 36, y: 42 }, { x: 38, y: 48 }, { x: 44, y: 47 }], "w");
  R(s, 37, 47, 7, 1, "W");
  R(s, 38, 48, 5, 1, "b");

  // sword arm down-left
  POLY(s, [{ x: 27, y: 32 }, { x: 30, y: 33 }, { x: 24, y: 39 }, { x: 19, y: 40 }, { x: 21, y: 36 }], "w");
  R(s, 18, 39, 3, 3, "w");
  P(s, 18, 41, "s");
  L(s, 17, 41, 8, 50, "t");
  L(s, 18, 42, 9, 51, "T");
  P(s, 19, 40, "g");
  P(s, 18, 40, "g");
  L(s, 21, 38, 19, 40, "r");

  // other arm
  POLY(s, [{ x: 37, y: 32 }, { x: 39, y: 33 }, { x: 43, y: 37 }, { x: 40, y: 39 }, { x: 36, y: 35 }], "w");
  R(s, 42, 37, 3, 2, "b");
  P(s, 44, 38, "s");

  // legs
  POLY(s, [{ x: 34, y: 45 }, { x: 38, y: 45 }, { x: 42, y: 52 }, { x: 37, y: 52 }], "B");
  R(s, 37, 50, 6, 3, "k");
  R(s, 37, 50, 6, 1, "G");
  POLY(s, [{ x: 28, y: 45 }, { x: 32, y: 45 }, { x: 28, y: 52 }, { x: 23, y: 52 }], "B");
  R(s, 23, 50, 6, 3, "k");
  R(s, 23, 50, 6, 1, "G");

  OUTLINE(s);
  const scene = G();
  ground(scene);
  // fading echo of the sword wave on the trailing side
  CRESCENT(scene, 43, 30, 14, 12, 0.86, 1.0, 55, "c");
  QBEZ(scene, 49, 20, 55, 31, 48, 45, "c", 2, 4);
  P(scene, 53, 20, "C");
  P(scene, 56, 31, "C");
  P(scene, 51, 43, "c");
  P(scene, 47, 16, "c");
  COMP(scene, s);
  return scene;
}

const frames = [frame0(), frame1(), frame2(), frame3()];
const durations = [120, 120, 160, 130];
const tags = ["draw", "spin", "slash", "recover"];

const transport = new StdioClientTransport({
  command: "node",
  args: [resolve("dist/index.js")],
  cwd: process.cwd(),
  stderr: "inherit",
});
const client = new Client({ name: "wuxia-spin-generator", version: "1.0.0" });
await client.connect(transport);

const call = async (name, args) => {
  const result = await client.callTool({ name, arguments: args });
  if (result.isError) {
    const text = (result.content ?? []).find((entry) => entry.type === "text");
    throw new Error(`${name} failed: ${text?.text ?? "unknown error"}`);
  }
  const text = (result.content ?? []).find((entry) => entry.type === "text");
  return text ? JSON.parse(text.text) : {};
};

try {
  const created = await call("create_canvas", {
    width: W,
    height: H,
    bg_color: "transparent",
    palette,
    name: "wuxia-spin",
  });
  const imageId = created.imageId;

  for (let i = 0; i < frames.length; i++) {
    if (i > 0) await call("add_frame", { image_id: imageId, duration_ms: durations[i] });
    await call("draw_pixels", {
      image_id: imageId,
      ascii: { rows: frames[i].map((row) => row.join("")), legend: LEGEND },
    });
    await call("set_frame_tag", { image_id: imageId, index: i, tag: tags[i] });
    await call("set_frame_duration", { image_id: imageId, index: i, duration_ms: durations[i] });
  }

  await call("set_pivot", { image_id: imageId, pivot: { x: 32, y: 52 } });

  for (let i = 0; i < frames.length; i++) {
    await call("export_image", {
      image_id: imageId,
      frame: i,
      path: `${OUT_DIR}/wuxia_spin_f${i}.png`,
    });
  }

  const framesExport = await call("export_animation", {
    image_id: imageId,
    format: "frames",
    path: `${OUT_DIR}/wuxia_spin_frames`,
    scale: 8,
  });
  const gif = await call("export_animation", {
    image_id: imageId,
    format: "gif",
    path: `${OUT_DIR}/wuxia_spin.gif`,
    scale: 6,
  });
  const sheet = await call("export_animation", {
    image_id: imageId,
    format: "sprite_sheet",
    path: `${OUT_DIR}/wuxia_spin_sheet.png`,
    scale: 6,
    columns: 4,
    gap: 4,
    background: "#12101A",
  });
  const atlas = await call("export_animation", {
    image_id: imageId,
    format: "atlas",
    path: `${OUT_DIR}/wuxia_spin_atlas.json`,
    scale: 6,
    columns: 4,
    gap: 4,
  });

  console.log(
    JSON.stringify(
      {
        imageId,
        frameCount: frames.length,
        durations,
        tags,
        frames: framesExport.files,
        gif: { path: gif.path, bytes: gif.bytes },
        sheet: { path: sheet.path, size: `${sheet.sheetWidth}x${sheet.sheetHeight}` },
        atlas: { path: atlas.path, image: atlas.imagePath },
      },
      null,
      2,
    ),
  );
} finally {
  await client.close();
}
