/**
 * 真實 R2V 視頻生成器（預留接口）。
 *
 * resolver 會先依 shot.ref_ids 與 metadata.selectedRefs 解析出參考圖：
 *   references = [{ refId, fileName, filePath, missing }]
 * 並在缺少參考圖時直接回錯，因此這裡拿到的一定是可用路徑。
 *
 * 接上模型時，在這裡：
 *   1. 使用 shot.prompt / shot.duration 與 references[].filePath 組 R2V 請求；
 *   2. 將影片寫入 project.videoDir（即
 *      <project.folderPath>/output/<劇本檔名>/video/<shot.id>/<檔名>）；
 *   3. 回傳 { fileName, filePath }。
 */
export async function generateShotVideo({ project, shot, references, config }) {
  const refSummary = references.map((item) => `${item.refId}=${item.fileName}`).join(', ') || '（無）';
  throw new Error(
    `真實視頻生成尚未設定（${project.key} / ${shot.id}）。參考圖：${refSummary}。` +
    '請先在 config.json 將 useMock 設為 true，或實作 src/generators/videoGenerator.mjs 並接上 R2V 服務。',
  );
}
