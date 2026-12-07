---
name: tela (MiniMax-H3)
description: 安裝與操作 sfumato-ai/tela（MiniMax-H3 的純 C++20/CUDA 推論引擎）。含 Windows/Linux 預編譯安裝、NVFP4/INT4 權重下載、tela doctor 驗證，以及 tela render 產生 16 MP 靜圖、Ref2VA 換臉/換角影片、FL2VA 文生影片加語音、長影片視窗、inpaint/facefix、refmod/storyboard，和 tela serve 的 OpenAI 相容 API。當使用者提到 tela、MiniMax-H3、H3-Image、Ref2VA、FL2VA、NVFP4、Viggle Remake，或要安裝／使用本機影片與影像生成引擎時使用。
---

# tela — MiniMax-H3 本機推論引擎

單一二進位（`tela.exe` / `tela`）跑 MiniMax-H3 家族：`Ref2VA`（參考圖＋參考影片換角）、`FL2VA`（文生影片＋語音、首尾關鍵幀）、`MiniMax-H3-Image`（原生 16.82 MP 靜圖）、`pi-H3`（免 decoder）、`Viggle Remake`。零 Python、零節點連線。

**硬體前提（只有這些能跑）**：NVIDIA RTX 30 / 40 / 50 系列 — `sm_86` / `sm_89` / `sm_120` / `sm_121`（RTX 5090、RTX PRO 6000、DGX Spark）。RTX 20 系（`sm_75`）與 A100/H100（`sm_80`）**不支援**。
**軟體前提**：NVIDIA 驅動支援 CUDA 12.8+（只要驅動，不必裝 CUDA Toolkit）、`ffmpeg` 與 `ffprobe` 在 PATH。

> 所有指令都在 PowerShell 列出；Linux 對應寫法見各節。`<skill>` 代表本技能目錄。

---

## 0. 每次動工前先確認現況

```powershell
tela --version                 # 印出版本與 C ABI
Get-Command ffmpeg, ffprobe    # 兩個都要有
tela doctor --json             # GPU、compute arch、VRAM、串流計畫、模型根目錄、ffmpeg、codec
```

- 找不到 `tela` → 做 §1。
- `doctor` 回報缺模型／缺 text encoder／缺 VAE → 做 §2。
- 模型已就緒：直接進 §4 選配方。

---

## 1. 安裝

### Windows（推薦）

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "<skill>\scripts\install-tela.ps1"
```

腳本會：抓 GitHub Releases 最新版 `tela-windows-x86_64.zip` → 驗 `SHA256SUMS.txt` → 解壓到 `%USERPROFILE%\.local`（得到 `bin\tela.exe`）→ 把 `...\.local\bin` 加進「使用者 PATH」→ 缺 ffmpeg 時嘗試 `winget install Gyan.FFmpeg` → 建立模型目錄樹 → 跑 `tela --version` 與 `tela doctor`。

常用參數：`-Version v0.5.1`（鎖版本）、`-InstallDir D:\tools\tela`、`-SkipFfmpeg`、`-NoPathUpdate`。

### 手動（Windows / Linux 通用）

1. 到 <https://github.com/sfumato-ai/tela/releases> 下載：
   - Windows：`tela-windows-x86_64.zip`
   - Linux：`tela-linux-x86_64.tar.gz`
2. 解壓到安裝目錄。壓縮檔結構固定為 `bin/`、`lib/`、`assets/`、`presets/`、`include/`，二進位在 `bin/`。
3. 把 `<install>/bin` 加進 PATH。
   - Windows 使用者 PATH：`[Environment]::SetEnvironmentVariable("Path", "$env:Path;<install>\bin", "User")`
   - Linux：`export PATH="$HOME/.local/bin:$PATH"`（可寫進 `~/.profile`）
4. 安裝 ffmpeg：`winget install Gyan.FFmpeg` 或 `sudo apt install ffmpeg`。
5. `tela doctor`。

### 從原始碼編譯（可選）

需求 CUDA Toolkit 12.8+、CMake 3.28+、Ninja、Linux 的 `g++-13` 或 Windows 的 MSVC 2022（x64 Native Tools 命令提示字元）：

```bash
cmake -S native -B build -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_CUDA_ARCHITECTURES=native
cmake --build build --parallel && cmake --install build --prefix ~/.local
ctest --test-dir build -L cpu --output-on-failure   # 不需要 GPU
```

要發佈用的 fatbin 就把 `native` 換成 `"86;89;120"`。

### Linux 一鍵

```bash
bash <skill>/scripts/setup-linux.sh          # 安裝 + 建目錄；加 --models 一併抓 NVFP4 權重
```

---

## 2. 下載權重

`tela` **不會自動下載**。檔案查找順序：

1. `--models <dir>` — 嚴格單一根目錄，停用 fallback
2. `$TELA_MODELS`（預設 `~/.tela/models`）— 主要根目錄，也是 `tela refmod` 唯一寫入目標
3. `$COMFYUI_MODELS`（唯讀 fallback；自動找 `~/ComfyUI/models`，Windows 另找 `%USERPROFILE%\Documents\ComfyUI\models`；可指向 `models/`、ComfyUI 根目錄或 Windows Portable 根目錄）

絕對路徑或 `./` 相對路徑會直接載入，不做搜尋。已有 ComfyUI 模型庫的話，把 `COMFYUI_MODELS` 指向它的 `models/`、ComfyUI 根目錄或 Windows Portable 根目錄就能直接沿用；Comfy-Org 的 `minimax_h3_{ref2va,fl2va,image}_pruned_int8_convrot.safetensors` 會被辨識成 `h3 | INT8` 檢查點並自動用 `dit=int8`，官方 `minimax_h3_image_vae_fp16.safetensors` 也會被靜圖流程採用。

`COMFYUI_MODELS` 是環境變數，**已經開著的終端／agent shell 不會自動更新**：設定後若 `tela doctor` 仍顯示 0 個 checkpoint，先在該 shell 執行 `$env:COMFYUI_MODELS = "C:\path\to\ComfyUI-Shared"`（或重開終端）。

注意：ComfyUI 的 `minimax_h3_video_vae_fp16.safetensors` 只能當 encoder，**影片 decode 仍需要 `minimax_h3_video_vae_int8_convrot.safetensors`（2.8 GB，放 `$TELA_MODELS/vae/`）**，否則 render 會在最後報 `video VAE decoder not found`。

### 目錄結構

```text
%TELA_MODELS%\
├─ diffusion_models\   minimax-h3-{ref2va,fl2va,image}-{nvfp4,int4}.safetensors、viggle-remake-*.safetensors
├─ text_encoders\      qwen3vl_32b_minimax_h3_int4 / _nvfp4_awq / _int8_convrot
├─ vae\                minimax_h3_video_vae_int8_convrot、minimax_h3_audio_vae_fp32、ostris_h3_image_vae_fp16
├─ loras\              pika_h3_flex_ref2va*、minimax_h3_fl2v_turbo_8step*、pi_h3_1_5_*
└─ refmods\            tela refmod 產出的可重用 latent
```

### 用腳本抓

```powershell
# 依 GPU 自動選 NVFP4（sm_120/121）或 INT4（sm_86/89）
powershell -NoProfile -ExecutionPolicy Bypass -File "<skill>\scripts\download-models.ps1"

# 指定 profile
... -Profile nvfp4            # Blackwell：12.83 GB ×3 DiT
... -Profile int4             # 通用：11.8 GB ×3 DiT
... -Profile nvfp4 -TextEncoder int4   # 32 GB RAM 機器建議
... -SkipLora -SkipImageVae
... -DryRun                   # 只印指令
```

腳本需要 Hugging Face CLI（`hf` 或 `huggingface-cli`）；都沒有時加 `-AutoInstallCli`，或先 `pip install -U huggingface_hub`。下載先落到暫存目錄，再依 `dit/`、`vae/` 等子路徑歸位到模型根目錄。

### 手動下載（Blackwell NVFP4 組合）

```powershell
$env:TELA_MODELS = "$HOME\.tela\models"
foreach ($d in "diffusion_models","text_encoders","vae","loras","refmods") {
  New-Item -ItemType Directory -Force -Path "$env:TELA_MODELS\$d" | Out-Null
}

# DiT 三件套（各自 12.83 GB）
hf download sfumato-ai/MiniMax-H3-NVFP4 `
  dit/minimax-h3-ref2va-nvfp4.safetensors `
  dit/minimax-h3-fl2va-nvfp4.safetensors `
  dit/minimax-h3-image-nvfp4.safetensors `
  --local-dir "$env:TEMP\h3-nvfp4"
Move-Item "$env:TEMP\h3-nvfp4\dit\*.safetensors" "$env:TELA_MODELS\diffusion_models\"

# 文字編碼器：Blackwell 最快是 nvfp4_awq（15.69 GB）；主機 RAM 吃緊改用 int4（14.73 GB）
hf download Comfy-Org/MiniMax-H3 text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors --local-dir "$env:TELA_MODELS"
# 或 hf download sfumato-ai/MiniMax-H3-INT4 text_encoders/qwen3vl_32b_minimax_h3_int4.safetensors --local-dir "$env:TELA_MODELS"

# VAE：Video（INT8 內含完整 encoder）＋ Audio（BigVGAN）＋ 2D Image VAE（靜圖預設）
hf download Comfy-Org/MiniMax-H3 `
  vae/minimax_h3_video_vae_int8_convrot.safetensors `
  vae/minimax_h3_audio_vae_fp32.safetensors --local-dir "$env:TELA_MODELS"
hf download ostris/ostris_h3_image_vae ostris_h3_image_vae_fp16.safetensors --local-dir "$env:TELA_MODELS\vae"

# 6 步 Ref2VA LoRA（Pika-H3-Flex）
hf download Pika-Labs/Pika-H3-Flex comfy/loras/pika_h3_flex_ref2va_comfy_bf16.safetensors --local-dir "$env:TEMP\pika"
Move-Item "$env:TEMP\pika\comfy\loras\*.safetensors" "$env:TELA_MODELS\loras\"
```

通用 INT4 版只要把 repo 換成 `sfumato-ai/MiniMax-H3-INT4`、檔名換成 `*-int4.safetensors`。

**可選**（依需求再加，約 60 GB 已是完整 NVFP4 組合）：

| 用途 | 檔案 | 來源 |
|---|---|---|
| 25 步純 T2V、pi-H3 基底 | `minimax_h3_fl2va_pruned_int8_convrot.safetensors`（21 GB） | `Comfy-Org/MiniMax-H3` → `diffusion_models/` |
| 8 步首尾關鍵幀 | `minimax_h3_fl2v_turbo_8step_v1.0_768p_comfyui_bf16.safetensors` | `Comfy-Org/MiniMax-H3` → `loras/` |
| pi-H3 1.5 免 decoder | `pi_h3_1_5_4step_dwd_adapter_int8_convrot.safetensors` | `Lakonik/pi-H3` → `loras/` |
| Viggle Remake | `viggle-remake-{swap,edit}-nvfp4.safetensors` | `sfumato-ai/Viggle-Remake-NVFP4` → `diffusion_models/` |

### 精度自動選擇（照這個走就不會錯）

| 檢查點 | 自動 `dit=` | Blackwell 可加強 |
|---|---|---|
| `*-int4` | `w4a8`（4-bit 權重、8-bit 啟動） | 需 NVFP4 檢查點才能 `nvfp4` / `nvfp4a8` |
| `*-nvfp4` | `nvfp4` | `--quant dit=nvfp4a8`（品質↑）、`--quant attn=fp4`（速度↑） |
| `*-int8` | `int8` | — |

- attention：Ada/Blackwell 預設 `fp8`，Ampere 預設 `int8`。
- text encoder：Blackwell 依序挑 `nvfp4_awq` → `nvfp4` → `int4` → `int8` → `bf16`；Ampere/Ada 挑 `int4` → `int8` → `bf16`。
- **禁用** `dit=w4a4`、`vae-video-dec=int4`（Blackwell 直接拒絕）。

---

## 3. 驗證安裝

```powershell
tela doctor
```

要看到：GPU 名稱、compute arch（`sm_120` 等）、VRAM、VRAM 串流計畫、模型根目錄與找到的檔案、`ffmpeg`/`ffprobe`、`codec_gazer`。缺模型不算安裝失敗，只是還不能 render。

最小煙霧測試（約 1–2 秒，任何 NVFP4 影像檢查點都可）：

```powershell
tela render --checkpoint minimax-h3-image-nvfp4.safetensors --spark on `
  --size 736x1024 --seed 42 `
  --prompt "A red ceramic cup on a wooden table, soft window light." -o smoke.png
```

成功會產出 PNG 並印出階段耗時；HUD 預覽用 Kitty/ANSI，保持預設 `--preview auto`。

---

## 4. 使用方式

共同規則先記住：
- `--frames` 只能是 `1`（靜圖）或 `17k+5`：`5, 22, 39, 56, 73, 90, 124, 141, 243, 362…`，其他值向上取整。
- `WxH` 必須是 32 的倍數；`--size 0.92mp` 是預設。
- 指定 `--checkpoint` 會跳過 `presets/default.txt`，所以影片與 ≥8 MP 靜圖**要自己補 `--spark on`**。
- 4-bit 檢查點上的 LoRA 必須用 `:branch`。

### 4.1 靜圖（16.82 MP 原生 / 4–8 MP）

```powershell
# 16 MP，零樣本臉部參考（<Picture 1>）
tela render --checkpoint minimax-h3-image-nvfp4.safetensors --spark on `
  --ref face.png:640x768 --size 3552x4736 --seed -1 `
  --prompt "Candid 35mm direct-flash portrait of the woman from <Picture 1> in Milan." `
  -o portrait_16mp.png

# 純文生圖：省略 --ref；4–8 MP 用 Ref2VA 檢查點
tela render --checkpoint minimax-h3-ref2va-nvfp4.safetensors --spark on `
  --sampler euler --steps 25 --shift 3/3 --size 2432x3328 --seed -1 `
  --prompt "Milanese cafe interior at noon, 35mm film." -o still_4mp.png
```

副檔名 `.png/.jpg/.jpeg/.webp` 會自動 `--frames 1`、關閉音訊、預設 `--image-vae auto`（優先 Ostris 2D VAE，避免 16 px 接縫）。

### 4.2 Ref2VA 換角（核心用法）

```powershell
tela render --checkpoint minimax-h3-ref2va-nvfp4.safetensors --spark on `
  --lora pika_h3_flex_ref2va_comfy_bf16.safetensors:1.0:branch `
  --ref sheet.png:0.92mp --ref guide.mp4 --audio forced --seed 1489 `
  --prompt '@swap_prompt.txt' -o swap.mp4
```

- `--ref` 可重複：圖片 → `<Picture 1..N>`，影片 → `<Video 1..K>`（最多 16），音檔 → `<Audio 1..J>`。
- 省略 `--size` 時會依 guide 自動決定；`--audio forced` 沿用 guide 音軌，`generate` 重新生成，`none` 靜音。
- 6 步蒸餾配方（Pika LoRA）不需要 `--steps`；改跑 25 步基底時加 `--sampler euler --steps 25 --shift 6/3`。
- 想再快：`--ref-cache auto`（DnA）、`--ref-tokens codec`（CodecOPSD）、`--step-cache tea`。

### 4.3 多圖 / 多影片融合

```powershell
tela render --checkpoint minimax-h3-ref2va-nvfp4.safetensors --spark on `
  --lora pika_h3_flex_ref2va_comfy_bf16.safetensors:1.0:branch `
  --ref sheet.png:0.92mp --ref v1.mp4 --ref v2.mp4:0.23mp `
  --size 1312x736 --frames 107 --seed 1489 `
  --prompt '@multi_video_prompt.txt' -o multi.mp4
```

多影片預設 `--audio generate`，各段原聲會當 `<Audio 1..J>` 注入。每段可用 `:0.23mp` / `:WxH` 控制參考解析度。

### 4.4 文生影片、語音、關鍵幀、pi-H3

```powershell
# 25 步基底 T2V + 語音（Spark + TeaCache）
tela render --checkpoint minimax-h3-fl2va-nvfp4.safetensors --spark on `
  --spark-topk 0.15 --spark-warmup 0.12 --step-cache tea --step-cache-thresh 0.30 `
  --sampler euler --cfg 1.0 --steps 25 --shift 6/3 `
  --size 736x1312 --frames 362 --audio generate --seed -1 `
  --prompt '@speech_15s_prompt.txt' -o t2v.mp4

# 首尾關鍵幀（同一個檔案 = 無縫循環；都不給 = T2V）
tela render --checkpoint minimax-h3-fl2va-nvfp4.safetensors --spark on `
  --first-frame start.png --last-frame end.png --frames 124 --audio generate --seed 42 `
  --prompt "Smooth handheld transition as she raises the bottle toward the camera." `
  -o transition.mp4

# 8 步 Turbo（需要 FL2VA INT8 基底 + turbo LoRA + 固定 knots）
tela render --checkpoint minimax_h3_fl2va_pruned_int8_convrot.safetensors --spark on `
  --lora minimax_h3_fl2v_turbo_8step_v1.0_768p_comfyui_bf16.safetensors:1.0 `
  --sampler euler --cfg 1.0 --shift 6/3 `
  --knots 1.0,0.976744,0.947368,0.909091,0.857143,0.782609,0.666667,0.461538,0.0 `
  --frames 124 --audio generate --seed 42 --prompt '@prompt.txt' -o turbo.mp4

# pi-H3 1.5：4 步、免 Video VAE（直接輸出像素）
tela render --checkpoint minimax_h3_fl2va_pruned_int8_convrot.safetensors --spark on `
  --sampler piflow --steps 4 --shift 12/3 --cfg 1.0 `
  --dwd-adapter pi_h3_1_5_4step_dwd_adapter_int8_convrot.safetensors `
  --width 1280 --height 736 --frames 73 --audio generate --seed 3003 `
  --prompt "Golden-hour Amalfi Coast villas, ocean surf audio." -o pih3.mp4
```

### 4.5 長影片（10–60 秒以上）

單次 attention 的 VRAM 隨長度平方成長；用重疊時序視窗把峰值壓平：

```powershell
tela render --checkpoint minimax-h3-fl2va-nvfp4.safetensors --spark on `
  --sampler euler --cfg 1.0 --steps 25 --shift 6/3 `
  --size 576x1024 --frames 243 --audio generate `
  --window-frames 124 --window-overlap 39 --window-blend warmup:4:5 --window-rope local `
  --prompt "Beat 1 ... || Beat 2 ... " -o long.mp4
```

| `--window-blend` | 行為 | 適用 |
|---|---|---|
| `warmup[:steps[:carry]]` | 先做 N 步序列 warm-up 再並行 MultiDiffusion，`carry` 預設 5 幀 | **10–30 秒首選**，`warmup:4:5` 幾乎零額外成本、接縫明顯較穩 |
| `average` | 平行 MultiDiffusion，重疊區平均 | 有 `--ref guide.mp4` 的引導式 V2V |
| `pin[:carry]` | 重疊區凍結為乾淨歷史（mask=0） | 無引導的長對話 |
| `auto` | T2V/I2V → `pin`；引導 V2V → `average` | 不確定時 |

分鏡節拍用 ` || `（多行安全）或 ` | ` 切開；`--window-rope local` 每個視窗重置時間座標，`global` 保持連續。

### 4.6 局部重繪（inpaint）與 `--facefix`

遮罩規則：**灰階亮度**（`0.299R+0.587G+0.114B`，**不看 alpha**）。白 `255` = 重繪，黑 `0` = 保留，灰 = 柔邊（自動啟用 Differential Diffusion）。修飾子：`:invert`、`:grow=N`、`:feather=N`。

```powershell
# 影片換外套，保留原音
tela render --checkpoint minimax-h3-ref2va-nvfp4.safetensors --spark on `
  --lora pika_h3_flex_ref2va_comfy_bf16.safetensors:1.0:branch `
  --canvas scene.mp4 --mask jacket_mask.mp4:grow=8:feather=12 `
  --denoise 0.85 --diff-diffusion auto --audio scene.mp4 --seed 42 `
  --prompt "Replace the jacket with a tailored crimson velvet coat matching scene lighting." `
  -o inpaint.mp4

# 臉部高細節：裁切放大重繪再貼回
tela render --checkpoint minimax-h3-ref2va-nvfp4.safetensors --spark on `
  --lora pika_h3_flex_ref2va_comfy_bf16.safetensors:1.0:branch `
  --canvas portrait.png --mask face_mask.png:grow=16:feather=12 --facefix `
  --denoise 0.65 --ref face_sheet.png:0.92mp --seed 42 `
  --prompt "Sharp natural skin texture and eyes matching <Picture 1>." `
  -o portrait_facefix.png
```

### 4.7 RefMod 與分鏡（storyboard）

把參考素材預編碼成 `.safetensors` latent，之後 0 ms 重複使用（可跨長寬比）：

```powershell
tela refmod --ref face.png:1mp --concept character --retention fully_preserved `
  --description "Young woman with dark brown hair" -o dama

tela render --checkpoint minimax-h3-ref2va-nvfp4.safetensors --spark on `
  --lora pika_h3_flex_ref2va_comfy_bf16.safetensors:1.0:branch `
  --refmod dama:1.0:1 --size 736x1024 --audio generate --seed 42 `
  --shots '@storyboard.json' -o story.mp4
```

`storyboard.json` 可為陣列或 `{"shots":[...]}`，單一鏡頭鍵：`prompt`（必填）、`prompt_neg`、`frames`/`seconds`、`seed`、`cfg`、`refmod`、`ref`、`first_frame`（`"prev"|"chain"|path|"none"`）、`last_frame`、`chain`。多鏡頭共用同一個暖機引擎，最後串接成 `-o`。

### 4.8 `tela serve`（OpenAI 相容 API）＋ ComfyUI 節點

要跑 2 次以上就開伺服器，權重、codec、Qwen3-VL KV 前綴快取都保持熱：

```powershell
tela serve --checkpoint minimax-h3-ref2va-nvfp4.safetensors --spark on `
  --lora pika_h3_flex_ref2va_comfy_bf16.safetensors:1.0:branch `
  --listen 127.0.0.1:8765

curl.exe -s http://127.0.0.1:8765/health        # 等到 {"ok":true,"ready":true,...}
curl.exe -s http://127.0.0.1:8765/v1/models

# 同步圖片
curl.exe -s -X POST http://127.0.0.1:8765/v1/images/generations `
  -H "Content-Type: application/json" `
  -d '{"prompt":"Editorial portrait in Milan","size":"1216x1664","seed":42,"response_format":"url"}'

# 非同步影片：POST → 輪詢 → 下載 → DELETE
curl.exe -s -X POST http://127.0.0.1:8765/v1/videos -H "Content-Type: application/json" `
  -d '{"prompt":"Ocean waves at golden hour","size":"736x1024","frames":73,"audio":"generate","seed":42}'

curl.exe -s -X POST http://127.0.0.1:8765/free   # 釋放 VRAM，不關伺服器（約 0.5 秒恢復）
```

契約：`prompt` 傳字面文字（**不吃 `@file`**）、需要明確 `Content-Length`、`seed` 為整數（`-1` 隨機）、`options` 陣列可覆寫引擎設定（`reset`、`device`、`models` 除外）。另有 `/v1/images/edits`（multipart）與 `/v1/models/{id}`。

ComfyUI 薄節點（只用 `urllib`，不必 pip）：把 repo 的 `comfyui/` 連到 `ComfyUI/custom_nodes/tela-comfyui`，得到 `TelaImageRender` / `TelaVideoRender`。

### 4.9 自己量化（`tela quantize`）

```powershell
# DiT + 摺疊 LoRA → INT4（通用）或 NVFP4（Blackwell）
tela quantize --format int4 --in minimax_h3_fl2va_pruned_int8_convrot.safetensors `
  --lora minimax_h3_fl2v_turbo_8step_v1.0_768p_comfyui_bf16.safetensors:1.0 `
  -o fl2va-turbo-int4.safetensors

# 文字編碼器（必須給明確 --in 路徑）
tela quantize --format nvfp4 --in "$env:TELA_MODELS\text_encoders\qwen3vl_32b_minimax_h3_int8_convrot.safetensors" `
  -o "$env:TELA_MODELS\text_encoders\qwen3vl_32b_minimax_h3_nvfp4.safetensors"
```

可選 `--act-scales`、`--hessians`、`--hadamard 16` 降低量化損失。

---

## 5. 硬性規則（違反就會壞或效果差）

1. **`--frames`**：`1` 或 `17k+5`；`--size` 是 32 的倍數。
2. **`--spark on`**：只要指定了 `--checkpoint`，預設 preset（含 Spark）就被跳過，影片與 ≥8 MP 靜圖要自己開。
3. **LoRA 模式**：`file[:強度[:fold|branch|ref]]`；4-bit 檢查點一律 `:branch`，`:fold` 只支援 INT8/BF16。不要寫 `--lora none --lora <file>` 這種冗餘。
4. **排程**：6 步 LCM 不可配 `--lora none`；25 步基底用 `--sampler euler --steps 25 --shift 6/3`（影片）或 `3/3`（靜圖），不要手抄 26 個 knots。
5. **Prompt 閘門**：Ref2VA 與多參考不要用一句話。用六段式（`subject_definitions` / `summary` / `retention_analysis` / `detailed_description` / `overall_soundscape` / `non_diegetic_music`），存檔後 `--prompt @file`。詳見 `references/prompts.md`。
6. **語音**：任何台詞都要逐字寫在 `<d>[Language] ...</d>` 並標 `(S1)`／`(S2)`，否則會生成亂語。語言標籤要與實際台詞一致。
7. **`--preview`**：永遠不要傳 `--preview off`。
8. **`--prompt-neg`** 只在 `--cfg > 1.0` 時生效。
9. **量化**：不用 `dit=w4a4`、`vae-video-dec=int4`。
10. **輸出**：省略 `-o` 會存到 `$TELA_OUTPUT_DIR`（`~/tela-output`），不覆蓋既有檔（除非 `TELA_OVERWRITE=1`）。`.mp4` 用 `libx264`，`--crf 16` 預設。

---

## 6. 本機建議（RTX 5060 Ti 16 GB / RAM 32 GB）

- 首選 **NVFP4**（`*-nvfp4.safetensors`，12.8 GB，sm_120）：`--vram-budget auto` 會讓 50 層 DiT 全留顯卡，不需要 6–8 GB 串流。品質不夠時 `--quant dit=nvfp4a8`；追速度 `--quant attn=fp4`。
- 沿用 ComfyUI 的 **INT8 檢查點**（19.5 GB）也能跑，但 16 GB 卡會自動串流（實測只常駐 26–27/50 層，冷載入 12–19 秒），速度低於 NVFP4。
- 文字編碼器用 `int4`（14.73 GB）或 `nvfp4_awq`（15.69 GB）差別不大；真正的瓶頸是**主機 RAM**：兩者都要 pin 約 15 GB。32 GB 機器若同時開 ComfyUI／瀏覽器／Slack，會出現 `pinned_alloc_failed`，prompt encode 從 <1 秒掉到 3–4 分鐘（實測 239 秒）。先關掉大戶，或加 RAM；RAM ≥ 48 GB 再考慮長駐 `tela serve`。
- 長度建議：
  - 0.92 MP、73 幀（約 3 秒）單窗順跑。
  - 124 幀（約 5.2 秒）是單窗邊界；再長就用 `--window-frames 124 --window-overlap 39 --window-blend warmup:4:5`。
  - 16.82 MP 靜圖走 Image 檢查點，峰值約 14 GB，16 GB 卡剛好；若 OOM 先關掉桌面程式、再降 `--size`。
- OOM 的降級順序：`--size 0.7mp` → `--window-frames 90 --window-overlap 22` → `--vram-budget 12gb` → 縮短 `--frames` 或關掉其他吃 VRAM 的程式。
- 32 GB RAM 下不要同時跑 `tela serve` 與別的大記憶體程式。

---

## 7. 疑難排解

| 症狀 | 處理 |
|---|---|
| `tela` 不是命令 | PATH 沒生效，重開終端機；或直接用 `%USERPROFILE%\.local\bin\tela.exe` |
| `driver does not support CUDA 12.8` | 更新 NVIDIA 驅動（Studio/Game Ready 均可） |
| `unsupported compute capability` | 你的卡不是 RTX 30/40/50；`sm_75`/`sm_80` 不支援 |
| `model not found: X` | 檔案不在任何根目錄；確認 `TELA_MODELS`，或改用絕對路徑／`--models` |
| `doctor` 顯示 0 個 checkpoint 但模型明明存在 | `COMFYUI_MODELS` 沒進到這個 shell；`$env:COMFYUI_MODELS="..."` 後重跑，或重開終端 |
| `text encoder not found` | `text_encoders/` 內檔名要完全一致；`int4` 檔不能用 `-nvfp4` 檢查點假裝 |
| `video VAE decoder not found` | 影片 decode 需要 `minimax_h3_video_vae_int8_convrot.safetensors`（2.8 GB）在 `$TELA_MODELS/vae/`；ComfyUI 的 fp16 版只是 encoder |
| prompt encode 要好幾分鐘 | log 有 `text_d2h_fallback … pinned_alloc_failed` 就是主機 RAM 不足；關掉 ComfyUI／瀏覽器／Slack，或加 RAM |
| OOM | 見 §6 降級順序；先關掉其他吃 VRAM 的程式 |
| 生成語音是亂碼 | 台詞沒寫進 `<d>[語言]…</d>`，或語言標籤與文字不符 |
| 換臉完全沒換 | prompt 太短（要六段式）、LoRA 沒加 `:branch`、`--ref` 順序對不上 `<Picture N>` |
| 影片有接縫／鬼影 | 用 `--window-blend warmup:4:5`，或加大 `--window-overlap` |
| 產出檔案被跳過 | 同名檔已存在；改 `-o` 或設 `TELA_OVERWRITE=1` |
| `ffmpeg` 找不到 | 裝好後要重開終端機；`ffprobe` 也要在 PATH |
| `tela: ffprobe: CreateProcessW failed (win32 error 2)` | winget 的 `Gyan.FFmpeg` 裝在 `%LOCALAPPDATA%\Microsoft\WinGet\Packages\Gyan.FFmpeg_*\ffmpeg-*-full_build\bin`，**不會**加進 `WinGet\Links` 也不在 PATH。把那個 `bin` 目錄加進啟動 tela 的行程 PATH（`$env:Path = "…\bin;" + $env:Path`）即可；用 `--ref`／`--first-frame` 時會在探測媒體階段就中止 |
| 想確認目前用哪個精度 | `tela doctor --json`，或看 render 啟動時的 log（會印 `dit=`、`text=`、attention） |

---

## 8. 本技能附帶檔案

| 路徑 | 內容 |
|---|---|
| `scripts/install-tela.ps1` | Windows 安裝：下載/驗雜湊/解壓/PATH/ffmpeg/目錄/doctor |
| `scripts/download-models.ps1` | 依 GPU 抓 NVFP4 或 INT4 權重，含 text encoder、VAE、Pika LoRA |
| `scripts/setup-linux.sh` | Linux 安裝腳本，`--models` 可一併下載權重 |
| `references/prompts.md` | 六段式 prompt 範本、語音規則、多參考對照 |
| `references/flags.md` | 完整旗標、環境變數、模型目錄與精度對照表 |
