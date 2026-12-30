import path from 'node:path';

/**
 * 燒錄成品的副檔名標記（四種組合）：
 *
 *   原始影片              final_xxx.mp4
 *   只燒字幕              final_xxx.subtitled.mp4
 *   只燒音樂              final_xxx.music.mp4
 *   字幕＋音樂都有        final_xxx.subtitled.music.mp4
 *
 * 標記可以任意順序出現在副檔名前；解析時會把尾端所有 .subtitled / .music 吃掉，
 * 重建輸出檔名時固定以 .subtitled 在前、.music 在後，避免出現兩種同義檔名。
 */
const TAG_RE = /\.(subtitled|music)$/i;

/** 拆出乾淨主檔名、副檔名，以及是否已燒字幕／音樂。 */
export function parseBurnTags(videoName) {
  const name = String(videoName || '');
  const ext = path.extname(name) || '.mp4';
  let base = name.slice(0, name.length - (path.extname(name)?.length || 0));
  let subtitles = false;
  let music = false;
  let changed = true;
  while (changed) {
    changed = false;
    const match = TAG_RE.exec(base);
    if (!match) break;
    if (match[1].toLowerCase() === 'subtitled') subtitles = true;
    else music = true;
    base = base.slice(0, base.length - match[0].length);
    changed = true;
  }
  return { base, ext, subtitles, music };
}

export function hasBurnedSubtitle(videoName) {
  return parseBurnTags(videoName).subtitles;
}

export function hasBurnedMusic(videoName) {
  return parseBurnTags(videoName).music;
}

/**
 * 依「要加上哪一種燒錄」組出輸出檔名；原本已有的另一種標記會保留。
 *   burnOutputName('final_x.mp4', { subtitles: true })  -> final_x.subtitled.mp4
 *   burnOutputName('final_x.mp4', { music: true })      -> final_x.music.mp4
 *   burnOutputName('final_x.music.mp4', { subtitles: true }) -> final_x.subtitled.music.mp4
 *   burnOutputName('final_x.subtitled.mp4', { music: true }) -> final_x.subtitled.music.mp4
 */
export function burnOutputName(videoName, { subtitles = false, music = false } = {}) {
  const tags = parseBurnTags(videoName);
  const wantSubtitles = subtitles || tags.subtitles;
  const wantMusic = music || tags.music;
  let suffix = '';
  if (wantSubtitles) suffix += '.subtitled';
  if (wantMusic) suffix += '.music';
  return `${tags.base}${suffix}${tags.ext || '.mp4'}`;
}
