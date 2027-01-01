# 小說轉視頻編輯器（novel-to-video-editor）

依照 `doc/v1.md`、`doc/v2.md`、`doc/v3.md` 的最終架構實作：

- **GraphQL API**：專案列表（我的最愛優先、已完成隱藏）／詳情、生成參考圖與影片（可批次）、選用版本、忽略分鏡、最終合併、直接讀寫劇本 raw JSON。
- **Google / YouTube**：本機 OAuth 登入狀態、一點登入、合併成果物挑檔與字幕、上傳 YouTube；標題與簡介由專案資訊自動帶入（見「Google 登入與 YouTube 上傳」）。
- **本地檔案系統掃描**：掃描 `rootDir` 第一層子資料夾中的劇本 JSON。
- **靜態資源伺服**：把 `output/<劇本檔名>/refs`、`output/<劇本檔名>/video`、`output/<劇本檔名>/final_*` 映射成 HTTP URL。
- **metadata 狀態**：每個專案一份 `<劇本檔名>.metadata.json`，保存專案名稱／簡介、選用版本、忽略清單與「有瑕疵」標記，不汙染原始劇本。
- **Mock 生成**：參考圖產生 SVG 佔位圖、影片用 ffmpeg 產生純色測試片段，讓 UI 與 API 流程可以完整跑通。
- **真實生成預留接口**：`src/generators/refGenerator.mjs`、`src/generators/videoGenerator.mjs`。
- **最終合併**：依 `shots` 順序串接未忽略的影片（手動選用版本優先，否則取資料夾最新），輸出 `output/<劇本檔名>/final_<timestamp>.mp4`。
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
  "useMock": false,
  "outputDirName": "output",
  "newProjectDir": "default_story",
  "ffmpegPath": "ffmpeg",
  "ffprobePath": "ffprobe",
  "tools": { "nodePath": "node", "dir": "..\\workspace\\tools" },
  "generation": {
    "refs": { "force": true, "width": 832, "height": 1024, "timeoutSec": 900 },
    "video": {
      "mode": "r2v", "seed": 100, "seedStep": 1,
      "width": 416, "height": 736, "turbo": false, "force": true,
      "submitTimeoutSec": 900, "downloadTimeoutSec": 3600, "downloadPollSec": 15
    },
    "durations": { "rate": 5, "minDuration": 2 }
  },
  "mock": { "imageWidth": 1024, "imageHeight": 1024, "videoWidth": 416, "videoHeight": 736 },
  "merge": { "width": 416, "height": 736, "fps": 24, "timeoutSec": 3600 }
}
```

| 欄位 | 說明 |
| --- | --- |
| `rootDir` | 小說專案根目錄；掃描其第一層子資料夾。 |
| `host` / `port` | HTTP 服務位址。 |
| `staticPrefix` | 靜態資源 URL 前綴，預設 `/assets`。 |
| `useMock` | `true` 時使用 Mock 生成；`false`（目前設定）時叫用 `workspace/tools/*` 真實流程（見「Mock 與真實生成」）。 |
| `outputDirName` | 輸出基礎資料夾名稱，預設 `output`；實際素材會放在 `output/<劇本檔名>/`。 |
| `newProjectDir` | 選填。「新增專案」建立的空劇本 JSON 要放在 `rootDir` 底下的哪個資料夾，預設 `default_story`。只能是單一層資料夾名稱（不可含路徑）。 |
| `editorStatePath` | 選填。編輯器全域狀態（我的最愛）檔案路徑，預設 `editor-state.json`（相對於 editor 套件目錄）。 |
| `appMetadataPath` | 選填。整個 app 共用的 metadata（已完成專案清單）路徑，預設 `app-metadata.json`（相對於 editor 套件目錄）。 |
| `auth.*` | 選填。`clientSecretPath`（預設讀取專案內的 `client_secret_*.json`）、`tokenPath`（預設 `google-token.json`）、`redirectUri`（OAuth callback）、`scopes`（YouTube 權限範圍）。 |
| `tiktok.*` | 選填。`clientSecretPath`（預設 `tiktok_client_secret.json`）、`tokenPath`（預設 `tiktok-token.json`）。兩者預設都在套件目錄且已 gitignore。 |
| `ffmpegPath` / `ffprobePath` | 執行檔路徑；預設從 PATH 尋找。 |
| `tools.*` | 真實模式要叫用的腳本位置與 node 執行檔。 |
| `generation.*` | 真實模式的生成參數（seed、timeout、時長校正 rate 等）。分鏡的 `width` / `height` / `turbo`、引用類型白名單 `refTypes`（預設 `["character", "audio"]`）與參考圖模型 `refs.model` 由每個專案的 metadata `generation` 決定（`refModel` 未設定時用 `generation.refs.model`，預設 `moodyRealMix_zitV7.safetensors`）；此處同名欄位只作為程式內部後備。 |
| `mock.*` | Mock 圖／影片尺寸。 |
| `merge.*` | 內建合併的目標尺寸、fps 與工具合併逾時。 |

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
├── claude_unit1.metadata.json              # 名稱／簡介、選用與忽略狀態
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
  "name": "雨夜的偵探",
  "description": "一段給 YouTube 用的視頻簡介",
  "updatedAt": "2026-12-07T14:35:00.000Z",
  "selectedRefs": {
    "ref_hero": "plate_00001_.png"
  },
  "selectedVideos": {
    "shot_01": "shot_00001_.mp4"
  },
  "ignoredVideos": ["shot_02"],
  "flaggedShots": ["shot_03"],
  "generation": {
    "width": 352,
    "height": 608,
    "turbo": true,
    "refModel": "moodyRealMix_zitV7.safetensors",
    "refTypes": ["character", "audio"]
  },
  "links": [
    { "targetKey": "test_story9/radio_hunter_phase2_scene1.json" },
    { "targetKey": "test_story9/radio_hunter_phase2_scene2.json" }
  ],
  "youtube": {
    "title": "雨夜的偵探",
    "description": "一段給 YouTube 用的視頻簡介",
    "playlist": "播放清單名稱",
    "privacy": "public"
  },
  "tiktok": {
    "title": "雨夜的偵探",
    "privacy": "SELF_ONLY",
    "disableComment": false,
    "disableDuet": false,
    "disableStitch": false
  }
}
```

- `name` / `description`：專案顯示名稱與視頻簡介。**存在專案自己的 metadata**，不放在 `app-metadata.json`，因為這是內容而不是編輯器檢視狀態：跟著劇本資料夾搬移、備份都會一起走，而且上傳標題本來就屬於這個專案。
- `name` 可留空：留空時左側大標與專案頁標題顯示 `key`，上傳標題改用檔名（不含 `.json`）。有名稱時，名稱就是左側大標、上傳 YouTube／TikTok 的標題。
- `description` 上傳 YouTube 時自動帶入說明；TikTok 沒有獨立說明欄，只使用標題。
- `selectedRefs` / `selectedVideos`：目前選用的檔案名稱。
- **版本清單順序固定**：參考圖／分鏡卡片上的版本 chips 一律照建立時間新→舊排列，點選版本只會加上「已選用」標記與切換預覽，**不會**把選中的檔案移到最前面，避免選完之後位置跳動。
- `ignoredVideos`：不參與最終合併的 `shot_id`；取消忽略後原本選用的影片仍保留。
- `flaggedShots`：被標記「有瑕疵、待重做」的 `shot_id`。**純註記**，不影響合併、生成與選用，只是讓分鏡卡片顯示紅框與「有瑕疵」標記，方便回頭重做。若同一個分鏡同時勾選「忽略合併」與「標記瑕疵」，卡片以**忽略合併的黃色**為準（黃框、黃色媒體外框與黃色標籤），不再顯示紅色外框。
- `generation`：分鏡生成設定與參考圖模型。`width` / `height` 只接受 `608×352`、`736×416`、`864×480`、`960×544` 及其直式（`352×608`、`416×736`、`480×864`、`544×960`）；`turbo` 對應工具的 `--turbo` / `--no-turbo`；`refModel` 是參考圖生成用的 z-image turbo（zit）UNET 檔名（空字串代表沿用 `config.generation.refs.model`）；`refTypes` 是影片生成（r2v）允許引用的參考類型白名單（對應 `references[].type`，小寫；例如 `["character", "audio"]`），只把勾選類型的 `ref_ids` 送進生成、其他類型會被略過，對應工具的 `--ref-types`。**新專案與未設定過的專案預設 `352×608`、使用 turbo、`refTypes` 為 `["character", "audio"]`（不勾 `env`）**。設定只影響之後的生成，已生成的影片／參考圖不會重做。`config.generation.video` 的同名欄位保留作為後備，實際生成以這裡為準。
- `links`：專案連結（A → B，1 對多），只記在**來源** A 的 metadata，例如 `{ "targetKey": "test_story9/story.json" }` 的陣列。每個 B 的 metadata 不會自動多出反向連結；沒有連結時為空陣列。舊版單一物件 `link` 仍可讀取，會自動轉成 `links`，但寫入一律使用 `links`。單一專案最多連結 20 個目標。
- `youtube` / `tiktok`：各平台上傳設定的落檔位置；標題與簡介由 `name` / `description` 自動帶入，播放清單、隱私與互動選項仍可在面板調整。
- **生成參考圖／影片不會寫入 metadata**。workspace 工具本來就會在資料夾中挑建立時間最新的檔案，因此生成的新版會被自動使用，不需要再記錄為「已選用」。
- metadata 只在**使用者手動點選分鏡／參考圖版本**、切換「忽略合併」／「標記瑕疵」或按「全部選用最新版」時寫入。手動選用的版本優先於「取最新」。
- 寫入選用檔案前會驗證目標 id 與實體檔案存在，並以原子寫入更新。

### 專案工具列

專案頁標題下方只有**一條工具列**，把分頁與所有動作收在同一列：

| 位置 | 內容 | 形式 |
| --- | --- | --- |
| 左 | `分鏡` / `參考圖` / `合併 · YouTube` / `Raw JSON` | 直接顯示（常按） |
| 中 | `校正時長`、`轉場`、`合併影片` | 直接顯示（常按） |
| 右 | `專案 ▾`：重新載入、全部選用最新版 | 下拉選單 |
| 右 | `工具 ▾`：GraphiQL | 下拉選單 |

- `Raw JSON`、`合併 · YouTube` 已由分頁提供，工具列不再重複放捷徑。
- 下拉選單可用**點擊**切換，滑鼠移入也會展開（觸控裝置只靠點擊）。面板緊貼按鈕、視覺間距由面板內距提供，滑鼠往下移進面板的過程不會中斷 hover。
- 點選單外面或按 `Esc` 會收起；選了任一項目也會自動關閉。
- 低頻動作不再各自佔一顆按鈕，避免標題列被擠成一團。

### 專案名稱、搜尋與排序

- 名稱與視頻簡介在「合併 / YouTube」分頁最上方的「專案資訊」編輯，寫回該專案自己的 `<劇本>.metadata.json`。
- 左側列表：**有名稱時大標是名稱、小標顯示 `key`**；未命名時大標就是 `key`。搜尋會同時比對名稱與 `key`（不分大小寫）。
- 「排序」按鈕循環三種模式，選擇存在瀏覽器 `localStorage` 的 `nve.sort`：
  - `名稱`：有名稱按名稱，未命名按 `key`（預設；沒命名時等於按 key）
  - `Key`：按 `projectKey`
  - `建立時間`：依劇本 JSON 的建立時間新→舊（`birthtime`，檔案系統不支援時退回 `ctime`）
- 「我的最愛」永遠排在前面，其餘再依所選模式排序。
- **篩選與排序會同步到網址列的 hash**：搜尋字串是 `q`、排序模式是 `sort`（例如 `#project=story/story.json&tab=shots&q=abc&sort=key`）；`sort=name` 為預設值時省略、`q` 為空時省略。重新整理或分享網址時會還原同樣的篩選與排序（`sort` 也會寫回 `localStorage` 的 `nve.sort`）；在 `#view=merge`／`#view=completed` 頁面同樣會帶上這兩個參數。輸入搜尋或切換排序時以 `replaceState` 更新網址，不會新增瀏覽器歷史紀錄。

### 我的最愛（editor-state.json）

收藏是編輯器的檢視偏好，因此**不寫進劇本 JSON，也不寫進 `<劇本>.metadata.json`**，而是存一份全域狀態：

```json
{
  "version": 1,
  "favorites": ["test_story9/symbiosis_island_stage2.json"]
}
```

- 預設檔案：`novel-to-video-editor/editor-state.json`，可用 `config.editorStatePath` 改路徑（絕對路徑或相對 `packageRoot`）。已加入 `.gitignore`，不會進版本控制。
- `projects` 查詢會依這份狀態標示 `isFavorite`，並把最愛排在列表前方，其餘按 `key` 排序；只讀一次全域檔，不需逐專案讀 metadata。
- 對應 UI：左側專案列表每項右側的 ☆／★。點星標只切換最愛，不會開啟專案；點項目本體才開啟。
- 寫入使用原子寫入；檔案不存在視為空狀態，內容損毀會先備份成 `.corrupt-*.bak`。失效的 key 不會被自動清除，專案搬回來後仍保留收藏。
- `setProjectFavorite(projectKey, favorite)` 會驗證 `projectKey` 格式（但不要求專案檔目前存在），重複設定同一狀態不會改檔。

### 已完成專案（app-metadata.json）

「已完成」是整個 app 共用的清單，**不寫進劇本 JSON，也不寫進 `<劇本>.metadata.json`**：

```json
{
  "version": 1,
  "completedProjects": ["test_story5/story.json"]
}
```

- 預設檔案：`novel-to-video-editor/app-metadata.json`，可用 `config.appMetadataPath` 改路徑（絕對路徑或相對 `packageRoot`）。已加入 `.gitignore`。
- `projects` 查詢會**排除**清單中的專案，因此它們不會出現在左側列表；`project(key)` 仍可依 key 直接讀取。
- 對應 UI：
  - 左側每個專案右側的 ✓ 按鈕：先跳確認框，確定後寫入 `app-metadata.json` 並從列表移除。
  - 左側上方「已完成專案」按鈕：開啟管理頁，列出所有已完成 key、檔案是否存在與 ref／shot 數量，可「取消標記」讓專案回到列表，或直接「開啟」仍在的專案。
- `setProjectCompleted(projectKey, completed)` 只驗證 key 格式，不要求檔案存在；因此專案被刪除後仍可在管理頁取消標記。重複設定同一狀態不會改檔。
- 與我的最愛相同：原子寫入、檔案不存在視為空清單、內容損毀先備份為 `.corrupt-*.bak`。

### Google 登入與 YouTube 上傳

**後台要先登錄的 OAuth callback URL（請完全相符）：**

```
http://localhost:4000/auth/google/callback
```

若你改了 `port` 或 `host`，可用 `config.auth.redirectUri` 覆寫；重新啟動後以 `/auth/google/status` 回傳的 `redirectUri` 為準。OAuth 用戶端設定直接讀取專案內的 `client_secret_36532962877-....apps.googleusercontent.com.json`（`web.client_id` / `client_secret` / `token_uri`）。

要求的 scope：

- `openid` / `email` / `profile`：識別登入帳號。
- `https://www.googleapis.com/auth/youtube.upload`：上傳影片。
- `https://www.googleapis.com/auth/youtube.force-ssl`：上傳與查詢字幕軌（`captions.insert` / `captions.list` 只接受此 scope 或 `youtubepartner`）。**缺少它時影片會上傳成功，但字幕會失敗**。
- `https://www.googleapis.com/auth/youtube`：建立／管理播放清單、修改影片標題與簡介。
- `https://www.googleapis.com/auth/youtube.readonly`：查詢播放清單。

授權流程用 `access_type=offline` + `prompt=consent`，換到的 token 會以原子寫入存到 `google-token.json`（已在 `.gitignore`）。每次登入前會檢查 access token 是否存在與是否過期（提前 60 秒視為過期）：

- 未登入或已過期 → 按「登入 Google」會產生新的授權 URL 並開啟視窗；callback 完成後自動更新畫面。
- 已登入但缺少上述任一 scope（例如早期 token 沒有 `youtube.force-ssl`）→ 狀態顯示「需重新授權（缺字幕權限）」，「上傳 YT」會隱藏，必須按「重新登入 Google」重新同意。
- 已登入且 scope 完整 → 顯示到期時間、隱藏登入並出現「登出」與專案頁的「上傳 YT」按鈕。
- **自動續期**：access token 過期時會用 refresh token 換新並寫回 `google-token.json`；refresh token 失效或需要更新 scope 時才要重新走 OAuth。
- **手動續期**：`node scripts/refresh_google_token.mjs [--force] [--dry-run]` 可在伺服器沒開著時先驗證 refresh token 並更新 `google-token.json`（欄位形狀與後端自動續期一致）。預設 access token 未過期會跳過，`--force` 強制刷新；`--secret` / `--token` / `--out` 可覆寫路徑。失敗時不改動原檔，並印出 Google 的 `error` / `error_description`（例如 `invalid_grant` 代表 refresh token 已被撤銷或過期，需重新登入）。

HTTP 端點：

| 端點 | 說明 |
| --- | --- |
| `GET /auth/google/start` | 回傳 OAuth 授權 URL，並設定一次性 CSRF state cookie。 |
| `GET /auth/google/callback` | 驗證 state、用授權碼換 token，顯示結果並通知開啟它的編輯器視窗。 |
| `GET /auth/google/status` | 回傳 `{ authenticated, expired, scopeOk, missingScopes, expiresAt, scope, redirectUri }`。 |
| `POST /auth/google/logout` | 刪除本機 token。 |
| `GET /api/youtube/captions?videoId=...` | 查詢指定影片的字幕軌與處理狀態（`serving` / `syncing` / `failed`）。 |
| `POST /api/youtube/upload` | 上傳影片與選配字幕；body 為 `{ projectKey, videoFile, subtitleFile, title?, description?, playlist, privacy }`。`title` / `description` 省略時取專案 metadata 的 `name` / `description`（名稱再用檔名）；回傳 `captionStatus` 與播放清單結果。若 `videoFile` 已含 `.subtitled`，`subtitleFile` 會自動忽略（不驗證、不上傳），回傳 `ignoredSubtitleFile`。 |
| `GET /api/youtube/playlists` | 列出目前帳號的播放清單。 |
| `POST /api/youtube/playlists` | 建立播放清單；body 為 `{ title }`。 |

UI 流程：

- 左下角顯示 Google 登入狀態與登入／登出按鈕。
- 登入後，每個專案頁面的「合併成果物／YouTube 上傳」區塊會列出 `output/<劇本檔名>/final_*.mp4`、`final_*.zh-Hant.srt` 與 `final_*.music.json`（也可用 GraphQL `projectArtifacts` 查詢，回傳 `videos` / `subtitles` / `musicTimelines`）。
- 可挑選一支影片、選配字幕（預設選最後生成的字幕）；**面板不再有標題／簡介輸入框**，直接使用「專案資訊」的名稱與簡介。公開狀態預設「公開（`public`）」，可改選 `private` / `unlisted`。字幕會從 SRT 轉為 TimedText XML（MIME `text/xml`）後以 `captions.insert` 一併上傳；成功後顯示影片連結與字幕處理狀態（`serving` / `syncing` / `failed`）。
- 播放清單由 `/api/youtube/playlists` 列出，預設「不加入播放清單」；也可在面板新增播放清單（建立後自動刷新並選取）。播放清單／公開狀態會存入專案 metadata；標題／簡介來自專案名稱與簡介。
- `captions.insert` 的 `snippet` 只允許 `videoId` / `language` / `name` / `isDraft`；多傳 `type` 會被 API 以 `400 invalidMetadata` 拒絕，這也是早期字幕上傳失敗的原因之一。
- 字幕上傳後不一定立刻可供服務，可用 `GET /api/youtube/captions?videoId=...` 查看軌道狀態與 `failureReason`；`videos.list` 的 `contentDetails.caption` 只有在字幕可用時才會變成 `true`。
- 檔案路徑僅限該專案的 `output/<劇本檔名>/`，上傳前會再次檢查登入狀態與 scope；過期或權限不足會要求重新登入。

### TikTok 上傳

TikTok 提供兩種發布方式，本編輯器都支援，面板上的「發布模式」可切換：

| 模式 | TikTok 端點 | 需要的 scope | 說明 |
| --- | --- | --- | --- |
| 直接發布（Direct Post） | `/v2/post/publish/video/init/` | `video.publish` | 上傳後由 TikTok 直接發布；可指定隱私、標題、關閉留言／合拍／拼接。 |
| 存成草稿（收件匣） | `/v2/post/publish/inbox/video/init/` | `video.upload` | 只把影片送進使用者的 TikTok 收件匣；標題與隱私在 App 內設定，使用者需自行完成發布。 |

憑證與 token 檔預設為套件目錄下的：

- `tiktok_client_secret.json`：`clientKey` / `clientSecret` / `redirectUrl` / `scope`。
- `tiktok-token.json`：授權碼交換或 refresh token 續期後的 token（兩者都已加入 `.gitignore`）。

access token 過期時，後端會自動用 `refresh_token` 向 `https://open.tiktokapis.com/v2/oauth/token/` 換新並寫回；refresh token 失效才需要重新授權。授權碼交換與手動續期可分別使用 `scripts/exchange_tiktok_token.mjs`、`scripts/refresh_tiktok_token.mjs`。

HTTP 端點：

| 端點 | 說明 |
| --- | --- |
| `GET /api/tiktok/status` | 回傳 TikTok token 狀態（`authenticated` / `expired` / `expiresAt` / `scope` / `scopeOk` / `uploadScopeOk` / `message`）。 |
| `GET /api/tiktok/creator-info` | 呼叫 TikTok `creator_info/query/`，回傳帳號暱稱／頭像、可用的 `privacyLevelOptions`、`maxVideoPostDurationSec` 等。 |
| `POST /api/tiktok/upload` | body 為 `{ projectKey, videoFile, subtitleFile?, mode?, title?, privacy, disableComment, disableDuet, disableStitch }`，`mode` 為 `draft`（預設）或 `direct`；`title` 省略時取專案 metadata 的 `name`（再用檔名）。先寫 metadata，若指定 `subtitleFile` 會先呼叫 `workspace/tools/burn_subtitles_into_video.mjs` 燒字幕，再初始化上傳並 PUT 影片，回傳 `publishId`、`mode` 與 `burned`。若 `videoFile` 已含 `.subtitled`，`subtitleFile` 會自動忽略（不驗證、不燒錄），回傳 `ignoredSubtitleFile` 且 `burned: false`。 |
| `GET /api/tiktok/publish-status?publishId=...` | 查詢發布狀態：`PROCESSING_UPLOAD` / `PROCESSING_DOWNLOAD` / `SEND_TO_USER_INBOX` / `PUBLISH_COMPLETE` / `FAILED`；`FAILED` 會附上中文 `failReasonText`。 |
| `POST /api/subtitles/burn` | body 為 `{ projectKey, videoFile, subtitleFile }`；呼叫 `workspace/tools/burn_subtitles_into_video.mjs` 把 SRT 燒成硬字幕，輸出同目錄的 `<原名>.subtitled.<ext>`（原檔不動；若原檔已含 `.music` 則輸出 `.subtitled.music.<ext>`），回傳 `fileName`、`url`、`size`。檔名已含 `.subtitled` 的影片會被拒絕，不需要登入任何平台。 |
| `POST /api/music/burn` | body 為 `{ projectKey, videoFile, timelineFile, musicVolume?, duck?, fade? }`；呼叫 `workspace/tools/burn_music_into_video.mjs` 依 `.music.json` 把音樂混進音軌，輸出同目錄的 `<原名>.music.<ext>`（原檔不動；若原檔已含 `.subtitled` 則輸出 `.subtitled.music.<ext>`），回傳 `fileName`、`url`、`size`、`tracks`、`mix`。檔名已含 `.music` 的影片會被拒絕。`musicVolume`（0–2 線性，1 = 100%）、`duck`、`fade`（秒）為全域混音設定：有帶就更新並存入專案 `metadata.music`（`{ volume, duck, fade }`），沒帶則沿用上次的值；實際每段音量 = `volume` × 分鏡 `music_volume`。 |

UI 流程：

- 「合併 / YouTube」分頁最上方是「專案資訊」（名稱／簡介），接著是「字幕／音樂燒錄」區塊。燒錄成品用副檔名標記四種組合：原始 `final_xxx.mp4`、只燒字幕 `.subtitled.mp4`、只燒音樂 `.music.mp4`、兩者都燒 `.subtitled.music.mp4`（固定 `.subtitled` 在前）。
  - 影片下拉列出所有成果物並標示目前狀態（原始／已燒字幕／已燒音樂／字幕＋音樂），只排除已同時含兩者的成品；字幕檔與音樂時間段下拉都預設選**最後生成的檔案**，若所選影片已含該種標記則停用該欄位與按鈕（不可重複燒同一種）。
  - 選 `.music.mp4` 補燒字幕、或選 `.subtitled.mp4` 補燒音樂，都會輸出 `.subtitled.music.mp4`；`.subtitled.music.mp4` 依序保留兩者（字幕燒錄會重編畫面並複製音軌，音樂燒錄只混音並複製畫面）。完成後重新整理成果物，可直接在下方 YouTube／TikTok 清單選用（不需登入平台）。
  - 音樂燒錄另有全域混音欄位：**音樂音量（%）**（0–200%，顯示約略 dB）、**淡入／淡出（秒）**與**人聲出現時壓低音樂（duck）**開關，預設 35% / 1.2s / 開啟。按「燒錄音樂」時一併送到 `/api/music/burn` 並存進專案 `metadata.music`，下次打開沿用；實際每段音量 = 全域音量 × 分鏡 `music_volume`（在分鏡音樂區塊的「編輯」以 0–200% 設定，100% = 跟隨全域、0% = 靜音），所以只改全域音量時不必重新合併，重新燒錄即可。
- 「合併 / YouTube」分頁新增「TikTok 上傳」區塊：選擇 `final_*.mp4`、發布模式、選擇隱私，可關閉留言／合拍／拼接；**標題自動使用專案名稱**（面板不再有標題輸入框）。**發布模式預設「存成草稿」**（未審核 App 也能用）；草稿模式下標題與隱私等設定由 App 內決定，欄位會停用。
- 面板會顯示目前授權的 TikTok 帳號暱稱／頭像與最長影片秒數，**隱私選項依 `creator_info` 的 `privacy_level_options` 產生**（不再固定列出四個），避免 `privacy_level_option_mismatch`；取不到時才退回預設四項。
- **字幕**：TikTok Content Posting API 沒有字幕檔上傳端點。面板預設選最後生成的 `final_*.srt`（若選定影片有同名字幕則優先選它），上傳前呼叫 `workspace/tools/burn_subtitles_into_video.mjs` 把字幕燒成硬字幕再上傳；選「不燒錄字幕」則上傳原始影片。若選到檔名含 `.subtitled` 的成品，面板會自動改成「不燒錄字幕」並停用字幕下拉；即使 API 仍帶 `subtitleFile`，後端也會自動忽略，避免重複燒錄。
  - 工具會先產生 ASS（`workspace/lib/srt_ass.mjs`），`PlayResX/Y` 設成影片實際尺寸（自動偵測，讀不到時可用 `--width` / `--height`），字級以像素計算（預設短邊的 6%），並依畫面寬度與左右邊距自動換行（CJK 以 1 個字寬計算），長台詞不會再超出畫面被截掉。
  - 影片重新編碼、音訊直接複製，輸出到暫存檔，**不會覆蓋原檔**；暫存字幕與影片在上傳後清除。
  - 可用 `--font-size`（px）、`--max-line`（每行字寬單位）、`--margin-x` / `--margin-v`、`--ass-out <file>` 微調或保留產生的 ASS。
- 上傳後前端每 5 秒輪詢發布狀態，完成或失敗會顯示 `publish_id`、狀態與失敗原因；草稿模式停在 `SEND_TO_USER_INBOX` 即代表已送達，需到 App 內完成發布。
- **App 未通過 TikTok 審核（unaudited）時**：Direct Post 會回 `403 unaudited_client_can_only_post_to_private_accounts`，且**即使選 `SELF_ONLY` 也一樣**。解法：
  1. 到 TikTok App 把帳號隱私設為「私人」，再用 Direct Post + `SELF_ONLY`；
  2. 或改用「存成草稿」模式（未審核 App 可用，影片送到收件匣後在 App 內發布）；
  3. 或到 TikTok for Developers 申請 Direct Post 審核。
  未審核 App 另有 24 小時 5 位使用者、每日發文與 5 個待處理草稿等上限。
- 若 Direct Post 因未審核被拒（`unaudited_client_can_only_post_to_private_accounts`），後端會**自動改走草稿模式**（字幕已燒好，不需重來），回應帶 `fallbackFromDirect` 與 `directError`，面板會標示原因並提示到 App 內完成發布。
- 後端會把 TikTok 的 `error.code`、`error.message` 與 `log_id` 一併放進錯誤訊息，並針對常見錯誤碼（未審核、隱私不符、發文上限、scope 不足、token 過期、格式／長度／解析度不符）給出中文解法。
- 對應 GraphQL：`updateTiktokMeta`，metadata 為 `tiktok { title privacy disableComment disableDuet disableStitch }`。

### 新增專案

左側專案列表上方的「＋ 新增專案」會用 `config.newProjectDir`（預設 `default_story`）建立一份符合劇本結構的空 JSON：

```json
{
  "references": [],
  "shots": []
}
```

輸入檔名時可省略 `.json`。同名專案已存在、含路徑或 Windows 保留字元時會直接拒絕，不會覆蓋任何現有檔案。建立後會自動開啟該專案的 Raw JSON 分頁，方便直接貼上內容。

### 專案連結與同步提示詞

專案頁工具列下方的「專案連結」列可以建立 **A → B（1 對多）** 的單向連結：從下拉選單選擇目標（選單會列出其他專案），按「新增連結」後只會在 A 的 metadata 寫入一筆 `links[].targetKey`，B 不會反向連結。已連結的目標會顯示成 chips，**每個 chip 都有自己的「同步提示詞」與 `×` 移除按鈕**；連結越多，同步按鈕就越多，可按「全部解除」一次清空。

- 常見用法：先用小尺寸（例如 `352×608` + turbo）的專案調整好所有提示詞，再連結到多個不同尺寸的專案；每個目標按自己的「同步提示詞」，只會把 A 的**整份劇本 JSON**（含 references、shots、順序、時長與自訂欄位）覆蓋到該目標。
- 每次同步前會跳出確認視窗，顯示這次要覆蓋的目標；確定後才寫入。
- **只覆蓋目標的劇本檔**：目標的專案名稱、`generation` 尺寸／turbo、選用的版本、metadata 與既有影片都不受影響。
- 若某個目標的檔案被刪除或格式有問題，只有該目標同步失敗，其他目標不受影響；結果摘要會列出原因。
- 覆蓋前會用與 Raw JSON 相同的格式驗證；目標的劇本若會讓分鏡引用不存在的參考圖，仍會寫入但回傳提醒。
- 目標檔案被刪除或移出列表時，chip 會標示「！」並停用該顆同步按鈕；可移除該連結或重新選擇。移除／全部解除只改 A 的 metadata，不動任何劇本或素材。

### 就地編輯 prompt / duration


`updateReference` / `updateShot` 直接改寫**劇本 JSON**（不是 metadata）：

- 只動指定欄位，其餘欄位（包含 `refs`、`render` 等工具自訂欄位）原樣保留；寫回維持 2 空白縮排與結尾換行。
- `duration` 必須是 `0-60` 的整數（UI 也照此驗證），`prompt` 可為空字串。
- `updateShot` 也接受 `musicPrompt` / `musicDuration` / `musicVolume`，用來改寫 v2 劇本分鏡的 `music_prompt`（字串）、`music_duration`（>= 0 的秒數）與 `music_volume`（0–2 的相對音量，1 = 跟隨全域、0 = 靜音）；也接受 `preview`（布林，預設 `false`），對應劇本 JSON 的 `shots[].preview`，開啟後該分鏡生成影片時忽略全域尺寸／turbo 設定，改用目前選擇方向的最小尺寸＋ turbo（見下方「預覽模式」）。
- 寫入後會清掉 scanner 的解析快取，下一次查詢立刻反映新值。
- 對應 UI：參考圖卡片的「編輯」在標題右側；分鏡卡片分成**影片**與**音樂**兩個區塊，各自的「編輯」按鈕在各自區塊的標題列（影片改 prompt / duration，音樂改 `music_prompt` / `music_duration` / `music_volume`，音量以百分比 0–200% 編輯）。分鏡標題列右側依序是 ↑／↓（調整順序）、「忽略合併」與「標記瑕疵」開關、以及「RAW」按鈕：開關與 RAW 都屬於分鏡 JSON 元素的操作，所以集中在標題列；「RAW」編輯整個分鏡物件的原始 JSON（含影片與音樂欄位）。

### 分鏡音樂（v2 劇本的 `music_prompt` / `music_duration` / `music_volume`）

v2 劇本把配樂資訊放在每個 `shots[]` 元素裡：

```json
{
  "id": "shot_10",
  "prompt": "...",
  "duration": 10,
  "music_prompt": "Low, somber cello drone with sparse piano notes...",
  "music_duration": 30,
  "music_volume": 1
}
```

- 這三個欄位可省略：`music_prompt` 預設空字串、`music_duration` 預設 `0`、`music_volume` 預設 `1`；`music_duration` 必須是 >= 0 的數字，`music_volume` 必須是 0–2 的數字（1 = 跟隨全域音量、0 = 靜音）。
- 分鏡另有 `preview`（布林，預設 `false`）：開啟時該分鏡生成影片忽略全域尺寸／turbo，改用目前方向的**最小尺寸＋ turbo**（直式 `352×608`、橫式 `608×352`）。由分鏡卡片「生成影片」左側的「預覽」勾選切換，API 用 `updateShot(preview: true|false)`；`preview` 必須是布林值。
- UI 的音樂區塊會顯示音樂提示詞、音樂長度、音量百分比、已生成的音樂檔數量與最新檔案的播放器；「生成音樂」按鈕呼叫 `generateShotMusic(projectKey, shotId)`。
- 真實模式會叫用 `workspace/tools/generate_music_from_json_v2.mjs --json <劇本> --output <output/劇本/music> --id <shotId> --force`，產物落在 `output/<劇本檔名>/music/<shotId>/<shotId>_NNNNN_.mp3`；`music_prompt` 為空時按鈕停用、API 也會拒絕。
- `music_duration` 為 0 時，工具與 API 會退回使用該分鏡的 `duration` 當作配樂長度。
- 音樂檔透過 `/assets/<資料夾>/<outputDirName>/<劇本>/music/<shotId>/<檔名>` 提供播放；`ProjectAssets.music` 會列出每個分鏡的音樂檔（新到舊）與最新檔案 URL。

### 調整分鏡順序（前移／後移）

每張分鏡卡片標題右側有 `↑`／`↓` 按鈕，用來調整 `shots[]` 在劇本 JSON 中的順序（也就是最終合併與批次處理的順序）：

- 呼叫 `moveShot(projectKey, shotId, direction)`，`direction` 只接受 `up`（前移一格）或 `down`（後移一格）。
- 直接改寫**劇本 JSON**：只交換 `shots[]` 中的位置，分鏡內容、其他分鏡與頂層未知欄位（`meta` 等）原樣保留；寫回維持 2 空白縮排與結尾換行並清除解析快取。
- 第一個分鏡再前移、最後一個分鏡再後移會回傳錯誤，不會改動檔案；UI 對應的按鈕會停用。
- metadata（選用版本、忽略、瑕疵）以 `shot_id` 為鍵，調整順序不影響這些狀態。

### 編輯單一參考／分鏡的 Raw JSON

每張參考（含 audio 參考）與分鏡卡片標題右側都有一顆「RAW」按鈕，會開啟該項目的原始 JSON 彈窗：

- 讀取的是磁碟上劇本檔內**該筆物件的原樣內容**（2 空白縮排），不經 scanner 正規化，因此 `refs`、`render` 等自訂欄位都看得到、改得到。
- 「儲存」呼叫 `updateItemRawJson`：只替換目標項目，其他參考／分鏡與頂層未知欄位（`meta` 等）原樣保留；寫回維持 2 空白縮排＋結尾換行並清除解析快取。
- **`id` 不可修改**：metadata 的選用紀錄、`refs/<refId>/` 目錄與 `shot.ref_ids` 都以 id 為鍵；要改 id 請用整份「Raw JSON」分頁。
- 寫入前會驗證 JSON 語法與整份劇本格式（`duration` 為 >= 0 整數、`prompt` 為字串、`ref_ids` 為陣列、id 不重複…），失敗時不改動原檔。
- 編輯時即時檢查 JSON 有效性與 `id`／`duration` 等基本欄位，錯誤時儲存按鈕停用；有未儲存修改時切換／關閉／按 `Esc` 會先確認。

### 複製參考到其他專案

每張參考卡片底部有「複製到」下拉選單，選項是**未標記完成**的其他專案（`專案名稱 (key)`，未命名時只顯示 key）：

- 選擇目標後會先跳出確認視窗，確認才執行 `copyReferenceToProject` mutation。
- 目標劇本 `references[]` 採 upsert：已有同 `id` 的 reference 就整筆覆蓋，沒有就附加到最後；只動該筆，目標其他參考、分鏡與未知欄位原樣保留，寫入前驗證整份劇本格式。
- 同時把來源 `output/<劇本檔名>/refs/<refId>/` 內**所有檔案（含子目錄，例如 audio 參考的 `video/`）**遞迴複製到目標的 `refs/<refId>/`；同名檔案覆蓋、目標其他既有版本保留。來源尚未生成檔案時只複製 JSON 元素，不建立空資料夾。
- 不寫入目標的 metadata；目標若已選用同名檔案會直接沿用，否則由工具自動取最新。

### 合併多個專案 JSON

左側「合併專案 JSON」按鈕會開啟專用頁（`#view=merge`），用三步精靈把多個劇本 JSON 合成一份：

1. **選擇來源與順序**：可選專案清單與左側專案列表使用同一套篩選與排序（左側搜尋字串會同時過濾名稱／key，排序按鈕切換 名稱／Key／建立時間 時兩邊同步更新）；已標記完成的專案不會出現。點選專案加入清單，清單上的編號就是優先權（1 最前面）；可用 ↑／↓ 調整順序或移除（搜尋只影響可選清單，不會把已選項目移出順序清單）。點「下一步」呼叫 `mergeProjectsPreview`，只讀不寫。
2. **決定重名元素的版本與輸出位置**：預覽會把各專案的 `references`、`shots` 依選擇順序扁平合併，同 `id` 只保留第一次出現的位置（由最前面的專案決定位置），並列出所有同 `id` 的重名衝突。每個衝突可選一個來源版本，**預設為順序最前面的版本**，也可按「全部改用最優先版本」還原；版本卡片顯示專案順序、prompt、type／duration／台詞／ref_ids 與原始 JSON。此頁同時填寫新專案的資料夾與檔名。
3. **確認合併**：呼叫 `mergeProjects`，建立新專案 JSON（**不可覆蓋既有專案**，已存在會報錯）並複製生成檔案。

合併規則：

- `references`／`shots` 依專案順序扁平合併；同 `id` 只留一筆，位置固定在第一次出現的位置（即使選了後面專案的版本，位置也不變）。
- 元素整筆沿用原始 JSON（保留 `custom` 等未知欄位）；頂層其他欄位（例如 `meta`）沿用順序最前面的專案。
- 寫入前用 `normalizeProjectData` 驗證整份合併結果，失敗不建立檔案。
- 複製檔案到新專案的 `output/<新檔名>/`：
  - 每個合併後採用的 reference → 只從「被選用版本」的來源複製 `refs/<refId>/`（含子目錄）。
  - 每個合併後採用的 shot → 只從「被選用版本」的來源複製 `video/<shotId>/`。
  - 其他輸出檔（例如 `final_*.mp4`、字幕）一併複製，同名時以順序較前面的專案為準。
  - `render_jobs.json`、`download_report.json`、`.refs_stage_*` 屬於背景下載狀態／暫存，不複製；`refs/refs_report.json` 也不複製。
  - 複製時保留檔案原 mtime，讓編輯器「自動取最新版本」的順序和來源一致。
  - 來源沒有 `output` 資料夾時仍會合併 JSON，結果的 `missingOutputs` 會列出該來源。
- 不複製來源的 metadata（名稱、選用版本、忽略／瑕疵、專案連結等）；新專案從乾淨的 metadata 開始，合併後可再自行選用版本。

### 批次生成全部參考圖／分鏡

UI 的「參考圖」與「分鏡」區塊標題旁各有一個「生成全部」按鈕：

- **參考圖**：改为**一次呼叫** `generateAllRefs` mutation → `workspace/tools/generate_refs_from_json.mjs` **不帶 `--id`**，由工具一次走完整個 `references[]`（少量 process/queue 往返）。完成後一次刷新畫面；失敗的 ref 與原因列在進度橫幅。工具批次無法中斷，完成前請勿關閉頁面。
- **分鏡**：改為**投稿 + 背景下載 + 狀態輪詢**。`submitVideoBatch` 逐筆呼叫 `generate_videos_from_json.mjs`（工具本身 `wait:false`）寫入 `render_jobs.json` 後立即回傳，HTTP 不會長時間掛起。服務端的 `videoJobService` 每隔 `generation.video.downloadPollSec`（預設 15 秒）對有待處理工作的專案執行 `download_videos_from_json.mjs --no-wait`，抓到一片就寫一片到 `video/<shotId>/`。前端每 5 秒用 `videoBatchStatus` 更新進度；可關閉或重整頁面，回到專案時會自動從服務端恢復追蹤。「停止追蹤」只停前端輪詢，背景下載仍會繼續。
- 分鏡批次會跳過勾選「忽略合併」的項目；缺少參考圖的分鏡記為投稿失敗，不影響其他分鏡。
- 分鏡區塊上方的「生成設定」可選尺寸（8 種，直式／橫式各 4 種）與 turbo 開關；**變更立即寫回該專案的 metadata**，之後的單筆／批次生成都照這組設定。預設 `352×608`、使用 turbo；設定只影響新生成的影片。
- **預覽模式（分鏡卡片「生成影片」左側的「預覽」勾選）**：勾選後寫回劇本 JSON 的 `shots[].preview`；該分鏡送出 ComfyUI 時**忽略上方的尺寸與 turbo 設定**，沿用目前選擇的直式／橫式，改用該方向的**最小尺寸**（直式 `352×608`、橫式 `608×352`）並**強制加 `--turbo`**。單筆「生成影片」與批次投稿（`submitVideoBatch`）都適用，各分鏡獨立判斷；勾選時卡片下方會顯示實際會用的尺寸與「＋ turbo」。未勾選的分鏡照全域設定；關閉預覽後該分鏡恢復使用全域設定。
- **引用類型（打勾）**：同一列有 `character`、`env`、`audio` 三個勾選（其他類型之後再加），決定影片生成時哪些類型的參考會被送進 r2v；預設只勾 `character` 與 `audio`。未勾選的參考不 stage、不列入「缺少參考」檢查，工具收到對應的 `--ref-types <類型,...>`；至少要保留一種勾選（全部取消會被拒絕）。變更立即寫回 metadata `generation.refTypes`，只影響之後的生成。分鏡卡片「參考圖」列的 ref id 在被允許的類型內時以**粗體**顯示（滑過可看類型與是否會被引用送進生成），未勾選類型則維持一般字重。
- **參考圖模型**：參考圖區塊上方的「參考圖模型」下拉會呼叫唯讀的 `refModels` query → `workspace/tools/list_zit_models.mjs`（只讀 ComfyUI `/object_info/UNETLoader`，**不會送出任何生成工作**），列出可用的 z-image turbo（zit）模型。選擇後立即寫入 metadata `generation.refModel`，之後的單筆與「生成全部」都會帶 `--model <檔名>`。ComfyUI 離線時仍會保留目前值與 config 預設模型，可按「重新整理模型」重試；已生成的參考圖不受影響。
- 批次生成都不寫 metadata；新版本會被工具自動使用，只有手動點選版本才會記錄選用。
- 單張卡片上的「生成影片」在真實模式也改用**同一套投稿 + 背景下載 + 狀態輪詢**（等於 `submitVideoBatch(shotIds: [該分鏡])`），HTTP 立即回傳，可關閉或重整頁面；Mock 模式仍直接產生完成。需要同步等待結果的 API 呼叫者可繼續使用 `generateShotVideo` mutation。
- 服務重啟時 `videoJobService` 會掃描所有專案的 `render_jobs.json`，自動恢復尚未完成的背景下載；`prompt_id` 與 ComfyUI 連線資訊都在該檔中。
- 注意：`workspace/lib/args.mjs` 的 `parseArgs` **不保留重複 flag**（後面的會覆蓋前面的）。背景下載有多個 pending id 時，必須合併成單一 `--id=id1,id2,...`（工具用 `listArg` 以逗號拆分），不能重複傳 `--id`。此限制已內建在 `downloadVideoJobs()`。
- 投稿超過 `generation.video.staleJobHours`（預設 24 小時，下限 1）且沒有影片檔時，狀態標為 `stale`，不再背景重試，前端會提示「強制下載全部影片」或重新投稿；這是為了避免 ComfyUI history 已清除、但本地 ledger 仍寫 `queued` 的舊工作被無限輪詢。
- 分鏡區塊另有「強制下載全部影片」按鈕 → `downloadAllVideos`：對 `render_jobs.json` 內所有 job 重跑一次 `--no-wait --force`，用來處理 ComfyUI 已算完但先前被標為失敗、或檔案被誤刪的情況。若 ComfyUI 已清除 history/輸出檔，仍需重新投稿生成。
- 分鏡區塊還有「清除待下載狀態」按鈕 → `resetVideoJobs`：把 `render_jobs.json` 內所有分鏡標記為 `status: "ready"`、清除 `prompt_id`／`error`／佇列資訊，並從 `download_report.json` 移除對應的 `shots`／`pending`／`failed` 紀錄；同時把該專案移出背景下載佇列、停止前端輪詢。之後 `videoBatchStatus` 對這些分鏡回報 `idle`（除非已有影片檔則為 `ready`），頁面載入不再自動恢復「背景下載分鏡」橫幅，背景服務也不再偵測。`readVideoStatus` 對 `entry.status === "ready"` 視為已結案，即使稍後 `download_report.json` 又寫入舊失敗紀錄也不會被判為 `failed`。此操作**不會取消 ComfyUI 上已投稿的工作，也不會刪除已下載的影片**。
- 單張卡片上的「生成」仍走 `generateRefImage --id <refId>`；API 使用者可依需求選單筆或全批次。`generateAllRefs` 的逾時為 `generation.refs.timeoutSec × 參考圖數量`（上限 6 小時），工具在部分失敗時會以 exit code 1 結束但仍回傳 JSON 摘要。
- **audio 類型參考**：劇本 `references[]` 內 `type` 為 `audio`（不分大小寫）的項目視為參考音訊。卡片預覽改為原生 `<audio controls>`、按鈕文字為「生成參考音訊」；生成時工具內部改叫 `t2v_prompt_to_audio.mjs`，產物是 `refs/<refId>/*.wav`（Mock 模式產生 1 秒 24kHz WAV）。`assets.refs` 依類型只列出音訊或圖片檔，選用版本、批次生成與 R2V 分鏡套用都與圖片參考走同一套流程：分鏡的 `ref_ids` 同時包含 audio 與圖片時，兩者都會被 stage 到 `--refs` 暫存目錄，由 `generate_videos_from_json.mjs` 分別送到 MiniMax H3 的 `ref_audios` 與 `ref_images`。缺少音訊檔時錯誤訊息會標示「資料夾內沒有可用音訊」。

### 直接編輯／下載劇本 Raw JSON

UI 右上角的「Raw JSON」會展開編輯器，讀取的是**磁碟上的原始文字**（未經 scanner 正規化）：

- 「下載 JSON」下載的是目前編輯區的內容（檔名為劇本檔名）。
- 「從檔案重新載入」會捨棄未儲存修改，重新讀回磁碟內容。
- 「儲存並覆蓋」呼叫 `updateRawJson`，先驗證 JSON 語法與 `references` / `shots` 格式，再用原子寫入覆蓋後台劇本 JSON；寫回統一為 2 空白縮排＋結尾換行，並清除解析快取。
- 未知欄位（例如 `meta`、`refs`、`render`）會原樣保留。
- 編輯時會即時檢查 JSON 有效性；格式不符時儲存按鈕會停用並顯示原因。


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
    name
    displayName
    createdAt
    createdMs
    isFavorite
  }
}

# app-metadata.json：已完成的專案（不會出現在上面的 projects 列表）
query {
  appMetadata {
    path
    completedProjects { key folderName fileName exists refCount shotCount }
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
        flaggedShots
        generation { width height turbo refModel refTypes }
        links { targetKey targetName targetExists }
      }
    }
    assets {
      refs { refId files urls selectedFile selectedUrl }
      videos { shotId files urls selectedFile selectedUrl isIgnored isFlagged }
    }
  }
}

# 讀取劇本原始 JSON 文字（供 raw 編輯器／下載用）
query {
  projectRawJson(key: "test_story5/story.json") {
    key fileName byteSize updatedAt content
  }
}

# 讀取單一 reference / shot 的原始 JSON 物件（kind 為 ref 或 shot）
query {
  itemRawJson(projectKey: "test_story5/story.json", kind: "ref", id: "ref_xin_er") {
    projectKey kind targetId byteSize updatedAt content
  }
}
```

```graphql
# 合併成果物（供 YouTube 上傳頁勾選）
query {
  projectArtifacts(projectKey: "test_story5/story.json") {
    videos { name url size updatedAt }
    subtitles { name url size updatedAt }
  }
}
```

`project(key)` / `projectRawJson(key)` / `itemRawJson(projectKey)` 找不到專案時回傳 `null`。

### Mutation

```graphql
# 加入／取消我的最愛（寫入 editor-state.json，不改劇本）
mutation {
  setProjectFavorite(projectKey: "test_story5/story.json", favorite: true) {
    success projectKey isFavorite message
  }
}

# 標記／取消已完成（寫入 app-metadata.json；標記後不會出現在 projects 列表）
mutation {
  setProjectCompleted(projectKey: "test_story5/story.json", completed: true) {
    success projectKey isCompleted message
  }
}

# 更新專案名稱與視頻簡介（寫入 <劇本>.metadata.json；名稱同時是上傳標題）
mutation {
  updateProjectInfo(
    projectKey: "test_story5/story.json"
    name: "雨夜的偵探"
    description: "一段視頻簡介"
  ) {
    success projectKey name description message
  }
}

# 更新分鏡生成尺寸、turbo、引用類型與參考圖模型（寫入 metadata；尺寸必須是支援的組合）
mutation {
  updateGenerationSettings(
    projectKey: "test_story5/story.json"
    width: 736
    height: 416
    turbo: true
    refModel: "moodyProMix_zitV13.safetensors"
    refTypes: ["character", "env", "audio"]
  ) {
    success projectKey message
    generation { width height turbo refModel refTypes }
  }
}

# 列出 ComfyUI 可用的 z-image turbo 模型（唯讀查詢，不會送出工作）
query {
  refModels { models defaultModel error url }
}

# 新增空白專案（預設放在 config.newProjectDir，檔名可省略 .json）
mutation {
  createProject(fileName: "my_story") {
    success projectKey folderName fileName message
  }
}

# 新增 A → B 的專案連結（1 對多；只寫 A 的 metadata，重複新增同一個目標不會產生重複項目）
mutation {
  setProjectLink(projectKey: "test_story5/story.json", targetKey: "test_story9/story.json") {
    success projectKey message
    links { targetKey targetName targetExists }
  }
}

# 移除單一連結
mutation {
  removeProjectLink(projectKey: "test_story5/story.json", targetKey: "test_story9/story.json") {
    success projectKey message
    links { targetKey targetName targetExists }
  }
}

# 同步提示詞到單一目標（UI 每個已連結目標一顆按鈕）
mutation {
  syncProjectLink(projectKey: "test_story5/story.json", targetKey: "test_story9/story.json") {
    success projectKey message syncedCount failedCount
    targets { targetKey ok message refCount shotCount byteSize warnings }
  }
}

# 省略 targetKey 時同步全部已連結目標
mutation {
  syncProjectLink(projectKey: "test_story5/story.json") {
    success projectKey message syncedCount failedCount
    targets { targetKey ok message refCount shotCount byteSize warnings }
  }
}

# 解除全部連結
mutation {
  clearProjectLinks(projectKey: "test_story5/story.json") {
    success projectKey message
    links { targetKey targetName targetExists }
  }
}

# 生成參考圖（Mock 模式會建立 SVG；真實模式呼叫 refGenerator.mjs）
mutation {
  generateRefImage(projectKey: "test_story5/story.json", refId: "ref_xin_er") {
    success message generatedFile generatedUrl
  }
}

# 一次生成全部參考圖（真實模式不帶 --id，由 workspace 工具批次處理）
mutation {
  generateAllRefs(projectKey: "test_story5/story.json") {
    success message generatedCount failedCount
    items { id fileName error }
  }
}

# 批次投稿分鏡（不等待生成完成）
mutation SubmitVideoBatch($projectKey: ID!) {
  submitVideoBatch(projectKey: $projectKey) {
    success projectKey message submitted failed
    items { shotId promptId seed status error }
  }
}

# 強制重抓所有已投稿影片（忽略既有檔案與先前失敗紀錄）
mutation DownloadAllVideos($projectKey: ID!) {
  downloadAllVideos(projectKey: $projectKey) {
    success projectKey message downloaded pending failed
  }
}

# 清除待下載狀態：render_jobs.json 全部分鏡標記 ready、清 prompt_id，並移除 download_report 對應紀錄
mutation ResetVideoJobs($projectKey: ID!) {
  resetVideoJobs(projectKey: $projectKey) {
    success projectKey message resetCount reportCleared
  }
}

# 查詢背景下載狀態（前端每 5 秒輪詢）
query VideoBatchStatus($projectKey: ID!) {
  videoBatchStatus(projectKey: $projectKey) {
    projectKey readyCount pendingCount failedCount jobsUpdatedAt
    shots { shotId status promptId fileName error }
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

# 修改參考圖的 prompt（直接寫回劇本 JSON）
mutation {
  updateReference(
    projectKey: "test_story5/story.json"
    refId: "ref_xin_er"
    prompt: "a calm detective in a rainy city, night"
  ) { success message targetId shots { id duration } }
}

# 修改分鏡的 prompt / duration / music_prompt / music_duration / music_volume / preview（可只傳其中幾個）
mutation {
  updateShot(
    projectKey: "test_story5/story.json"
    shotId: "shot_1_1"
    prompt: "the detective steps into the alley"
    duration: 6
    musicPrompt: "Low, somber cello drone with sparse piano notes"
    musicDuration: 30
    musicVolume: 0.8
    preview: true
  ) { success message targetId shots { id prompt duration music_prompt music_duration music_volume preview } }
}

# 依分鏡的 music_prompt / music_duration 提交 ComfyUI 生成配樂
mutation {
  generateShotMusic(projectKey: "test_story5/story.json", shotId: "shot_1_1") {
    success message generatedFile generatedUrl
    assets { music { shotId files selectedFile selectedUrl } }
  }
}

# 調整分鏡順序：前移（up）或後移（down）一格（直接寫回劇本 JSON 的 shots 陣列）
mutation {
  moveShot(
    projectKey: "test_story5/story.json"
    shotId: "shot_1_2"
    direction: "up"
  ) { success message targetId direction shots { id } }
}

# 以整份 raw JSON 覆蓋劇本（會先驗證格式，寫回統一 2 空白縮排）
mutation UpdateRawJson($content: String!) {
  updateRawJson(projectKey: "test_story5/story.json", content: $content) {
    success message byteSize refCount shotCount warnings
  }
}

# 以單一 reference / shot 的 raw JSON 覆蓋該項目（kind 為 ref 或 shot；id 不可修改）
mutation UpdateItemRawJson($content: String!) {
  updateItemRawJson(
    projectKey: "test_story5/story.json"
    kind: "shot"
    id: "shot_1_1"
    content: $content
  ) { success message kind targetId byteSize refCount shotCount warnings }
}

# 把某個 reference upsert 到另一個專案，並複製 refs/<refId>/ 內全部檔案
mutation {
  copyReferenceToProject(
    projectKey: "test_story5/story.json"
    refId: "ref_xin_er"
    targetKey: "test_story6/story.json"
  ) { success targetKey refId action copiedFiles copiedBytes folderExists refCount shotCount warnings message }
}

# 預覽合併多個專案 JSON（順序即優先權；只讀不寫）
query {
  mergeProjectsPreview(projectKeys: ["test_story10/ch1.json", "test_story10/ch2.json"]) {
    totalReferences totalShots warnings
    sources { key order name displayName refCount shotCount outputExists }
    conflicts {
      id kind defaultProjectKey
      versions { projectKey order projectName rawJson type prompt duration dialog refIds }
    }
  }
}

# 合併成新專案（choices 省略時全部採用最優先版本）
mutation {
  mergeProjects(
    projectKeys: ["test_story10/ch1.json", "test_story10/ch2.json"]
    targetFolder: "test_story10"
    fileName: "merged.json"
    choices: [{ kind: "ref", id: "ref_shared", projectKey: "test_story10/ch2.json" }]
  ) {
    success projectKey message refCount shotCount conflictCount
    copiedFiles copiedBytes missingOutputs warnings
  }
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

# 標記／取消標記某個分鏡「有瑕疵」（純註記，不影響合併）
mutation {
  setShotFlagged(
    projectKey: "test_story5/story.json"
    shotId: "shot_1_2"
    flagged: true
  ) { success isFlagged metadata { flaggedShots } }
}

# 合併最終影片（自動跳過 ignoredVideos）
mutation {
  mergeProjectVideos(projectKey: "test_story5/story.json") {
    success message outputUrl mergedShotIds skippedShotIds subtitleFile transition transitionSeconds
  }
}

# 合併並在每個接縫加轉場（省略 transitionSeconds 則用該效果的預設長度）
mutation {
  mergeProjectVideos(
    projectKey: "test_story5/story.json"
    transition: "dip"
    transitionSeconds: 0.3
  ) { success message outputUrl transition transitionSeconds }
}

# 可選的轉場效果（清單來自 workspace/lib/transitions.mjs）
query {
  mergeTransitions { id label defaultDuration overlapSec }
}
```

### 一鍵補選既有素材

外部流程（例如 ComfyUI 批次生成）會直接把檔案寫進 `output/<劇本檔名>/refs`、`output/<劇本檔名>/video`，
此時 metadata 仍是空的，但工具會自動取最新的圖／影片，R2V 生成與合併都能正常進行。
若想把目前的最新檔案**記錄為「已選用」**（或讓 UI 顯示勾選），可用 `autoSelectLatest` 一次補齊：

```graphql
mutation {
  autoSelectLatest(projectKey: "test_story9/claude_unit1.json") {
    success message selectedRefCount selectedVideoCount
  }
}
```

- 只補選「尚未選用」的項目，已選用的不會被改動；沒有任何檔案的分鏡維持未選用。
- 對應 UI：專案頁右上角的「全部選用最新版」（這也是手動操作，才會寫 metadata）。
- 生成流程不會自動做這件事：沒有手動選用時，R2V 直接取 `refs/<refId>/` 內最新的圖，合併取 `video/<shotId>/` 內最新的影片；已手動選用的版本則優先。若手動選用的檔案被刪掉，會明確指出檔案不存在，請重新選用版本。

### 依台詞校正時長

```graphql
mutation {
  syncDurations(projectKey: "test_story9/symbiosis_island_stage2.json", rate: 5, minDuration: 2) {
    success message changed totalSeconds
    shots { id duration }
  }
}
```

- 呼叫 `set_durations_from_dialog.mjs`，`duration = max(minDuration, ceil(台詞字數 / rate))`；沒有台詞的分鏡維持原值。
- 預設**會改寫劇本 JSON**；加 `dryRun: true` 只回報試算結果（寫到暫存檔再讀回），不動原始劇本。
- 對應 UI：專案頁右上角的「依台詞校正時長」（會先跳出確認）。

`mergeProjectVideos` 的行為：

1. 依 `shots` 順序走訪。
2. 在 `ignoredVideos` 中的分鏡放入 `skippedShotIds`，不檢查是否有影片。
3. 其餘分鏡必須在 `selectedVideos` 指定且檔案存在，否則回傳 `success: false` 與缺漏清單。
4. 全部通過後以 ffmpeg 合併，輸出 `output/<劇本檔名>/final_<timestamp>.mp4`。
5. `transition` 指定接縫的轉場效果（省略時用 `config.merge.transition`）；名稱寫錯會直接報錯並列出可用清單，不會默默變成硬切。

### 合併轉場

工具列的「轉場」選單緊接在「合併影片」左邊，選好後按合併即生效：

- 選項由 `mergeTransitions` 查詢提供，來源是 `workspace/lib/transitions.mjs` 的註冊表，**前端不寫死名稱**；新增效果只要改那個檔案。
- 選了非硬切的效果才會出現「長度」欄（秒，0.05–3），留空則用該效果的預設值。選擇存在 `localStorage`（`nve.mergeTransition` / `nve.mergeSeconds`），換專案或重整都沿用。
- 有轉場時一律**重新編碼**（走 filter_complex），所以比無損 concat 慢；硬切則維持原本的無損路徑。
- 目前實作 `dip`（淡出黑 → 淡入）。它不吃片長，**總長與字幕時間軸都不變**；工具在排字幕前會先把每段長度對齊 frame 邊界，避免每段進位累積成偏移，合併後再比對成品長度（`duration_drift_sec`）。
- 內建 ffmpeg 合併（工具失敗時的退路）不支援轉場，退回時訊息會註明「這次是硬切」，`MergeResult.transition` 也會如實回報 `none`。

---

## Mock 與真實生成

`useMock: true`（預設）：

- `generateRefImage`：在 `output/<劇本檔名>/refs/<refId>/mock_<timestamp>.svg` 產生帶 prompt 的 SVG 佔位圖；`type: "audio"` 的參考改為在 `refs/<refId>/mock_<timestamp>.wav` 產生 1 秒 24kHz 單聲道 WAV 提示音。
- `generateShotVideo`：用 ffmpeg 產生 `<duration>` 秒、帶靜音音軌的純色 MP4。
- 目的是讓前端、metadata、靜態資源與合併流程可以完整驗證。

`useMock: false`（真實模式）：編輯器不自己實作模型，而是**收集參數後叫用 `workspace/tools` 的既有腳本**。

| 編輯器動作 | 叫用的指令 |
| --- | --- |
| 生成參考圖（單張） | `node workspace/tools/generate_refs_from_json.mjs --json <劇本> --output <output/劇本檔名/refs> --id <refId> --width 832 --height 1024 --model <模型> --force`（audio 類型改帶 `--audio-duration <秒>`，不帶尺寸與模型） |
| 生成全部參考圖 | `node workspace/tools/generate_refs_from_json.mjs --json <劇本> --output <output/劇本檔名/refs> --width 832 --height 1024 --model <模型> --audio-duration 7 --force`（**不帶 `--id`**；工具依 `references[].type` 自動分流圖片／音訊） |
| 列出可用參考圖模型 | `node workspace/tools/list_zit_models.mjs [--json] [--all]`（只讀 ComfyUI `/object_info/UNETLoader`，可加 `--url` 覆寫） |
| 生成影片（投稿） | `node workspace/tools/generate_videos_from_json.mjs --json <劇本> --output <output/劇本檔名/video> --mode r2v --width 416 --height 736 --id <shotId> --ref-types character,audio --refs <暫存參考圖> --seed <n> --no-turbo --force`（`--ref-types` 取自 metadata `generation.refTypes`，未設定預設 `character,audio`；只 stage 勾選類型的參考） |
| 生成影片（下載） | `node workspace/tools/download_videos_from_json.mjs --jobs <video>/render_jobs.json --output <video> --id <shotId>` |
| 背景下載（批次） | `node workspace/tools/download_videos_from_json.mjs --jobs <video>/render_jobs.json --output <video> [--id <shotId>...] --no-wait --force` |
| 合併最終影片 | `node workspace/tools/concat_videos_from_report.mjs --jobs <暫存 jobs> --root <暫存目錄> --out <output/劇本檔名>/final_<timestamp>.mp4 [--transition <name> --transition-dur <sec>]`（同時產生 `.srt` 與 `.music.json`） |
| 列出合併轉場效果 | `node workspace/tools/list_transitions.mjs`（回傳 `workspace/lib/transitions.mjs` 的註冊表，UI 選單的來源） |
| 燒錄 TikTok 字幕 | `node workspace/tools/burn_subtitles_into_video.mjs --video <final.mp4> --srt <final.zh-Hant.srt> --out <output/劇本檔名>/.nve_tiktok_*.mp4 --ffmpeg <ffmpeg>`（自動依畫面寬度換行） |
| 燒錄音樂 | `node workspace/tools/burn_music_into_video.mjs --video <final.mp4> --timeline <final.music.json> --out <output/劇本檔名>/<final>.music.mp4 --music <output/劇本檔名/music> --ffmpeg <ffmpeg>` |
| 依台詞校正時長 | `node workspace/tools/set_durations_from_dialog.mjs --json <劇本> --rate 5 --min-duration 2` |

細節：

- **參考圖**：工具把圖寫進 `refs/<refId>/plate_*.png`，編輯器只回傳新產生（或最新）的檔名與 URL，不寫 metadata。**參考音訊**（`type: "audio"`）寫進 `refs/<refId>/*.wav`，編輯器以 `audio` 類型只挑音訊檔（`listReferenceFiles`）。
- **參考圖暫存**：`generate_videos_from_json.mjs` 只會挑 `<refs>/<refId>/` 內最新且符合類型的檔（圖片或音訊）。解析器會優先用使用者手動選用的版本，沒有手動選用時取最新；再把這次實際要用的圖／音訊複製到 `output/<劇本檔名>/.refs_stage_*`，用 `--refs` 指過去，跑完即刪。`resolveShotReferences` 回傳的每筆參考都帶 `kind: "image" | "audio"`。
- **seed**：`generation.video.seed + 既有版本數 × seedStep`。同一分鏡第一次是 100，重生成會遞增，避免拿到一模一樣的結果；`seed: null` 表示交給工具隨機。
- **合併**：`concat_videos_from_report.mjs` 依 jobs 順序抓每個 id 資料夾內最新的影片，不知道「選用／忽略」。編輯器先依 metadata 過濾忽略清單，對每個分鏡以手動選用版本優先、否則取最新影片，把檔案硬連結（失敗則複製）進 `output/<劇本檔名>/.merge_stage_*`，並產生一份只含未忽略分鏡的 `render_jobs.json` 再交給工具。工具會順便輸出 `final_<timestamp>.zh-Hant.srt` 字幕（`MergeResult.subtitleFile`）與 `final_<timestamp>.music.json` 音樂時間段（`MergeResult.musicTimeline`）；時間段只含實際參與合併的分鏡，被忽略的分鏡不會有音樂 cue。分鏡的 `music_duration` 比該分鏡時間格長時，音樂 cue 會延伸到後續分鏡（`end_sec` = `start_sec + music_duration`，但不超過下一個 cue 的開始或影片結尾），`shot_end_sec` 記分鏡本身結束的時間。成果物列表（`projectArtifacts`）新增 `musicTimelines` 欄位，列出 `final_*.music.json`。
- **合併退回**：工具合併失敗（例如 `config.tools.dir` 設錯）時會自動退回內建 ffmpeg 合併，並在訊息中註明，不會讓已選好的分鏡白做。
- **時長校正**：`syncDurations` 預設直接改寫劇本 JSON 的 `duration`；`dryRun: true` 會寫到暫存檔再讀回試算結果，不動原始劇本。

`config.json` 相關設定：

| 欄位 | 說明 |
| --- | --- |
| `tools.nodePath` | 執行腳本的 node 執行檔，預設 `node`。 |
| `tools.dir` | `workspace/tools` 的位置，相對 `novel-to-video-editor/`（預設 `../workspace/tools`）。 |
| `generation.refs.*` | 參考圖的 `force` / `width` / `height` / `timeoutSec` / `model`（z-image turbo UNET 檔名，預設 `moodyRealMix_zitV7.safetensors`），以及 `audioDuration`（audio 參考用 t2v 影片長度，預設 7 秒，抽出 WAV 會落在建議的 6–12 秒區間）。 |
| `generation.video.*` | 影片的 `mode`（`r2v` / `t2v`）、`seed`、`seedStep`、`width`、`height`、`turbo`、`force`、投稿與下載的 timeout、背景下載輪詢間隔 `downloadPollSec`（秒，下限 5），以及舊工作判定門檻 `staleJobHours`（小時，下限 1，預設 24）。 |
| `generation.durations.*` | 時長校正的 `rate`（字／秒）與 `minDuration`。 |
| `merge.timeoutSec` | 工具合併的逾時（毫秒為單位的秒數，預設 3600 秒）。 |
| `merge.transition` | 合併時的預設轉場效果（預設 `none`）；名稱需存在於 `workspace/lib/transitions.mjs`。UI 未指定時採用此值。 |
| `merge.transitionSeconds` | 轉場長度（秒）；`null`（預設）表示用該效果的預設長度。 |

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
│   ├── metadataService.mjs       # metadata.json 讀寫、名稱／簡介、選用、忽略、R2V 參考圖解析
│   ├── projectEditor.mjs         # 就地改寫劇本 JSON 的 prompt / duration / raw
│   ├── projectMerger.mjs         # 合併多個專案 JSON：扁平合併、重名版本選擇、複製 output 檔案
│   ├── editorState.mjs           # editor-state.json 讀寫（我的最愛）
│   ├── appMetadata.mjs           # app-metadata.json 讀寫（已完成專案）
│   ├── googleAuth.mjs            # Google OAuth URL、token 讀寫與效期檢查
│   ├── youtubeService.mjs        # videos.insert 上傳與 SRT → TimedText XML
│   ├── tiktokService.mjs         # TikTok token 續期、Direct Post／草稿上傳與狀態查詢
│   ├── artifactService.mjs       # 合併成果物（final_* 影片／字幕）列表
│   ├── durationService.mjs       # 依台詞校正時長（set_durations_from_dialog）
│   ├── assetService.mjs          # output 檔案列表、URL 組裝
│   ├── staticServer.mjs          # /assets 串流（支援 Range / HEAD）
│   ├── graphql/
│   │   ├── schema.mjs            # SDL
│   │   ├── resolvers.mjs         # Query / Mutation 實作
│   │   └── mocks.mjs             # Mock 圖／影片生成
│   ├── generators/
│   │   ├── refGenerator.mjs      # 真實生圖單張（generate_refs_from_json --id）
│   │   ├── refBatchGenerator.mjs # 真實生圖全部（一次呼叫，不帶 --id）
│   │   ├── videoGenerator.mjs    # 投稿 / 下載拆分，含參考圖暫存
│   │   ├── subtitleBurner.mjs    # 硬字幕（叫用 burn_subtitles_into_video）
│   │   ├── musicBurner.mjs       # 音樂燒錄（叫用 burn_music_into_video + .music.json）
│   │   ├── toolMerge.mjs         # 真實合併（叫用 concat_videos_from_report + 字幕／音樂時間段）
│   │   ├── transitions.mjs       # 轉場效果清單與驗證（讀 list_transitions.mjs，含快取）
│   │   └── videoMerger.mjs       # 內建 ffmpeg 合併（無損 → 重編碼 → filter fallback）
│   ├── videoJobService.mjs       # 背景下載服務 + videoBatchStatus 狀態組合
│   └── lib/
│       ├── ffmpeg.mjs            # 子程序與 concat 路徑跳脫
│       ├── tools.mjs             # workspace/tools 叫用與 JSON 摘要解析
│       └── fsUtils.mjs           # 原子寫入、唯一檔名
├── public/                       # 網頁編輯器
├── test/smoke.mjs                # 端到端測試
└── doc/                          # v1 / v2 / v3 規格
```

---

## 與文件規格的差異

- `ReferenceItem.type` 使用 `String!` 而非只含 `character_with_env` 的 enum，以相容現有劇本的 `character` 等值（文件也提到初期保留彈性）。
- 與文件 v2/v3 不同：已移除 `autoSelect` 參數。生成不再自動寫 metadata；工具本身會取最新檔案，metadata 只由手動選用版本／忽略／「全部選用最新版」寫入。
- metadata 檔名固定為 `<劇本檔名>.metadata.json`（例如 `story.metadata.json`），避免同資料夾多個劇本互相覆蓋。
- 素材路徑固定為 `output/<劇本檔名>/refs` 與 `output/<劇本檔名>/video`；同一資料夾的多個劇本各自獨立。舊的扁平 `output/refs` 佈局不會自動讀取，可自行搬到對應子資料夾。
- `outputDirName` 可由 config 調整（預設 `output`），其餘 URL 規則與文件一致。
- Mock 參考圖使用 `.svg`（瀏覽器可直接顯示）；真實生成器可輸出任意支援的圖片格式。
- 額外提供 `autoSelectLatest` mutation（文件未定義）：用來把外部流程已寫入、但 metadata 尚未選用的素材一次補選，避免逐一點選；不改動既有選擇。
- 額外提供 `updateReference` / `updateShot` mutation（文件未定義）：就地改寫劇本 JSON 的 prompt / duration（`updateShot` 另可改 `music_prompt` / `music_duration` / `music_volume` / `preview`）。
- 額外提供 `generateShotMusic` mutation（文件未定義）：依分鏡的 `music_prompt` / `music_duration` 生成配樂到 `output/<劇本>/music/<shotId>/`；UI 音樂區塊的「生成音樂」按鈕使用此 mutation。
- 額外提供 `moveShot` mutation（文件未定義）：把指定分鏡在 `shots[]` 中前移或後移一格（`direction: "up" | "down"`），直接改寫劇本 JSON；UI 分鏡卡片的 `↑`／`↓` 按鈕即使用此 API。
- 額外提供 `projectRawJson` / `updateRawJson`（文件未定義）：讀取原始劇本文字與整份覆蓋；覆蓋前會驗證 `references` / `shots` 格式。
- 額外提供 `itemRawJson` / `updateItemRawJson`（文件未定義）：讀取並覆蓋單一 reference / shot 的原始 JSON 物件；只替換該項目、`id` 不可修改，寫入前同樣驗證整份劇本格式。UI 每張參考／分鏡卡片的「RAW」按鈕即使用這兩個 API。
- 額外提供 `copyReferenceToProject`（文件未定義）：把單一 reference 元素 upsert 到目標專案並複製 `refs/<refId>/` 內全部檔案；UI 參考卡片的「複製到」下拉選單使用此 mutation。
- 額外提供 `mergeProjectsPreview` query 與 `mergeProjects` mutation（文件未定義）：依順序扁平合併多個專案 JSON、處理同 id 重名版本選擇，建立新專案並複製各來源 output 內對應的生成檔案；UI 左側「合併專案 JSON」頁使用這兩個 API。
- 額外提供 `resetVideoJobs` mutation（文件未定義）：把 `render_jobs.json` 內所有分鏡標記為 `ready`、清除 `prompt_id`，並移除 `download_report.json` 對應紀錄，讓過期／不再關心的投稿不再被背景下載與頁面載入偵測；UI 分鏡區塊的「清除待下載狀態」按鈕使用此 mutation。
- 「生成全部參考圖」走 `generateAllRefs` + 工具原生批次（一次呼叫、不帶 `--id`）；「生成全部分鏡」與真實模式下的單張「生成影片」都走 `submitVideoBatch` + 背景下載 + `videoBatchStatus` 輪詢，不綁長時間 HTTP。兩者都不寫 metadata。
- 卡片內的參考圖與影片都用 `object-fit: contain` 完整顯示（不裁切），容器以 grid `minmax(0, 1fr)` 軌道 + `place-content: center` 定位。

---

## 安全性

- `projectKey`、`refId`、`shotId`、`fileName` 皆做片段驗證，禁止 `/`、`\`、`..`。
- 所有檔案操作都確認位於 `rootDir` / 專案資料夾之內。
- 靜態服務只允許 `<folder>/output/**`，並拒絕路徑穿越。
- GraphQL 錯誤會回傳明確訊息（本機工具模式，`maskedErrors: false`）。
