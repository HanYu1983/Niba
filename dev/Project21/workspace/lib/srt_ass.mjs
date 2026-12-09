/**
 * SRT → ASS conversion for hard-subtitle burning.
 *
 * The editor used to pass `force_style` to ffmpeg's `subtitles` filter, but that
 * leaves libass guessing the script resolution (usually 384x288) and SRT lines
 * are never re-wrapped, so long Chinese lines overflow a narrow vertical video
 * and get clipped at the frame edges.
 *
 * Here we generate a real ASS file with:
 *   - PlayResX / PlayResY equal to the video size, so Fontsize is in pixels
 *   - WrapStyle: 0 (smart wrapping) and explicit line breaks measured in
 *     character-width units (CJK = 1, Latin letter ≈ 0.55)
 *   - margins based on the frame size
 * That keeps every caption inside the safe area regardless of video width.
 */

const CJK_RE = /[\u1100-\u11FF\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6]/;

/** Approximate glyph width in units of one CJK character (full-width = 1). */
export function charUnits(char) {
  if (char === ' ' || char === '\u3000') return 0.3;
  if (char === '\t') return 1;
  if (CJK_RE.test(char)) return 1;
  if (/[A-Z]/.test(char)) return 0.62;
  if (/[a-z0-9.,:;!?'"()\-]/.test(char)) return 0.52;
  return 0.55;
}

export function stringUnits(text) {
  let units = 0;
  for (const char of String(text)) units += charUnits(char);
  return units;
}

/** Parse SubRip into cues with centisecond timestamps. */
export function parseSrt(text) {
  const source = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const blocks = source.split(/\n{2,}/);
  const cues = [];

  for (const block of blocks) {
    const lines = block.split('\n').filter((line) => line.trim() !== '');
    if (!lines.length) continue;
    let index = 0;
    if (/^\d+$/.test(lines[0].trim())) index = 1;
    const timeLine = lines[index] || '';
    const match = /^(\d{1,3}):(\d{2}):(\d{2})[.,](\d{1,3})\s*-->\s*(\d{1,3}):(\d{2}):(\d{2})[.,](\d{1,3})/.exec(timeLine);
    if (!match) continue;
    const start = toCentiseconds(match[1], match[2], match[3], match[4]);
    const end = toCentiseconds(match[5], match[6], match[7], match[8]);
    const textLines = lines.slice(index + 1);
    if (!textLines.length) continue;
    cues.push({
      start,
      end: Math.max(end, start + 50),
      text: textLines.join('\n'),
    });
  }

  return cues;
}

function toCentiseconds(hours, minutes, seconds, millis) {
  const h = Number(hours) || 0;
  const m = Number(minutes) || 0;
  const s = Number(seconds) || 0;
  const ms = Number(String(millis).padEnd(3, '0').slice(0, 3)) || 0;
  return h * 360000 + m * 6000 + s * 100 + Math.round(ms / 10);
}

/** Centiseconds → ASS timestamp `H:MM:SS.cc`. */
export function formatAssTime(centiseconds) {
  const total = Math.max(0, Math.round(centiseconds));
  const h = Math.floor(total / 360000);
  const m = Math.floor((total % 360000) / 6000);
  const s = Math.floor((total % 6000) / 100);
  const c = total % 100;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
}

/** Keep italics/bold from SRT, strip any other HTML-ish tag. */
function toAssMarkup(raw) {
  return String(raw)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\s*\/\s*i\s*>/gi, '{\\i0}')
    .replace(/<\s*i\s*>/gi, '{\\i1}')
    .replace(/<\s*\/\s*b\s*>/gi, '{\\b0}')
    .replace(/<\s*b\s*>/gi, '{\\b1}')
    .replace(/<\s*\/\s*u\s*>/gi, '{\\u0}')
    .replace(/<\s*u\s*>/gi, '{\\u1}')
    .replace(/<[^>]+>/g, '');
}

function tokenize(line) {
  const tokens = [];
  let latin = '';
  const flushLatin = () => {
    if (latin) {
      tokens.push(latin);
      latin = '';
    }
  };

  for (const char of line) {
    if (char === ' ' || char === '\u3000') {
      flushLatin();
      tokens.push(' ');
    } else if (CJK_RE.test(char)) {
      flushLatin();
      tokens.push(char);
    } else {
      latin += char;
    }
  }
  flushLatin();
  return tokens;
}

/**
 * Greedy wrap measured in CJK-width units. CJK breaks per character; Latin
 * breaks on spaces, and an over-long Latin run is split character-wise so it
 * can never leave the frame.
 */
export function wrapText(text, maxUnits) {
  const limit = Math.max(4, Number(maxUnits) || 12);
  const output = [];

  for (const paragraph of String(text).split('\n')) {
    const tokens = tokenize(paragraph.trim());
    let current = '';
    let currentUnits = 0;

    const pushCurrent = () => {
      const line = current.replace(/\s+$/g, '');
      if (line) output.push(line);
      current = '';
      currentUnits = 0;
    };

    const append = (token) => {
      const units = stringUnits(token);
      if (current && currentUnits + units > limit) pushCurrent();
      if (!current && token === ' ') return;
      current += token;
      currentUnits += units;

      while (currentUnits > limit && current.length > 1) {
        let fitted = '';
        let fittedUnits = 0;
        for (const char of current) {
          const charWidth = charUnits(char);
          if (fitted && fittedUnits + charWidth > limit) break;
          fitted += char;
          fittedUnits += charWidth;
        }
        if (!fitted) fitted = current[0];
        output.push(fitted.replace(/\s+$/g, ''));
        current = current.slice(fitted.length);
        currentUnits = stringUnits(current);
      }
    };

    for (const token of tokens) append(token);
    pushCurrent();
  }

  return output.length ? output : [''];
}

/** Auto font size in pixels (PlayRes = video pixels). */
export function autoFontSize(width, height) {
  const size = Math.round(Math.min(width, height) * 0.06);
  return Math.max(16, Math.min(96, size || 24));
}

/**
 * Build an ASS document for the given frame size.
 * Options are pixel based; `fontSize` / `maxUnits` / margins can be overridden.
 */
export function srtToAss(srtText, {
  width = 416,
  height = 736,
  fontName = 'Microsoft JhengHei',
  fontSize = null,
  marginX = null,
  marginV = null,
  outline = 2,
  shadow = 0,
  maxUnits = null,
  primaryColour = '&H00FFFFFF',
  outlineColour = '&H00000000',
  backColour = '&H80000000',
} = {}) {
  const frameWidth = Math.max(16, Math.round(Number(width) || 416));
  const frameHeight = Math.max(16, Math.round(Number(height) || 736));
  const size = Math.max(8, Math.round(fontSize == null ? autoFontSize(frameWidth, frameHeight) : Number(fontSize)));
  const mX = Math.max(0, Math.round(marginX == null ? frameWidth * 0.04 : Number(marginX)));
  const mV = Math.max(0, Math.round(marginV == null ? frameHeight * 0.05 : Number(marginV)));
  const safeWidth = Math.max(size, frameWidth - mX * 2);
  const limit = Math.max(4, Math.floor(maxUnits == null ? safeWidth / size : Number(maxUnits)));

  const cues = parseSrt(srtText);
  const events = [];
  let maxLineUnits = 0;
  let lineCount = 0;

  for (const cue of cues) {
    const wrapped = wrapText(toAssMarkup(cue.text), limit);
    const assText = wrapped.join('\\N');
    for (const line of wrapped) {
      lineCount += 1;
      maxLineUnits = Math.max(maxLineUnits, stringUnits(line.replace(/\{[^}]*\}/g, '')));
    }
    events.push(
      `Dialogue: 0,${formatAssTime(cue.start)},${formatAssTime(cue.end)},Default,,0,0,0,,${assText}`,
    );
  }

  const header = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${frameWidth}`,
    `PlayResY: ${frameHeight}`,
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Default,${fontName},${size},${primaryColour},&H000000FF,${outlineColour},${backColour},0,0,0,0,100,100,0,0,1,${Math.max(0, Number(outline) || 0)},${Math.max(0, Number(shadow) || 0)},2,${mX},${mX},${mV},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  return {
    ass: `${header.concat(events).join('\n')}\n`,
    stats: {
      cueCount: cues.length,
      lineCount,
      fontSize: size,
      maxUnits: limit,
      maxLineUnits: Math.round(maxLineUnits * 100) / 100,
      marginX: mX,
      marginV: mV,
    },
  };
}
