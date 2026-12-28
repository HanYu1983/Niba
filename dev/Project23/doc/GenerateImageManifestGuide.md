# image-manifest.json 生成指南（給 AI）

> 這份文件指導另一個 AI 從零或擴充生成 `elmDev/public/assets/image-manifest.json`。
> 它是《三週物語》**所有圖片資源的單一真相源**：定義角色立繪／大頭像、場景背景、道具、UI 紋理與事件情境圖的路徑與 ComfyUI 提示詞，由 `nodeDev/generate-images.mjs` 讀取並提交 ComfyUI 生成。
> 提示詞採「五部件拆分 + 重組」設計，這樣角色外貌在頭像／立繪／事件圖間保持一致，改服裝階段或表情不必重寫整句 prompt。
>
> 搭配閱讀：
> - `doc/Characters.md`：角色外貌、服裝五階段、事件鏈
> - `elmDev/public/assets/game-data.json`：本檔的 `id` 必須與之對應
> - `nodeDev/generate-images.mjs`：實際重組提示詞與組裝 workflow 的程式
> - `elmDev/public/assets/image-manifest.json`：目前可運作的範本

---

## 一、頂層結構

```json
{
  "version": 2,
  "description": "...",
  "conventions": { ... },
  "style": { ... },
  "unetModels": { ... },
  "faceDetailer": { ... },
  "heroines": [ ... ],
  "scenes": [ ... ],
  "items": [ ... ],
  "textures": [ ... ],
  "events": [ ... ]
}
```

| 欄位 | 型別 | 說明 |
|---|---|---|
| `version` | `Int` | 目前為 `2`（五部件拆分版） |
| `description` | `String` | 給人／AI 看的說明 |
| `conventions` | `Object` | 各類型尺寸、去背、五部件、信任度階段等人類可讀約定（不參與生成，僅供參考） |
| `style` | `Object` | 提示詞前綴／後綴／構圖片語，供重組時引用 |
| `unetModels` | `Dict Type String` | 依任務類型指定 UNET 權重檔名 |
| `faceDetailer` | `Object` | 人臉強化流程設定 |
| `heroines` | `List Heroine` | 大頭像 1 張 + 5 階段全身立繪 |
| `scenes` | `List Scene` | 地點背景圖 |
| `items` | `List Item` | 道具去背圖 |
| `textures` | `List Texture` | UI 可平鋪紋理 |
| `events` | `List Event` | 一事一圖的事件情境圖 |

> `path` 一律為**相對於 `elmDev/public/assets` 的相對路徑**（例如 `characters/h_lin/avatar.png`），由 `generate-images.mjs` 在此目錄下寫出；程式端 `Domain/ImageManifest.elm` 依 id 查表套用。

---

## 二、全域設定區

### 2.1 `style`（提示詞積木）
```json
{
  "photoPrefix": "photorealistic portrait photography, solo young woman",
  "cinematicPrefix": "photorealistic cinematic scene, wide 16:9 landscape composition",
  "avatarFrame": "head and shoulders close-up, facing viewer",
  "standFrame": "full body standing pose, facing viewer",
  "portraitSuffix": "simple flat pure white background, clean silhouette for background removal, ...",
  "eventSuffix": "natural skin texture, soft cinematic lighting, ..."
}
```
`generate-images.mjs` 重組時會引用這些欄位，見第四節。**`portraitSuffix` 務必保留「純白背景 + 乾淨輪廓」字樣**，否則去背流程（birefnet）容易失敗。

### 2.2 `unetModels`（依類型指定模型）
```json
{
  "character": "harukiMIX_zit2606_pruned_fp8.safetensors",
  "event": "harukiMIX_zit2606_pruned_fp8.safetensors",
  "item": "harukiMIX_zit2606_pruned_fp8.safetensors",
  "texture": "harukiMIX_zit2606_pruned_fp8.safetensors",
  "scene": "zImageUltimateNSFW_v20.safetensors"
}
```
- 可用鍵：`character`、`event`、`item`、`texture`、`scene`。
- 人物／事件／道具／紋理走寫實模型；場景維持動畫風格模型。
- `--unet` 命令列參數可全域覆寫；模型名納入 input 指紋，改模型會觸發重生成。模型檔須已存在於 ComfyUI 的 `models/unet`。

### 2.3 `faceDetailer`（人臉強化）
```json
{
  "enabledTypes": ["event"],
  "includeIds": [], "excludeIds": [],
  "promptSuffix": ", sharp detailed face, crisp expressive eyes, ...",
  "settings": { "detector": "bbox/face_yolov8m.pt", "guideSize": 512, "steps": 8, "cfg": 1, "denoise": 0.45, "...": "..." }
}
```
- `enabledTypes`：啟用的任務類型（目前只對 `event` 強化臉部）。
- `includeIds`／`excludeIds`：個別微調要包含／排除的 id。
- `settings`：FaceDetailer 參數，與 UltralyticsDetectorProvider 搭配；**整套設定納入 input 指紋**，改動即觸發重生成。
- `--no-face-detailer` 可全數關閉。

---

## 三、五部件提示詞與重組規則（核心）

提示詞拆成 **head／outfit／expression／motion／scene** 五部分，`generate-images.mjs` 依類型重組：

| 任務 | 重組公式 | 尺寸 | 去背 |
|---|---|---|---|
| `avatar` 大頭像 | `photoPrefix + head + avatarFrame + portraitSuffix` | 768×1024 (3:4) | 是 |
| `stand` 全身立繪（每階段 1 張） | `photoPrefix + head + outfit.prompt + (standFrameOverride ?? standFrame) + portraitSuffix` | 720×1280 (9:16) | 是 |
| `event` 事件圖 | `cinematicPrefix + scene + head + outfit.prompt + motion + expression + eventSuffix` | 1280×720 (16:9) | 否 |
| `scene` 場景 | 直接用 `s.prompt` | 1280×720 (16:9) | 否 |
| `item` 道具 | 直接用 `it.prompt` | 768×768 (1:1) | 是 |
| `texture` 紋理 | 直接用 `tx.prompt` | 512×512 (1:1) | 否 |

> **關鍵：** `head` 與 `outfit` 只寫在角色定義裡，事件圖**不重複寫**，改由 `generate-images.mjs` 依事件的 `heroineId` + `trustStage` 查表組合。因此新增／修改角色外貌或服裝，會自動反映到該角色的所有事件圖。

### 信任度五階段（0–100）
| 階段 | 區間 | 氣質 |
|---|---|---|
| 1 | 0–20 | 陌生・正式 |
| 2 | 21–40 | 禮貌・端莊 |
| 3 | 41–60 | 熟悉・柔和 |
| 4 | 61–80 | 親近・放鬆 |
| 5 | 81–100 | 親密・隨性 |

事件的 `trustStage` 是**劇情當下的大約值**，不必與遊戲數值完全一致，但必須是 1–5 的整數且在角色 `outfits` 中存在。

---

## 四、各區塊 Schema

### 4.1 `heroines`（每筆）
```json
{
  "id": "h_lin",
  "name": "林詩涵",
  "head": "Lin Shihan, long straight dark brown hair, gentle brown eyes, thin round glasses, fair natural skin",
  "outfits": [
    { "stage": 1, "range": "0-20", "label": "陌生・正式", "prompt": "wearing a neat dark navy school blazer ..." },
    { "stage": 2, "range": "21-40", "label": "禮貌・端莊", "prompt": "..." },
    { "stage": 3, "range": "41-60", "label": "熟悉・柔和", "prompt": "..." },
    { "stage": 4, "range": "61-80", "label": "親近・放鬆", "prompt": "..." },
    { "stage": 5, "range": "81-100", "label": "親密・隨性", "prompt": "..." }
  ],
  "avatar": { "path": "characters/h_lin/avatar.png" },
  "stand": {
    "path": "characters/h_lin/stand_1.png",
    "pattern": "characters/h_lin/stand_{stage}.png"
  },
  "standFrameOverride": "full body standing pose facing viewer, entire figure visible from head to shoes, ..."
}
```
- `outfits` 需**恰好 5 筆**，`stage` 為 1–5；每筆 `prompt` 以 `wearing ...` 描述服裝，不重複頭部外貌。
- `stand.pattern` 含 `{stage}` 佔位符，會展開成 5 張；`stand.path` 供向後相容／預設；
- `standFrameOverride`（選用）：覆寫 `style.standFrame`，當某角色全身比例容易被裁時，加入更強的「head to shoes / no cropping」字樣（如 `h_ruo`），並納入 input 指紋。
- `id` 必須對應 `game-data.json` 的 `heroineId`。

### 4.2 `scenes`（每筆）
```json
{ "id": "loc_library", "name": "圖書館", "path": "scenes/loc_library.png", "prompt": "anime visual novel background art, ... no people, no text, cel shading, ..." }
```
`id` 對應 `game-data.json` 的 `location.id`（6 地點）；`path` 可省略（預設 `scenes/{id}.png`）。**場景 prompt 务必含 `no people, no text`**。

### 4.3 `items`（每筆）
```json
{ "id": "item_apology", "name": "道歉點心禮盒", "path": "items/item_apology.png", "prompt": "anime visual novel item illustration, single object, ... isolated on simple flat pure white background, ... no people, no text" }
```
`id` 對應 `game-data.json` 的 `itemNames` 鍵／`shopItems[].itemId`；去背成透明 PNG，prompt 须强调「單一物件、純白底、無文字」，避免因去背挖空白色封面或產生亂碼字。

### 4.4 `textures`（每筆）
```json
{ "id": "tex_panel", "name": "面板和紙紋", "path": "textures/tex_panel.png", "prompt": "seamless tileable UI background texture, ... low contrast, ... no objects, no characters, no text, no border, ... repeating pattern" }
```
供 `Main.elm` 注入 CSS 變數套用於面板／卡片／按鈕；prompt 须强调「seamless tileable、低對比、無物件／文字／邊框」。

### 4.5 `events`（每筆）
```json
{
  "id": "ev_lin_chat1",
  "name": "客套的書桌閒聊",
  "heroineId": "h_lin",
  "trustStage": 1,
  "path": "events/ev_lin_chat1.png",
  "scene": "a quiet sunlit school library in afternoon with tall wooden bookshelves and a large window table, warm golden afternoon light",
  "motion": "sitting politely at the window desk with a classic hardcover book",
  "expression": "a reserved gentle smile"
}
```
- **一事一圖**：`id` 對應 `game-data.json` 的事件 `base.id`。
- `heroineId` 須存在於 `heroines`；`trustStage`（1–5）須存在於該角色的 `outfits`。
- 只寫 `scene`（場合）、`motion`（動作）、`expression`（表情）；**不寫 head／服裝**，由腳本組合。
- `path` 可省略（預設 `events/{id}.png`）；`name` 供可讀標籤用。
- 進入劇本播放器時，事件圖取代原本的場景背景。

---

## 五、硬約束（違反會導致生成失敗或畫面錯置）

1. **id 對應**：`heroines[].id` ↔ `game-data.json` 的 `heroineId`；`scenes[].id` ↔ `location.id`；`items[].id` ↔ `itemNames` 鍵／`shopItems[].itemId`；`events[].id` ↔ 事件 `base.id`；`events[].heroineId` ↔ `heroines[].id`。
2. **五階段服裝齊全**：每位角色 `outfits` 恰 5 筆、`stage` 1–5，且 `stand.pattern` 含 `{stage}`；事件 `trustStage` 必須能查到對應服裝，否則腳本拋錯。
3. **角色一致性**：`head` 提示詞在頭像、立繪、事件圖間完全一致（共用同一字串），這是角色辨識度的關鍵；修改外貌只改 `head` 一處。
4. **去背提示詞**：`avatar`／`stand`／`item` 會跑 birefnet 去背，prompt 须含「純白背景／乾淨輪廓」；事件圖與場景**不**去背。
5. **寫實 vs 動畫風格**：人物／事件圖用 `photoPrefix`／`cinematicPrefix`（寫實），場景／道具／紋理 prompt 自帶 `anime visual novel ... cel shading`（動畫）；別混用。
6. **模型名須存在**：`unetModels` 的檔名、FaceDetailer 的 `detector` 都必須已安裝於 ComfyUI，否則提交 workflow 失敗。
7. **路徑安全**：`path` 為相對路徑，不可含 `..` 或絕對路徑（腳本 `safeTarget` 會拒絕路徑遍歷，限制輸出在 `assets` 內）。
8. **純白底道具／人物不接受印刷文字**：服裝與道具 prompt 應加 `no text, no lettering, no logo`，避免 generate 出亂碼字。
9. **繁體中文**：`name`、`label` 等人類可讀欄位用繁體；提示詞本身為英文。

---

## 六、可以自己發揮創意的部分

以下範圍**鼓勵自由創作**，只要遵守硬約束：

### 6.1 全新角色的外貌與五階段衣櫃（最自由）
- 自訂 `head`：年齡感、髮型髮色、眼色、膚色、標誌性配件（眼鏡／髮帶等），英語片語越具體越能維持一致性。
- 設計 5 階段服裝演變：從「整齊制服／工作服」到「卸下圍裙、家居、赤足」的親密感，讓服裝本身說故事；每階段 `label` 與 `range` 對應 `doc/Characters.md`。
- 需要更完整的全身構圖時，為角色加 `standFrameOverride`。

### 6.2 事件情境圖（`scene`／`motion`／`expression`）
- 依 `game-data.json` 的劇情，為每個事件寫出「場合氣氛 + 女主當下動作 + 表情」的英語描述；`trustStage` 取該事件劇情的大約信任度。
- 可搭配 `faceDetailer.enabledTypes`／`includeIds` 為特定事件強化臉部。

### 6.3 場景、道具、紋理
- 新增地點就加一筆 `scenes`（的背景美術）；新增商店道具加一筆 `items` 並同步 `itemNames`。
- 紋理可自由設計材質（和紙、亞麻、水彩、細格紋…），重點是低對比、可無縫平鋪，不搶 UI 內容。

### 6.4 風格與模型調校
- 可調整 `style` 的鏡頭／光線後綴、`unetModels` 的分類模型、`faceDetailer.settings` 的denoise／detector，打造不同畫風；但改動會觸發 input 指紋變化而重生成相關圖片。

### 6.5 不應自由更動的部分
- 頂層欄位名、`style` 被腳本引用的鍵名（`photoPrefix`、`cinematicPrefix`、`avatarFrame`、`standFrame`、`portraitSuffix`、`eventSuffix`）：改名會讓重組提示詞失效。
- `stand.pattern` 的 `{stage}` 佔位符：改名會讓 5 階段展開失敗。

---

## 七、生成流程與自檢清單

### 執行方式
```bash
cd nodeDev
node generate-images.mjs                       # 生成全部（依 report 指紋略過未變動項）
node generate-images.mjs --type scene          # 只跑場景
node generate-images.mjs --only h_lin          # 只跑 id 含 h_lin 的項目
node generate-images.mjs --path stand_5        # 只跑路徑含 stand_5 的項目
node generate-images.mjs --force               # 覆寫已存在檔案
node generate-images.mjs --dry-run             # 只列出待辦
```
需先啟動 ComfyUI（預設 `http://localhost:8000`，可用 `--url` 覆寫）。每次生成後會寫 `nodeDev/image-generate-report.json`，記錄每張圖當時的 input 指紋（prompt／尺寸／去背／模型／FaceDetailer／五部件）；再次執行時僅 input 改變的項目會重生成。

### 自檢清單
- [ ] `json.load` 成功，頂層欄位齊全，`version: 2`
- [ ] 所有 id 與 `game-data.json` 對應（heroines／scenes／items／events）
- [ ] 每位角色 `outfits` 恰 5 筆、`stage` 1–5，`stand.pattern` 含 `{stage}`
- [ ] 每個事件的 `heroineId` 存在、`trustStage` 能在對應角色查到服裝
- [ ] `head` 在角色內一致；事件不重複寫 head／服裝
- [ ] 去背類（avatar／stand／item）prompt 含純白底與 `no text`；場景含 `no people, no text`
- [ ] `unetModels` 模型名與 `faceDetailer.detector` 在 ComfyUI 中可用
- [ ] 所有 `path` 為相對路徑、不越界
- [ ] `node generate-images.mjs --dry-run` 列出預期張數（角色 6N + 場景 + 道具 + 紋理 + 事件），再實際生成並抽檢去背透明、全身比例與五官清晰度

> 本檔與 `game-data.json` 以 `id` 互相對應；兩邊增刪角色／事件／道具時，記得同步更新。
