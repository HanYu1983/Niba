import path from 'node:path';
import { isAudioReference, listReferenceFiles } from '../assetService.mjs';
import { describeToolCall, runToolScript } from '../lib/tools.mjs';

/**
 * 真實參考生成：叫用 workspace/tools/generate_refs_from_json.mjs。
 *
 *   node workspace/tools/generate_refs_from_json.mjs \
 *     --json <劇本 JSON> --output <output/劇本檔名/refs> --id <ref_id> --force
 *
 * type 為 audio 的參考由工具內部改叫 t2v_prompt_to_audio.mjs，產物是
 * <refsDir>/<ref_id>/t2v_*.wav；其他類型走 z-image，產物是 plate_*.png。
 * 這裡回傳新產生（或最新）的那一個檔案。
 * resolver 已負責驗證專案、reference、自動選用 metadata 與組靜態 URL。
 */

/** 單筆參考的工具參數；音訊參考不需要圖片尺寸與模型。 */
export function buildRefArgs(project, reference, config) {
  const cfg = config.generation.refs;
  const args = [
    '--json', project.filePath,
    '--output', project.refsDir,
    '--id', reference.id,
  ];
  if (isAudioReference(reference)) {
    args.push('--audio-duration', String(cfg.audioDuration ?? 7));
  } else {
    args.push('--width', String(cfg.width));
    args.push('--height', String(cfg.height));
    if (cfg.model) args.push('--model', cfg.model);
  }
  if (cfg.force) args.push('--force');
  return args;
}

export async function generateRefImage({ project, reference, config }) {
  const cfg = config.generation.refs;
  const audio = isAudioReference(reference);
  const noun = audio ? '參考音訊' : '參考圖';
  const dir = path.join(project.refsDir, reference.id);
  const before = new Set((await listReferenceFiles(dir, reference)).map((file) => file.name));

  const args = buildRefArgs(project, reference, config);

  let result;
  try {
    result = await runToolScript(config, 'generate_refs_from_json.mjs', args, {
      timeoutMs: cfg.timeoutSec * 1000,
    });
  } catch (error) {
    throw new Error(
      `${noun}生成失敗（${reference.id}）：${error.message}\n指令：${describeToolCall('generate_refs_from_json.mjs', args)}`,
    );
  }

  const files = await listReferenceFiles(dir, reference);
  const fresh = files.find((file) => !before.has(file.name)) ?? files[0];
  if (!fresh) {
    const reason = result.summary?.skipped?.length
      ? '工具回報已存在且未重新生成'
      : (audio ? '目錄中沒有音訊檔' : '目錄中沒有圖片檔');
    throw new Error(`${noun}生成後找不到檔案（${reference.id}）：${reason}`);
  }

  return { fileName: fresh.name, filePath: path.join(dir, fresh.name), summary: result.summary };
}
