/**
 * 純 JS 的 Standard MIDI File（SMF Format 1）生成器：
 * 輸入一份描述「樂器 + 音符」的 JSON，輸出 .mid 二進位檔。無任何外部依賴。
 *
 * ── JSON 格式 ────────────────────────────────────────────────────────────────
 * {
 *   "name": "typewriter_key",       // 曲目／檔名（寫入 conductor 軌的 track name）
 *   "bpm": 120,                     // 速度（預設 120）
 *   "ticksPerBeat": 480,            // 每拍 tick 數（預設 480）
 *   "timeUnit": "second",           // start / duration 的單位："beat"（預設，四分音符拍）| "second"
 *   "timeSignature": [4, 4],        // 拍號（預設 4/4）
 *   "tracks": [
 *     {
 *       "name": "Key clicks",       // 軌道名稱（選填）
 *       "channel": 10,              // MIDI 通道 1–16（預設 1）；10 = GM 打擊樂器軌
 *       "program": "glockenspiel",  // 樂器：GM 名稱 / 0–127 編號；"percussion" 或通道 10 不送 program change
 *       "volume": 100,              // 選填，CC7 音量 0–127
 *       "pan": 64,                  // 選填，CC10 聲像 0–127（64 = 中央）
 *       "notes": [
 *         {
 *           "pitch": "C4",          // 音高：C4 / F#3 / Bb2 / 60，或打擊樂器名稱（side_stick、hi_wood_block…）
 *                                   //   也可是陣列（和弦）：["C4", "E4", "G4"]
 *           "start": 0.0,           // 開始時間（單位同 timeUnit，預設 0）
 *           "duration": 0.05,       // 持續時間（預設 0.25）
 *           "velocity": 100         // 力度 1–127（預設 100）
 *         }
 *       ]
 *     }
 *   ]
 * }
 *
 * ── 用法 ────────────────────────────────────────────────────────────────────
 *   node midi-gen.mjs <spec.json> <out.mid>
 *
 * 也可當模組匯入：
 *   import { buildMidi, writeMidi, noteToMidi } from "./midi-gen.mjs";
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// ---- 名稱正規化 --------------------------------------------------------------

function normalizeName(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

// ---- General MIDI 樂器表（0–127） --------------------------------------------

export const GM_PROGRAMS = [
  "Acoustic Grand Piano", "Bright Acoustic Piano", "Electric Grand Piano", "Honky-tonk Piano",
  "Electric Piano 1", "Electric Piano 2", "Harpsichord", "Clavi",
  "Celesta", "Glockenspiel", "Music Box", "Vibraphone",
  "Marimba", "Xylophone", "Tubular Bells", "Dulcimer",
  "Drawbar Organ", "Percussive Organ", "Rock Organ", "Church Organ",
  "Reed Organ", "Accordion", "Harmonica", "Tango Accordion",
  "Acoustic Guitar (nylon)", "Acoustic Guitar (steel)", "Electric Guitar (jazz)", "Electric Guitar (clean)",
  "Electric Guitar (muted)", "Overdriven Guitar", "Distortion Guitar", "Guitar harmonics",
  "Acoustic Bass", "Electric Bass (finger)", "Electric Bass (pick)", "Fretless Bass",
  "Slap Bass 1", "Slap Bass 2", "Synth Bass 1", "Synth Bass 2",
  "Violin", "Viola", "Cello", "Contrabass",
  "Tremolo Strings", "Pizzicato Strings", "Orchestral Harp", "Timpani",
  "String Ensemble 1", "String Ensemble 2", "SynthStrings 1", "SynthStrings 2",
  "Choir Aahs", "Voice Oohs", "Synth Voice", "Orchestra Hit",
  "Trumpet", "Trombone", "Tuba", "Muted Trumpet",
  "French Horn", "Brass Section", "SynthBrass 1", "SynthBrass 2",
  "Soprano Sax", "Alto Sax", "Tenor Sax", "Baritone Sax",
  "Oboe", "English Horn", "Bassoon", "Clarinet",
  "Piccolo", "Flute", "Recorder", "Pan Flute",
  "Blown Bottle", "Shakuhachi", "Whistle", "Ocarina",
  "Lead 1 (square)", "Lead 2 (sawtooth)", "Lead 3 (calliope)", "Lead 4 (chiff)",
  "Lead 5 (charang)", "Lead 6 (voice)", "Lead 7 (fifths)", "Lead 8 (bass + lead)",
  "Pad 1 (new age)", "Pad 2 (warm)", "Pad 3 (polysynth)", "Pad 4 (choir)",
  "Pad 5 (bowed)", "Pad 6 (metallic)", "Pad 7 (halo)", "Pad 8 (sweep)",
  "FX 1 (rain)", "FX 2 (soundtrack)", "FX 3 (crystal)", "FX 4 (atmosphere)",
  "FX 5 (brightness)", "FX 6 (goblins)", "FX 7 (echoes)", "FX 8 (sci-fi)",
  "Sitar", "Banjo", "Shamisen", "Koto",
  "Kalimba", "Bag pipe", "Fiddle", "Shanai",
  "Tinkle Bell", "Agogo", "Steel Drums", "Woodblock",
  "Taiko Drum", "Melodic Tom", "Synth Drum", "Reverse Cymbal",
  "Guitar Fret Noise", "Breath Noise", "Seashore", "Bird Tweet",
  "Telephone Ring", "Helicopter", "Applause", "Gunshot"
];

const PROGRAM_BY_NAME = new Map();
GM_PROGRAMS.forEach((name, index) => PROGRAM_BY_NAME.set(normalizeName(name), index));
// 常用簡寫
Object.entries({
  piano: 0,
  epiano: 4,
  organ: 19,
  guitar: 24,
  bass: 32,
  strings: 48,
  choir: 52,
  violin: 40,
  cello: 42,
  trumpet: 56,
  sax: 65,
  flute: 73,
  bells: 14,
  musicbox: 10,
  xylophone: 13,
  marimba: 12,
  vibraphone: 11,
  glockenspiel: 9,
  tubularbells: 14,
  woodblock: 115,
  taiko: 116,
  synthdrum: 118,
  reversecymbal: 119
}).forEach(([key, value]) => {
  if (!PROGRAM_BY_NAME.has(normalizeName(key))) PROGRAM_BY_NAME.set(normalizeName(key), value);
});

// ---- General MIDI 打擊樂器音高表（通道 10） ---------------------------------

const DRUM_KEYS = [
  ["acoustic_bass_drum", 35], ["bass_drum", 36], ["kick", 36], ["side_stick", 37],
  ["acoustic_snare", 38], ["snare", 38], ["hand_clap", 39], ["clap", 39],
  ["electric_snare", 40], ["low_floor_tom", 41], ["closed_hihat", 42], ["hihat", 42],
  ["high_floor_tom", 43], ["pedal_hihat", 44], ["low_tom", 45], ["open_hihat", 46],
  ["low_mid_tom", 47], ["hi_mid_tom", 48], ["crash_cymbal_1", 49], ["crash", 49],
  ["high_tom", 50], ["ride_cymbal_1", 51], ["ride", 51], ["chinese_cymbal", 52],
  ["ride_bell", 53], ["tambourine", 54], ["splash_cymbal", 55], ["cowbell", 56],
  ["crash_cymbal_2", 57], ["vibraslap", 58], ["ride_cymbal_2", 59], ["hi_bongo", 60],
  ["low_bongo", 61], ["mute_hi_conga", 62], ["open_hi_conga", 63], ["low_conga", 64],
  ["high_timbale", 65], ["low_timbale", 66], ["high_agogo", 67], ["low_agogo", 68],
  ["cabasa", 69], ["maracas", 70], ["short_whistle", 71], ["long_whistle", 72],
  ["short_guiro", 73], ["long_guiro", 74], ["claves", 75], ["hi_wood_block", 76],
  ["woodblock", 76], ["low_wood_block", 77], ["mute_cuica", 78], ["open_cuica", 79],
  ["mute_triangle", 80], ["open_triangle", 81], ["shaker", 82], ["jingle_bell", 83],
  ["bell_tree", 84], ["castanets", 85], ["mute_surdo", 86], ["open_surdo", 87]
];

const DRUM_BY_NAME = new Map(DRUM_KEYS.map(([name, note]) => [normalizeName(name), note]));

// ---- 音高解析 ----------------------------------------------------------------

const NOTE_SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/**
 * 將音高描述轉成 MIDI note number（0–127）。
 * 支援："C4"、"F#3"、"Bb2"、數字（60）、打擊樂器名稱（"side_stick"）。
 */
export function noteToMidi(pitch) {
  if (typeof pitch === "number") {
    if (!Number.isFinite(pitch)) throw new Error(`音高無效：${pitch}`);
    const n = Math.round(pitch);
    if (n < 0 || n > 127) throw new Error(`音高超出 0–127：${pitch}`);
    return n;
  }
  if (typeof pitch !== "string") {
    throw new Error(`音高必須是字串或數字，收到：${JSON.stringify(pitch)}`);
  }
  const text = pitch.trim();
  if (/^\d+$/.test(text)) return noteToMidi(Number(text));

  const match = /^([A-Ga-g])([#b♯♭]?)(-?\d+)$/.exec(text);
  if (match) {
    const base = NOTE_SEMITONES[match[1].toUpperCase()];
    const accidental = match[2] === "#" || match[2] === "♯" ? 1 : match[2] === "b" || match[2] === "♭" ? -1 : 0;
    const octave = Number(match[3]);
    const midi = (octave + 1) * 12 + base + accidental;
    if (midi < 0 || midi > 127) throw new Error(`音高超出 0–127：${pitch}`);
    return midi;
  }

  const drum = DRUM_BY_NAME.get(normalizeName(text));
  if (drum !== undefined) return drum;

  throw new Error(
    `無法辨識的音高「${pitch}」；可用 C4 / F#3 / Bb2 / 60，或打擊樂器名稱如 side_stick、hi_wood_block`
  );
}

// ---- 樂器解析 ----------------------------------------------------------------

function resolveProgram(program, channel) {
  if (program === undefined || program === null) return null;
  if (channel === 10) return null; // 通道 10 是打擊樂器軌，不送 program change
  if (typeof program === "number") {
    const n = Math.round(program);
    if (n < 0 || n > 127) throw new Error(`樂器編號超出 0–127：${program}`);
    return n;
  }
  if (typeof program === "string") {
    const key = normalizeName(program);
    if (key === "percussion" || key === "drums" || key === "drum") return null;
    if (PROGRAM_BY_NAME.has(key)) return PROGRAM_BY_NAME.get(key);
    throw new Error(`未知的樂器名稱「${program}」；請用 GM 樂器名稱（如 glockenspiel）或 0–127 編號`);
  }
  throw new Error(`program 必須是字串或數字，收到：${JSON.stringify(program)}`);
}

// ---- 二進位工具 --------------------------------------------------------------

/** 可變長度數量（Variable-Length Quantity），用於 delta time。 */
function vlq(value) {
  if (!Number.isFinite(value) || value < 0) throw new Error(`delta time 不可為負：${value}`);
  let n = Math.round(value);
  const bytes = [n & 0x7f];
  n >>= 7;
  while (n > 0) {
    bytes.unshift((n & 0x7f) | 0x80);
    n >>= 7;
  }
  return bytes;
}

function u16(value) {
  return [(value >> 8) & 0xff, value & 0xff];
}

function u32(value) {
  return [(value >> 24) & 0xff, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

function textBytes(text) {
  return [...Buffer.from(String(text), "utf8")];
}

function metaEvent(type, data) {
  return [0xff, type, ...vlq(data.length), ...data];
}

function trackChunk(events) {
  const body = [];
  events.forEach((event) => body.push(...vlq(event.delta), ...event.bytes));
  return Buffer.concat([
    Buffer.from("MTrk", "ascii"),
    Buffer.from(u32(body.length)),
    Buffer.from(body)
  ]);
}

// ---- 主要建構函式 ------------------------------------------------------------

function clampInt(value, min, max, label) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) throw new Error(`${label} 不是數字：${value}`);
  if (n < min || n > max) throw new Error(`${label} 超出範圍 ${min}–${max}：${value}`);
  return n;
}

/**
 * 把 JSON spec 轉成 SMF Format 1 的 Buffer。
 * @param {object} spec
 * @returns {{ buffer: Buffer, summary: object }}
 */
export function buildMidi(spec) {
  if (!spec || typeof spec !== "object") throw new Error("spec 必須是 JSON 物件");
  const name = spec.name ?? "untitled";
  const bpm = Number(spec.bpm ?? 120);
  if (!Number.isFinite(bpm) || bpm <= 0) throw new Error(`bpm 必須大於 0：${spec.bpm}`);
  const ticksPerBeat = clampInt(spec.ticksPerBeat ?? 480, 1, 32767, "ticksPerBeat");
  const timeUnit = spec.timeUnit ?? "beat";
  if (timeUnit !== "beat" && timeUnit !== "second") {
    throw new Error(`timeUnit 只能是 "beat" 或 "second"：${timeUnit}`);
  }
  const signature = Array.isArray(spec.timeSignature) ? spec.timeSignature : [4, 4];
  const sigNumerator = clampInt(signature[0] ?? 4, 1, 32, "timeSignature[0]");
  const sigDenominator = clampInt(signature[1] ?? 4, 1, 32, "timeSignature[1]");
  const denominatorPow = Math.round(Math.log2(sigDenominator));
  if (2 ** denominatorPow !== sigDenominator) {
    throw new Error(`拍號分母必須是 2 的次方：${sigDenominator}`);
  }

  const toTicks = (value) =>
    timeUnit === "second"
      ? (value * bpm * ticksPerBeat) / 60
      : value * ticksPerBeat;

  if (!Array.isArray(spec.tracks) || spec.tracks.length === 0) {
    throw new Error("spec.tracks 至少要有一條軌道");
  }
  if (spec.tracks.length > 15) {
    throw new Error("SMF Format 1 最多 15 條音符軌（加上 conductor 軌共 16 條）");
  }

  let maxTick = 0;
  let noteCount = 0;
  let minNoteTick = Infinity;

  // 每條軌道的事件：{ tick, order, bytes }
  const builtTracks = spec.tracks.map((track, trackIndex) => {
    const label = `tracks[${trackIndex}]`;
    const channel = clampInt(track.channel ?? 1, 1, 16, `${label}.channel`);
    const ch = channel - 1;
    const program = resolveProgram(track.program, channel);
    const events = [];
    const push = (tick, order, bytes) => {
      const t = Math.round(tick);
      events.push({ tick: t, order, bytes });
      if (t > maxTick) maxTick = t;
    };

    // 軌道名稱
    push(0, 0, metaEvent(0x03, textBytes(track.name ?? `Track ${trackIndex + 1}`)));
    if (program !== null) push(0, 1, [0xc0 | ch, program]);
    if (track.volume !== undefined) push(0, 1, [0xb0 | ch, 7, clampInt(track.volume, 0, 127, `${label}.volume`)]);
    if (track.pan !== undefined) push(0, 1, [0xb0 | ch, 10, clampInt(track.pan, 0, 127, `${label}.pan`)]);

    const notes = Array.isArray(track.notes) ? track.notes : [];
    notes.forEach((note, noteIndex) => {
      const noteLabel = `${label}.notes[${noteIndex}]`;
      const pitches = Array.isArray(note.pitch) ? note.pitch : [note.pitch];
      if (pitches.length === 0) throw new Error(`${noteLabel}.pitch 不可為空`);
      const startTick = Math.max(0, Math.round(toTicks(Number(note.start ?? 0))));
      const durationTicks = Math.max(1, Math.round(toTicks(Number(note.duration ?? 0.25))));
      const velocity = clampInt(note.velocity ?? 100, 1, 127, `${noteLabel}.velocity`);
      pitches.forEach((pitch) => {
        const midi = noteToMidi(pitch);
        push(startTick, 3, [0x90 | ch, midi, velocity]);
        push(startTick + durationTicks, 2, [0x80 | ch, midi, 0]);
        noteCount += 1;
        if (startTick < minNoteTick) minNoteTick = startTick;
      });
    });

    // 事件依 tick 排序；同 tick 時：meta → program/CC → note-off → note-on
    events.sort((a, b) => a.tick - b.tick || a.order - b.order);
    const withDelta = [];
    let prev = 0;
    events.forEach((event) => {
      withDelta.push({ delta: event.tick - prev, bytes: event.bytes });
      prev = event.tick;
    });
    // 軌道結束：先確保所有 note-off 之後才 EOT
    withDelta.push({ delta: 0, bytes: metaEvent(0x2f, []) });
    return trackChunk(withDelta);
  });

  // conductor 軌（第 0 軌）：曲名、速度、拍號
  const microsPerBeat = Math.round(60000000 / bpm);
  const conductor = [
    { delta: 0, bytes: metaEvent(0x03, textBytes(name)) },
    { delta: 0, bytes: metaEvent(0x51, [(microsPerBeat >> 16) & 0xff, (microsPerBeat >> 8) & 0xff, microsPerBeat & 0xff]) },
    { delta: 0, bytes: metaEvent(0x58, [sigNumerator, denominatorPow, 24, 8]) },
    { delta: 0, bytes: metaEvent(0x2f, []) }
  ];

  const trackCount = builtTracks.length + 1;
  const header = Buffer.concat([
    Buffer.from("MThd", "ascii"),
    Buffer.from(u32(6)),
    Buffer.from(u16(1)), // format 1
    Buffer.from(u16(trackCount)),
    Buffer.from(u16(ticksPerBeat))
  ]);

  const buffer = Buffer.concat([header, trackChunk(conductor), ...builtTracks]);
  const durationSeconds = maxTick / ticksPerBeat * (60 / bpm);

  return {
    buffer,
    summary: {
      name,
      bpm,
      ticksPerBeat,
      timeUnit,
      tracks: trackCount,
      notes: noteCount,
      maxTick,
      firstNoteTick: Number.isFinite(minNoteTick) ? minNoteTick : 0,
      durationSeconds: Math.round(durationSeconds * 1000) / 1000
    }
  };
}

/**
 * 建構並寫出 .mid 檔。
 * @param {object} spec
 * @param {string} outPath
 */
export async function writeMidi(spec, outPath) {
  const { buffer, summary } = buildMidi(spec);
  const abs = resolve(outPath);
  await mkdir(dirname(abs), { recursive: true });
  await writeFile(abs, buffer);
  return { path: abs, bytes: buffer.length, ...summary };
}

// ---- CLI ---------------------------------------------------------------------

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  if (args.length < 2) {
    console.error("用法：node midi-gen.mjs <spec.json> <out.mid>");
    process.exit(1);
  }
  try {
    const spec = JSON.parse(await readFile(resolve(args[0]), "utf8"));
    const info = await writeMidi(spec, args[1]);
    console.log(
      `✔ ${info.path}\n  ${info.bytes} bytes｜${info.tracks} 軌｜${info.notes} 個音符｜` +
        `${info.bpm} BPM｜${info.durationSeconds}s`
    );
  } catch (err) {
    console.error(`✘ 生成失敗：${err.message}`);
    process.exit(1);
  }
}
