/**
 * 純 JS 的 MIDI → WAV 轉檔器（零依賴）。
 *
 * 流程：解析 Standard MIDI File（SMF Format 0/1）→ 內建簡易合成器逐音渲染
 *      （通道 10 走 GM 打擊樂器音色；其他通道依 program 走鐵片琴／鐘琴／鋼琴等音色）
 *      → 混音、正規化 → 輸出 16-bit PCM 單聲道 WAV（瀏覽器可直接播放）。
 *
 * 用法：
 *   node midi-to-wav.mjs <in.mid> <out.wav> [--rate 44100] [--peak 0.9]
 *
 * 也可當模組匯入：
 *   import { parseMidi, renderMidi, encodeWav, midiToWav } from "./midi-to-wav.mjs";
 *
 * 限制：
 *   - 單聲道（忽略 CC10 聲像）；CC7 音量與 velocity 會納入音量計算。
 *   - 不支援 SMPTE 時間格式的 MIDI；RPN／音色庫切換等忽略。
 *   - 音色為程式內建的簡易合成（非 SoundFont），重點在打擊樂器與鐘琴類短音效。
 */

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const TWO_PI = Math.PI * 2;

// ---- 工具 --------------------------------------------------------------------

/** 決定性亂數（同一份 MIDI 每次渲染結果一致）。 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function midiToFreq(note) {
  return 440 * 2 ** ((note - 69) / 12);
}

function emptyBuf(seconds, sampleRate) {
  return new Float32Array(Math.max(1, Math.ceil(seconds * sampleRate)));
}

/** 二階濾波器（lowpass / highpass / bandpass）。 */
function biquad(input, type, freq, q, sampleRate) {
  const w0 = (TWO_PI * Math.min(freq, sampleRate * 0.45)) / sampleRate;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  let b0, b1, b2;
  if (type === "lp") {
    b0 = (1 - cos) / 2;
    b1 = 1 - cos;
    b2 = (1 - cos) / 2;
  } else if (type === "hp") {
    b0 = (1 + cos) / 2;
    b1 = -(1 + cos);
    b2 = (1 + cos) / 2;
  } else {
    b0 = alpha;
    b1 = 0;
    b2 = -alpha;
  }
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  const out = new Float32Array(input.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x = input[i];
    const y = (b0 / a0) * x + (b1 / a0) * x1 + (b2 / a0) * x2 - (a1 / a0) * y1 - (a2 / a0) * y2;
    x2 = x1; x1 = x;
    y2 = y1; y1 = y;
    out[i] = y;
  }
  return out;
}

/** 把一個正弦波音層（帶指數衰減包絡、可選滑音）加到目標緩衝。 */
function addOsc(buf, sampleRate, { freq, amp = 1, decay, attack = 0.001, start = 0, sweepTo = null, sweepTime = 0.05 }) {
  const startIdx = Math.floor(start * sampleRate);
  const n = buf.length - startIdx;
  if (n <= 0) return;
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const f = sweepTo === null ? freq : sweepTo + (freq - sweepTo) * Math.exp(-t / sweepTime);
    phase += (TWO_PI * f) / sampleRate;
    const env = (1 - Math.exp(-t / Math.max(attack, 1e-5))) * Math.exp(-t / decay);
    buf[startIdx + i] += Math.sin(phase) * env * amp;
  }
}

/** 把一層濾波白噪音（帶指數衰減包絡）加到目標緩衝。 */
function addNoise(buf, sampleRate, rnd, { filter = "bp", freq = 2000, q = 1, amp = 1, decay = 0.02, attack = 0.0005, start = 0, dur = null }) {
  const startIdx = Math.floor(start * sampleRate);
  const length = Math.min(buf.length - startIdx, Math.ceil((dur ?? decay * 6 + 0.02) * sampleRate));
  if (length <= 0) return;
  const raw = new Float32Array(length);
  for (let i = 0; i < length; i++) raw[i] = rnd() * 2 - 1;
  const filtered = biquad(raw, filter, freq, q, sampleRate);
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const env = (1 - Math.exp(-t / Math.max(attack, 1e-5))) * Math.exp(-t / decay);
    buf[startIdx + i] += filtered[i] * env * amp;
  }
}

// ---- 打擊樂器音色（GM 通道 10） ---------------------------------------------

function kick(sr, rnd, f0, decay) {
  const buf = emptyBuf(decay * 4 + 0.05, sr);
  addOsc(buf, sr, { freq: f0, sweepTo: 46, sweepTime: 0.035, amp: 1, decay, attack: 0.0006 });
  addNoise(buf, sr, rnd, { filter: "lp", freq: 900, q: 0.7, amp: 0.3, decay: 0.006, attack: 0.0002 });
  return buf;
}

function sideStick(sr, rnd) {
  const buf = emptyBuf(0.1, sr);
  addNoise(buf, sr, rnd, { filter: "bp", freq: 1900, q: 1.4, amp: 0.9, decay: 0.008, attack: 0.0003 });
  addNoise(buf, sr, rnd, { filter: "hp", freq: 4200, q: 0.7, amp: 0.45, decay: 0.004, attack: 0.0002 });
  addOsc(buf, sr, { freq: 1730, amp: 0.5, decay: 0.016, attack: 0.0004 });
  addOsc(buf, sr, { freq: 430, amp: 0.32, decay: 0.02, attack: 0.0004 });
  return buf;
}

function snare(sr, rnd, amp = 1) {
  const buf = emptyBuf(0.3, sr);
  addNoise(buf, sr, rnd, { filter: "hp", freq: 1600, q: 0.8, amp: 0.8 * amp, decay: 0.09, attack: 0.0005 });
  addNoise(buf, sr, rnd, { filter: "bp", freq: 3600, q: 1.0, amp: 0.45 * amp, decay: 0.06, attack: 0.0004 });
  addOsc(buf, sr, { freq: 190, sweepTo: 150, sweepTime: 0.03, amp: 0.55 * amp, decay: 0.055, attack: 0.0005 });
  return buf;
}

function clap(sr, rnd) {
  const buf = emptyBuf(0.32, sr);
  [0, 0.011, 0.022, 0.034].forEach((t, i) => {
    const last = i === 3;
    addNoise(buf, sr, rnd, {
      filter: "bp", freq: 1250, q: 1.1,
      amp: last ? 0.55 : 0.5,
      decay: last ? 0.11 : 0.009,
      attack: 0.0004,
      start: t
    });
  });
  return buf;
}

function hihat(sr, rnd, decay, amp) {
  const buf = emptyBuf(decay * 5 + 0.05, sr);
  addNoise(buf, sr, rnd, { filter: "hp", freq: 7000, q: 0.7, amp: 0.9 * amp, decay, attack: 0.0004 });
  addNoise(buf, sr, rnd, { filter: "bp", freq: 9500, q: 1.2, amp: 0.6 * amp, decay: decay * 0.7, attack: 0.0003 });
  return buf;
}

const TOM_FREQ = { 41: 92, 43: 110, 45: 130, 47: 155, 48: 185, 50: 220 };

function tom(sr, rnd, note) {
  const f = TOM_FREQ[note] ?? 150;
  const buf = emptyBuf(0.4, sr);
  addOsc(buf, sr, { freq: f * 1.6, sweepTo: f, sweepTime: 0.05, amp: 0.95, decay: 0.16, attack: 0.0006 });
  addNoise(buf, sr, rnd, { filter: "lp", freq: 2500, q: 0.7, amp: 0.25, decay: 0.012, attack: 0.0003 });
  return buf;
}

function crash(sr, rnd, decay) {
  const buf = emptyBuf(decay * 3.5, sr);
  addNoise(buf, sr, rnd, { filter: "hp", freq: 4500, q: 0.7, amp: 0.8, decay, attack: 0.001 });
  addNoise(buf, sr, rnd, { filter: "bp", freq: 8500, q: 0.8, amp: 0.5, decay: decay * 0.7, attack: 0.001 });
  [3150, 4320, 5680, 7240].forEach((f, i) => {
    addOsc(buf, sr, { freq: f, amp: 0.1 - i * 0.015, decay: decay * 0.6, attack: 0.002 });
  });
  return buf;
}

function ride(sr, rnd, bell) {
  const buf = emptyBuf(0.9, sr);
  addNoise(buf, sr, rnd, { filter: "hp", freq: 6200, q: 0.8, amp: bell ? 0.35 : 0.55, decay: 0.28, attack: 0.0008 });
  addOsc(buf, sr, { freq: 5200, amp: bell ? 0.45 : 0.25, decay: bell ? 0.5 : 0.22, attack: 0.0008 });
  addOsc(buf, sr, { freq: 7350, amp: 0.16, decay: 0.15, attack: 0.0008 });
  return buf;
}

function tambourine(sr, rnd) {
  const buf = emptyBuf(0.35, sr);
  addNoise(buf, sr, rnd, { filter: "hp", freq: 5200, q: 0.8, amp: 0.75, decay: 0.07, attack: 0.0006 });
  [4300, 5600, 6900, 8100].forEach((f, i) => {
    addOsc(buf, sr, { freq: f, amp: 0.2 - i * 0.03, decay: 0.09 + i * 0.01, attack: 0.001 });
  });
  return buf;
}

function cowbell(sr, rnd) {
  const buf = emptyBuf(0.4, sr);
  const n = buf.length;
  [545, 810].forEach((f, k) => {
    let phase = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      phase += f / sr;
      const square = Math.sin(TWO_PI * phase) >= 0 ? 1 : -1;
      const env = (1 - Math.exp(-t / 0.0008)) * Math.exp(-t / 0.11);
      buf[i] += square * env * (k === 0 ? 0.45 : 0.35);
    }
  });
  return biquad(buf, "bp", 950, 0.9, sr);
}

function shaker(sr, rnd, decay) {
  const buf = emptyBuf(decay * 5 + 0.05, sr);
  addNoise(buf, sr, rnd, { filter: "hp", freq: 5600, q: 0.7, amp: 0.8, decay, attack: 0.008 });
  return buf;
}

function claves(sr, rnd) {
  const buf = emptyBuf(0.12, sr);
  addOsc(buf, sr, { freq: 2450, amp: 0.85, decay: 0.03, attack: 0.0004 });
  addOsc(buf, sr, { freq: 4900, amp: 0.25, decay: 0.012, attack: 0.0003 });
  addNoise(buf, sr, rnd, { filter: "bp", freq: 3000, q: 1.2, amp: 0.3, decay: 0.004, attack: 0.0002 });
  return buf;
}

function woodblock(sr, rnd, freq) {
  const buf = emptyBuf(0.16, sr);
  addOsc(buf, sr, { freq, amp: 0.85, decay: 0.036, attack: 0.0005 });
  addOsc(buf, sr, { freq: freq * 1.52, amp: 0.28, decay: 0.018, attack: 0.0005 });
  addOsc(buf, sr, { freq: freq * 0.5, amp: 0.18, decay: 0.03, attack: 0.0008 });
  addNoise(buf, sr, rnd, { filter: "bp", freq: 2800, q: 1.2, amp: 0.55, decay: 0.005, attack: 0.0002 });
  return buf;
}

function triangle(sr, rnd, decay) {
  const buf = emptyBuf(decay * 5 + 0.05, sr);
  [4100, 6100, 7900].forEach((f, i) => {
    addOsc(buf, sr, { freq: f, amp: 0.4 - i * 0.1, decay: decay * (1 - i * 0.2), attack: 0.001 });
  });
  return buf;
}

function jingleBell(sr, rnd) {
  const buf = emptyBuf(0.8, sr);
  [5200, 6900, 8300, 9800].forEach((f, i) => {
    addOsc(buf, sr, { freq: f, amp: 0.3 - i * 0.05, decay: 0.2 - i * 0.03, attack: 0.001 });
  });
  addNoise(buf, sr, rnd, { filter: "hp", freq: 6000, q: 0.8, amp: 0.25, decay: 0.12, attack: 0.001 });
  return buf;
}

function bellTree(sr, rnd) {
  const buf = emptyBuf(1.2, sr);
  for (let i = 0; i < 8; i++) {
    addOsc(buf, sr, { freq: 4200 + rnd() * 5200, amp: 0.18, decay: 0.35, attack: 0.001, start: i * 0.008 });
  }
  return buf;
}

function castanets(sr, rnd) {
  const buf = emptyBuf(0.12, sr);
  addNoise(buf, sr, rnd, { filter: "bp", freq: 3200, q: 1.4, amp: 0.7, decay: 0.016, attack: 0.0003 });
  addOsc(buf, sr, { freq: 2800, amp: 0.45, decay: 0.02, attack: 0.0004 });
  return buf;
}

function renderDrum(note, sr, rnd) {
  switch (note) {
    case 35: return kick(sr, rnd, 120, 0.2);
    case 36: return kick(sr, rnd, 145, 0.2);
    case 37: return sideStick(sr, rnd);
    case 38: return snare(sr, rnd, 1);
    case 39: return clap(sr, rnd);
    case 40: return snare(sr, rnd, 0.85);
    case 41: case 43: case 45: case 47: case 48: case 50: return tom(sr, rnd, note);
    case 42: case 44: return hihat(sr, rnd, 0.035, 1);
    case 46: return hihat(sr, rnd, 0.3, 0.9);
    case 49: case 52: case 55: case 57: return crash(sr, rnd, 0.6);
    case 51: case 59: return ride(sr, rnd, false);
    case 53: return ride(sr, rnd, true);
    case 54: return tambourine(sr, rnd);
    case 56: return cowbell(sr, rnd);
    case 69: case 70: return shaker(sr, rnd, 0.05);
    case 75: return claves(sr, rnd);
    case 76: return woodblock(sr, rnd, 1050);
    case 77: return woodblock(sr, rnd, 780);
    case 80: return triangle(sr, rnd, 0.06);
    case 81: return triangle(sr, rnd, 0.45);
    case 82: return shaker(sr, rnd, 0.045);
    case 83: return jingleBell(sr, rnd);
    case 84: return bellTree(sr, rnd);
    case 85: return castanets(sr, rnd);
    default: return sideStick(sr, rnd); // 未定義的打擊樂器以側棒聲代替
  }
}

// ---- 旋律樂器音色（依 GM program） ------------------------------------------

// 敲擊／鐘琴類：泛音比例（非諧波）＋各自衰減時間
const MALLET_PRESETS = {
  8: { partials: [1, 2, 3, 4], amps: [1, 0.35, 0.18, 0.08], decays: [0.5, 0.25, 0.15, 0.1], attack: 0.002 },      // Celesta
  9: { partials: [1, 2.76, 5.4, 8.93], amps: [1, 0.32, 0.16, 0.07], decays: [0.34, 0.18, 0.1, 0.055], attack: 0.002 }, // Glockenspiel
  10: { partials: [1, 2, 3, 4.2], amps: [1, 0.4, 0.2, 0.1], decays: [0.45, 0.22, 0.12, 0.08], attack: 0.001 },   // Music Box
  11: { partials: [1, 4, 10], amps: [1, 0.25, 0.06], decays: [0.9, 0.3, 0.1], attack: 0.003 },                   // Vibraphone
  12: { partials: [1, 3.9], amps: [1, 0.25], decays: [0.22, 0.05], attack: 0.001 },                             // Marimba
  13: { partials: [1, 3.0], amps: [1, 0.3], decays: [0.15, 0.04], attack: 0.001 },                              // Xylophone
  14: { partials: [0.5, 1, 1.19, 1.56, 2, 2.66], amps: [0.5, 1, 0.45, 0.3, 0.4, 0.2], decays: [1.4, 1.2, 0.9, 0.7, 0.5, 0.35], attack: 0.004 }, // Tubular Bells
  15: { partials: [1, 2, 3.01, 4.03], amps: [1, 0.4, 0.2, 0.1], decays: [0.7, 0.35, 0.2, 0.1], attack: 0.002 },  // Dulcimer
  115: { partials: [1, 2.4], amps: [1, 0.2], decays: [0.045, 0.02], attack: 0.001 }                             // Woodblock
};

// 持續型樂器：依 GM 群組選泛音與包絡
function sustainedPreset(program) {
  if (program <= 7) return { harmonics: [1, 0.5, 0.28, 0.16, 0.1, 0.06], decay: 0.8, release: 0.12, attack: 0.004, pluck: true }; // 鋼琴
  if (program <= 15) return { harmonics: [1, 0.4, 0.2, 0.1], decay: 0.7, release: 0.1, attack: 0.002, pluck: true };               // 敲擊（未列於上表）
  if (program <= 23) return { harmonics: [1, 0.45, 0.2], decay: 0.9, release: 0.06, attack: 0.01, pluck: false };                 // 風琴
  if (program <= 31) return { harmonics: [1, 0.45, 0.22, 0.1], decay: 0.7, release: 0.08, attack: 0.003, pluck: true };          // 吉他
  if (program <= 39) return { harmonics: [1, 0.5, 0.2], decay: 0.6, release: 0.08, attack: 0.004, pluck: true };                  // 貝斯
  if (program <= 55) return { harmonics: [1, 0.55, 0.3, 0.18, 0.08], decay: 0.9, release: 0.15, attack: 0.03, pluck: false };    // 弦樂／合聲
  if (program <= 63) return { harmonics: [1, 0.6, 0.35, 0.2, 0.1], decay: 0.9, release: 0.08, attack: 0.02, pluck: false };      // 銅管
  if (program <= 79) return { harmonics: [1, 0.3, 0.12], decay: 0.9, release: 0.07, attack: 0.02, pluck: false };                 // 簧管／笛
  if (program <= 103) return { harmonics: [1, 0.5, 0.25, 0.12], decay: 0.9, release: 0.12, attack: 0.01, pluck: false };         // 合成器
  return { harmonics: [1, 0.4, 0.2], decay: 0.8, release: 0.1, attack: 0.006, pluck: false };
}

function renderMelodic(program, freq, gate, sr) {
  const mallet = MALLET_PRESETS[program];
  if (mallet) {
    const maxDecay = Math.max(...mallet.decays);
    const buf = emptyBuf(Math.min(3.5, Math.max(maxDecay * 4.5, 0.1)), sr);
    mallet.partials.forEach((ratio, i) => {
      const f = freq * ratio;
      if (f > sr * 0.45) return;
      addOsc(buf, sr, { freq: f, amp: mallet.amps[i], decay: mallet.decays[i], attack: mallet.attack });
    });
    return buf;
  }

  const preset = sustainedPreset(program);
  const gateSec = Math.max(0.05, gate);
  const buf = emptyBuf(gateSec + preset.release + 0.06, sr);
  const n = buf.length;
  preset.harmonics.forEach((amp, h) => {
    const f = freq * (h + 1);
    if (f > sr * 0.45) return;
    let phase = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      phase += (TWO_PI * f) / sr;
      let env;
      if (preset.pluck) {
        env = (1 - Math.exp(-t / preset.attack)) * Math.exp(-t / preset.decay);
        if (t > gateSec) env *= Math.exp(-(t - gateSec) / preset.release);
      } else {
        const attackEnv = 1 - Math.exp(-t / preset.attack);
        const sustainLevel = 0.7 + 0.3 * Math.exp(-Math.min(t, gateSec) / 0.15);
        env = attackEnv * sustainLevel;
        if (t > gateSec) env *= Math.exp(-(t - gateSec) / preset.release);
      }
      buf[i] += Math.sin(phase) * env * amp;
    }
  });
  return buf;
}

// ---- SMF 解析 ----------------------------------------------------------------

/**
 * 解析 Standard MIDI File。
 * @param {Buffer} buffer
 * @returns {{ format: number, division: number, tracks: Array<Array<object>>, tempos: Array<{tick:number, usPerBeat:number}> }}
 */
export function parseMidi(buffer) {
  let pos = 0;
  const need = (n) => {
    if (pos + n > buffer.length) throw new Error("MIDI 檔案不完整");
  };
  const readStr = (n) => {
    need(n);
    const s = buffer.toString("ascii", pos, pos + n);
    pos += n;
    return s;
  };
  const readU16 = () => {
    need(2);
    const v = buffer.readUInt16BE(pos);
    pos += 2;
    return v;
  };
  const readU32 = () => {
    need(4);
    const v = buffer.readUInt32BE(pos);
    pos += 4;
    return v;
  };
  const readVlq = () => {
    let v = 0, b, count = 0;
    do {
      need(1);
      b = buffer[pos++];
      v = (v << 7) | (b & 0x7f);
      if (++count > 4) throw new Error("VLQ 長度異常");
    } while (b & 0x80);
    return v;
  };

  if (readStr(4) !== "MThd") throw new Error("不是有效的 MIDI 檔（缺少 MThd）");
  const headerLen = readU32();
  if (headerLen < 6) throw new Error("MThd 長度異常");
  const format = readU16();
  const trackCount = readU16();
  const division = readU16();
  pos += headerLen - 6;
  if (division & 0x8000) throw new Error("不支援 SMPTE 時間格式的 MIDI");

  const tracks = [];
  const tempos = [];
  for (let t = 0; t < trackCount; t++) {
    if (readStr(4) !== "MTrk") throw new Error(`第 ${t} 軌缺少 MTrk`);
    const len = readU32();
    const end = pos + len;
    if (end > buffer.length) throw new Error("軌道長度超出檔案");
    let tick = 0;
    let running = 0;
    const events = [];
    while (pos < end) {
      tick += readVlq();
      need(1);
      let status = buffer[pos];
      if (status & 0x80) {
        pos++;
        running = status;
      } else {
        status = running;
        if (!status) throw new Error("缺少 running status");
      }
      if (status === 0xff) {
        need(1);
        const type = buffer[pos++];
        const l = readVlq();
        need(l);
        const data = buffer.subarray(pos, pos + l);
        pos += l;
        if (type === 0x51 && l === 3) {
          tempos.push({ tick, usPerBeat: (data[0] << 16) | (data[1] << 8) | data[2] });
        }
      } else if (status === 0xf0 || status === 0xf7) {
        const l = readVlq();
        need(l);
        pos += l;
      } else {
        const kind = status & 0xf0;
        const channel = (status & 0x0f) + 1;
        if (kind === 0xc0 || kind === 0xd0) {
          need(1);
          const d1 = buffer[pos++];
          if (kind === 0xc0) events.push({ tick, type: "program", channel, program: d1 });
        } else {
          need(2);
          const d1 = buffer[pos++];
          const d2 = buffer[pos++];
          if (kind === 0x90 && d2 > 0) events.push({ tick, type: "on", channel, note: d1, velocity: d2 });
          else if (kind === 0x80 || (kind === 0x90 && d2 === 0)) events.push({ tick, type: "off", channel, note: d1 });
          else if (kind === 0xb0) events.push({ tick, type: "cc", channel, controller: d1, value: d2 });
        }
      }
    }
    if (pos !== end) throw new Error(`第 ${t} 軌長度不符`);
    tracks.push(events);
  }
  return { format, division, tracks, tempos };
}

// ---- 渲染 --------------------------------------------------------------------

/**
 * 把解析後的 MIDI 渲染成 WAV Buffer。
 * @param {ReturnType<typeof parseMidi>} midi
 * @param {{ sampleRate?: number, peak?: number }} [options]
 */
export function renderMidi(midi, options = {}) {
  const sampleRate = options.sampleRate ?? 44100;
  const targetPeak = options.peak ?? 0.9;

  // 速度對照表（tick → 秒）
  const segs = [];
  for (const t of [...midi.tempos].sort((a, b) => a.tick - b.tick)) {
    if (segs.length && segs[segs.length - 1].tick === t.tick) segs[segs.length - 1] = t;
    else segs.push(t);
  }
  if (!segs.length || segs[0].tick > 0) segs.unshift({ tick: 0, usPerBeat: 500000 });
  const toSec = (tick) => {
    let sec = 0, prevTick = 0, us = segs[0].usPerBeat;
    for (const seg of segs) {
      if (seg.tick >= tick) break;
      sec += ((seg.tick - prevTick) / midi.division) * (us / 1e6);
      prevTick = seg.tick;
      us = seg.usPerBeat;
    }
    return sec + ((tick - prevTick) / midi.division) * (us / 1e6);
  };

  // 合併所有軌道事件，依 tick → 軌道順序 → 事件順序排列
  const merged = [];
  midi.tracks.forEach((events, trackIndex) => {
    events.forEach((ev, eventIndex) => merged.push({ ...ev, trackIndex, eventIndex }));
  });
  merged.sort((a, b) => a.tick - b.tick || a.trackIndex - b.trackIndex || a.eventIndex - b.eventIndex);

  const program = new Map();
  const volume = new Map();
  const pending = new Map(); // `${channel}:${note}` → [noteOn 堆疊]
  const notes = [];
  let lastTick = 0;

  const closeNote = (channel, note, tick) => {
    const key = `${channel}:${note}`;
    const stack = pending.get(key);
    if (!stack || !stack.length) return;
    const on = stack.pop();
    notes.push({
      channel,
      note,
      program: on.program,
      velocity: on.velocity,
      volume: on.volume,
      startSec: toSec(on.tick),
      endSec: toSec(tick)
    });
  };

  for (const ev of merged) {
    if (ev.tick > lastTick) lastTick = ev.tick;
    if (ev.type === "program") {
      program.set(ev.channel, ev.program);
    } else if (ev.type === "cc" && ev.controller === 7) {
      volume.set(ev.channel, ev.value);
    } else if (ev.type === "on") {
      const key = `${ev.channel}:${ev.note}`;
      if (!pending.has(key)) pending.set(key, []);
      pending.get(key).push({
        tick: ev.tick,
        velocity: ev.velocity,
        program: program.get(ev.channel) ?? 0,
        volume: volume.get(ev.channel) ?? 100
      });
    } else if (ev.type === "off") {
      closeNote(ev.channel, ev.note, ev.tick);
    }
  }
  // 未關閉的音符：收在最後一個事件
  for (const [key, stack] of pending) {
    if (!stack.length) continue;
    const [channel, note] = key.split(":").map(Number);
    while (stack.length) closeNote(channel, note, lastTick);
  }

  // 逐音渲染
  const voices = [];
  let maxEnd = 0;
  for (const note of notes) {
    const seed = (0x9e3779b9 ^ (note.note * 7919) ^ Math.floor(note.startSec * 1000) * 104729) >>> 0;
    const rnd = mulberry32(seed);
    let samples;
    if (note.channel === 10) {
      samples = renderDrum(note.note, sampleRate, rnd);
    } else {
      samples = renderMelodic(note.program, midiToFreq(note.note), Math.max(0.02, note.endSec - note.startSec), sampleRate);
    }
    const gain = (note.velocity / 127) ** 1.25 * (note.volume / 127);
    voices.push({ startSec: note.startSec, samples, gain });
    const end = note.startSec + samples.length / sampleRate;
    if (end > maxEnd) maxEnd = end;
  }

  // 無縫循環模式：固定長度為 loopSeconds，超出結尾的尾音環繞回開頭
  const loopSamples = options.loopSeconds ? Math.max(1, Math.round(options.loopSeconds * sampleRate)) : null;
  const totalSamples = loopSamples ?? Math.max(1, Math.ceil((maxEnd + 0.02) * sampleRate));
  const mix = new Float32Array(totalSamples);
  for (const voice of voices) {
    const offset = Math.floor(voice.startSec * sampleRate);
    if (loopSamples) {
      for (let i = 0; i < voice.samples.length; i++) {
        const pos = (offset + i) % loopSamples;
        mix[pos] += voice.samples[i] * voice.gain;
      }
    } else {
      const limit = Math.min(voice.samples.length, totalSamples - offset);
      for (let i = 0; i < limit; i++) mix[offset + i] += voice.samples[i] * voice.gain;
    }
  }

  // 正規化至目標峰值
  let peak = 0;
  for (let i = 0; i < totalSamples; i++) {
    const a = Math.abs(mix[i]);
    if (a > peak) peak = a;
  }
  if (peak > 0) {
    const scale = targetPeak / peak;
    for (let i = 0; i < totalSamples; i++) mix[i] *= scale;
  }

  let out;
  if (loopSamples) {
    // 循環模式：不做尾端修剪與淡入淡出，否則會破壞無縫接點
    out = mix;
  } else {
    // 修剪尾端靜音（低於峰值約 -54dB），保留 30ms 尾巴
    const threshold = targetPeak * 0.002;
    let lastLoud = totalSamples - 1;
    while (lastLoud > 0 && Math.abs(mix[lastLoud]) < threshold) lastLoud--;
    const trimmedLength = Math.min(totalSamples, lastLoud + Math.floor(0.03 * sampleRate) + 1);
    out = trimmedLength < totalSamples ? mix.slice(0, trimmedLength) : mix;

    // 頭尾淡入淡出，避免爆音
    const fadeIn = Math.min(out.length, Math.floor(0.0015 * sampleRate));
    const fadeOut = Math.min(out.length, Math.floor(0.012 * sampleRate));
    for (let i = 0; i < fadeIn; i++) out[i] *= i / fadeIn;
    for (let i = 0; i < fadeOut; i++) out[out.length - 1 - i] *= i / fadeOut;
  }

  return {
    samples: out,
    sampleRate,
    durationSeconds: Math.round((out.length / sampleRate) * 1000) / 1000,
    peak: Math.round(peak * 1000) / 1000,
    noteCount: notes.length,
    loop: Boolean(loopSamples)
  };
}

/** Float32 樣本 → 16-bit PCM 單聲道 WAV。 */
export function encodeWav(samples, sampleRate) {
  const dataLen = samples.length * 2;
  const buf = Buffer.alloc(44 + dataLen);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataLen, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // 單聲道
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataLen, 40);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  return buf;
}

/**
 * 一步完成：MIDI Buffer → WAV Buffer。
 * @param {Buffer} midiBuffer
 * @param {{ sampleRate?: number, peak?: number, loopSeconds?: number }} [options]
 */
export function midiToWav(midiBuffer, options = {}) {
  const midi = parseMidi(midiBuffer);
  const rendered = renderMidi(midi, options);
  return {
    wav: encodeWav(rendered.samples, rendered.sampleRate),
    sampleRate: rendered.sampleRate,
    durationSeconds: rendered.durationSeconds,
    peak: rendered.peak,
    noteCount: rendered.noteCount,
    loop: rendered.loop
  };
}

// ---- CLI ---------------------------------------------------------------------

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const flagValue = (name) => {
    const i = args.indexOf(name);
    return i >= 0 && i + 1 < args.length ? args[i + 1] : null;
  };
  const positional = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1].startsWith("--")));
  if (positional.length < 2) {
    console.error("用法：node midi-to-wav.mjs <in.mid> <out.wav> [--rate 44100] [--peak 0.9] [--loop <秒>]");
    process.exit(1);
  }
  try {
    const rate = Number(flagValue("--rate") ?? 44100);
    const peak = Number(flagValue("--peak") ?? 0.9);
    const loop = flagValue("--loop");
    const loopSeconds = loop ? Number(loop) : undefined;
    const input = await readFile(resolve(positional[0]));
    const result = midiToWav(input, { sampleRate: rate, peak, loopSeconds });
    const outPath = resolve(positional[1]);
    await mkdir(dirname(outPath), { recursive: true });
    await writeFile(outPath, result.wav);
    console.log(
      `✔ ${outPath}\n  ${result.wav.length} bytes｜${result.sampleRate} Hz｜16-bit mono｜` +
        `${result.durationSeconds}s｜${result.noteCount} 個音符｜原始峰值 ${result.peak}` +
        (result.loop ? "｜無縫循環" : "")
    );
  } catch (err) {
    console.error(`✘ 轉檔失敗：${err.message}`);
    process.exit(1);
  }
}
