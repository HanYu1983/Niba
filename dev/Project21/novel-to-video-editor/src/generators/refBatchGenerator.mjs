import path from 'node:path';
import { isAudioReference, listReferenceFiles } from '../assetService.mjs';
import { describeToolCall, runToolScript } from '../lib/tools.mjs';

const SCRIPT = 'generate_refs_from_json.mjs';

/**
 * 一次呼叫 workspace 工具產生「全部」參考（圖片與音訊）。
 *
 * 工具不帶 --id 時會走 story.references 全部項目（見 generate_refs_from_json.mjs）：
 * type=audio 的項目會改叫 t2v_prompt_to_audio.mjs，其餘走 z_image_t2i。
 * 比 editor 逐筆呼叫 --id 少了 N 次 process/queue 往返。
 * 工具在部分失敗或略過時會以 exit code 1 結束，但仍會印出 JSON 摘要，所以容許非 0。
 */
export function buildRefBatchArgs(project, config) {
  const cfg = config.generation.refs;
  const args = [
    '--json', project.filePath,
    '--output', project.refsDir,
    '--width', String(cfg.width),
    '--height', String(cfg.height),
  ];
  if (cfg.model) args.push('--model', cfg.model);
  if (cfg.audioDuration !== undefined) args.push('--audio-duration', String(cfg.audioDuration));
  if (cfg.force) args.push('--force');
  return args;
}

function failureReasonFromStderr(stderr, refId) {
  const line = String(stderr || '').split(/\r?\n/).find((text) => text.includes(`${refId} FAILED`));
  return line ? line.split('FAILED').slice(1).join('FAILED').trim() : null;
}

export async function generateAllRefImages({ project, config }) {
  const cfg = config.generation.refs;
  const references = project.data.references;
  const before = new Map();
  for (const reference of references) {
    const dir = path.join(project.refsDir, reference.id);
    before.set(reference.id, new Set((await listReferenceFiles(dir, reference)).map((file) => file.name)));
  }

  const args = buildRefBatchArgs(project, config);
  const timeoutMs = Math.min(cfg.timeoutSec * Math.max(1, references.length) * 1000, 6 * 3600 * 1000);
  let result;
  try {
    result = await runToolScript(config, SCRIPT, args, { timeoutMs, allowNonZero: true });
  } catch (error) {
    throw new Error(`參考批次生成失敗：${error.message}\n指令：${describeToolCall(SCRIPT, args)}`);
  }

  const failedIds = new Set(Array.isArray(result.summary?.failed) ? result.summary.failed : []);
  const items = [];
  for (const reference of references) {
    const dir = path.join(project.refsDir, reference.id);
    const files = await listReferenceFiles(dir, reference);
    const fresh = files.find((file) => !before.get(reference.id).has(file.name)) ?? files[0];
    const reason = failureReasonFromStderr(result.stderr, reference.id);
    if (failedIds.has(reference.id)) {
      items.push({ id: reference.id, fileName: null, error: reason || '工具回報失敗' });
      continue;
    }
    if (!fresh) {
      const kind = isAudioReference(reference) ? '音訊' : '圖片';
      items.push({ id: reference.id, fileName: null, error: `工具未產生${kind}檔（可能缺少 prompt 或該 ref 被略過）` });
      continue;
    }
    items.push({
      id: reference.id,
      fileName: fresh.name,
      filePath: path.join(dir, fresh.name),
      error: null,
    });
  }

  return {
    items,
    generatedCount: items.filter((item) => item.fileName).length,
    failedCount: items.filter((item) => !item.fileName).length,
    summary: result.summary || null,
    exitCode: result.exitCode,
    command: describeToolCall(SCRIPT, args),
  };
}
