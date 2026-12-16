# Editkin MCP 使用心得與踩坑記錄

- 建立日期：2026-12-14
- 最後更新：2026-12-14 16:15（補第 5–8 節：WorkBuddy 註冊、工具地圖、配樂自動化、省 token 技巧）
- 對應文件：`doc/editkin-mcp-status.md`（可用性評估）、`doc/editkin-音樂能力.md`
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
  `captionAss.ts` 的 `PlayResX/PlayResY` 就是專案寬高，所以 `fontSize` 是**實際像素**，不是相對值
  （544×960 的豎屏實測 30 剛好、`marginV` 64）。
- `start` / `duration` 是**時間軸秒數**（不是畫格）。
- 中文用 `Noto Sans TC` 沒問題，沒有缺字或亂碼。
- 文字裡的 `\n` 會被轉成 ASS 的 `\N`（真換行），多行台詞可以直接放進同一個 caption；
  `,` 會被換成全形 `，`，`\` 會被換成 `／`。
- **有轉場時，SRT 時間不能直接沿用**：疊化會讓時間軸每段往前移，必須逐段換算
  （`offset = 0.5 × 段序`），並以剪點中線為字幕換手點，否則疊化區間會同時出現兩句、疊成 5 行。見 2.4.1。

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

> **2026-12-14 16:30 更正：cross-dissolve 其實可行。**
> 同一台機器、同一個 fallback planner，用 SC13 的 8 段素材重做，疊化乾淨、無條紋（`sc13_crossfade_final.mp4`）。
> 與上面失敗案例的差異：這次是「每段一條獨立 video 軌 + 上層 clip 的 keyframes 由 opacity 0→1」，
> 且畫布與素材同尺寸（544×960）、clip 無額外 transform。靜態 opacity 0.5 的舊測試為何失敗仍未查明。
> 實務結論：**先照 2.10 的配方試，抽格確認沒條紋再往下做**；不要因為 2.4 就直接放棄疊化。

#### 2.4.1 可用的 cross-dissolve 配方（已驗證）

1. 第 i 段放第 i 條 video 軌（`add_track`，後加的在上面），8 段就需要 8 條。
2. 每段 `timelineStart = 前段 start + 前段 duration − XFADE`（XFADE 取 0.5s；總長會縮短 7×0.5=3.5s）。
3. 除第一段外，clip 的 `keyframes` 直接帶兩顆：`time=0` opacity 0、`time=XFADE` opacity 1，`easing: ease_in_out`。
   **不需要**另外呼叫 `add_keyframe`，`add_clip` 一次寫進去即可。
4. 音訊會跟著重疊（兩段同時發聲 0.5s）。若兩段都有對白，建議把 XFADE 壓到 0.3s，或先確認對白不在段頭段尾。

驗收（我這次用的客觀指標）：

```bash
# 剪點突變強度：硬切 0.616 → 疊化 0.02~0.10
ffmpeg -ss <剪點前0.6s> -t 1.2 -i out.mp4 -vf "select='gt(scene,0)',metadata=print:key=lavfi.scene_score" -f null -
# 有無掉黑：疊化中點 YAVG 應與兩側接近（實測 90~116，無 16 附近的值）
ffmpeg -ss <中點> -i out.mp4 -frames:v 1 -vf "signalstats,metadata=print:key=lavfi.signalstats.YAVG" -f null -
```

> 同一效果已另外實作在批次工具裡（不需要開 editkin、不需要多軌）：
> `node workspace/tools/concat_videos_from_report.mjs --jobs ... --transition crossfade --transition-dur 0.5`
> 走 FFmpeg 原生 `xfade` + `acrossfade`，8 段實測同樣乾淨（scene score 0.04~0.11），
> 且字幕時間軸由 `timelineFromDurations()` 自動跟著位移。細節見 `workspace/README.md`。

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
| 加配樂 | 用 `comfyui.music_gen` 生成 → `import_asset(role: background-music)` + `add_clip` 到 `audio-main`（`auto_add_music` 曲庫為空，別浪費時間） |
| 配樂音量 | 有旁白 0.35–0.45；純畫面 0.8–1.0 |
| render 後補響度 | `volume=2.5dB,alimiter=limit=0.72:level=disabled`，然後 `-c:v copy` |
| 查專案狀態 | `get_project_summary`（別直接讀 `.editkin.json`） |
| 學 command schema | 讀既有專案 JSON 抄欄位，**不要**故意觸發錯誤（會噴 386KB） |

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

---

## 5. 在 WorkBuddy 裡註冊（與 opencode 不同）

上面 2.10 提的是 `opencode.json`。若要在 **WorkBuddy** 用同一個 server，設定檔是
`C:\Users\final\.workbuddy-ai\mcp.json`（注意是 `.workbuddy-ai`，不是 `.workbuddy`），
而且 schema 跟 opencode 不一樣，照抄會靜默失效。

### 5.1 正確格式

```json
"editkin": {
  "type": "stdio",
  "command": "node",
  "args": [
    "F:\\han\\Editkin\\node_modules\\tsx\\dist\\cli.mjs",
    "F:\\han\\Editkin\\src\\mcp\\server.ts"
  ],
  "env": { "EDITKIN_WORKSPACE": "F:\\han\\Niba\\dev\\Project21", "...": "..." }
}
```

### 5.2 三個致命欄位差異

| 欄位 | opencode / 直覺寫法 | WorkBuddy 要求 | 後果 |
|---|---|---|---|
| `type` | `"local"` | 只能是 `stdio` / `http` / `sse` | 非三者會**原樣放行**（等於忽略） |
| `command` | 陣列 `["node", "x.ts"]` | **字串**，參數放 `args` | 丟 `Invalid stdio MCP command` |
| 環境變數 | `environment` | `env` | 變數不會注入，路徑全失效 |

來源：`app.asar` 內載入器只對 `type==='stdio'` 做 `typeof command === 'string'` 校驗，
其餘 type 直接 `return entry`，不報錯也不啟動。

### 5.3 驗證三步（缺一不可）

```powershell
# 1. 有沒有真的 spawn 起來（要有 stdio-connected）
Select-String -Path "$env:USERPROFILE\.workbuddy-ai\logs\daemon.log" -Pattern "custom-mcp:editkin" | Select-Object -Last 5
# 2. 有沒有寫入信任記錄
Get-Content "$env:USERPROFILE\.workbuddy-ai\mcp-approvals.json"
# 3. 工具目錄有沒有掛上（看 mcp-tool-list.json 的更新時間是否晚於改檔時間）
```

`daemon.log` 出現 `{"id":"custom-mcp:editkin","pidSpawned":...,"elapsedMs":2012}` 才算連上。
另外 **自訂 MCP 首次必須在連接器頁按「信任」**，否則日誌完全沒有 editkin 字樣。

### 5.4 冷啟動約 2 秒

因為入口是 `tsx` 直譯 TypeScript（`src/mcp/server.ts`，46KB）。若嫌慢，可先 `npm run build`
改用 `dist/` 的 js 入口；好處是啟動降到數百毫秒，代價是每次改原始碼要重編。
實測 `elapsedMs=2012`，WorkBuddy 會記一筆 `SLOW` 警告，但不影響使用。

---

## 6. 工具地圖（tools/list 回 64 個）

`mcp__editkin__*` 共 64 個，不要企圖一次看完 description（會吃掉大量 context）。按用途分：

| 分類 | 代表工具 |
|---|---|
| **核心編輯（最常用）** | `create_project`、`apply_edit_commands`、`validate_project`、`render_project`、`get_project_summary`、`get_timeline_window` |
| Autopilot 規劃 | `get_autopilot_contract`、`get_autopilot_design_brief`、`audit_autopilot_plan`、`apply_autopilot_plan`、`record_autopilot_outcome` |
| Autopilot 批次 | `run_autopilot_batch`、`start_autopilot_batch_job`、`get_autopilot_batch_job`、`get_autopilot_batch_status`、`cancel_autopilot_batch_job` |
| 素材智慧 | `prepare_ai_material`、`get_material_context`、`view_material_keyframes`、`record_material_semantics`、`start_ai_editing_session` |
| 編輯部批次 | `audit_editorial_batch_plan`、`create_editorial_batch_projects`、`render_editorial_batch` |
| 創意 preset | `list_creative_presets`、`apply_creative_preset`、`prepare_clip_motion_preset`、`prepare_floating_frame_scene`、`resolve_cinematic_recipe` |
| 音樂 / 節拍 | `auto_add_music`、`compile_beat_montage` |
| 素材庫 | `list_creative_assets`、`add_creative_asset_to_timeline` |
| Skill / Plugin | `list_installed_editkin_skills`、`get_editkin_skill_pack`、`resolve_editkin_skill_workflow`、`list_installed_plugins`、`compile_plugin_application` |
| Roto / Keyer | `inspect_roto_keyer_capabilities`、`prepare_autopilot_auto_roto`、`build_autopilot_roto_keyer_decision` |
| 調色 | `propose_reference_white_balance`、`propose_auto_color_exposure` |
| 遠端協作 | `get_remote_setup_status`、`list_remote_provider_connectors`、`verify_remote_access`（見 2.9，預設被擋） |
| Podcast | `direct_podcast_speakers` |

**優先看 `get_project_summary`**：它的 description 明講「不把完整 Timeline 塞進 model context」，
回傳只有 `resolution/fps/duration/assetCount/trackCount/clipCount/captionCount`。
要細節再用 `get_timeline_window` 取一段，不要直接讀 `.editkin.json`（幾百 KB 起跳）。

---

## 7. 配樂自動化：comfyui.music_gen + editkin 剪入

2026-12-14 實測「按影片內容生成音樂並剪進成片」，結論：**生成與剪入可全自動，
但「看片寫 prompt」這一步沒有工具，得靠視覺模型補**。

### 7.1 誰負責什麼

| 環節 | 工具 | 說明 |
|---|---|---|
| 生成音樂 | `comfyui.music_gen`（本地 MiniMax Music 3） | 吃文字 prompt + 可選 lyrics + `duration_sec`(≤360) |
| 選曲（非生成） | `editkin.auto_add_music` | 從授權 BGM 曲庫按主題/長度/BPM 挑，**曲庫目前是空的** |
| 剪入 | `apply_edit_commands` 的 `import_asset` + `add_clip` | 放 `audio-main` 軌 |
| 輸出 | `render_project` | 混音與 ducking 都在這步 |

`auto_add_music` 現階段不可用，實測 `list_installed_editkin_skills` 回
`{"pluginCount":0}`、`candidates:[]` —— 沒有 Skill Pack / 曲庫就沒有可挑的東西。

### 7.2 音樂軌的 add_clip 寫法

跟影片 clip 完全一樣的必填欄位，差別只在 `trackId` 與 `volume`：

```json
{
  "type": "add_clip",
  "clip": {
    "id": "clip-music-1",
    "assetId": "asset-music-1",
    "trackId": "audio-main",
    "timelineStart": 0,
    "sourceStart": 0,
    "duration": 49.865641,
    "volume": 0.42,
    "transform": { "x": 0, "y": 0, "scale": 1, "rotation": 0, "opacity": 1 },
    "color": { "brightness": 0, "contrast": 1, "saturation": 1, "hue": 0, "exposure": 0,
               "temperature": 0, "tint": 0, "pivot": 0.5, "shadows": 0, "highlights": 0,
               "blacks": 0, "whites": 0,
               "whiteBalanceRed": 0, "whiteBalanceGreen": 0, "whiteBalanceBlue": 0 },
    "keyframes": []
  }
}
```

要點：

- 音樂 asset 的 `role` 給 `"background-music"`（`import_asset.asset.role`），讓輸出的 ducking 有依據
- `duration` 用**影片長度**（不是音樂長度），音樂比畫面長就自然被截掉
- 有旁白時 `volume` 抓 **0.35–0.45**；純畫面無旁白可拉到 0.8–1.0

### 7.3 實測數據（49.87s / 544×960 / 24fps，已有中文旁白）

| 項目 | 值 |
|---|---|
| 生成耗時 | 約 6 分鐘（52s 音樂、30 steps、RTX 5060 Ti 剩 7GB VRAM） |
| 音樂規格 | 51.99s / 44.1kHz / 立體聲 / V0，mean −20.7dB |
| 渲染 | `h264_nvenc`、1197 幀、21.4MB、`planner: typescript-fallback`、約 1 分鐘 |
| 原片旁白 | mean −14.9dB、峰值 0.0dB（整體 −10.23 LUFS / +1.58 dBTP，本身已頂爆） |
| 成品 | 旁白段 mean −17.3~−18.6dB、峰值 −5.6dB；整體 −15.72 LUFS / −2.79 dBTP |
| 純音樂段（旁白停頓） | mean 在 **−18.1dB（2.5–4.8s）到 −52dB（7.5–8.6s）** 之間大幅跳動，見 7.3.1 |

### 7.3.1 怎麼量「音樂有沒有蓋到旁白」＋ 兩個實測坑

量法（三個量測，缺一不可）：

```bash
# 1) 整體響度/真峰（EBU R128）
ffmpeg -hide_banner -i out.mp4 -af loudnorm=print_format=json -f null -
# 2) 先用原片找出旁白停頓（silencedetect），成品在「停頓區間」= 純音樂床
ffmpeg -hide_banner -i 原片.mp4 -af silencedetect=noise=-32dB:d=0.6 -f null -
ffmpeg -hide_banner -ss 2.5 -t 2.3 -i out.mp4 -af volumedetect -f null -
# 3) 旁白段同區間對比「成品 vs 原片」，差值就是音樂墊上去的量
ffmpeg -hide_banner -ss 5.0 -t 2.3 -i out.mp4 -af volumedetect -f null -
```

**坑 1：`loudnorm` 單趟是動態增益**（`ffmpegComposite.ts` 的 `masterAudioFilter` 固定 `I=-18:LRA=11:TP=-3`，
ffmpeg 預設 `linear=false`）。它會把安靜段拉上來：音樂源 2.5–4.8s 乘 0.42 後 mean 應約 −33dB，
成品卻量到 **−18.1dB**（被抬了約 15dB），跟旁白 mean 同級。所以先前寫的
「音樂段 −21.8dB vs 旁白峰值 −5.6dB 差 16dB」是 **mean 對 peak 的混比**，不成立；
真正的床電平在 −18 ~ −52dB 之間被 loudnorm 動態拉扯。

**坑 2：sidechain ducking 在本案沒生效**。`ffmpegComposite.ts:497` 只有 `voiceLabels.length > 1`
才會掛 `sidechaincompress`；本案旁白是 base（video 自帶音軌）＋音樂 `role=background-music`，
voice 只有 1 條 → 走 `amix` 直混，只有固定 `volume=0.42` 與音樂 1.2s `afade`。

要真正保證不蓋旁白，三選一：
1. 把旁白拆成獨立 audio clip（role 不要設 background-music）→ voiceLabels ≥ 2 → 自動 ducking；
2. 先算旁白包絡，對音樂 clip 做預先 duck 再渲染；
3. 音樂先正規化到一致電平並把 `volume` 壓到 0.2–0.3，驗收看「停頓段 mean 比旁白段 mean 低 ≥ 12~15dB」。

**已封裝成工具**：`workspace/tools/mix_bgm.mjs`（核心在 `workspace/lib/mixing.mjs`）。
它不走 editkin render，直接組 FFmpeg 圖：音樂 volume+afade → `sidechaincompress`（key=旁白）
→ `amix` → 兩趟線性 `loudnorm` → AAC；影片流 copy。渲染後自動用本節的量法驗收並印 headroom。
同一支片子（bgm-volume 0.42、目標 −15 LUFS / −1.5 dBTP）實測：

| 版本 | 旁白段 mean | 停頓段（音樂）mean | headroom |
|---|---|---|---|
| 舊 editkin 渲染 + 補響度 | −18.22dB | −23.64dB | **5.43dB**（最糟停頓 −19.08dB） |
| mix_bgm 關 duck | −17.1dB | −34.66dB | 17.56dB |
| mix_bgm 開 duck（預設） | −17.20dB | −36.24dB | **19.04dB**（−14.99 LUFS / −3.14 dBTP） |

### 7.4 render 後整體偏小聲 → 要補一級

editkin 的混音有留餘裕，實測同一段（20–24s）原片 mean −14.9dB、成品 −23.2dB，
**整體掉了約 8dB**。要交付得自己補：

```bash
ffmpeg -i in.mp4 -af "volume=2.5dB,alimiter=limit=0.72:level=disabled:attack=3:release=80" \
       -c:v copy -c:a aac -b:a 192k -movflags +faststart out.mp4
```

- 實測結果：−18.2 LUFS / −2.99 dBTP → −15.72 LUFS / −2.79 dBTP
- **`alimiter` 的 `level` 預設是 `true`，會把訊號歸一化到 `limit` 電平**。不寫 `level=disabled`
  會出現「加了限幅反而更大聲」的怪事（實測 −14.59 → −12.01 LUFS，且 true peak 衝到 +0.15 dBTP）
- 驗收一律用 `loudnorm=print_format=json` 看 `input_i` / `input_tp`，別只看 `volumedetect`

### 7.5 還缺的兩個環節

1. **內容理解**：music_gen 只認文字。要「按內容」得先抽幀 → 視覺模型描述 → 寫成
   prompt（樂器/調性/BPM/情緒）。這一步目前是人在（或 agent）迴圈裡做的，不是工具內建。
2. **節拍對齊**：`compile_beat_montage` 需要 beat 分析結果，而 music_gen 回傳的 MP3
   不帶 BPM/beat 元數據。所以現在是「音樂鋪滿 + 壓低音量」，不是卡點剪輯。

---

## 8. 省 token 的實作技巧

1. **`add_clip` 缺欄位會噴 386KB 的 schema**。它把整個 oneOf 聯集（幾十種 command）
   全部印出來，一次就燒掉幾萬 token。正確做法：先讀一個**既有專案**的 JSON
   （如 `.editkin-test/test.editkin.json`）把 `transform` / `color` 抄下來，不要靠錯誤訊息學 schema。
2. **`apply_edit_commands` 一次丟一批**：`import_asset` + `add_clip` 可以同一個 call 原子套用，
   失敗會整批不生效（回 `status: GREEN` 才代表全成功，另有 `appliedCommandCount` 可核對）。
3. **查進度用 `get_project_summary`**，不要 `Read` 整個 `.editkin.json`。
4. **`validate_project` 很便宜**，render 前跑一次，能提早抓到軌道/片段接縫問題（回 GREEN 才輸出）。
5. 長時間生成（如 music_gen）用 `wait:false` 拿 `prompt_id`，再用 `comfy_job` 輪詢，
   避免一次阻塞呼叫被工具超時砍掉。

---

## 9. 本輪（配樂）產出

| 檔案 | 說明 |
|---|---|
| `test_story9/output/music_test/editkin_music_test.editkin.json` | 可再編輯的專案（影片 + 配樂兩軌） |
| `test_story9/output/music_test/biejing_scene13_with_bgm.mp4` | editkin 原始渲染（偏小聲，−18.2 LUFS） |
| `test_story9/output/music_test/biejing_scene13_with_bgm_final.mp4` | **交付版**（補響度後 −15.72 LUFS / −2.79 dBTP） |
| `output/audio/music_test_biejing_scene13_00001.mp3` | 生成的配樂本體（51.99s） |
| `test_story9/output/music_test/contact_sheet.jpg` | 3×3 抽幀聯繫表（寫 prompt 的依據） |

---

## 10. 預告片「字卡＋特效」全 editkin 流程（2026-12-16，story10 第一章）

專案：`test_story10/output/trailer/editkin/trailer_editkin.editkin.json`（544×960 / 24fps / 49.29s）
成品：`trailer_editkin_final.mp4`（editkin 渲染畫面 + `mix_bgm` 音軌）

### 10.1 呼叫方式：stdio 小客戶端（不佔 context）

`apply_edit_commands` 一次要傳 32 個 command（12KB JSON），直接塞進 tool call 參數很燒 token。
本輪改用 `test_story10/output/trailer/editkin/mcp_call.mjs`：讀 `~/.workbuddy-ai/mcp.json` 的 editkin 設定 → spawn → `initialize` → `tools/call`，參數放 JSON 檔。

```bash
node mcp_call.mjs apply_edit_commands args_cmds_clips.json
node mcp_call.mjs apply_creative_preset args_g1.json
node mcp_call.mjs validate_project '{"projectPath":"..."}'
node mcp_call.mjs render_project '{"projectPath":"...","outputPath":"...","preferGpu":false}'
```

### 10.2 五步配方

1. `create_project`（或沿用）→ `apply_edit_commands`：`import_asset`×16 + `add_clip`×16（14 段影片 + 2.05s 黑底 end card + 配樂 `role: background-music` volume 0.45）。
2. `apply_edit_commands`：`set_caption_style`（Noto Sans TC 30 / outline 3.2 / marginV 150）+ `add_caption`×12。
3. **特效**：`apply_edit_commands` 一次 14 個 `set_clip_creative`：
   - Look：全片 `ai_cobalt_crisp`（contrast 1.08），火星外景 `cinematic_warm_soft`。
     （look 只有 eq 的 brightness/contrast/saturation/hue 會進 `creativeFilters.ts`，其他色溫欄位目前無效。）
   - Effects：全片 `film_grain_soft`（noise=alls=7 → 老訊號顆粒感，檔案 1.7MB→50MB）；三個螢幕/波形片段加 `scanline_focus`（其實只是 unsharp）；0.8s 閃切 `1-06` 用 `xerox_pulse`（黑白高對比）。
   - Transitions（clip 自帶入/出場，**不需要重疊**，但要求前後片段緊鄰）：
     `prism_flash_cut`(2.0s)、`exp26_data_shutter`(8.92s、15.47s)、`exp26_impact_flash`(19.27s、26.82s、39.02s)、`exp26_prism_bloom`(34.87s)、`luma_fade` 出場(1-06→黑底)。
4. **字卡**：`apply_creative_preset` 帶 `motionGraphic{presetId, graphicId, text, timelineStart, duration}`（一次一張，seed 決定樣式/位置）。
   | id | preset | 文字 | 時間 | 用途 |
   |---|---|---|---|---|
   | g-open-chapter | `holo_prism_scan` | 第 1 章 | 0.25–1.95 | 開場章節標（火星外景左上） |
   | g-842-card | `holo_depth_glass` | 842 秒的延遲 | 19.50–23.90 | CRT 段落下方事實卡 |
   | g-signal-alert | `holo_target_lock` | 訊號異常 | 35.50–38.85 | 右上紅色 HUD 警報 |
   | g-hand-tremor | `holo_neon_extrude` | 手抖 | 39.50–41.50 | 左上大字衝擊 |
   | g-end-title | `holo_spectral_wire` | 842 秒的延遲 | 47.42–49.18 | 黑底片名 |
   | g-end-question | `holo_depth_glass` | 你相信對面是人嗎？ | 47.80–49.18 | 黑底提問 |
   位置微調用 `apply_edit_commands` 的 `update_motion_graphic{patch:{x,y,fontSize,text…}}`（例如片尾兩張改 `x:0.25/0.247, y:0.33/0.46` 才置中對齊）。
5. `validate_project` → `render_project`（`preferGpu:false`，實測 49s 片約 15 秒，libx264、無 crf 參數 → 8Mbps）。

### 10.3 這輪新踩到的坑

1. **v2 動態文字 preset 不能用**：`v2-word-cascade`、`travel_editorial_*`、`lower_third_*` 是 `hao.motion-composition/v2`，`captionAss.ts` 要求 `bundledFaces=true`；而 `EDITKIN_FONT_ROOT` 指向 `.editkin/fonts`（沒有 `editkin-open-fonts.json` manifest）→ `resolveAssFontRoot` 回 `bundledFaces:false`，render 直接丟「v2 動態文字輸出需要已驗證的內建字型」。**只能用 v1 preset**（`holo_*`、`studio_*`、`exp26w2_*`、`surface-track`）。
2. **v1 字卡不是真的面板**：v1 走 ASS，只是把 `backgroundColor` 當超粗描邊色、`accentColor` 當 shadow 色（`graphicOverrides()`），`visualStyle` 只影響桌面 GPU 預覽、不影響輸出。所以它像「貼紙字」而非玻璃卡；位置/字級全部由 seed 固定，要改只能 `update_motion_graphic`。
3. **transition-zoom 仍然壞**（見 2.5）：`lens_blur_cut`、`exp26_depth_push` 這次照樣讓 render 在 `unpremultiply` 爆掉。
4. **whip 類可用但會露黑**：`chromatic_whip_cut`、`exp26_signal_scan` 是把進場 clip 從畫面外平移進來，前一段已結束 → 前 0.3s 只有字幕、畫面是黑的。字幕在切點就出現時會看到「字幕飄在黑畫面」，本輪因此全換成 flash / fade。
5. **第一段不能有 transitionIn**：`set_clip_creative` 驗證要求前方有相鄰片段，index 0 會直接報錯；要開場淡入得自己前面補一段黑 clip。
6. **editkin 原生音軌不要直接交付**：master 是單趟動態 `loudnorm I=-18`，實測整體 −17.97 LUFS、LRA 5.5；同一批素材用 `mix_bgm` 是 −14.04 LUFS / −2.43 dBTP。交付做法：editkin 渲染 → `ffmpeg -i editkin.mp4 -i trailer_mixed.mp4 -map 0:v -map 1:a -c copy`。
