/**
 * 生成尺寸（size profile）。
 *
 * 每個尺寸都是一套獨立的輸出環境：`output/<劇本>/video/<WxH>/` 內有自己的
 * `render_jobs.json`、`download_report.json` 與 `<shotId>/` 影片資料夾，
 * 因此切換尺寸時只會看到該尺寸的版本，合併也只會合併同尺寸的檔案。
 *
 * 為了不破壞既有專案，預設尺寸（flatSizeKey）暫時沿用舊的平鋪路徑
 * `output/<劇本>/video/`；等一次性搬移完成後把 flatSizeKey 設為 null，
 * 所有尺寸就統一在 `video/<WxH>/` 底下。
 */

export const SIZE_PRESETS = [
  { key: '352x608', width: 352, height: 608, orientation: 'portrait' },
  { key: '416x736', width: 416, height: 736, orientation: 'portrait' },
  { key: '480x864', width: 480, height: 864, orientation: 'portrait' },
  { key: '544x960', width: 544, height: 960, orientation: 'portrait' },
  { key: '608x352', width: 608, height: 352, orientation: 'landscape' },
  { key: '736x416', width: 736, height: 416, orientation: 'landscape' },
  { key: '864x480', width: 864, height: 480, orientation: 'landscape' },
  { key: '960x544', width: 960, height: 544, orientation: 'landscape' },
];

export const PRESET_KEYS = SIZE_PRESETS.map((size) => size.key);

/** 與既有專案相容的預設尺寸（config.generation.video.width/height 的預設值）。 */
export const DEFAULT_SIZE_KEY = '416x736';

const ORIENTATION_LABEL = { portrait: '直式', landscape: '橫式' };
const SIZE_KEY_RE = /^(\d{2,5})x(\d{2,5})$/i;

export function isPresetKey(key) {
  return PRESET_KEYS.includes(String(key || '').toLowerCase());
}

/**
 * 解析 "416x736" 這種尺寸字串。允許非 preset 的尺寸（之後再加新尺寸時不必改程式），
 * 但要求是 16 的倍數且落在合理範圍，避免把奇怪的數字送進模型。
 */
export function parseSizeKey(value) {
  const raw = String(value ?? '').trim().toLowerCase();
  const match = raw.match(SIZE_KEY_RE);
  if (!match) throw new Error(`尺寸格式必須是 "<寬>x<高>"，例如 416x736，收到：${value}`);
  const width = Number(match[1]);
  const height = Number(match[2]);
  for (const [label, n] of [['寬', width], ['高', height]]) {
    if (!Number.isInteger(n) || n < 128 || n > 2048) throw new Error(`尺寸${label}必須是 128–2048 的整數：${value}`);
    if (n % 16 !== 0) throw new Error(`尺寸${label}必須是 16 的倍數：${value}`);
  }
  return {
    key: `${width}x${height}`,
    width,
    height,
    orientation: height >= width ? 'portrait' : 'landscape',
  };
}

/** 取尺寸；空值時回退到預設尺寸。 */
export function normalizeSize(value, fallback = DEFAULT_SIZE_KEY) {
  const raw = value === null || value === undefined || value === '' ? fallback : value;
  return parseSizeKey(raw);
}

export function sizeLabel(size) {
  const parsed = typeof size === 'string' ? parseSizeKey(size) : size;
  return `${parsed.width} × ${parsed.height}（${ORIENTATION_LABEL[parsed.orientation] || '自訂'}）`;
}

/** 把使用者勾選的清單正規化：只留合法尺寸、去重、保持 preset 順序。 */
export function normalizeSizeList(values, fallback = PRESET_KEYS) {
  const list = Array.isArray(values) ? values : [];
  const parsed = [];
  for (const value of list) {
    try {
      const size = parseSizeKey(value);
      if (!parsed.some((item) => item.key === size.key)) parsed.push(size);
    } catch {
      // 忽略無效值（例如手動編輯過 app-metadata.json）。
    }
  }
  if (!parsed.length) return [...fallback];
  return parsed.map((size) => size.key);
}

/** 合併檔名前綴：final_416x736_20261210-203000.mp4 */
export function finalBaseName(sizeKey) {
  return `final_${normalizeSize(sizeKey).key}`;
}

/**
 * 從 final_*.mp4 / final_*.srt 檔名取出尺寸。
 * 舊檔（final_<timestamp>.mp4）沒有尺寸片段，回傳 null 由呼叫端視為預設尺寸。
 */
export function parseArtifactSize(fileName) {
  const match = String(fileName || '').match(/_(\d{2,5}x\d{2,5})_/i);
  if (!match) return null;
  try {
    return parseSizeKey(match[1]).key;
  } catch {
    return null;
  }
}
