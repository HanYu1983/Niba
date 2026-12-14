# Editkin 轉場實作：是代碼還是工具？

- 建立日期：2026-12-14
- 對應文件：`doc/editkin-mcp-status.md`（可用性）、`doc/editkin-mcp-使用心得.md`（操作筆記）
- 原始碼：`F:\han\Editkin`（0.15.0 社群原始碼）
- 一句話：**兩者都是**。工具層只負責選 preset 並寫入 EditGraph，真正出畫是 `src/render/` 裡的一小段代碼，把 preset 編成 FFmpeg 時間表達式。

---

## 1. 整體資料流

```
apply_creative_preset (MCP 工具) / set_clip_creative (EditGraph command)
        ↓  只寫入 { presetId, duration }，不寫任何 FFmpeg 字串
clip.creative.transitionIn  /  clip.creative.transitionOut
        ↓
src/render/creativeFilters.ts      把 preset 轉成 opacity / scale / x / brightness 四條表達式
        ↓
src/render/ffmpegComposite.ts      乘進該 clip 既有的 eq / scale / overlay filter chain
        ↓
單一 FFmpeg filter_complex（每個 clip 一條鏈，疊在透明畫布上）
```

重點：**沒有 `xfade`、沒有兩段素材混合、不需要 handles**。轉場完全吃掉 clip 自己的頭尾時間。

---

## 2. 工具層：只負責「選」與「記」

### 2.1 MCP 工具

`src/mcp/server.ts:166` → `apply_creative_preset`

```jsonc
{
  "projectPath": ".editkin-test/demo.editkin.json",
  "clipId": "clip-b",
  "transitionInPresetId": "luma_fade",
  "transitionOutPresetId": null      // null 代表移除
}
```

送出的命令（`server.ts:195-200`）：

```ts
{ type: "set_clip_creative", clipId, patch: {
    transitionIn: { presetId: "luma_fade", duration: 0.35 } } }
```

duration 直接用 preset 的 `defaultDuration`；要自訂長度就得改用 `apply_edit_commands` 直接送 `set_clip_creative`。

### 2.2 查可用 presets

`list_creative_presets({ "kind": "transition" })` 回傳低 token 索引：`id`、`name`、`renderer`、可選的 `renderers`、`parameters`、`routing`。

### 2.3 Preset 資料結構

```json
{
  "id": "lens_blur_cut",
  "name": "Community transition lens blur cut",
  "renderer": "transition-zoom",
  "defaultDuration": 0.35,
  "parameters": { "zoomAmount": 0.08 }
}
```

| 欄位 | 說明 |
|---|---|
| `renderer` | 主 primitive，四選一：`transition-fade` / `transition-zoom` / `transition-whip` / `transition-flash` |
| `renderers` | 可選；陣列，把多個 primitive 疊成一個複合轉場（例：`cine_soft_fade_push` = 淡 + 推近） |
| `defaultDuration` | 秒 |
| `parameters` | `fadeCurve` / `zoomAmount` / `travelPercent` / `direction` / `flashStrength` |
| `routing` | 給 autopilot 用的意圖／節拍標籤（intents / beatRoles / avoidRoles / fallbackId / intensity） |

目前份量：

| 來源 | 數量 | 說明 |
|---|---|---|
| `src/creative/haoCorePack.json` | 16 | 社群核心包（`luma_fade`、`lens_blur_cut`、`chromatic_whip_cut`、`prism_flash_cut`、`exp26_*` 系列…） |
| `src/creative/studioAssets.ts` | cinematic 系列 | 帶 `routing` 與複合 `renderers`，給自動剪輯路由用 |

四種 primitive 在核心包的分布：fade 4、zoom 4、whip 5、flash 3。

---

## 3. 硬性規則（違反就報錯或被清掉）

`src/domain/commands.ts`

| 規則 | 位置 |
|---|---|
| 入場轉場必須有**前方相鄰**片段（必須 butt-joined） | `:147-149` |
| 離場轉場必須有**後方相鄰**片段 | `:150-152` |
| 相鄰容差 = `0.5 / fps`（半幀） | `:146`（normalizer 另有 `:34`） |
| 片段被拉開／移走後，`normalizeCreativeTransitions` **直接刪掉**該轉場 | `:33-51`（由 `:531` 呼叫） |
| duration 一律 clamp 到 `min(duration, clip.duration)` | `:47-48` |

錯誤訊息是中文：`入場轉場需要前方相鄰片段` / `離場轉場需要後方相鄰片段`。

---

## 4. 代碼層：四個 primitive 怎麼變 FFmpeg

`src/render/creativeFilters.ts`（全部 108 行，核心只有四個 export）。

以入場 `luma_fade`、`duration = 0.4` 為例，產生：

```
pow(min(1,max(0,t/0.4)),1)
```

| renderer | 作用在哪個 filter | 表達式 | 預設參數 |
|---|---|---|---|
| `transition-fade` | `eq` 的 opacity 乘數 | `pow(min(1,max(0,t/d)),fadeCurve)` | `fadeCurve = 1` |
| `transition-zoom` | `scale` 乘數 | `1 + zoomAmount*max(0,1-t/d)` | `zoomAmount = 0.08` |
| `transition-whip` | `overlay` 的 x 位移 | `-direction*travelPercent/100*W*max(0,1-t/d)` | `direction = 1`、`travelPercent = 100` |
| `transition-flash` | `eq` 的 brightness 加項 | `flashStrength*max(0,1-t/d)` | `flashStrength = 0.55` |

入場用本地時間 `t`，離場用 `clip.duration - t`，所以兩者是對稱的。`transitionByRenderer()`
（`:66`）會先確認該 preset 的 `renderers` 包含這個 primitive，不符就回 `undefined`——
因此一個複合 preset 會同時產生多條表達式，在 filter 裡相乘／相加。

接線位置（`src/render/ffmpegComposite.ts`）：

```ts
const scale      = composed.scale * transitionScaleExpression(clip, "t");
const opacity    = composedOpacity.opacity * transitionOpacityExpression(clip, "T");
const brightness = colorExpression + look.brightness + transitionBrightnessExpression(clip, "t");
// overlay 的 x 另外加 transitionXExpression(clip, plan.width, "t")
```

- `:121-127` — 基礎鏈（scale / opacity / brightness / eq）
- `:143`、`:148`、`:180` — 「有沒有需要開這個 filter」的 admission 判斷（有轉場就一定要開）
- `:243-247` — overlay 的 x 與動態 scale extent
- `:271` — 畫布是 `color=c=black@0`（透明底）

### 為什麼不需要 handles

每個 clip 各自在自己的頭／尾窗做 alpha、scale、x、brightness 的變化，然後疊在一張
**透明**畫布上。所以「A 淡出 → B 淡入」其實是：

```
t 在 A 尾段：A 的 alpha 下降 → 下層透出來
t 在 B 首段：B 的 alpha 上升 → 蓋掉下層
```

預設下層是黑（`black@0` 疊完的結果）。同軌若沒有其他素材，看到的就是淡到黑再淡回來，
而不是真正的溶接（cross-dissolve）。

---

## 5. 預覽與輸出同源

`src/creative/corePack.ts:177` → `previewTransitionState(clip, localTime)`

回傳 `{ opacity, scale, xPercent, brightness }`，用同一套算式在瀏覽器重算一次；
`src/ui/Preview.tsx:394` 把它套成 CSS 的 `opacity` / `transform` / `filter`。
所以「預覽看到的」和「render_project 出來的」是同一組數學，不是兩套實作。

差別只在：預覽用 JS 浮點數，輸出用 FFmpeg 表達式字串；`duration` 在預覽路徑裡
已經被呼叫端換算成 progress，所以函式內 `void duration`。

---

## 6. 三個實務限制

### 6.1 GPU compositor 不支援轉場

`src/render/gpuCompositor.ts:100 / 184 / 197 / 232 / 355 / 399` 只要 clip 有
`transitionIn` 或 `transitionOut` 就放棄 GPU、回 `undefined`，整個案子退回 FFmpeg 路徑。
**有轉場的鏡頭不會走 GPU 加速**，長片要注意效能。

### 6.2 命名會誤導

`luma_fade` 不是亮度曲線（luma key），它就是 alpha fade。要「閃白」請用
`transition-flash`（`prism_flash_cut` 等）。

### 6.3 沒有真正的 A/B 混合

沒有 `xfade`、沒有第二個輸入、沒有 handles。轉場時間完全從 clip 自己身上扣。
要做「兩段素材同時出畫、互相混合」的 cross-dissolve，目前 primitive 做不到。

---

## 7. 若要新增第五種 primitive（crossfade）

需要同時動三處，不是只加一個 preset：

| 檔案 | 改動 |
|---|---|
| `src/creative/corePack.ts` | `TransitionRenderer` 聯集加 `"transition-crossfade"`；`TransitionPreset.parameters` 加對應欄位 |
| `src/render/creativeFilters.ts` | 新增表達式函式；或改成輸出「兩輸入 blend」描述而非單一 clip 的數值 |
| `src/render/ffmpegComposite.ts` | graph 拓撲要改：目前是一個 clip 一條鏈，crossfade 需要把相鄰兩個 clip 的輸出接進 `blend` / `xfade`，並處理兩段時間軸重疊 |
| `src/render/gpuCompositor.ts` | admission 判斷要跟著更新（否則只是繼續 fallback） |
| `src/ui/Preview.tsx` + `corePack.ts:177` | 預覽端的 CSS 也要能表達混合，不然 WYSIWYG 會破 |

換句話說：**現在的四種 primitive 是「單 clip 參數動畫」，不是「transition 物件」**。
這也是它便宜、可組合、預覽零成本的原因，但代價就是做不了真正的雙素材混合。

---

## 8. 快速驗證片段

```jsonc
// A → B 之間做 0.4s 淡出淡入（兩段必須 butt-joined）
[
  { "type": "set_clip_creative", "clipId": "clip-a",
    "patch": { "transitionOut": { "presetId": "luma_fade", "duration": 0.4 } } },
  { "type": "set_clip_creative", "clipId": "clip-b",
    "patch": { "transitionIn":  { "presetId": "luma_fade", "duration": 0.4 } } }
]
```

單元測試可直接看 `src/render/creativeFilters.test.ts`（3 個 it，涵蓋單一 primitive、
whip 的 x 位移、以及複合 preset 同時產生多條表達式）。
