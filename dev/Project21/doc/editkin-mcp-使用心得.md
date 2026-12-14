# Editkin MCP 使用心得與踩坑記錄

- 建立日期：2026-12-14
- 對應文件：`doc/editkin-mcp-status.md`（可用性評估）
- 測試工作區：`F:\han\Niba\dev\Project21`
- 環境：Windows / Node v24.15.0 / FFmpeg 9.1（winget Gyan build）/ Editkin 0.15.0 社群原始碼（`F:\han\Editkin`）

這份是實作筆記：怎麼下指令、哪裡會炸、怎麼繞。不是 API 文件。

---

## 1. 可用的標準流程（已驗證）

一段「合併 2 支影片 + 轉場 + 字幕 + 輸出」的最小流程：

```
create_project
  → apply_edit_commands( import_asset × N, add_clip × N, set_clip_creative, set_caption_style, add_caption × N )
  → validate_project
  → render_project
  → ffmpeg 抽格 / ffprobe 驗證
```

### 1.1 create_project

```json
{
  "projectPath": ".editkin-test/demo.editkin.json",
  "name": "專案名稱",
  "width": 720,
  "height": 1280,
  "fps": 30,
  "editorialProfile": "auto"
}
```

建立後會**自動帶 3 條軌道**，可直接引用：

| trackId | kind |
|---|---|
| `video-main` | video |
| `audio-main` | audio |
| `caption-main` | caption |

路徑一律**相對於 `EDITKIN_WORKSPACE`**，``..`` 或絕對路徑會被 workspace 邊界擋掉。

### 1.2 匯入素材 + 上時間軸

**沒有** `add_media(path)` 這種高階指令。必須自己組 `import_asset` + `add_clip`，而且 clip 要給**完整欄位**（`transform`、`color`、`keyframes` 缺一不可）：

```json
[
  {
    "type": "import_asset",
    "asset": {
      "id": "asset-s01",
      "name": "SC05_S01 雨夜宮階遠景",
      "kind": "video",
      "uri": "test_story9/output/biejing_phase2_scene5/video/SC05_S01/_SC05_S01_00001_.mp4",
      "duration": 4.458333,
      "width": 416,
      "height": 736
    }
  },
  {
    "type": "add_clip",
    "clip": {
      "id": "clip-s01",
      "assetId": "asset-s01",
      "trackId": "video-main",
      "timelineStart": 0,
      "sourceStart": 0,
      "duration": 4.458333,
      "volume": 1,
      "transform": { "x": 0, "y": 0, "scale": 1, "rotation": 0, "opacity": 1 },
      "color": {
        "brightness": 0, "contrast": 1, "saturation": 1, "hue": 0, "exposure": 0,
        "temperature": 0, "tint": 0,
        "whiteBalanceRed": 0, "whiteBalanceGreen": 0, "whiteBalanceBlue": 0,
        "pivot": 0.5, "shadows": 0, "highlights": 0, "blacks": 0, "whites": 0
      },
      "keyframes": []
    }
  }
]
```

`transform` / `color` 的預設值就是 `src/domain/types.ts` 的 `DEFAULT_TRANSFORM` / `DEFAULT_COLOR`。

### 1.3 片段銜接與轉場

- 片段要**首尾相接**：`clip2.timelineStart = clip1.timelineStart + clip1.duration`
- 轉場要**成對**設定，只設一邊不會有效果：

```json
[
  { "type": "set_clip_creative", "clipId": "clip-s01", "patch": { "transitionOut": { "presetId": "luma_fade", "duration": 0.6 } } },
  { "type": "set_clip_creative", "clipId": "clip-s03", "patch": { "transitionIn":  { "presetId": "luma_fade", "duration": 0.6 } } }
]
```

這是 Editkin 自家模板（`src/application/shortFormTemplates.ts`）用的寫法，duration 慣例取 `min(0.35, 兩段時長)`。

### 1.4 字幕

```json
[
  { "type": "set_caption_style", "patch": { "fontFamily": "Noto Sans TC", "fontSize": 40, "bold": true, "outlineWidth": 3, "marginV": 88 } },
  { "type": "add_caption", "caption": { "id": "cap-1", "text": "十月夜雨，石階燈火如血", "start": 0.2, "duration": 3.9 } }
]
```

- `fontSize` 要隨畫布寬度換算：1080 寬用 54（預設），720 寬用 40 左右最順眼。
- `start` / `duration` 是**時間軸秒數**（不是畫格）。
- 中文用 `Noto Sans TC` 沒問題，沒有缺字或亂碼。

### 1.5 輸出與驗證

```json
{ "projectPath": "...", "outputPath": ".editkin-test/out.mp4", "preferGpu": false }
```

驗證（我每次都這樣確認，不要只看 GREEN）：

```powershell
ffprobe -v error -show_entries stream=codec_type,codec_name,width,height,r_frame_rate,duration -of json out.mp4
ffmpeg -v error -ss 1.0 -i out.mp4 -frames:v 1 -y frame.png     # 再開圖看字幕/轉場
```

---

## 2. 踩到的坑

### 2.1 render_project 直接失敗：缺靜態字型包

```
ENOENT: no such file or directory, lstat 'F:\han\Editkin\public\fonts\render'
```

- **原因**：`public/fonts/render/` 是 `.gitignore` 的產物，社群原始碼沒附。但 `public/fonts/editkin-open-fonts.json` 是 `schemaVersion: 2`，`src/render/fontRoot.ts:33-53` 會強制 `lstat` 該目錄，並逐一驗證字型檔 SHA-256。manifest 存在但目錄不存在 → 直接炸。
- **繞法**：把 `*.ttf` 複製到一個**沒有 manifest** 的目錄，設 `EDITKIN_FONT_ROOT` 指過去（本例 `F:\han\Niba\dev\Project21\.editkin\fonts`）。`fontRoot.ts:14-15` 讀不到 manifest 會回 `bundledFaces: false`，跳過完整性驗證。
- **代價**：`hao.motion-composition/v2` 的動態圖文仍會被擋（它需要 `EditkinFace-*` 靜態字型與量測 metrics）。要根治得跑 `scripts/build-static-font-pack.py`（需 Python + fontTools，且必須與 manifest 的 SHA-256 對上）。

### 2.2 render_project 讀的是 HAO_FFMPEG_PATH，不是 EDITKIN_FFMPEG_PATH

`src/mcp/renderTools.ts` 傳給 `exportVideo` 的是：

```ts
ffmpegPath: process.env.HAO_FFMPEG_PATH,
ffprobePath: process.env.HAO_FFPROBE_PATH,
```

只設 `EDITKIN_*` 不會生效，會 fallback 到 PATH 上的 `ffmpeg`。**兩個都設比較安全**（`HAO_*` 是舊品牌但仍是 live 介面）。

### 2.3 luma_fade 不是交叉溶解，是「淡到黑再淡入」

`transition-fade` 這類 preset 是對**單一 clip** 施加 opacity/brightness 曲線，而且片段是相鄰不重疊、底下沒有東西 → 剪點處會出現全黑（實測 4.44s 抽格為純黑）。

- 想要柔和轉場 → 可以用，但心裡要知道它是 dip-to-black。
- 想要真正的 cross-dissolve → 見 2.4，目前不建議。

### 2.4 跨軌 opacity 疊化 → 畫面出現橫條紋（未解）

做法：兩條 video track，上層 clip 用 opacity keyframe 0→1 疊在下層上（`biejing-sc05-crossfade.mp4`）。

結果：**全畫面出現規則的橫向條紋／錯位條帶**，肉眼看得很清楚。

隔離測試：
1. 改成靜態 opacity 0.5（無 keyframe）→ 一樣有條紋（`overlay-opacity-test.mp4`）
2. 專案畫布改成跟素材同尺寸 416×736（排除縮放因素）→ 一樣有條紋（`overlay-native-size-test.mp4`）

→ 不是 keyframe、也不是 scale 造成，而是 **FFmpeg fallback 路徑的半透明多軌合成**本身有問題。要真正解決大概得靠 GPU compositor（目前沒有）。

### 2.5 lens_blur_cut 直接讓 render 失敗

```
ffmpeg.exe exit 4294967274:
[Parsed_unpremultiply_27] Frame size or format changed without filter graph reinitialization
Error while filtering: Invalid argument
```

`transition-zoom` 類（`lens_blur_cut`、`exp26_depth_push`、`exp26_glass_orbit`…）會在轉場中改變輸出尺寸；FFmpeg 9.1 對 filter graph 中途變尺寸比舊版嚴格，直接中止。

- 目前實測安全：`luma_fade`（fade）、`prism_flash_cut`（flash）
- 有風險：所有 `transition-zoom` / `transition-whip` 類

### 2.6 autopilot v4 全流程需要 Video Autopilot Kit

```
get_autopilot_contract → {"status":"BLOCK","error":"ENOENT ... C:\\Users\\final\\.codex\\skills\\video-autopilot\\SKILL.md"}
```

`src/application/autopilotInvocationIdentity.ts:88` 在 `EDITKIN_VIDEO_AUTOPILOT_SKILL` 未設時會去 `~/.codex/skills/video-autopilot/SKILL.md`。沒有這個檔，`audit_autopilot_plan` / `apply_autopilot_plan` 整條不能用。

→ 需 clone `https://github.com/Hao0321/video-autopilot-kit` 並設環境變數指向 `codex-skill/video-autopilot/SKILL.md`。

### 2.7 沒有 Whisper

`auto_transcribe_captions`、`auto_edit_highlights` 需要 `EDITKIN_WHISPER_CLI_PATH` + `EDITKIN_WHISPER_MODEL_PATH`，PATH 上也沒有 `whisper`。

- 不影響：手動上字幕、`auto_split_scenes`（scdet）、`auto_cut_silence`（音訊分析）
- 影響：自動轉錄、智慧成片

### 2.8 沒有 native core / GPU compositor

`native/bin/win32-x64/hao-core.exe` 與 GPU compositor 不存在 → render 回報 `planner: typescript-fallback`。

- 基本剪輯、字幕、轉場輸出到 MP4 沒問題
- ACES2 場景線性輸出會丟 `Scene-linear ACES 2 SDR 輸出缺少原生 GPU compositor runtime`
- 2.4 的條紋問題也很可能跟這條有關

### 2.9 remote onboarding 工具需要 agent state root

```
get_remote_setup_status → {"status":"BLOCK","error":"Editkin MCP 缺少受信任的 Agent state root"}
```

`src/mcp/remoteOnboarding/stateFiles.ts:10-16`：`EDITKIN_AGENT_STATE_ROOT` 必須是絕對路徑，且末層目錄名必須剛好是 `agent-runtime-v3`。6 個 remote 工具都會被這個擋住，平常剪輯不受影響。

### 2.10 修改 opencode.json 後 server 會重連

改 `environment` 或 `command` 後，MCP namespace 會短暫消失再回來（工具目錄會跳兩次 `system-update`）。不需要重開 session，但**正在跑的工具呼叫會失敗**，等它回來再呼叫即可。

---

## 3. 小抄

| 想做的事 | 正確做法 |
|---|---|
| 建專案 | `create_project`，路徑相對於 workspace |
| 加素材 | `import_asset`（給 id/uri/duration/width/height）+ `add_clip`（給完整 transform/color/keyframes） |
| 片段相接 | `timelineStart = 前一段 end`，不要留空隙（留空隙會變黑畫面） |
| 加轉場 | `set_clip_creative` 同時設前段 `transitionOut` + 後段 `transitionIn`，preset 相同 |
| 安全的 preset | `luma_fade`、`prism_flash_cut` |
| 會炸的 preset | `lens_blur_cut` 等 `transition-zoom` / `transition-whip` |
| 上字幕 | `set_caption_style` + `add_caption`（時間用秒） |
| 字幕字級 | 1080 寬 → 54；720 寬 → 40 |
| 真 cross-dissolve | 目前不要做，橫條紋；優先用 `luma_fade` |
| 輸出 | `render_project`，`preferGpu: false`（反正沒有 GPU compositor） |
| 驗收 | `ffprobe` 看 stream + `ffmpeg` 抽格開圖看字幕與剪點 |
| 路徑 | 一律相對於 `EDITKIN_WORKSPACE`，不可用 `..` 或絕對路徑 |

---

## 4. 本次產出（`dev\Project21\.editkin-test\`）

| 檔案 | 說明 |
|---|---|
| `biejing-sc05-pair.mp4` | **正式成品**：SC05_S01 + SC05_S03，luma_fade 0.6s，2 條中文字幕，720×1280/30fps/8.92s |
| `biejing-sc05-pair.editkin.json` | 對應專案檔，可直接改再輸出 |
| `biejing-sc05-flashcut.mp4` | 白閃轉場版（`prism_flash_cut`），可用 |
| `biejing-sc05-crossfade.mp4` | 跨軌疊化失敗版（橫條紋，留作證據） |
| `overlay-opacity-test.mp4` / `overlay-native-size-test.mp4` | 條紋問題的隔離測試 |
| `preview\*.png` | 抽格驗證圖（字幕、轉場、條紋） |
| `test.editkin.json` / `out.mp4` / `frame.png` | 最早的字型與字幕驗證 |

素材來源：`test_story9\output\biejing_phase2_scene5\video\`（14 段，416×736，皆有音軌）
