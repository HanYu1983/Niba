import path from 'node:path';
import { listAssetFiles } from '../assetService.mjs';
import { describeToolCall, runToolScript } from '../lib/tools.mjs';

/**
 * 真實參考圖生成：叫用 workspace/tools/generate_refs_from_json.mjs。
 *
 *   node workspace/tools/generate_refs_from_json.mjs \
 *     --json <劇本 JSON> --output <output/劇本檔名/refs> --id <ref_id> --force
 *
 * 產物落在 <refsDir>/<ref_id>/plate_*.png，這裡回傳新產生（或最新）的那一個檔案。
 * resolver 已負責驗證專案、reference、自動選用 metadata 與組靜態 URL。
 */
/**
 * 單筆參考圖的工具參數；模型存在 project metadata（空字串時由 resolver 帶入 config 預設）。
 */
export function buildRefArgs(project, reference, config) {
  const cfg = config.generation.refs;
  const args = [
    '--json', project.filePath,
    '--output', project.refsDir,
    '--id', reference.id,
    '--width', String(cfg.width),
    '--height', String(cfg.height),
  ];
  if (cfg.model) args.push('--model', cfg.model);
  if (cfg.force) args.push('--force');
  return args;
}

export async function generateRefImage({ project, reference, config }) {
  const cfg = config.generation.refs;
  const dir = path.join(project.refsDir, reference.id);
  const before = new Set((await listAssetFiles(dir, 'refs')).map((file) => file.name));

  const args = buildRefArgs(project, reference, config);

  let result;
  try {
    result = await runToolScript(config, 'generate_refs_from_json.mjs', args, {
      timeoutMs: cfg.timeoutSec * 1000,
    });
  } catch (error) {
    throw new Error(
      `參考圖生成失敗（${reference.id}）：${error.message}\n指令：${describeToolCall('generate_refs_from_json.mjs', args)}`,
    );
  }

  const files = await listAssetFiles(dir, 'refs');
  const fresh = files.find((file) => !before.has(file.name)) ?? files[0];
  if (!fresh) {
    const reason = result.summary?.skipped?.length ? '工具回報已存在且未重新生成' : '目錄中沒有圖片檔';
    throw new Error(`參考圖生成後找不到檔案（${reference.id}）：${reason}`);
  }

  return { fileName: fresh.name, filePath: path.join(dir, fresh.name), summary: result.summary };
}
