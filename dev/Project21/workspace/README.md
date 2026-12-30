# workspace — 故事通用的影片生成工具鏈

`workspace/` 只放「與故事無關」的程式碼。每個故事自己的資料（plan、prompts、渲染結果）
留在自己的資料夾，兩邊靠 `story.json` + `--story <資料夾>` 連接。

```
Project21/
├─ workspace/
│  ├─ README.md                ← 本文件
│  ├─ lib/                     共用邏輯（不直接執行）
│  │  ├─ args.mjs              命令列解析
│  │  ├─ comfy.mjs             ComfyUI 連線設定、ffmpeg 路徑
│  │  ├─ story.mjs             故事資料夾解析、參考圖資料夾
│  │  ├─ plan.mjs              plan 讀取 / 實體查詢 / 通用驗證
│  │  ├─ prompt.mjs            prompt 欄位、[Shot N]、<d> 解析
│  │  ├─ media.mjs             ffmpeg probe / 音訊包絡 / concat
│  │  ├─ manifest.mjs          render_manifest.json 讀寫
│  │  ├─ render.mjs            t2v / r2v / i2v 派送
│  │  └─ subtitle.mjs          字幕時間軸、換行、對齊、SRT/VTT
│  └─ tools/                   可執行工具（每個都有 --help 風格用法）
│     ├─ new_story.mjs
│     ├─ extract_penana.mjs
│     ├─ verify_plan.mjs
│     ├─ check_prompts.mjs
│     ├─ generate_refs.mjs
│     ├─ check_refs.mjs
│     ├─ method2_segment.mjs    METHOD_2 JSON → 單段參考圖 / r2v 影片
│     ├─ render_segment.mjs
│     ├─ render_all.mjs
│     ├─ audit_renders.mjs
│     ├─ download_renders.mjs
│     ├─ concat_renders.mjs
│     └─ build_subtitles.mjs
│
├─ comfyui_mcp/                機器層設定（url / 下載根目錄）
├─ gen_video/                  prompt 方法論文件、ffmpeg-static
└─ test_story3/                一個故事的完整資料
   ├─ story.json
   ├─ plan.ch0.json
   ├─ prompts/
   ├─ output/{render,video}/
   ├─ render_manifest.json
   ├─ build_plan.mjs           ← 故事專屬：切片、驗證、產生 plan
   └─ data_entities.mjs / data_segments_*.mjs
```

## 一個故事需要什麼

| 檔案 / 資料夾 | 必要 | 說明 |
|---|---|---|
| `story.json` | 否 | 沒有也能跑，全部欄位都有預設值 |
| `plan*.json` | 是 | `story.json` 指定的，或目錄裡唯一的 `plan.*.json` |
| `prompts/` | 是 | `<seg_id>.t2v.txt` / `.r2v.txt` / `.i2v.txt` |
| `output/` | 自動建立 | `render/<planBase>/`（素材）、`video/`（成片、字幕） |
| `render_manifest.json` | 自動建立 | 由渲染工具寫入，是「哪個 take 是正式版」的唯一來源 |

`output/` 已在 `.gitignore` 內，大檔不會進版控。

## story.json

```json
{
  "version": 1,
  "name": "test_story3",
  "title": "序章：驟變之前",

  "plan": "plan.ch0.json",
  "prompts": "prompts",
  "output": "output",
  "manifest": "render_manifest.json",

  "render": {
    "width": 352,
    "height": 608,
    "fps": 24,
    "turbo": false
  },

  "subtitles": {
    "lang": "zh-Hant",
    "rate": 6.2,
    "maxLine": 15,
    "protect": ["嘉年華", "避難所", "……"]
  },

  "refs": {
    "root": null,
    "model": "moodyRealMix_zitV7.safetensors",
    "sizes": { "character": { "width": 832, "height": 1024 } }
  }
}
```

* `name`：預設資料夾名稱；同時是新的參考圖命名空間 `refs/<name>/<entity>`。
* `plan/prompts/output/manifest`：都可寫絕對路徑，預設相對於故事資料夾。
* `render`：`width/height` 必須是 32 的倍數（H3 限制）；`turbo` 決定是否套用渦輪 LoRA。
* `subtitles.protect`：換行時不可拆開的詞。這是故事專屬資料，所以放在故事裡，不寫死在程式。
* `refs.root`：不設就用 `comfyui_mcp/metadata.json` 的 `comfyui.output_dir`（跨故事共用的素材快取）。
* `refs.model/clip/vae/sizes/quality`：參考圖生成參數，預設已是 `z_image_t2i` 可用的一組。

解析順序：`--story` > 目前目錄；`--plan` > `story.json.plan` > 目錄裡唯一的 `plan.*.json`。

`--prompts <資料夾>` 與 `--manifest <檔案>` 可覆寫 `story.json` 的設定，讓同一故事的每一章
各自擁有 prompt 與 manifest（`seg_001` 會重複，混用會誤跳過已渲染的段落）。兩者都相對於目前
目錄解析，和 `--plan` 一致。

## 工具

所有工具都接受 `--story <資料夾>`，省略時用目前目錄。`--dry-run`、`--force` 在各工具語意
一致（只演算 / 覆蓋既有結果），`check_refs` 另有 `--json`。大部分工具結尾會印一份 JSON 摘要。
結束碼 `0` = 通過，`1` = 有問題，`2` = 用法錯誤。

### 1. 建立故事骨架

```bat
node workspace/tools/new_story.mjs --name my_story --title "第一章"
node workspace/tools/new_story.mjs --dir stories/my_story --name my_story
```

產生 `story.json`、空的 `plan.ch0.json`、`prompts/`、`output/{render,video}/`。

### 2. 小說 HTML → 純文字

```bat
node workspace/tools/extract_penana.mjs --story my_story
node workspace/tools/extract_penana.mjs --story my_story --html story_ch0.html --out story_ch0.txt
```

Penana 匯出的每個段落都夾著防盜水印 span；這一步只留正文，並印出 sha256 供 plan 引用。
輸出檔結尾不加換行，因為 plan 會對整份檔案做雜湊。

### 3. 驗證 plan

```bat
node workspace/tools/verify_plan.mjs --story my_story
node workspace/tools/verify_plan.mjs --story my_story --verbose
```

檢查：來源切片是否接回原檔（sha256 / 連續 / 長度）、`reference_images[0]` 是否為 scene、
講話契約（action 不可有 `spoken_text`、dialogue/narration 必須有）、entity 類型是否對得上、
參考圖是否超過 9 張。**不**檢查故事專屬的 anchor 規則，那是由故事自己的 `build_plan.mjs` 負責。

### 4. 檢查 prompt

```bat
node workspace/tools/check_prompts.mjs --story my_story
node workspace/tools/check_prompts.mjs --story my_story --style-lock 100 --verbose
```

* 缺 prompt、副檔名與欄位格式不符（`subject_definitions` = r2v，`integrated_multimodal_description` = t2v）。
* 必填欄位是否齊全（r2v 六欄、t2v 三欄）。
* `[Shot N]` 是否遞增、是否超出片長；`[Shot 1]` 開頭不應帶時間（r2v 的 `00:00-00:03` 除外）。
* action 不該有 `<d>`、講話段落不該沒有 `<d>`。
* `<d>` 是否仍與 `plan.spoken_text` 一致（用 CJK 二元組相似度，忽略引號）。
* TTS 會被唸出來的符號：`%`、數字、英文字母、`「」『』`、`：`、`& # @ *` 視為錯誤；
  `——` 視為可用停頓，只警告。
* **風格鎖**：取多數 prompt 的前 100 字 `[Shot 1]` 開頭當基準，把不同的一律標出來。
  這能抓到「其中幾段偷偷換了畫風」的問題，不需要手動比對 79 個檔案。

### 5. 產生參考圖

```bat
node workspace/tools/generate_refs.mjs --story my_story
node workspace/tools/generate_refs.mjs --story my_story --only char_taylor,loc_riverbed
node workspace/tools/generate_refs.mjs --story my_story --force --dry-run
```

每個實體一張板（`z_image_t2i`），依 `entity.kind` 決定尺寸（人物 832×1024、道具 1024×1024、
場景 1344×768）。輸出位置：

* `entity.reference.image` 有值 → 用它（`test_story3` 就是 `refs/<entity>`）；
* 沒值 → `refs/<story.name>/<entity>`，新故事不會跟舊故事撞名。

成功後把 `plan.entities[*].reference.status` 改成 `ready`，並寫 `refs_report.json`。
`--dry-run` 只印出每個實體會去哪、多大，不呼叫 ComfyUI。

若故事只有 `story.json.references`（沒有 plan），改用：

```bat
node workspace/tools/generate_refs_from_json.mjs --json .\test_story5\story.json --output .\test_story5\output\refs
node workspace/tools/generate_refs_from_json.mjs --json .\test_story5\story.json --output .\test_story5\output\refs --id ref_xin_er
```

不給 `--id` 就生成全部 references；`--id` 可用逗號或重複指定。下載路徑是
`<output>/<reference.id>/`，報告寫在 `<output>/refs_report.json`。

### 6. 檢查參考圖

```bat
node workspace/tools/check_refs.mjs --story my_story
node workspace/tools/check_refs.mjs --story my_story --json
```

列出每個實體資料夾裡最新的板；`declared_ready_but_missing` 表示 plan 說 ready 但磁碟沒檔案。

### 7. 渲染單段

```bat
node workspace/tools/render_segment.mjs --story my_story --seg seg_017
node workspace/tools/render_segment.mjs --story my_story --seg seg_002 --mode r2v
node workspace/tools/render_segment.mjs --story my_story --seg seg_017 --dry-run
node workspace/tools/render_segment.mjs --story my_story --seg seg_017 --async
node workspace/tools/render_segment.mjs --story my_story --seg seg_017 --first-frame still.png
```

模式判斷：prompt 檔名（`.r2v.txt` / `.t2v.txt`）與內容欄位互相驗證；`--first-frame` 會把
t2v 升級成 i2v（`minimax_t2v` + 首幀）。r2v 會把 `segment.reference_images` 依序解析成
每個實體資料夾裡**最新**的板，並檢查 prompt 的 `<Picture N>` 數量與 plan slot 數是否一致
（不一致要 `--force`）。

長度：`segment.estimated_sec`（或 `--duration`）經 `17k+5` 影格量化，24 fps 下 12 秒會變成
294 格（12.25 秒）；manifest 記的是實際長度，字幕與合併都用它。

寫入 `render_manifest.json` 的欄位：`segment_id / take / mode / prompt_id / prompt_file /
status / seed / turbo / width / height / duration_sec / frames / references / files`。

`--async` 只送出不等結果，之後用 `audit_renders` + `download_renders` 收。

#### 7.1 story.json shots 批次送件（异步）

適用於只有 `story.json.shots`、沒有 plan 的故事（例如 `test_story5`）：

```bat
node workspace/tools/generate_videos_from_json.mjs --json .\test_story5\story.json --output .\test_story5\output\video --mode r2v
node workspace/tools/generate_videos_from_json.mjs --json .\test_story5\story.json --output .\test_story5\output\video --id shot_1_1 --mode t2v
```

不給 `--id` 就是全部 shots。r2v 會依照 `shot.ref_ids` 到 `--refs`（預設為
`<output>/../refs`）找出**建立日期最新**的對應資料夾，再取該資料夾內最新的圖片。
資料夾可為 `<id>` 或 `<id>_...`／`<id>-...`；若有前綴重疊的 id（例如 `ref_kairong` 與
`ref_kairong_father`），會以最長且完全符合的 id 為準，不會拿到別人的資料夾。
若 `--mode r2v` 但某 shot 沒有綁定任何參考圖，該 shot 會自動改用 t2v。
`--ref-types character,prop` 可額外限制只套用 `references[].type` 在白名單內的圖
（可重複或逗號分隔，大小寫不分）；`--ref-types all` 代表全部允許；**不給或給空值代表全部不允許**
（有 `ref_ids` 的 shot 會因白名單濾光而自動改用 t2v，dry-run 標示 `[t2v:no_allowed_refs]`）。
白名單濾掉全部，或允許的 id 找不到圖檔時，該 shot 同樣會自動改用 t2v。
每次提交都是 `wait:false`，結果預計下載到 `<output>/<shot.id>/`；`prompt_id` 與
ComfyUI 連線資訊即時寫入 `<output>/render_jobs.json`，每筆 `download` 欄位可直接交給
`comfy_job`（或檔案內的 `download_command`）把算好的影片拉回來。已有 `prompt_id` 的
shot 會跳過，`--force` 才重送。

若某個 shot 是後來才新增並單獨送件，它會被加在 `shots[]` 最後。用下面這招只重排順序，
**不送 ComfyUI、不下載**：

```bat
node workspace/tools/generate_videos_from_json.mjs --json .\test_story5\story.json --output .\test_story5\output\video --reorder
node workspace/tools/generate_videos_from_json.mjs --json .\test_story5\story.json --output .\test_story5\output\video --reorder --dry-run
```

`--reorder`（也可用 `--rebuild-order`／`--sync-order`）只依 `story.json.shots` 排序既有
`render_jobs.json`；不在故事裡的 entry 預設留在最後，`--drop-extra` 可丟棄。

下載（用上面那份 `render_jobs.json`）：

```bat
node workspace/tools/download_videos_from_json.mjs --jobs .\test_story5\output\video\render_jobs.json --output .\test_story5\output\video
node workspace/tools/download_videos_from_json.mjs --jobs .\test_story5\output\video\render_jobs.json --output .\test_story5\output\video --no-wait --id shot_1_1
```

預設會等每個 job 完成再下載到 `<output>/<shot.id>/`；`--no-wait` 只抓已经出現在
ComfyUI history 的結果，其他列為 pending。摘要寫在 `<output>/download_report.json`。

合併（輸入 `render_jobs.json`，順序就是裡面 `shots[]` 的順序）：

```bat
node workspace/tools/concat_videos_from_report.mjs .\test_story5\output\video\render_jobs.json
node workspace/tools/concat_videos_from_report.mjs --jobs .\test_story5\output\video\render_jobs.json --reencode
node workspace/tools/concat_videos_from_report.mjs --jobs .\test_story5\output\video\render_jobs.json --from shot_1_1 --to shot_2_1 --out .\final.mp4
node workspace/tools/concat_videos_from_report.mjs --jobs .\test_story5\output\video\render_jobs.json --transition dip --transition-dur 0.3
```

每個 shot 會在 `<jobs.output>` 下找建立日期最新的 `<id>`（或 `<id>_...`／`<id>-...`）資料夾，
再取該資料夾裡建立日期最新的影片檔；前綴重疊的 id 同樣以最長符合者為準。
預設輸出 `<jobs.output>/merged.mp4`，用 ffmpeg concat demuxer 做 stream copy；
接縫有問題時加 `--reencode`（H.264 CRF 18 + AAC 192k）。

#### 轉場

`--transition <name>` 在每個接縫加轉場，**一律重新編碼**（走 filter_complex，不是 demuxer）。
不給就等同 `--transition none`（硬切）；只打 `--transition` 不帶值等於用預設效果。
`--transition-dur <sec>` 改轉場長度（預設見下表）。名稱寫錯會直接報錯並列出可用清單。

| name | 說明 | 預設長度 | 是否吃掉片長 |
| --- | --- | --- | --- |
| `none` | 硬切，不處理接縫 | – | 否 |
| `dip` | 前一段淡出黑 → 後一段淡入黑（dip to black） | 0.25s | 否 |
| `crossfade` | 交叉溶解，兩段畫面與聲音真正疊化（`xfade` + `acrossfade`） | 0.5s | **是**，每個接縫吃 `--transition-dur` |

`dip` 只對畫面尾端與頭端做 `fade`／`afade`，片段長度完全不變，所以**總片長與字幕時間軸
都不動**（實測 15 段 154.72s → 154.71s，差 1 幀內）。

`crossfade` 是真的把後一段提前、與前一段重疊疊化：8 段 × 0.5s 會讓成片比硬切短 3.5s。
字幕不用另外處理——`overlapSec()` 回傳每個接縫吃掉的秒數，`timelineFromDurations()`
把時間軸整體往前推，`cueEndFor()` 讓每句字幕在下一個剪點換手，所以同一份 dialog 換轉場
就會自動得到正確的 SRT（沒有「重映射檔」這種東西，也不需要）。
接縫長度會自動夾在相鄰兩段各一半以內，短鏡頭不會要求比自己還長的疊化。

新效果只要在 `workspace/lib/transitions.mjs` 的 `TRANSITIONS` 加一個物件即可，主流程與字幕
都不用改：`overlapSec()` 回傳 0 表示不吃片長，回傳正值（例如 crossfade 的 `seconds`）就會在
每個接縫縮短影片。

字幕仍以「實際片長」計時；有轉場時會先把每段長度對齊到 frame 邊界
（例如 24fps 下 6.58s → 158 幀）再排時間軸，避免每段進位累積成偏移。
合併後會再 probe 成品長度，摘要裡的 `duration_drift_sec` 是與計畫時間軸的差值，
超過容許值會印警告。

#### 音樂時間段（`.music.json`）

同一條轉場時間軸也會拿來產生「燒錄音樂的時間段」檔案，預設寫在成片旁
`<out>.music.json`（`--music-timeline <file>` 改路徑、`--no-music-timeline` 關閉）：

- 只有**實際參與合併**的分鏡會產生 cue；在編輯器被「忽略」的分鏡不會進到
  `render_jobs.json`（暫存目錄），所以它的音樂自然不在時間段裡。
- 劇本分鏡的 `music_prompt` 非空（且不是 `No music` / `None` / `N/A` 佔位）才算有音樂。
- 每段 cue 預設只佔該分鏡自己的時間格，但**音樂可以跨鏡頭**：當分鏡的
  `music_duration` 比時間格長（例如 10 秒的分鏡配 30 秒音樂），`end_sec` 會延伸到
  `start_sec + music_duration`，讓音樂延續到後續分鏡；遇到以下任一情況就先收斂：
  音樂長度用完、下一個 cue 開始（交給下一段音樂）、或影片結束。`music_duration`
  為 0 或短於時間格時，仍以分鏡時間格為準（太短的音樂由燒錄工具循環補滿）。
- 每段 cue 記 `id` / `shot_id` / `folder` / `start_sec` / `end_sec` / `duration_sec` /
  `shot_end_sec` / `prompt` / `music_duration` / `volume`；`start_sec`、`end_sec` 跟字幕一樣已套用轉場
  （`crossfade` 會讓下一段提前、每段結束在下一個剪點）。`shot_end_sec` 是該分鏡自己結束的
  時間，`end_sec > shot_end_sec` 即代表這段音樂跨到了後面的分鏡。`volume` 是該分鏡的相對音量
  `music_volume`（0–2，預設 1；0 = 靜音），由燒錄工具再乘上全域 `--music-volume`。
- `music_dir` 預設指向劇本旁的 `output/<劇本檔名>/music`（編輯器生成音樂的位置），
  可用 `--music-dir <dir>` 覆蓋。摘要多了 `music_cues` 與 `music_timeline`。

合併前會逐段 probe 實際影片長度，再用這串累計時間把 `story.json.shots[].dialog`
寫成一個 shot 一個 cue 的 YouTube SRT（跳過的 shot 不佔時間軸）。預設寫在
`<輸出檔名>.<lang>.srt`，`--lang` 改語言標籤（預設 `zh-Hant`）、`--srt <file>`
指定檔名、`--no-srt` 關閉；`--max-line` 控制每行字數（預設 20）。

字幕（由 `story.json.shots[].dialog` 產生，用實際片長縮放時間軸）：

```bat
node workspace/tools/build_subtitles_from_json.mjs .\test_story5\story.json --duration 144.95
node workspace/tools/build_subtitles_from_json.mjs .\test_story5\story.json --film .\test_story5\output\video\merged.mp4
```

每個 shot 的完整 dialog 直接做成一個 cue，從該 shot 開始佔滿整個 `shot.duration`，
不再逐句猜測對白時間；最後才用 `scale = 實際片長 / sum(shot.duration)` 整體縮放。
給 `--film` 時 SRT/VTT 寫在影片旁邊，否則寫在 story.json 旁邊；也可 `--out` 指定。
內部獨白會自動用 `<i>` 標示。

#### 7.2 依 dialog 重算 shot duration

```bat
node workspace/tools/set_durations_from_dialog.mjs .\test_story8\rhetoric_defense_stage2.json
node workspace/tools/set_durations_from_dialog.mjs .\test_story8\rhetoric_defense_stage2.json --output .\stage2.timed.json
node workspace/tools/set_durations_from_dialog.mjs .\test_story8\rhetoric_defense_stage2.json --rate 5 --min-duration 2 --dry-run
```

用 `shot.dialog` 去除空白後的字元數除以語速（預設 5 字/秒），無條件進位到整秒；
少於 `--min-duration`（預設 2 秒）時用最小值。標點計入字數，當作停頓成本。
`dialog` 為空的 shot 不改動 duration。`--output` 預設就是輸入 JSON，會直接覆寫。

### 8. 批次渲染

```bat
node workspace/tools/render_all.mjs --story my_story
node workspace/tools/render_all.mjs --story my_story --from seg_040 --to seg_079
node workspace/tools/render_all.mjs --story my_story --only seg_009,seg_051 --force
node workspace/tools/render_all.mjs --story my_story --async --no-turbo --seed 100
```

依 plan 順序送件，已在 manifest 且檔案存在的段落會跳過；`--force` 重送。單一 GPU 故刻意
串行。`--dry-run` 只列出每段會用哪種模式、多長、幾個警告。

### 9. 追蹤佇列

```bat
node workspace/tools/audit_renders.mjs --story my_story
node workspace/tools/download_renders.mjs --story my_story
```

`audit_renders` 問 ComfyUI `/history`，把每個 `prompt_id` 的輸出檔寫進
`render_history_report.json`（不下載）。`download_renders` 依該報告下載到故事的
`output/`，再把路徑折回 manifest。這是 ComfyUI 重開、佇列被取消、或自動下載遺失時的救援路徑。

### 10. 合併成片

```bat
node workspace/tools/concat_renders.mjs --story my_story
node workspace/tools/concat_renders.mjs --story my_story --from seg_040 --to seg_079
node workspace/tools/concat_renders.mjs --story my_story --reencode
node workspace/tools/concat_renders.mjs --story my_story --out path/to/cut.mp4
```

順序永遠取自 plan，不靠檔名排序。預設 stream copy（無損、快），因為同一故事的片段是同一組
解析度 / fps / codec；接點有問題時用 `--reencode`（H.264 CRF 18 + AAC 192k）。
輸出預設 `output/video/<planBase>_full_<w>x<h>.mp4`。

### 11. 字幕

```bat
node workspace/tools/build_subtitles.mjs --story my_story
node workspace/tools/build_subtitles.mjs --story my_story --no-audio
node workspace/tools/build_subtitles.mjs --story my_story --film cut.mp4 --lang zh-Hant
node workspace/tools/build_subtitles.mjs --story my_story --protect 嘉年華,避難所
```

時間軸：段落起點 = manifest 實際片長累加；段落內每個 `<d>` 區塊放在該 `[Shot N]` 的
`At MM:SS.mmm`；同一區塊的多行依 `subtitles.rate`（預設 6.2 字/秒）分配，剩餘時間平均成
行距。接著掃描片段音訊（RMS 包絡），把整句落在靜音裡的 cue 移到 3 秒內最近的說話起點，
所以模型多留的半拍不會讓字幕提前出現。

輸出 `<film base>.<lang>.srt` 與 `.vtt`，並自我檢查：重疊、兩行、單行字數、破折號斷行。
有問題時結束碼為 1。`narrator` / `internal_monologue` 的 cue 會包 `<i>`。

### 12. 配樂混音（旁白 ducking + 線性響度）

```bat
node workspace/tools/mix_bgm.mjs --video final.mp4 --bgm bgm.mp3 --out mixed.mp4
node workspace/tools/mix_bgm.mjs --video final.mp4 --bgm bgm.mp3 --out mixed.mp4 ^
     --bgm-volume 0.42 --lufs -15 --tp -1.5 --report mix.json
```

把音樂床混進影片自帶的旁白軌，跟 editkin render 的差別（詳見
`doc/editkin-mcp-使用心得.md` 7.3.1）：

- **旁白 key 的 sidechaincompress ducking 預設開啟**（`--no-duck` 關閉），說話時音樂自動壓低；
- **兩趟線性 loudnorm**（先量再套），不會像單趟動態模式那樣把安靜的音樂段抬到人聲電平；
- 影片流 `-c:v copy` 不重編；音樂預設 1.2s 淡入淡出、音量 0.35；
- 渲染後自動驗收：用原片旁白的停頓區間當「純音樂窗」，報 `speech_mean_db` / `bed_mean_db` /
  `headroom_db`（≥10dB 才算不搶人聲，<10dB 會警告）。這個 headroom 是保守值——它量的是
  音樂**未被 duck** 時的電平，說話當下只會更低。

參數：`--bgm-volume`（線性，0.42≈−7.5dB）、`--fade`、`--duck-threshold/ratio/attack/release`、
`--lufs`、`--tp`、`--loop-bgm`、`--no-normalize`、`--no-verify`、`--speech-db`、`--dry-run`。

### 13. 從 story.json 產生後製配樂（`post_production_music`）

```bat
node workspace/tools/generate_music_from_json.mjs --json .\test_story13\最後一課_第一章第一節.json ^
     --output .\test_story13\output\最後一課_第一章第一節\music
node workspace/tools/generate_music_from_json.mjs --json .\test_story13\最後一課_第一章第一節.json ^
     --output .\test_story13\output\最後一課_第一章第一節\music --id bgm_02
node workspace/tools/generate_music_from_json.mjs --json ... --output ... --async
node workspace/tools/generate_music_from_json.mjs --json ... --output ... --dry-run
```

讀取劇本 JSON 的 `post_production_music[]`，每筆用 `music_prompt` 當 caption（`lyrics` 留空，純配樂）
提交 ComfyUI `music_gen`（MiniMax Music 3），完成後下載到 `<output>/<id>/<id>_NNNNN_.mp3`。

- 不給 `--id` 就處理全部；`--id` 可重複或逗號分隔。
- `music_prompt` 以 `No music`／`None`／`N/A` 開頭的段落（只留環境音、不配樂）預設**跳過**，
  不會送去生成音樂；要硬送可加 `--include-no-music`。
- `duration_sec` 沒給時用 `end_sec - start_sec`，超過 360 秒會截到 360 並在 jobs 檔註記 `duration_clamped`。
- 預設逐筆等待並下載（`wait:true`）；`--async` 只送件不等，`prompt_id` 寫進
  `<output>/music_jobs.json`。之後用同樣的 `--json`／`--output` 再跑一次（不帶 `--async`），
  會接續等待並下載那些 pending 的 job，**不會重送**。
- `<output>/<id>/` 已有音檔就跳過，`--force` 才重送（ComfyUI 會遞增檔名序號，不覆蓋舊版）。
- 其他參數：`--quality V0|128k|320k`（預設 V0）、`--steps`（30）、`--cfg`（1.7）、`--seed`、
  `--timeout_sec`、`--jobs <music_jobs.json>`。
- `music_jobs.json` 記下每首的 `id / status / prompt_id / prompt / duration_sec / shots / audio /
  files / label`，非同步時另有 `download` 與 `download_command`。

### 13b. 從 v2 story.json 逐分鏡產生配樂（`shots[].music_prompt` / `music_duration`）

```bat
node workspace/tools/generate_music_from_json_v2.mjs --json .\test_story13\ch1_1_v2.json ^
     --output .\test_story13\output\ch1_1_v2\music
node workspace/tools/generate_music_from_json_v2.mjs --json .\test_story13\ch1_1_v2.json ^
     --output .\test_story13\output\ch1_1_v2\music --id shot_10
node workspace/tools/generate_music_from_json_v2.mjs --json ... --output ... --async
node workspace/tools/generate_music_from_json_v2.mjs --json ... --output ... --dry-run
```

v2 劇本沒有 `post_production_music[]`，配樂資訊直接放在每個 `shots[]` 元素：

```json
{ "id": "shot_10", "prompt": "...", "duration": 10,
  "music_prompt": "Low, somber cello drone with sparse piano notes", "music_duration": 30 }
```

- `--id` 就是 **shot id**（可重複或逗號分隔）；不給就檢查全部 shots。
- `music_prompt` 為空的分鏡（多數分鏡只有對白與影片提示詞）一律略過，計入 `no_music_skipped`；
  `music_prompt` 以 `No music`／`None`／`N/A` 開頭者預設也略過，`--include-no-music` 可硬送。
- 長度取 `music_duration`；缺少或為 0 時退回該分鏡的 `duration`（jobs 檔會註記 `duration_source`）。
  超過 360 秒會截到 360 並註記 `duration_clamped`。
- 成品下載到 `<output>/<shot.id>/<shot.id>_NNNNN_.mp3`；`music_jobs.json` 的紀錄多了
  `shot_id / shot_duration / music_duration / duration_source`，其餘等待、`--async` 接續、
  `--force`、`--quality`／`--steps`／`--cfg`／`--seed`／`--timeout_sec`／`--jobs` 行為與第 13 節相同。
- novel-to-video-editor 的分鏡音樂區塊「生成音樂」按鈕即呼叫本工具。

### 14. 把配樂燒錄進成片

```bat
node workspace/tools/burn_music_from_json.mjs ^
     --json .\test_story13\最後一課_第一章第一節.json ^
     --video .\test_story13\output\最後一課_第一章第一節\final.mp4 ^
     --music .\test_story13\output\最後一課_第一章第一節\music
```

讀取同一份劇本 JSON 的 `post_production_music[]`，把每段配樂依時間軸混進影片：

- **音樂檔挑選**：每段到 `<music>/<cue.id>/`（遞迴最多 3 層）找**建立時間最晚**的音檔
  （mp3/wav/m4a/flac/ogg/aac，大小 > 0）；找不到時退而在 `<music>/` 根目錄找檔名以
  `<cue.id>` 開頭的檔案。所以同一段重新生成多版時，自動用最新那版。
- **依實際時長縮放**：劇本時間軸長度 = 所有 cue 的 `end_sec` 最大值（沒有時用
  `shots[].duration` 總和，也可用 `--timeline-duration <秒>` 覆蓋）；
  `scale = 影片實際秒數 / 時間軸長度`，每段的 `start_sec`、`end_sec` 都乘上 `scale` 並夾在影片長度內。
  例：成片 212.03s、時間軸 207s → scale 1.0243。
- **淡入淡出**：預設開啟，每段頭尾各 `--fade 1.2` 秒（短段自動縮為段長一半）；
  `--no-fade`（或 `--fade 0`）完全關閉。
- **混音**：影片自己的音軌保留，音樂以 `--music-volume`（預設 0.35≈−9.1dB）加入，並預設用
  sidechain ducking 在人聲出現時壓低音樂（`--no-duck` 關閉，threshold/ratio/attack/release 可調）。
  影片沒有音軌時只輸出音樂軌。影像流 `-c:v copy` 不重編，音訊轉 AAC 192k/48kHz 立體聲。
- 若音樂檔比該段時間窗短（MiniMax Music 3 的 `duration_sec` 只是上限，常會提早收尾），
  預設會循環補滿（`--no-loop` 關閉，改成播完留靜音）。
- 輸出預設在影片旁 `<原檔名>_music.mp4`，可用 `--out` 指定；`--id` 可只燒錄指定段落，
  `--report mix.json` 寫出摘要，`--dry-run` 印出縮放後的段落表與 filter graph 而不渲染。

### 15. 依音樂時間段燒錄音樂（`.music.json`）

```bat
node workspace/tools/burn_music_into_video.mjs ^
     --video .\test_story13\output\ch1_1_v2\final_xxx.mp4 ^
     --timeline .\test_story13\output\ch1_1_v2\final_xxx.music.json
```

讀第 1 節 `concat_videos_from_report.mjs` 產生的 `.music.json`，把每段 cue 的音樂混進影片：

- 與第 14 節不同：這裡的 `start_sec` / `end_sec` 已經是最終成片的轉場時間軸，**不再縮放**，
  只夾在影片實際長度內。被忽略的分鏡本來就沒有 cue，所以不會有它的音樂。
- 每段音樂照 cue 的 window 長度播放（可能長於分鏡、跨到後續鏡頭），淡入淡出套在 window
  的開頭與結尾；音檔比 window 短才循環補滿（`--no-loop` 關閉），比 window 長則裁掉。
- 音樂檔一樣挑 `<music>/<folder>/`（或 `<music>/<id>/`）內建立時間最新的音檔；
  `<music>` 預設用時間段檔裡的 `music_dir`，`--music <dir>` 可覆蓋。
- 淡入淡出（`--fade 1.2` / `--no-fade`）、音量（`--music-volume 0.35`）、
  sidechain ducking（`--duck` / `--no-duck`）、短音樂循環（`--loop` / `--no-loop`）、
  `--id <shotId...>` 只燒指定段落、`--report`、`--dry-run` 都與第 14 節相同。
- **音量乘算**：`--music-volume` 是全域 master（預設 0.35），每段實際增益 =
  master × cue 的 `volume`（分鏡 `music_volume`，預設 1、0 = 靜音）。摘要的 `tracks[]`
  會列出每段的 `cue_volume` 與 `effective_volume`，filter graph 的 `volume=` 用的是乘算後的值。
- 濾鏡圖會寫到輸出旁的暫存檔，用 `-/filter_complex`（舊版 ffmpeg 退回
  `-filter_complex_script`）傳入，段數多也不會撞到 Windows 命令列長度上限。
- 輸出預設 `<影片主檔名>.music.mp4`（`--out` 可改）；影像 `-c:v copy`、音訊 AAC 192k。
  最後一行 stdout 是 JSON 摘要：`{ ok, output, bytes, tracks, skipped, ... }`，
  失敗時為 `{ ok: false, error }` 並以 exit code 1 結束。

## 端到端流程

```bat
REM 0) 一次性：確認 comfyui_mcp/metadata.json 的 url 與 output_dir
REM 1) 建立故事 + 抽出正文
node workspace/tools/new_story.mjs --name my_story --title "第一章"
node workspace/tools/extract_penana.mjs --story my_story

REM 2) 寫 plan（故事專屬 builder）與 prompts/，然後驗證
node test_story3/build_plan.mjs            REM 以 test_story3 為例
node workspace/tools/verify_plan.mjs   --story my_story
node workspace/tools/check_prompts.mjs --story my_story

REM 3) 參考圖
node workspace/tools/generate_refs.mjs --story my_story
node workspace/tools/check_refs.mjs    --story my_story

REM 4) 渲染（先 --dry-run 看模式與長度）
node workspace/tools/render_all.mjs --story my_story --dry-run
node workspace/tools/render_all.mjs --story my_story --async --no-turbo --seed 100
node workspace/tools/audit_renders.mjs    --story my_story
node workspace/tools/download_renders.mjs --story my_story

REM 5) 成片 + 字幕
node workspace/tools/concat_renders.mjs  --story my_story
node workspace/tools/build_subtitles.mjs --story my_story
```

## 前置條件

* **Node.js ≥ 20**（本機 v24）。工具只用內建模組，沒有 npm 依賴。
* **ComfyUI**：`comfyui_mcp/metadata.json`

  ```json
  {
    "comfyui": {
      "url": "http://100.106.154.88:8000",
      "output_dir": "D:\\han\\Niba\\dev\\Project21\\output",
      "timeout_sec": 900,
      "client_id": "comfyui-mcp"
    }
  }
  ```

  `output_dir` 同時是跨故事的參考圖快取根目錄。可用 `COMFYUI_MCP_METADATA` 指向別的檔案。
* **ffmpeg**：優先用 `FFMPEG_PATH`；否則用 `gen_video/node_modules/ffmpeg-static/ffmpeg.exe`；
  再否則找系統 `ffmpeg`。本機沒有 `ffprobe`，所以 `probe()` 解析 `ffmpeg -i` 的 stderr。
* **模型**：`minimax_t2v` / `minimax_r2v`（含 `minimax_h3_fl2v_turbo_8step` LoRA）、
  `z_image_t2i`（`zImageUltimateNSFW_v20` + `qwen_3_4b` + `ae`）。用 `comfy_status` 先做預檢。

## 從 test_story3 遷移

`test_story3` 已經是新結構的範例：

* `story.json`：`352×608`、24 fps、`turbo:false`、字幕保護詞。
* 素材：`output/render/plan.ch0/` → `test_story3/output/render/plan.ch0/`。
* 成片：`output/video/plan.ch0*` → `test_story3/output/video/`。
* `render_manifest.json` 內的絕對路徑已改寫；`references` 仍指向共用的 `output/refs/`。
* 舊的通用腳本（`concat_renders.mjs`、`build_subtitles.mjs`、`check_refs.mjs`、
  `check_render_history.mjs`、`download_renders.mjs`、`verify_plan.mjs`、`extract_story.mjs`、
  `generate_refs.mjs`）已刪除，改用 `workspace/tools/` 的同名工具。
* 故事專屬的 `build_plan.mjs`、`data_entities.mjs`、`data_segments_*.mjs` 留在原資料夾。
* `gen_video/render_segment.mjs` 由 `workspace/tools/render_segment.mjs` 取代。

舊指令對照：

| 舊 | 新 |
|---|---|
| `node gen_video/render_segment.mjs --plan test_story3/plan.ch0.json --seg seg_009 --prompt ...` | `node workspace/tools/render_segment.mjs --story test_story3 --seg seg_009` |
| `node test_story3/concat_renders.mjs` | `node workspace/tools/concat_renders.mjs --story test_story3` |
| `node test_story3/build_subtitles.mjs` | `node workspace/tools/build_subtitles.mjs --story test_story3` |
| `node test_story3/verify_plan.mjs` | `node workspace/tools/verify_plan.mjs --story test_story3` |
| `node test_story3/generate_refs.mjs` | `node workspace/tools/generate_refs.mjs --story test_story3` |
| `node test_story3/download_renders.mjs` | `node workspace/tools/audit_renders.mjs --story test_story3` 然後 `download_renders` |

回歸結果：重建的成片 79 段、81.06 MB、557.67 秒（00:09:17.67）；字幕 141 cue、
21 個兩行、0 重疊、0 破折號斷行、15 個 cue 經音訊對齊，與舊版 SRT 位元組完全相同。

## FAQ

**Q：可以從故事資料夾裡面跑嗎？**
可以。`--story` 省略時就是目前目錄：

```bat
cd test_story3
node ..\workspace\tools\verify_plan.mjs
```

**Q：多個 plan 怎麼辦？**
放在同一個故事資料夾時，用 `story.json` 的 `plan` 指定，或每次 `--plan`。
`planBase` 取自檔名，所以 `plan.ch1.json` 的素材會到 `output/render/plan.ch1/`，
成片是 `plan.ch1_full_<w>x<h>.mp4`，兩個 plan 不會互蓋。

**Q：為什麼 seed 每次都不一樣？**
`render_segment` / `render_all` 沒給 `--seed` 時用時間戳，方便抽新 take。要固定就
`--seed 100`；manifest 會記下來，之後可重現。

**Q：參考圖會不會被新故事覆蓋？**
不會。只有 `test_story3` 這種在 plan 裡寫死 `reference.image` 的舊資料會指向
`refs/<entity>`；新故事預設 `refs/<story.name>/<entity>`。要強制共用就自己填
`reference.image`。

**Q：t2v 幹嘛還要參考圖？**
t2v 不把圖送進模型，但參考圖是「外觀錨點」：寫 prompt 時拿它對照，角色才不會每段換臉。
要真的把圖綁進渲染，那段改用 `.r2v.txt`（`<Picture N>`），或 `--first-frame` 做 i2v。

**Q：`concat` 後聲音畫面不同步？**
先用 `--reencode`。串流複製要求每段 codec/時間基一致；只要有一段是別台機器或別版模型輸出，
接點就可能漂。`--reencode` 會統一成 24 fps、AAC 48 kHz 立體聲。

**Q：字幕某一詞被拆成兩行？**
把詞加進 `story.json` 的 `subtitles.protect`（或暫時 `--protect 詞A,詞B`）。
換行器會在 30%–70% 之間找分數最高的切點，保護詞被切開會重扣分。

**Q：`audit_renders` 說沒有輸出，但 ComfyUI 上跑完了？**
`/history` 可能已被清除，或 job 是用別的 client 送出。重新用 `render_segment --async`
送一次即可；manifest 以最新送出的 `prompt_id` 為準。

**Q：Windows 主控台中文變亂碼？**
那是 PowerShell 的顯示編碼，不是檔案內容。檔案一律 UTF-8（無 BOM）。要正常顯示先跑
`chcp 65001`，或把工具的 JSON 輸出導到檔案再開。
