# Editkin MCP 串接與自動剪輯可用性評估

- 日期：2026-12-14
- 工作區：`F:\han\Niba\dev\Project21`
- Editkin 原始碼：`F:\han\Editkin`（社群原始碼版，版本 0.15.0）
- 結論：**半自動剪輯 + 輸出 MP4 已可用；全自動 autopilot v4 流程仍缺 Video Autopilot Kit 與 Whisper。**

---

## 1. Editkin 是什麼形式的 MCP server

Editkin 本身就是一個 MCP server，**stdio 傳輸**，不是 HTTP/SSE 常駐服務，必須由 host（opencode / Claude Code / Codex）以子程序啟動。

| 項目 | 值 |
|---|---|
| 進入點 | `src/mcp/server.ts` |
| 啟動指令 | `npm run mcp`（等同 `tsx src/mcp/server.ts`） |
| Server 名稱 / 版本 | `editkin` 0.15.0 |
| 工具數量 | 64 |
| 傳輸 | stdio（`serveStdio`） |

### 工具分類（節錄）

| 類別 | 代表工具 |
|---|---|
| 專案與時間軸 | `create_project`、`get_project_summary`、`get_timeline_window`、`validate_project`、`apply_edit_commands` |
| 自動化剪輯 | `auto_cut_silence`、`auto_transcribe_captions`、`auto_split_scenes`、`auto_edit_highlights`、`compile_beat_montage` |
| Autopilot v4 計畫 | `get_autopilot_contract`、`audit_autopilot_plan`、`apply_autopilot_plan`、`record_autopilot_outcome`、`run_autopilot_batch` |
| 素材智能 | `start_ai_editing_session`、`prepare_ai_material`、`get_material_context`、`view_material_keyframes`、`record_material_semantics` |
| 創意 preset / 動態 | `list_creative_presets`、`apply_creative_preset`、`prepare_clip_motion_preset`、`prepare_floating_frame_scene`、`resolve_cinematic_recipe` |
| 輸出與外掛 | `render_project`、`render_editorial_batch`、`list_installed_plugins`、`compile_plugin_application` |
| 遠端 / 調色 | `get_remote_setup_status`、`configure_remote_access`、`propose_reference_white_balance`、`propose_auto_color_exposure` |

---

## 2. 目前的 opencode.json 設定

`F:\han\Niba\dev\Project21\opencode.json` 的 `mcp` 區塊新增了 `editkin`：

```json
"editkin": {
  "type": "local",
  "command": [
    "node",
    "F:\\han\\Editkin\\node_modules\\tsx\\dist\\cli.mjs",
    "F:\\han\\Editkin\\src\\mcp\\server.ts"
  ],
  "environment": {
    "EDITKIN_WORKSPACE": "F:\\han\\Niba\\dev\\Project21",
    "EDITKIN_FONT_ROOT": "F:\\han\\Niba\\dev\\Project21\\.editkin\\fonts",
    "EDITKIN_FFMPEG_PATH": "C:\\Users\\final\\AppData\\Local\\Microsoft\\WinGet\\Packages\\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\\ffmpeg-9.1-full_build\\bin\\ffmpeg.exe",
    "EDITKIN_FFPROBE_PATH": "C:\\Users\\final\\AppData\\Local\\Microsoft\\WinGet\\Packages\\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\\ffmpeg-9.1-full_build\\bin\\ffprobe.exe",
    "HAO_FFMPEG_PATH": "C:\\Users\\final\\AppData\\Local\\Microsoft\\WinGet\\Packages\\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\\ffmpeg-9.1-full_build\\bin\\ffmpeg.exe",
    "HAO_FFPROBE_PATH": "C:\\Users\\final\\AppData\\Local\\Microsoft\\WinGet\\Packages\\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\\ffmpeg-9.1-full_build\\bin\\ffprobe.exe"
  },
  "enabled": true
}
```

### 環境變數重點

| 變數 | 作用 |
|---|---|
| `EDITKIN_WORKSPACE` | 工作區邊界。所有專案／素材／輸出路徑都被限制在此目錄（lexical + realpath 檢查，`WorkspaceBoundaryError`）。舊名 `HAO_EDITOR_WORKSPACE`。 |
| `EDITKIN_FONT_ROOT` | 字型根目錄。見第 4 節的繞道說明。 |
| `EDITKIN_FFMPEG_PATH` / `EDITKIN_FFPROBE_PATH` | 供分析類工具使用。 |
| `HAO_FFMPEG_PATH` / `HAO_FFPROBE_PATH` | **`render_project` 實際讀的是這兩個**（`src/mcp/renderTools.ts`）。 |
| `EDITKIN_MCP_MODE=remote-only` | 封閉模式，只暴露 3 個 remote onboarding 工具。正常使用時**不要設**。 |
| `EDITKIN_VIDEO_AUTOPILOT_SKILL` | Video Autopilot Kit 的 `SKILL.md` 絕對路徑。未設時預設 `~\.codex\skills\video-autopilot\SKILL.md`。 |
| `EDITKIN_AGENT_STATE_ROOT` | 遠端 onboarding 用；必須是絕對路徑且末層目錄名為 `agent-runtime-v3`，否則那 6 個 remote 工具一律 `BLOCK`。 |

---

## 3. 實測結果（已跑通）

測試素材取自 `default_story\output\new_story\video\S01\_S01_00001_.mp4`（352×608、6.58 秒）。

| 步驟 | 工具 | 結果 |
|---|---|---|
| 建專案 1080×1920 / 30fps | `create_project` | GREEN，3 軌（video-main / audio-main / caption-main） |
| 匯入素材 + 上時間軸 | `apply_edit_commands`（`import_asset` + `add_clip`） | GREEN，2 個片段、13.17 秒 |
| 加字幕與字幕樣式 | `apply_edit_commands`（`add_caption` + `set_caption_style`） | GREEN，captionCount = 1 |
| 輸出 MP4 | `render_project`（preferGpu: false） | GREEN，4.3 秒，libx264，7.1 MB，395 frames |
| 字幕燒錄確認 | 抽第 1 秒畫格目視 | ✅ 中文「自動剪輯測試 Caption Test」正常顯示（Noto Sans TC） |

輸出檔：`.editkin-test\out-caption.mp4`、`.editkin-test\frame.png`（測試用，可刪）。

`render_project` 回報 `planner: typescript-fallback`，代表走的是 TypeScript + FFmpeg 路徑，不是 Rust native core。

---

## 4. 過程中修掉的兩個問題

### 4.1 缺少靜態字型包，導致 render 直接失敗

- 錯誤：`ENOENT: no such file or directory, lstat 'F:\han\Editkin\public\fonts\render'`
- 原因：`public/fonts/render/` 是 `.gitignore` 的產物（社群原始碼不含），但 `public/fonts/editkin-open-fonts.json` 是 schemaVersion 2，`src/render/fontRoot.ts` 會強制驗證該目錄與每個字型檔的 SHA-256。
- 處理：把 `F:\han\Editkin\public\fonts\*.ttf` 複製到 `F:\han\Niba\dev\Project21\.editkin\fonts`（不含 manifest），並設 `EDITKIN_FONT_ROOT` 指向它。`fontRoot.ts` 讀不到 manifest 時會回 `bundledFaces: false`，跳過完整性檢查。
- 代價：需要 `EditkinFace` 靜態字型的 **v2 動態圖文預設**仍會被擋。要根治得跑 `scripts\build-static-font-pack.py`（需 Python + fontTools；本機 Python 3.14 + pip 有，fontTools 未安裝）。

### 4.2 render 讀錯環境變數

`renderTools.ts` 傳給 `exportVideo` 的是 `process.env.HAO_FFMPEG_PATH` / `HAO_FFPROBE_PATH`，只設 `EDITKIN_*` 不會生效（會 fallback 到 PATH 上的 `ffmpeg`）。已在 `opencode.json` 兩個都設。

---

## 5. 目前仍缺的能力

| 缺口 | 影響 | 修法 |
|---|---|---|
| `EDITKIN_VIDEO_AUTOPILOT_SKILL` 未設（預設 `C:\Users\final\.codex\skills\video-autopilot\SKILL.md` 不存在） | `get_autopilot_contract` 回 `BLOCK: ENOENT ... SKILL.md` → **autopilot v4 的 prepare → audit → apply 整條不能用** | clone `https://github.com/Hao0321/video-autopilot-kit`，指向其中 `codex-skill/video-autopilot/SKILL.md`（已確認 GitHub 可連線） |
| Whisper 未安裝（`EDITKIN_WHISPER_CLI_PATH` / `EDITKIN_WHISPER_MODEL_PATH` 未設，PATH 上也沒有 `whisper`） | `auto_transcribe_captions`、`auto_edit_highlights` 無法運作 | 安裝 whisper-cli 與模型後設兩個環境變數 |
| `native\bin\win32-x64\hao-core.exe`、GPU compositor 不存在 | 走 TypeScript + FFmpeg fallback：ACES2 場景線性輸出、部分 GPU 特效不可用（會丟 `Scene-linear ACES 2 SDR 輸出缺少原生 GPU compositor runtime`） | 需 Rust stable 自行 build（`scripts\build-native-core.mjs`） |
| 尚無既有專案／素材匯入 | autopilot 流程需要先有含 clip 的專案 | 用 Editkin UI 建，或由 agent 用 `import_asset` + `add_clip` 建立 |
| `EDITKIN_AGENT_STATE_ROOT` 未設 | 6 個 remote onboarding 工具（`get_remote_setup_status` 等）一律 `BLOCK` | 需手機／tunnel 遠端操控時再設 |

---

## 6. 現在能自動做到什麼

- ✅ **結構化剪輯全自動**：建立專案、匯入素材、切點、排序、時間軸擺位、變速、轉場、調色、字幕、輸出 MP4，全部透過 `apply_edit_commands` + `render_project`。
- ✅ **半自動分析**：`auto_split_scenes`（FFmpeg scdet 分鏡）、`auto_cut_silence`（音訊停頓分析 + frame-aligned Smart Cut）不需 Whisper。
- ✅ **preset / 動態圖文**：`list_creative_presets`、`apply_creative_preset`、`prepare_clip_motion_preset`、`prepare_floating_frame_scene`（2.5D 浮空框、portrait_duo）可用。
- ❌ **全自動「看懂素材 → 產出 v4 計畫 → 稽核 → 套用」**：待補 Video Autopilot Kit。
- ❌ **自動上字幕 / 智慧成片**：待補 Whisper。

---

## 7. 下一步建議（依優先序）

1. Clone Video Autopilot Kit 並設 `EDITKIN_VIDEO_AUTOPILOT_SKILL` → 解鎖 autopilot v4 全流程。
2. 安裝 whisper-cli + 模型 → 解鎖自動字幕與 `auto_edit_highlights`。
3. 需要進階調色／GPU 特效時，再 build native core 與 GPU compositor。
4. 需要遠端（手機）操控時，設 `EDITKIN_AGENT_STATE_ROOT`（末層須為 `agent-runtime-v3`）。
5. 清理 `.editkin-test\` 測試產物。
