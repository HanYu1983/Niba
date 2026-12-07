# 小說轉視頻編輯器（novel-to-video-editor）

依照 `doc/v1.md`、`doc/v2.md`、`doc/v3.md` 的最終架構實作：

- **GraphQL API**：專案列表／詳情、生成參考圖與影片、選用版本、忽略分鏡、最終合併。
- **本地檔案系統掃描**：掃描 `rootDir` 第一層子資料夾中的劇本 JSON。
- **靜態資源伺服**：把 `output/<劇本檔名>/refs`、`output/<劇本檔名>/video`、`output/<劇本檔名>/final_*` 映射成 HTTP URL。
- **metadata 狀態**：每個專案一份 `<劇本檔名>.metadata.json`，保存選用版本與忽略清單，不汙染原始劇本。
- **Mock 生成**：參考圖產生 SVG 佔位圖、影片用 ffmpeg 產生純色測試片段，讓 UI 與 API 流程可以完整跑通。
- **真實生成預留接口**：`src/generators/refGenerator.mjs`、`src/generators/videoGenerator.mjs`。
- **最終合併**：依 `shots` 順序串接未忽略且已選用的影片，輸出 `output/<劇本檔名>/final_<timestamp>.mp4`。
- **網頁編輯器**：`public/` 提供可直接操作的介面（版本切換、生成、忽略、合併、播放）。

---

## 快速開始

需求：Node.js 20+；合併影片需要系統可執行 `ffmpeg` / `ffprobe`。

```bash
cd novel-to-video-editor
npm install
npm start
```

啟動後：

- 編輯器：<http://127.0.0.1:4000/>
- GraphQL / GraphiQL：<http://127.0.0.1:4000/graphql>
- 健康檢查：<http://127.0.0.1:4000/health>

開發模式（檔案變更自動重啟）：

```bash
npm run dev
```

執行 smoke test（會建立暫存專案、實際跑 Mock 生成與 ffmpeg 合併，最後清除）：

```bash
npm test
```

---

## config.json

目前設定：

```json
{
  "rootDir": "F:\\han\\Niba\\dev\\Project21",
  "host": "127.0.0.1",
  "port": 4000,
  "staticPrefix": "/assets",
  "useMock": true,
  "outputDirName": "output",
  "ffmpegPath": "ffmpeg",
  "ffprobePath": "ffprobe",
  "mock": { "imageWidth": 1024, "imageHeight": 1024, "videoWidth": 416, "videoHeight": 736 },
  "merge": { "width": 416, "height": 736, "fps": 24 }
}
```

| 欄位 | 說明 |
| --- | --- |
| `rootDir` | 小說專案根目錄；掃描其第一層子資料夾。 |
| `host` / `port` | HTTP 服務位址。 |
| `staticPrefix` | 靜態資源 URL 前綴，預設 `/assets`。 |
| `useMock` | `true` 時使用 Mock 生成；`false` 時呼叫 `src/generators/*` 真實生成器。 |
| `outputDirName` | 輸出基礎資料夾名稱，預設 `output`；實際素材會放在 `output/<劇本檔名>/`。 |
| `ffmpegPath` / `ffprobePath` | 執行檔路徑；預設從 PATH 尋找。 |
| `mock.*` | Mock 圖／影片尺寸。 |
| `merge.*` | 合併失敗需重新編碼時的目標尺寸與 fps。 |

可用環境變數覆寫：`NVE_ROOT_DIR`、`NVE_PORT`、`NVE_HOST`、`NVE_USE_MOCK`。

---

## 專案資料格式

掃描規則：`<rootDir>/<第一層子資料夾>/*.json`（不遞迴、忽略 `metadata.json` / `*.metadata.json`、忽略隱藏資料夾）。

劇本 JSON 必須包含 `references` 與 `shots` 陣列：

```json
{
  "references": [
    {
      "id": "ref_hero",
      "type": "character_with_env",
      "prompt": "a calm detective in a rainy city"
    }
  ],
  "shots": [
    {
      "id": "shot_01",
      "prompt": "the detective walks into the rainy alley",
      "duration": 6,
      "dialog": "今晚的雨不太對勁。",
      "ref_ids": ["ref_hero"]
    }
  ]
}
```

相容性處理（現有 `test_story*` 資料可直接讀取）：

- `reference.type` 可省略，預設 `character_with_env`；其他字串（例如 `character`）也接受。
- `shot.dialog` 可省略，預設空字串。
- `shot.ref_ids` 可省略，預設空陣列。
- `references` / `shots` 的 `id` 不可重複；格式不符的檔案會記錄 warning 並略過，不影響其他專案。

`projectKey` 格式為 `<子資料夾>/<檔名>.json`，例如 `test_story5/story.json`。

---

## 輸出目錄與 URL

素材路徑固定為「與劇本同資料夾的 `output/<檔名去掉副檔名>/`」，讓同一個資料夾中的多個劇本各自擁有獨立素材。以 `test_story9/claude_unit1.json` 為例：

```text
test_story9/
├── claude_unit1.json
├── claude_unit1.metadata.json              # 選用與忽略狀態
└── output/
    └── claude_unit1/
        ├── refs/
        │   └── ref_passerby_home/
        │       └── plate_00499_.png
        ├── video/
        │   └── shot_01/
        │       └── shot_shot_01_00005_.mp4
        └── final_20261207-150000-123.mp4
```

對應 URL：

```text
/assets/test_story9/output/claude_unit1/refs/ref_passerby_home/plate_00499_.png
/assets/test_story9/output/claude_unit1/video/shot_01/shot_shot_01_00005_.mp4
/assets/test_story9/output/claude_unit1/final_20261207-150000-123.mp4
```

靜態服務只允許 `<子資料夾>/output/...`；劇本 JSON、`metadata.json` 不會被暴露，且有路徑穿越防護。

### metadata.json

```json
{
  "projectKey": "test_story5/story.json",
  "updatedAt": "2026-12-07T14:35:00.000Z",
  "selectedRefs": {
    "ref_hero": "plate_00001_.png"
  },
  "selectedVideos": {
    "shot_01": "shot_00001_.mp4"
  },
  "ignoredVideos": ["shot_02"]
}
```

- `selectedRefs` / `selectedVideos`：目前選用的檔案名稱。
- `ignoredVideos`：不參與最終合併的 `shot_id`；取消忽略後原本選用的影片仍保留。
- 首次生成且尚未選用時，`autoSelect`（預設 `true`）會自動選用新檔案；之後再生成新版本不會擅自改掉使用者的選擇。
- 寫入選用檔案前會驗證目標 id 與實體檔案存在，並以原子寫入更新。

---

## GraphQL API

完整 Schema 在 `src/graphql/schema.mjs`。

### Query

```graphql
query {
  projects {
    key
    folderName
    fileName
    refCount
    shotCount
  }
}

query {
  project(key: "test_story5/story.json") {
    key
    data {
      references { id type prompt }
      shots { id prompt duration dialog ref_ids }
      metadata {
        updatedAt
        selectedRefs { targetId fileName url }
        selectedVideos { targetId fileName url }
        ignoredVideos
      }
    }
    assets {
      refs { refId files urls selectedFile selectedUrl }
      videos { shotId files urls selectedFile selectedUrl isIgnored }
    }
  }
}
```

`project(key)` 找不到專案時回傳 `null`。

### Mutation

```graphql
# 生成參考圖（Mock 模式會建立 SVG；真實模式呼叫 refGenerator.mjs）
mutation {
  generateRefImage(projectKey: "test_story5/story.json", refId: "ref_xin_er") {
    success message generatedFile generatedUrl
  }
}

# 生成影片（真實模式會先用 shot.ref_ids + metadata.selectedRefs 解析參考圖）
mutation {
  generateShotVideo(projectKey: "test_story5/story.json", shotId: "shot_1_1") {
    success message generatedFile generatedUrl
  }
}

# 切換參考圖版本
mutation {
  selectRefImage(
    projectKey: "test_story5/story.json"
    refId: "ref_xin_er"
    fileName: "plate_00001_.png"
  ) { success selectedFile selectedUrl }
}

# 切換影片版本
mutation {
  selectShotVideo(
    projectKey: "test_story5/story.json"
    shotId: "shot_1_1"
    fileName: "shot_00001_.mp4"
  ) { success selectedFile selectedUrl }
}

# 忽略／恢復某個分鏡
mutation {
  setShotVideoIgnored(
    projectKey: "test_story5/story.json"
    shotId: "shot_1_2"
    ignored: true
  ) { success isIgnored metadata { ignoredVideos } }
}

# 合併最終影片（自動跳過 ignoredVideos）
mutation {
  mergeProjectVideos(projectKey: "test_story5/story.json") {
    success message outputUrl mergedShotIds skippedShotIds
  }
}
```

### 一鍵補選既有素材

外部流程（例如 ComfyUI 批次生成）會直接把檔案寫進 `output/<劇本檔名>/refs`、`output/<劇本檔名>/video`，
此時 metadata 仍是空的，畫面上雖然看得到素材，但合併會回報「未指定影片」。用 `autoSelectLatest`
可以一次把「尚未選用、但目錄裡已經有檔案」的項目補選為最新版本：

```graphql
mutation {
  autoSelectLatest(projectKey: "test_story9/claude_unit1.json") {
    success message selectedRefCount selectedVideoCount
  }
}
```

- 只補選「尚未選用」的項目，已選用的不會被改動；沒有任何檔案的分鏡維持未選用。
- 對應 UI：專案頁右上角的「全部選用最新版」。

`mergeProjectVideos` 的行為：

1. 依 `shots` 順序走訪。
2. 在 `ignoredVideos` 中的分鏡放入 `skippedShotIds`，不檢查是否有影片。
3. 其餘分鏡必須在 `selectedVideos` 指定且檔案存在，否則回傳 `success: false` 與缺漏清單。
4. 全部通過後以 ffmpeg 合併，輸出 `output/<劇本檔名>/final_<timestamp>.mp4`。

---

## Mock 與真實生成

`useMock: true`（預設）：

- `generateRefImage`：在 `output/<劇本檔名>/refs/<refId>/mock_<timestamp>.svg` 產生帶 prompt 的 SVG 佔位圖。
- `generateShotVideo`：用 ffmpeg 產生 `<duration>` 秒、帶靜音音軌的純色 MP4。
- 目的是讓前端、metadata、靜態資源與合併流程可以完整驗證。

`useMock: false`：

- `src/generators/refGenerator.mjs`：接上生圖服務，將檔案寫入 `output/<劇本檔名>/refs/<refId>/`，回傳 `{ fileName, filePath }`。
- `src/generators/videoGenerator.mjs`：resolver 已解析好 `references[].filePath`（缺少參考圖時會直接報錯），接上 R2V 模型後回傳 `{ fileName, filePath }`。
- 目前兩者是明確報錯的預留接口，避免誤以為已接模型。

---

## 專案結構

```text
novel-to-video-editor/
├── config.json
├── package.json
├── src/
│   ├── index.mjs                 # HTTP + GraphQL + 靜態資源 + 啟動入口
│   ├── config.mjs                # config 載入、projectKey 解析、路徑安全
│   ├── scanner.mjs               # 掃描／驗證劇本 JSON（含解析快取）
│   ├── metadataService.mjs       # metadata.json 讀寫、選用、忽略、R2V 參考圖解析
│   ├── assetService.mjs          # output 檔案列表、URL 組裝
│   ├── staticServer.mjs          # /assets 串流（支援 Range / HEAD）
│   ├── graphql/
│   │   ├── schema.mjs            # SDL
│   │   ├── resolvers.mjs         # Query / Mutation 實作
│   │   └── mocks.mjs             # Mock 圖／影片生成
│   ├── generators/
│   │   ├── refGenerator.mjs      # 真實生圖預留
│   │   ├── videoGenerator.mjs    # 真實 R2V 預留
│   │   └── videoMerger.mjs       # ffmpeg 合併（無損 → 重編碼 → filter fallback）
│   └── lib/
│       ├── ffmpeg.mjs            # 子程序與 concat 路徑跳脫
│       └── fsUtils.mjs           # 原子寫入、唯一檔名
├── public/                       # 網頁編輯器
├── test/smoke.mjs                # 端到端測試
└── doc/                          # v1 / v2 / v3 規格
```

---

## 與文件規格的差異

- `ReferenceItem.type` 使用 `String!` 而非只含 `character_with_env` 的 enum，以相容現有劇本的 `character` 等值（文件也提到初期保留彈性）。
- `autoSelect` 採文件 v2 的描述：僅在尚未選用時自動指定；再次生成新版本不會自動切換。
- metadata 檔名固定為 `<劇本檔名>.metadata.json`（例如 `story.metadata.json`），避免同資料夾多個劇本互相覆蓋。
- 素材路徑固定為 `output/<劇本檔名>/refs` 與 `output/<劇本檔名>/video`；同一資料夾的多個劇本各自獨立。舊的扁平 `output/refs` 佈局不會自動讀取，可自行搬到對應子資料夾。
- `outputDirName` 可由 config 調整（預設 `output`），其餘 URL 規則與文件一致。
- Mock 參考圖使用 `.svg`（瀏覽器可直接顯示）；真實生成器可輸出任意支援的圖片格式。
- 額外提供 `autoSelectLatest` mutation（文件未定義）：用來把外部流程已寫入、但 metadata 尚未選用的素材一次補選，避免逐一點選；不改動既有選擇。

---

## 安全性

- `projectKey`、`refId`、`shotId`、`fileName` 皆做片段驗證，禁止 `/`、`\`、`..`。
- 所有檔案操作都確認位於 `rootDir` / 專案資料夾之內。
- 靜態服務只允許 `<folder>/output/**`，並拒絕路徑穿越。
- GraphQL 錯誤會回傳明確訊息（本機工具模式，`maskedErrors: false`）。
