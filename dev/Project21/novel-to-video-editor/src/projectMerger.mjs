import fs from 'node:fs/promises';
import path from 'node:path';
import { resolveProjectKey } from './config.mjs';
import { readMetadata } from './metadataService.mjs';
import { invalidateProjectCache, loadProject, normalizeProjectData } from './scanner.mjs';
import { pathExists } from './lib/fsUtils.mjs';

const INVALID_FILE_CHARS = /[<>:"/\\|?*\u0000-\u001f]/;
/** 背景下載狀態檔不複製到合併後的專案，避免新專案一載入就被當成有待下載工作。 */
const SKIP_OUTPUT_FILES = new Set(['render_jobs.json', 'download_report.json']);
const CHOICE_SEPARATOR = '\u0000';

function normalizeProjectKeys(projectKeys) {
  if (!Array.isArray(projectKeys)) throw new Error('projectKeys 必須是陣列');
  const keys = projectKeys.map((key) => String(key ?? '').trim()).filter(Boolean);
  if (keys.length < 2) throw new Error('請至少選擇 2 個專案 JSON 進行合併');
  const seen = new Set();
  for (const key of keys) {
    if (seen.has(key)) throw new Error(`專案重複選取：${key}`);
    seen.add(key);
  }
  return keys;
}

/** 讀取來源專案的原始 JSON（保留元素與頂層的未知欄位）與顯示名稱。 */
async function readSource(config, key, order) {
  const project = await loadProject(config, key);
  let raw;
  try {
    raw = JSON.parse(await fs.readFile(project.filePath, 'utf8'));
  } catch (error) {
    throw new Error(`無法解析劇本 ${project.key}：${error.message}`);
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`劇本 ${project.key} 最外層必須是 JSON 物件`);
  }
  if (!Array.isArray(raw.references) || !Array.isArray(raw.shots)) {
    throw new Error(`劇本 ${project.key} 缺少 references / shots 陣列`);
  }
  let name = '';
  try {
    name = (await readMetadata(project)).name || '';
  } catch {
    name = '';
  }
  return { order, key: project.key, project, raw, name, displayName: name || project.key };
}

/**
 * 依專案順序收集 references / shots；Map 的插入順序就是扁平合併後的順序
 * （同 id 第一次出現的位置由最前面的專案決定）。
 */
function collectEntries(sources, field) {
  const entries = new Map();
  for (const source of sources) {
    for (const item of source.raw[field]) {
      const id = item?.id;
      if (typeof id !== 'string' || !id.trim()) {
        throw new Error(`劇本 ${source.key} 的 ${field} 有缺少 id 的元素`);
      }
      let entry = entries.get(id);
      if (!entry) {
        entry = { id, versions: [] };
        entries.set(id, entry);
      }
      entry.versions.push({ source, item });
    }
  }
  return entries;
}

function normalizeChoiceKind(kind) {
  const key = typeof kind === 'string' ? kind.trim().toLowerCase() : '';
  if (key === 'reference' || key === 'references') return 'ref';
  if (key === 'shots') return 'shot';
  return key;
}

function parseChoices(choices) {
  const map = new Map();
  if (!Array.isArray(choices)) return map;
  for (const choice of choices) {
    const kind = normalizeChoiceKind(choice?.kind);
    if (kind !== 'ref' && kind !== 'shot') throw new Error(`不支援的合併選擇類型：${choice?.kind}`);
    const id = String(choice?.id ?? '').trim();
    const projectKey = String(choice?.projectKey ?? '').trim();
    if (!id) throw new Error('合併選擇缺少元素 id');
    if (!projectKey) throw new Error(`元素 ${id} 的合併選擇缺少來源專案`);
    map.set(`${kind}${CHOICE_SEPARATOR}${id}`, projectKey);
  }
  return map;
}

function versionPayload(kind, version) {
  const { source, item } = version;
  const base = {
    projectKey: source.key,
    order: source.order,
    projectName: source.displayName,
    rawJson: JSON.stringify(item, null, 2),
  };
  if (kind === 'ref') {
    return {
      ...base,
      type: item.type === undefined || item.type === null ? 'character_with_env' : String(item.type),
      prompt: typeof item.prompt === 'string' ? item.prompt : '',
      duration: null,
      dialog: null,
      refIds: null,
    };
  }
  return {
    ...base,
    type: null,
    prompt: typeof item.prompt === 'string' ? item.prompt : '',
    duration: Number.isInteger(item.duration) ? item.duration : null,
    dialog: typeof item.dialog === 'string' ? item.dialog : '',
    refIds: Array.isArray(item.ref_ids) ? item.ref_ids.map(String) : null,
  };
}

function buildMergedData(sources, choiceMap) {
  const refEntries = collectEntries(sources, 'references');
  const shotEntries = collectEntries(sources, 'shots');

  for (const [composite, projectKey] of choiceMap) {
    const [kind, id] = composite.split(CHOICE_SEPARATOR);
    const entries = kind === 'ref' ? refEntries : shotEntries;
    const entry = entries.get(id);
    if (!entry) throw new Error(`找不到要套用選擇的元素：${id}`);
    if (!entry.versions.some((version) => version.source.key === projectKey)) {
      throw new Error(`元素 ${id} 沒有來自 ${projectKey} 的版本`);
    }
  }

  const chosenRefs = new Map();
  const chosenShots = new Map();
  const buildList = (kind, entries, chosenMap) => {
    const list = [];
    for (const entry of entries.values()) {
      const chosenKey = choiceMap.get(`${kind}${CHOICE_SEPARATOR}${entry.id}`);
      const version = chosenKey
        ? entry.versions.find((item) => item.source.key === chosenKey)
        : entry.versions[0];
      chosenMap.set(entry.id, version.source.key);
      list.push(JSON.parse(JSON.stringify(version.item)));
    }
    return list;
  };
  const references = buildList('ref', refEntries, chosenRefs);
  const shots = buildList('shot', shotEntries, chosenShots);
  return { refEntries, shotEntries, references, shots, chosenRefs, chosenShots };
}

function mergeTopLevel(baseRaw, references, shots) {
  const merged = JSON.parse(JSON.stringify(baseRaw));
  merged.references = references;
  merged.shots = shots;
  return merged;
}

/** 預覽合併：只讀不寫，回傳扁平化數量與同 id 衝突清單（預設版本為順序最前面的專案）。 */
export async function buildMergePreview(config, projectKeys) {
  const keys = normalizeProjectKeys(projectKeys);
  const sources = [];
  for (let index = 0; index < keys.length; index += 1) {
    sources.push(await readSource(config, keys[index], index + 1));
  }

  const refEntries = collectEntries(sources, 'references');
  const shotEntries = collectEntries(sources, 'shots');
  const conflicts = [];
  const pushConflicts = (kind, entries) => {
    for (const entry of entries.values()) {
      if (entry.versions.length < 2) continue;
      conflicts.push({
        id: entry.id,
        kind,
        defaultProjectKey: entry.versions[0].source.key,
        versions: entry.versions.map((version) => versionPayload(kind, version)),
      });
    }
  };
  pushConflicts('ref', refEntries);
  pushConflicts('shot', shotEntries);

  const merged = buildMergedData(sources, new Map());
  const mergedRaw = mergeTopLevel(sources[0].raw, merged.references, merged.shots);
  let warnings = [];
  try {
    warnings = normalizeProjectData(mergedRaw, '合併結果').warnings;
  } catch (error) {
    warnings = [`合併結果驗證失敗：${error.message}`];
  }

  const sourcePayload = [];
  for (const source of sources) {
    let outputExists = false;
    try {
      outputExists = (await fs.stat(source.project.outputDir)).isDirectory();
    } catch {
      outputExists = false;
    }
    sourcePayload.push({
      key: source.key,
      order: source.order,
      name: source.name,
      displayName: source.displayName,
      refCount: source.raw.references.length,
      shotCount: source.raw.shots.length,
      outputExists,
    });
  }

  return {
    sources: sourcePayload,
    totalReferences: refEntries.size,
    totalShots: shotEntries.size,
    conflicts,
    warnings,
  };
}

function resolveMergeTarget(config, folderName, fileName) {
  if (typeof folderName !== 'string' || !folderName.trim()) {
    throw new Error('請指定合併後專案要存放的資料夾');
  }
  const folder = folderName.trim();
  if (folder === '.' || folder === '..' || folder.startsWith('.') || /[/\\\0]/.test(folder)) {
    throw new Error(`不合法的資料夾名稱：${folderName}`);
  }
  if (typeof fileName !== 'string') throw new Error('檔名必須是字串');
  let name = fileName.trim();
  if (!name) throw new Error('檔名不能是空的');
  if (!/\.json$/i.test(name)) name = `${name}.json`;

  const base = name.slice(0, -'.json'.length);
  if (!base || base === '.' || base === '..' || base.startsWith('.')) {
    throw new Error(`不合法的檔名：${fileName}`);
  }
  if (INVALID_FILE_CHARS.test(base) || /[. ]$/.test(base)) {
    throw new Error(`不合法的檔名：${fileName}（不可包含路徑或 Windows 保留字元）`);
  }
  if (base.length > 80) throw new Error('檔名最多 80 字');
  if (/(^|\.)metadata$/i.test(base)) throw new Error('metadata.json 不是專案檔名');

  return resolveProjectKey(config, `${folder}/${base}.json`);
}

async function copyFileWithTime(src, dest, { overwrite }) {
  if (!overwrite && (await pathExists(dest))) return { files: 0, bytes: 0 };
  const stat = await fs.stat(src);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.copyFile(src, dest);
  // 保留原 mtime：編輯器「自動取最新」依 mtime 排序，複製後順序才和來源一致。
  await fs.utimes(dest, stat.atime, stat.mtime);
  return { files: 1, bytes: stat.size };
}

async function copyEntry(src, dest, options) {
  const stat = await fs.lstat(src);
  if (stat.isDirectory()) {
    await fs.mkdir(dest, { recursive: true });
    const entries = await fs.readdir(src, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name, 'en'));
    let files = 0;
    let bytes = 0;
    for (const entry of entries) {
      const sub = await copyEntry(path.join(src, entry.name), path.join(dest, entry.name), options);
      files += sub.files;
      bytes += sub.bytes;
    }
    return { files, bytes };
  }
  if (stat.isFile()) return copyFileWithTime(src, dest, options);
  return { files: 0, bytes: 0 };
}

/**
 * 把各來源專案的生成檔案複製到合併後的 output：
 * - refs/<refId>/、video/<shotId>/ 只複製「合併後實際採用的版本」的來源。
 * - 其他輸出檔（例如 final_*.mp4、字幕）全部複製，同名時以順序較前面的專案為準。
 * - render_jobs.json / download_report.json / .refs_stage_* 屬於狀態與暫存，不複製。
 */
async function copySourceOutputs(sources, targetProject, chosenRefs, chosenShots) {
  const stats = { files: 0, bytes: 0, missingOutputs: [] };

  for (const source of sources) {
    let outputStat;
    try {
      outputStat = await fs.stat(source.project.outputDir);
    } catch {
      stats.missingOutputs.push(source.key);
      continue;
    }
    if (!outputStat.isDirectory()) {
      stats.missingOutputs.push(source.key);
      continue;
    }

    const entries = await fs.readdir(source.project.outputDir, { withFileTypes: true });
    for (const entry of entries) {
      const name = entry.name;
      const srcPath = path.join(source.project.outputDir, name);
      if (name.startsWith('.refs_stage_')) continue;
      if (SKIP_OUTPUT_FILES.has(name)) continue;

      if (name === 'refs' && entry.isDirectory()) {
        const refEntries = await fs.readdir(srcPath, { withFileTypes: true });
        for (const refEntry of refEntries) {
          if (chosenRefs.get(refEntry.name) !== source.key) continue;
          const copied = await copyEntry(
            path.join(srcPath, refEntry.name),
            path.join(targetProject.refsDir, refEntry.name),
            { overwrite: true },
          );
          stats.files += copied.files;
          stats.bytes += copied.bytes;
        }
        continue;
      }

      if (name === 'video' && entry.isDirectory()) {
        const videoEntries = await fs.readdir(srcPath, { withFileTypes: true });
        for (const videoEntry of videoEntries) {
          if (chosenShots.get(videoEntry.name) !== source.key) continue;
          const copied = await copyEntry(
            path.join(srcPath, videoEntry.name),
            path.join(targetProject.videoDir, videoEntry.name),
            { overwrite: true },
          );
          stats.files += copied.files;
          stats.bytes += copied.bytes;
        }
        continue;
      }

      const copied = await copyEntry(srcPath, path.join(targetProject.outputDir, name), { overwrite: false });
      stats.files += copied.files;
      stats.bytes += copied.bytes;
    }
  }

  return stats;
}

/**
 * 合併多個專案 JSON 成一個新專案：
 * - references / shots 依 projectKeys 順序扁平合併，同 id 只保留一個位置（第一次出現的位置）。
 * - 同 id 衝突依 choices 選擇版本；未指定時採用順序最前面的專案版本。
 * - 頂層其他欄位沿用順序最前面的專案，references / shots 換成合併結果。
 * - 寫入新劇本檔（不可覆蓋既有專案），再把各來源 output 內對應的生成檔案複製到新專案 output。
 */
export async function mergeProjects(config, { projectKeys, targetFolder, fileName, choices } = {}) {
  const keys = normalizeProjectKeys(projectKeys);
  const target = resolveMergeTarget(config, targetFolder, fileName);
  if (await pathExists(target.filePath)) {
    throw new Error(`專案已存在：${target.key}（請換一個檔名或資料夾）`);
  }

  const sources = [];
  for (let index = 0; index < keys.length; index += 1) {
    sources.push(await readSource(config, keys[index], index + 1));
  }
  const choiceMap = parseChoices(choices);
  const merged = buildMergedData(sources, choiceMap);
  const mergedRaw = mergeTopLevel(sources[0].raw, merged.references, merged.shots);
  const normalized = normalizeProjectData(mergedRaw, target.fileName);
  const conflictCount = [...merged.refEntries.values(), ...merged.shotEntries.values()]
    .filter((entry) => entry.versions.length > 1).length;

  await fs.mkdir(target.folderPath, { recursive: true });
  const text = `${JSON.stringify(mergedRaw, null, 2)}\n`;
  try {
    await fs.writeFile(target.filePath, text, { encoding: 'utf8', flag: 'wx' });
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error(`專案已存在：${target.key}（請換一個檔名或資料夾）`);
    throw new Error(`寫入合併後劇本失敗：${error.message}`);
  }
  invalidateProjectCache(target.filePath);

  let copied;
  try {
    copied = await copySourceOutputs(sources, target, merged.chosenRefs, merged.chosenShots);
  } catch (error) {
    // 複製失敗時移除剛建立的劇本檔，避免留下不完整的專案。
    await fs.rm(target.filePath, { force: true });
    invalidateProjectCache(target.filePath);
    throw new Error(`複製生成檔案失敗：${error.message}`);
  }

  const missingNote = copied.missingOutputs.length
    ? `；${copied.missingOutputs.length} 個來源沒有 output 資料夾`
    : '';
  return {
    success: true,
    projectKey: target.key,
    message: `已合併 ${sources.length} 個專案 → ${target.key}`
      + `（${normalized.data.references.length} 參考、${normalized.data.shots.length} 分鏡，`
      + `複製 ${copied.files} 個檔案${missingNote}）`,
    refCount: normalized.data.references.length,
    shotCount: normalized.data.shots.length,
    conflictCount,
    copiedFiles: copied.files,
    copiedBytes: copied.bytes,
    missingOutputs: copied.missingOutputs,
    warnings: normalized.warnings,
  };
}
