/**
 * 真實參考圖生成器（預留接口）。
 *
 * 之後要把 ComfyUI / 其他生圖 API 接上時，只要在這裡：
 *   1. 用 reference.prompt（以及 type）組出請求；
 *   2. 把產出的圖檔寫入 project.refsDir（即
 *      <project.folderPath>/output/<劇本檔名>/refs/<reference.id>/<檔名>）；
 *   3. 回傳 { fileName, filePath }。
 *
 * resolver 已負責驗證專案、reference、自動選用 metadata 與組靜態 URL。
 */
export async function generateRefImage({ project, reference, config }) {
  throw new Error(
    `真實參考圖生成尚未設定（${project.key} / ${reference.id}）。` +
    '請先在 config.json 將 useMock 設為 true，或實作 src/generators/refGenerator.mjs 並接上生圖服務。',
  );
}
