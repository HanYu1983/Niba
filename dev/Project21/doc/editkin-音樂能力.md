# Editkin MCP 音樂能力評估：只能選曲，不能生成

- 建立日期：2026-12-14
- 工作區：`F:\han\Niba\dev\Project21`
- 相關文件：`doc/editkin-mcp-status.md`、`doc/editkin-mcp-使用心得.md`
- 結論：**Editkin MCP 沒有音樂生成能力。** 它只能從授權 BGM 曲庫「選曲並鋪軌」；而目前這個社群原始碼 checkout 連曲庫都沒安裝，`auto_add_music` 實測直接 BLOCK。

---

## 1. 查證過程與結果

| 檢查項目 | 結果 |
|---|---|
| 64 個工具裡有音訊生成嗎 | 只有 `auto_add_music`，語意是「從授權 BGM 庫依專案主題、長度、BPM **選曲**」，不是生成 |
| 原始碼搜 `musicgen` / `ace-step` / `stable audio` / `tts` / `synthesize` | 只命中一個無關測試字串（`brightness ... synthesizes zero WB`）→ 專案內沒有任何音訊生成程式碼 |
| `auto_add_music` 實測（對 `biejing-sc05-pair` 專案） | `BLOCK: ENOENT ...\.creative-packs\hao-creator-library\editkin-pack.json` |
| `list_creative_assets` 實測 | 同樣 `BLOCK`（同一個 pack 檔缺失） |
| `.creative-packs` / `.personal-packs` 是否存在 | 都不存在（`.gitignore` 產物，社群原始碼不附） |
| 本工作區 ComfyUI MCP 的 workflow 清單 | `sdxl_t2i`、`z_image_t2i`、`workflow_first_frame`、`workflow_last_frame`、`minimax_t2v`、`minimax_r2v`、`upscale_video`、`text_gen` → **無任何音訊 workflow** |
| 工作區 / `test_story9` 有現成音樂檔嗎 | 沒有（無 mp3 / wav / m4a / flac） |
| 原始碼內是否有音樂素材 | 沒有（`public/` 只有 `benchmarks`、`color`、`fonts`） |

### 為什麼 `auto_add_music` 會 BLOCK

`src/mcp/server.ts` 的實作：

```ts
const library = await listCreativeLibrary(creativePackRoot(), personalMusicRoot(), personalVisualRoot());
...
if (!selected) throw new Error("Hao 社群音樂庫沒有可選曲目");
```

`src/mcp/toolRuntime.ts` 的預設路徑：

```ts
creativePackRoot()   → process.env.EDITKIN_CREATIVE_PACK_ROOT   ?? cwd/.creative-packs/hao-creator-library
personalMusicRoot()  → process.env.EDITKIN_PERSONAL_MUSIC_ROOT  ?? cwd/.personal-packs/hao-music-library
personalVisualRoot() → process.env.EDITKIN_PERSONAL_VISUAL_ROOT ?? cwd/.personal-packs/hao-visual-library
```

三個目錄在這個 checkout 都不存在，所以連 `editkin-pack.json` 都開不了，工具在第一行就失敗。

---

## 2. 它實際能對聲音做的事（全部都不是生成）

| 工具 | 作用 | 是生成嗎 |
|---|---|---|
| `auto_add_music` | 依主題／長度／BPM 從曲庫選一首，鋪滿全片、loop + crossfade，標記 `background-music` 讓輸出自動 ducking | ❌ 選曲 |
| `add_creative_asset_to_timeline` | 把 creative pack 的音樂／音效驗 SHA-256 後放上時間軸 | ❌ 放素材 |
| `auto_cut_silence` | 分析音軌停頓，產生 frame-aligned Smart Cut | ❌ 分析 |
| `direct_podcast_speakers` | 講者分離／directive 輸出 | ❌ 分析 |
| `compile_beat_montage` | 依 BPM／beat grid 對拍排剪輯 | ❌ 排剪輯 |
| `render_project` | 混音、音量、ducking 後輸出 MP4 | ❌ 混音 |

補充：`scripts/build-core-sfx-pack.mjs` 確實會用 FFmpeg 的 `anoisesrc` / `sine` **程序化合成音效**（whoosh、impact、countdown、riser…），但

- 它是 build 腳本，不是 MCP 工具；
- 輸出到 repo 外的 `community/hao-motion-kit/assets/sfx/editkin-core`；
- 只做音效，不做音樂。

---

## 3. 三條可行路線

### 路線 A：用現成音樂檔（現在就能做）

只要工作區內有音樂檔，我就能：

1. `import_asset`（`kind: "audio"`，`role: "background-music"`）
2. `add_clip` 到 `audio-music-a` 軌（或自建音樂軌），設定 `volume`
3. `render_project` → 輸出自動 ducking（音樂在旁白／原聲時降音量）

這條不需要任何 pack、不需要額外模型。

### 路線 B：安裝 Creative Pack 解鎖 `auto_add_music`

裝好 `EDITKIN_CREATIVE_PACK_ROOT` 指向的曲庫（需含 `editkin-pack.json` 與授權標記、BPM、duration 等 metadata）之後，`auto_add_music` 才會通。
社群版不含曲庫，需自行建置（`scripts/build-creative-pack.mjs`）或放入有授權的音樂。

### 路線 C：外接生成模型（真正的「生成音樂」）— **已接通**

Editkin 不含任何生成模型，必須外接。**2026-12-14 完成**：`comfyui_mcp` 新增 `music_gen` 工具，跑本機 MiniMax Music 3 權重，輸 MP3。實測 12 秒器樂：`11.99s / 44.1kHz stereo / 266kbps VBR / 400 KB`，`mean_volume -17.0 dB`，檔案落在 `output\audio\probe\`。

| 項目 | 內容 |
|---|---|
| MCP 工具 | `comfyui.music_gen` |
| Workflow | `comfyui_mcp/workflow/audio_minimax_music_3.json`（`UNETLoader` + `CLIPLoader(type=minimax)` + `VAELoader` → `MiniMaxMusic3TextEncode` → `EmptyMiniMaxMusic3LatentAudio` → `KSampler` → `VAEDecodeAudio` / `VAEDecodeAudioTiled`（If/Else switch）→ `SaveAudioAdvanced`） |
| 權重 | `minimax_music3_dit_fp16`（4.58 GB）、`minimax_music3_text_encoder_pruned_int8_convrot`（8.57 GB）、`minimax_music3_dav`（0.2 GB），位於 `C:\Users\final\ComfyUI-Shared\models` |
| 參數 | `prompt`（製作簡報）、`lyrics`（留空＝純器樂）、`duration_sec`（上限，最大 360）、`steps`（預設 30）、`cfg`（預設 1.7，同時套 encode 與 sampler）、`tiled`（預設 true）、`quality` |
| 輸出 | MP3，`files[].kind = "audio"`，下載到 `comfyui_output_dir` |

實務注意：

- `duration_sec` 只是**上限**，模型可能提早收尾（實測 12s 上限 → 11.99s）。encode 節點第二個輸出（實際長度）接到 latent，所以兩者不會不同步。
- 空字串歌詞＝器樂；要做歌曲就給 `[Verse]` / `[Chorus]` / `[Instrumental]` 分段歌詞。
- 12 秒 / 30 steps 在這台 5060 Ti（17 GB）可跑；長曲用 `tiled: true`（預設）避免 VRAM 爆掉。
- 已淘汰的 Sonilo 1.5 partner node 版本：不需下載權重，但本機未登入 comfy.org，實測直接 `Sonilo API 401`，且每次生成都要在 comfy.org 計費，因此改走本機 MiniMax。

生成後的檔案再回到路線 A 上時間軸（`import_asset` `kind: "audio"` + `add_clip`）。

---

## 4. 一句話總結

> Editkin MCP 是剪輯引擎，不是音樂引擎。它能選曲、鋪軌、混音、ducking，但不會作曲。
> 目前這個 checkout 連選曲都還不能（缺 creative pack）；「生成」已改由 `comfyui_mcp` 的 `music_gen`（本機 MiniMax Music 3）負責，生成完再走路線 A 上時間軸。
