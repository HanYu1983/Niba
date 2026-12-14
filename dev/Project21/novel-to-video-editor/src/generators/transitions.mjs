import { runToolScript } from '../lib/tools.mjs';

/**
 * 轉場效果清單的唯一來源是 workspace/lib/transitions.mjs。
 * 這裡只負責叫 list_transitions.mjs 把註冊表轉成 JSON，並在記憶體快取，
 * 讓 UI 的選單不必自己維護一份（新增效果時兩邊不會不同步）。
 */
const LIST_SCRIPT = 'list_transitions.mjs';

/** 工具跑不起來時的保底清單，至少讓 UI 有「不合併轉場」可選。 */
const FALLBACK = [{ id: 'none', label: '硬切（不處理接縫）', defaultDuration: 0, overlapSec: 0 }];

let cache = null;
let cacheError = null;

function normalizeOption(raw) {
  const id = String(raw?.id ?? '').trim();
  if (!id) return null;
  return {
    id,
    label: String(raw.label ?? id),
    defaultDuration: Number.isFinite(Number(raw.defaultDuration)) ? Number(raw.defaultDuration) : 0,
    overlapSec: Number.isFinite(Number(raw.overlapSec)) ? Number(raw.overlapSec) : 0,
  };
}

/**
 * 回傳 [{ id, label, defaultDuration, overlapSec }]。
 * force 會忽略快取重跑一次工具（例如剛改過 transitions.mjs）。
 */
export async function listMergeTransitions(config, { force = false } = {}) {
  if (cache && !force) return { transitions: cache, error: cacheError };

  try {
    const result = await runToolScript(config, LIST_SCRIPT, [], { timeoutMs: 30_000 });
    const list = Array.isArray(result.summary?.transitions)
      ? result.summary.transitions.map(normalizeOption).filter(Boolean)
      : [];
    if (!list.length) throw new Error('工具沒有回傳任何轉場效果');
    cache = list;
    cacheError = null;
  } catch (error) {
    cache = FALLBACK;
    cacheError = error.message;
    console.warn(`[merge] 無法讀取轉場清單，改用保底值：${error.message}`);
  }

  return { transitions: cache, error: cacheError };
}

/**
 * 把 UI 傳來的 transition / transitionSeconds 驗證成可以交給工具的參數。
 *
 * - 沒指定或指定 none：回傳 { id: 'none', seconds: 0 }，工具就不會加任何轉場參數。
 * - 未知名稱：直接報錯（而不是默默變成硬切），錯誤訊息附上可用清單。
 * - seconds 省略／非正數：用該效果的 defaultDuration；效果本身沒有長度（none）時為 0。
 */
export async function resolveMergeTransition(config, transition, transitionSeconds) {
  const { transitions } = await listMergeTransitions(config);
  const wanted = String(transition ?? '').trim().toLowerCase();
  if (!wanted || wanted === 'none') return { id: 'none', seconds: 0 };

  const option = transitions.find((item) => item.id === wanted);
  if (!option) {
    const available = transitions.map((item) => item.id).join(', ');
    throw new Error(`未知的轉場效果：${transition}（可用：${available}）`);
  }

  const raw = transitionSeconds === undefined || transitionSeconds === null || transitionSeconds === ''
    ? null
    : Number(transitionSeconds);
  if (raw !== null && !Number.isFinite(raw)) {
    throw new Error(`轉場長度必須是數字，收到：${transitionSeconds}`);
  }
  if (raw !== null && raw < 0) {
    throw new Error(`轉場長度不可為負數，收到：${raw}`);
  }

  const seconds = raw === null ? option.defaultDuration : raw;
  if (!(seconds > 0)) {
    throw new Error(
      `轉場「${option.label}」需要大於 0 的長度`
      + (option.defaultDuration > 0 ? `（預設 ${option.defaultDuration}s）` : ''),
    );
  }

  return { id: option.id, seconds };
}
