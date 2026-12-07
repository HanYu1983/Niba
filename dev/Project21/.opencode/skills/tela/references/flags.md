# tela 旗標／環境變數速查

完整說明見上游 [`docs/cli.md`](https://github.com/sfumato-ai/tela/blob/main/docs/cli.md)。

## 子命令

| 指令 | 用途 |
|---|---|
| `tela render [flags]` | 產生影片／靜圖；`--request req.safetensors -o latent.safetensors` 可只算 latent |
| `tela refmod --ref path[:size] ... -o name` | 把參考素材預編碼成 `refmods/<name>.safetensors` |
| `tela serve [--listen host:port]` | OpenAI 相容 HTTP 伺服器（常駐、暖機） |
| `tela doctor [--json] [--device N] [--models dir]` | 檢查 GPU、VRAM、模型、ffmpeg、codec |
| `tela quantize --in ckpt -o out.safetensors` | DiT／文字編碼器量化成 INT4 或 NVFP4 |
| `tela --version` | 版本與 C ABI |

## render 常用旗標

| 旗標 | 預設 | 可用值／備註 |
|---|---|---|
| `--checkpoint` | 無（改用 preset） | 指定後跳過 `presets/default.txt`，記得補 `--spark on` |
| `--preset` | `default` | `viggle-remake` 會設好 remake／LoRA none／euler／6 步 knots／audio forced／0.38mp／keyframe-until 0.9／spark on |
| `--models` | 多根目錄 | 嚴格單一根目錄，停用 ComfyUI fallback |
| `--ref path[:size]` | 無（可重複） | 圖 → `<Picture 1..N>`（`:WxH` 或 `:Xmp`）；影片 → `<Video 1..K>`（最多 16）；音檔 → `<Audio 1..J>` |
| `--refmod spec` | 無 | `name\|path[:strength[:copies]]`；`strength` 0–1、`copies` 1–10；`none`/`off` 清除 |
| `--shots @file` | 關 | storyboard JSON（陣列或 `{"shots":[...]}`） |
| `--canvas` / `--mask` | 關 | 局部重繪；mask 用 RGB 亮度，白=改、黑=保留、灰=柔邊；`:invert`、`:grow=N`、`:feather=N` |
| `--denoise` | `1.0` | `(0,1]`，inpaint 常用 0.6–0.9 |
| `--diff-diffusion` | `auto` | `auto\|on\|off`（灰階 mask 自動啟用） |
| `--facefix` | 關 | 依 mask 邊界裁切、高細節重繪、貼回 `--canvas` |
| `--first-frame` / `--last-frame` | 關 | FL2VA；`--frames >= 5`；與 `--ref` 影像/影片互斥；同一檔＝循環 |
| `--remake` / `--pins` / `--keyframe-until` | `off` / 空 / `0.0` | Viggle Remake；`--pins 12,184` 把 `--ref` 釘在指定幀 |
| `--prompt` / `--prompt-neg` | 必填 / 空 | `@file` 只限 CLI；負面提示需 `--cfg > 1.0` |
| `--size` | `0.92mp` | 或 `--width`/`--height`；必須 32 的倍數 |
| `--frames` | `73`（guide 或 `1`） | `1` 或 `17k+5`（5, 22, 39, 56, 73, 90, 124, 141, 243, 362…） |
| `--seed` | `0` | `-1` 隨機 |
| `--audio` | `forced` | `forced\|generate\|none\|<path>`；多影片預設 `generate` |
| `--sampler` / `--steps` / `--knots` | `lcm` / 依排程 / Pika | `lcm\|euler\|piflow`；25 步基底用 `euler --steps 25`；`--knots` 覆蓋 `--shift` |
| `--cfg` / `--shift` | `1.0` / `12/3` | `--shift` 格式 `video/audio`：FL2VA `6/3`、靜圖 `3/3` |
| `--quant part=type` | 依檢查點自動 | `dit=bf16\|int8\|w4a4\|w4a8\|nvfp4\|nvfp4a8`、`attn=fp4\|fp8\|int8`、`attn-dense`、`attn-sparse`、`vae-video-enc=int8\|fp16`、`vae-video-dec=int8\|int8:bf16\|int4`、`text=auto\|int8\|int4\|w4a8\|nvfp4\|nvfp4a8` |
| `--lora` | preset 提供 | `file[:strength[:fold\|branch\|ref]]\|none`；4-bit 檢查點必須 `:branch` |
| `--spark` / `--spark-topk` / `--spark-warmup` | `off`/`0.2`/`0.2` | 指定 checkpoint 後要手動 `--spark on`；另有 `--spark-min-rows 12288`、`--spark-tau 1.0` |
| `--step-cache` / `--step-cache-thresh` | `off` / `0.22` | `off\|reuse\|tea\|taylor\|reuse+tea\|reuse+taylor` |
| `--cuda-graph` | `off` | `off\|on\|auto` |
| `--ref-tokens` / `--ref-cache` / `--ref-mask` / `--ref-vlm-drop` | `full`/`off`/`off`/`on` | `--ref-tokens full\|codec[:drop\|threshold]\|pcrg[:drop[:sigma]]`；`--ref-cache off\|auto\|dna\|dna:<steps>` |
| `--vram-budget` / `--gpu-limit` / `--qkv-chunk` | `auto`/`100`/`auto` | `auto\|6gb..24gb\|<N>mb|<N>gb`；`--gpu-limit 10..100[%]\|off\|auto`；`--qkv-chunk auto\|off\|<mult-64>` |
| `--window-frames` / `--window-overlap` / `--window-blend` / `--window-rope` | `0`/`0`/`auto`/`local` | `auto\|average\|pin[:carry]\|warmup[:steps[:carry]]`；`local\|global` |
| `--image-vae` / `--dwd-adapter` | `auto` / 關 | `auto\|off\|path`；pi-H3 用 `--dwd-adapter` |
| `--encode-cache` / `--preload-codecs` / `--preview` / `--device` | `on`/`off`(`on` in serve)/`auto`/`0` | 不要傳 `--preview off`；`--text-encoder`、`--video-vae`、`--video-vae-decode`、`--audio-vae`、`--tokenizer`、`--capture-hessians` |
| `--crf` / `--pix-fmt` | `16` / `yuv420p` | `0..51`（越低越清晰）；`yuv420p\|yuv444p` |
| `-o` / `--name` | 自動 | 省略時存到 `$TELA_OUTPUT_DIR`；同名不覆蓋（`TELA_OVERWRITE=1` 才覆蓋） |

## 環境變數（旗標優先）

| 變數 | 預設 | 說明 |
|---|---|---|
| `TELA_MODELS` | `~/.tela/models` | 主要模型根目錄、`tela refmod` 唯一寫入位置 |
| `COMFYUI_MODELS` | `~/ComfyUI/models` | 唯讀 fallback；可指向 `models/`、ComfyUI 根或 Windows Portable 根；`off` 停用 |
| `TELA_CACHE` | `~/.cache/h3` | 暫存／快取 |
| `TELA_OUTPUT_DIR` | `~/tela-output` | 未給 `-o` 時的輸出位置 |
| `TELA_OUTPUT_NAME` | 自動 | 輸出檔名樣式 |
| `TELA_OVERWRITE` | 未設 | `1` 允許覆蓋 |
| `TELA_CRF` | `16` | 影片品質 |
| `TELA_VRAM_BUDGET` / `TELA_GPU_LIMIT` | `auto` / `100` | 對應旗標 |
| `TELA_PRELOAD_CODECS` | `off`（serve 為 `on`） | 預載編解碼器 |
| `TELA_PREVIEW_PROTO` | `auto` | `auto\|kitty\|ansi` |
| `NO_COLOR` | 未設 | 關閉彩色輸出 |

## 模型目錄與精度

```text
$TELA_MODELS/
├─ diffusion_models/  minimax-h3-{ref2va,fl2va,image}-{nvfp4,int4}.safetensors
│                     minimax_h3_fl2va_pruned_int8_convrot.safetensors（可選 21 GB 基底）
│                     viggle-remake-{swap,edit}-*.safetensors（可選）
├─ text_encoders/     qwen3vl_32b_minimax_h3_int4 / _nvfp4_awq / _int8_convrot
├─ vae/               minimax_h3_video_vae_int8_convrot、minimax_h3_audio_vae_fp32、
│                     ostris_h3_image_vae_fp16（靜圖預設）、minimax_h3_image_vae_fp16（fallback）
├─ loras/             pika_h3_flex_ref2va_*、minimax_h3_fl2v_turbo_8step_*、pi_h3_1_5_*
└─ refmods/           tela refmod 產出
```

| 檢查點 | 大小 | 自動精度 | 適用 |
|---|---:|---|---|
| `minimax-h3-ref2va-int4` | 11.77 GB | `dit=w4a8` | sm_86/89/120/121：換角、I2V、4 MP 靜圖 |
| `minimax-h3-fl2va-int4` | 11.78 GB | `dit=w4a8` | T2V＋語音、首尾幀；24 GB 上可 50/50 常駐到 25 秒 |
| `minimax-h3-image-int4` | 11.79 GB | `dit=w4a8` | 8–16 MP T2I／`--ref` |
| `minimax-h3-*-nvfp4` | 12.83 GB | `dit=nvfp4` | Blackwell；可 `nvfp4a8`／`attn=fp4` |
| `minimax_h3_fl2va_pruned_int8_convrot` | 21 GB | `dit=int8` | 25 步純 T2V、Turbo LoRA、pi-H3 基底 |
| `viggle-remake-{swap,edit}-*` | 11.78/12.83 GB | 同系列 | `--preset viggle-remake` |

VRAM 串流：`--vram-budget auto` 在 ≥16 GB 時全部 50 層留在顯卡；`12gb`（36/50 常駐）、`8gb`（17–20/50）、`6gb`（0–9/50，micro-batch VAE，峰值約 5.5 GiB）。6–8 GB 需要 32–64 GB 主機 RAM 且必須用 INT4 `w4a8`。

## tela serve 端點

| 方法／路徑 | 說明 |
|---|---|
| `GET /health` | `{"ok":true,"ready":true,...}`，暖機完成再送工作 |
| `GET /v1/models`、`GET /v1/models/{id}` | 列出檢查點 |
| `POST /v1/images/generations` | 同步出圖；`response_format: b64_json \| url` |
| `GET /v1/images/{id}/content` | 取 `url` 模式的圖 |
| `POST /v1/images/edits` | multipart 或 JSON（`image`/`images`/`ref`，`mask` 設 ref_mask） |
| `POST /v1/videos` | 非同步；JSON `refs` 或 multipart 可重複 `video`/`ref[]` |
| `GET /v1/videos/{id}` | 輪詢到 `status == "completed"` |
| `GET /v1/videos/{id}/content` | 下載 MP4 |
| `DELETE /v1/videos/{id}` | 清掉工作 |
| `POST /free` | 釋放 VRAM 不關伺服器（約 0.5 秒恢復） |
| `POST /render` | 已棄用的相容 shim |

契約：`prompt` 只吃字面文字（不吃 `@file`）、必須有明確 `Content-Length`（不接受 chunked）、`seed` 是整數、`options` 陣列可覆寫引擎設定但拒絕 `reset`／`device`／`models`。
