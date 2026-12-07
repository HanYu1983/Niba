<#
.SYNOPSIS
  Download MiniMax-H3 weights for tela (NVFP4 or INT4 profile) into the model root.

.DESCRIPTION
  Picks NVFP4 on Blackwell (sm_120/sm_121) and INT4 elsewhere, unless -Profile is given.
  Downloads the three DiT checkpoints, one 4-bit Qwen3-VL text encoder, the video/audio/image
  VAEs and the Pika-H3-Flex Ref2VA LoRA. Files are downloaded into a temporary staging folder
  and then moved into the flat model layout tela expects:

    <Root>\diffusion_models  <Root>\text_encoders  <Root>\vae  <Root>\loras  <Root>\refmods

  Requires the Hugging Face CLI (`hf` or `huggingface-cli`). Use -AutoInstallCli to install
  huggingface_hub with pip when it is missing.

.PARAMETER Profile
  auto | nvfp4 | int4. Default: auto (NVFP4 when compute capability >= 12.0).

.PARAMETER TextEncoder
  auto | int4 | nvfp4. Default: auto (int4 when system RAM < 48 GB, nvfp4_awq above).

.PARAMETER Root
  Model root. Default: $env:TELA_MODELS, else %USERPROFILE%\.tela\models.

.PARAMETER SkipLora
  Skip the Pika-H3-Flex Ref2VA LoRA.

.PARAMETER SkipImageVae
  Skip the Ostris 2D image VAE used for stills.

.PARAMETER AutoInstallCli
  Run `python -m pip install --user -U huggingface_hub` when no CLI is found.

.PARAMETER DryRun
  Print the download commands and destination layout without downloading anything.

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\download-models.ps1

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\download-models.ps1 -Profile nvfp4 -TextEncoder int4
#>
[CmdletBinding()]
param(
  [ValidateSet("auto", "nvfp4", "int4")]
  [string]$Profile = "auto",

  [ValidateSet("auto", "int4", "nvfp4")]
  [string]$TextEncoder = "auto",

  [string]$Root = "",

  [switch]$SkipLora,
  [switch]$SkipImageVae,
  [switch]$AutoInstallCli,
  [switch]$DryRun
)

$ErrorActionPreference = "Stop"

if (-not $Root) {
  $Root = if ($env:TELA_MODELS) { $env:TELA_MODELS } else { Join-Path $env:USERPROFILE ".tela\models" }
}

function Step([string]$msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }
function Ok([string]$msg) { Write-Host "    [ok] $msg" -ForegroundColor Green }
function Warn([string]$msg) { Write-Host "    [!]  $msg" -ForegroundColor Yellow }

function Get-ComputeCap {
  try {
    $raw = & nvidia-smi --query-gpu=compute_cap --format=csv,noheader 2>$null
    if ($LASTEXITCODE -eq 0 -and $raw) {
      $value = ([string](@($raw)[0])).Trim()
      if ($value -match '^\d+\.\d+$') { return [double]$value }
    }
  }
  catch { }
  try {
    $names = & nvidia-smi --query-gpu=name --format=csv,noheader 2>$null
    if ($LASTEXITCODE -eq 0 -and $names) {
      $name = [string](@($names)[0])
      if ($name -match 'RTX\s*50\d0|PRO\s*6000|DGX|Blackwell') { return 12.0 }
      if ($name -match 'RTX\s*40\d0') { return 8.9 }
      if ($name -match 'RTX\s*30\d0') { return 8.6 }
    }
  }
  catch { }
  return $null
}

function Get-TotalRamGB {
  try { return [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB, 1) }
  catch { return 0 }
}

function Resolve-HfCli {
  if (Get-Command hf -ErrorAction SilentlyContinue) {
    return @{ Exe = "hf"; Args = @() }
  }
  if (Get-Command huggingface-cli -ErrorAction SilentlyContinue) {
    return @{ Exe = "huggingface-cli"; Args = @() }
  }
  if (Get-Command python -ErrorAction SilentlyContinue) {
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "SilentlyContinue"
    try { & python -c "import huggingface_hub.cli.hf" *> $null }
    catch { }
    $ok = ($LASTEXITCODE -eq 0)
    $ErrorActionPreference = $prevEap
    if ($ok) {
      return @{ Exe = "python"; Args = @("-m", "huggingface_hub.cli.hf") }
    }
  }
  return $null
}

# ------------------------------------------------------------------ resolve profile
$cap = Get-ComputeCap
$ramGB = Get-TotalRamGB

if ($Profile -eq "auto") {
  $Profile = if ($cap -and $cap -ge 12.0) { "nvfp4" } else { "int4" }
  if (-not $cap) { Warn "GPU compute capability unknown; defaulting to profile '$Profile'." }
}
if ($Profile -eq "nvfp4" -and $cap -and $cap -lt 12.0) {
  Warn "NVFP4 checkpoints need sm_120/sm_121 (your GPU reports $cap). Use -Profile int4 instead."
}
if ($TextEncoder -eq "auto") {
  if ($Profile -eq "int4") { $TextEncoder = "int4" }
  elseif ($ramGB -ge 48) { $TextEncoder = "nvfp4" }
  else { $TextEncoder = "int4" }
}

Step "Plan"
Write-Host "    GPU compute cap : $(if ($cap) { $cap } else { 'unknown' })"
Write-Host "    System RAM      : $ramGB GB"
Write-Host "    DiT profile     : $Profile"
Write-Host "    Text encoder    : $TextEncoder"
Write-Host "    Model root      : $Root"

# ----------------------------------------------------------------------- job list
$jobs = New-Object System.Collections.Generic.List[object]

if ($Profile -eq "nvfp4") {
  $jobs.Add([pscustomobject]@{
      Repo  = "sfumato-ai/MiniMax-H3-NVFP4"
      Files = @(
        "dit/minimax-h3-ref2va-nvfp4.safetensors",
        "dit/minimax-h3-fl2va-nvfp4.safetensors",
        "dit/minimax-h3-image-nvfp4.safetensors"
      )
      Sub   = "diffusion_models"
    })
}
else {
  $jobs.Add([pscustomobject]@{
      Repo  = "sfumato-ai/MiniMax-H3-INT4"
      Files = @(
        "dit/minimax-h3-ref2va-int4.safetensors",
        "dit/minimax-h3-fl2va-int4.safetensors",
        "dit/minimax-h3-image-int4.safetensors"
      )
      Sub   = "diffusion_models"
    })
}

if ($TextEncoder -eq "nvfp4") {
  $jobs.Add([pscustomobject]@{
      Repo  = "Comfy-Org/MiniMax-H3"
      Files = @("text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors")
      Sub   = "text_encoders"
    })
}
else {
  $jobs.Add([pscustomobject]@{
      Repo  = "sfumato-ai/MiniMax-H3-INT4"
      Files = @("text_encoders/qwen3vl_32b_minimax_h3_int4.safetensors")
      Sub   = "text_encoders"
    })
}

$jobs.Add([pscustomobject]@{
    Repo  = "Comfy-Org/MiniMax-H3"
    Files = @(
      "vae/minimax_h3_video_vae_int8_convrot.safetensors",
      "vae/minimax_h3_audio_vae_fp32.safetensors"
    )
    Sub   = "vae"
  })

if (-not $SkipImageVae) {
  $jobs.Add([pscustomobject]@{
      Repo  = "ostris/ostris_h3_image_vae"
      Files = @("ostris_h3_image_vae_fp16.safetensors")
      Sub   = "vae"
    })
}

if (-not $SkipLora) {
  $jobs.Add([pscustomobject]@{
      Repo  = "Pika-Labs/Pika-H3-Flex"
      Files = @("comfy/loras/pika_h3_flex_ref2va_comfy_bf16.safetensors")
      Sub   = "loras"
    })
}

# -------------------------------------------------------------------------- hf CLI
$cli = Resolve-HfCli
if (-not $cli) {
  if ($DryRun) {
    $cli = @{ Exe = "hf"; Args = @() }
  }
  elseif ($AutoInstallCli) {
    if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
      throw "Python is required for -AutoInstallCli. Install Python 3.10+ first."
    }
    Step "Installing huggingface_hub"
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try { & python -m pip install --user -U huggingface_hub }
    finally { $ErrorActionPreference = $prevEap }
    if ($LASTEXITCODE -ne 0) { throw "pip install --user -U huggingface_hub failed with exit code $LASTEXITCODE" }
    $cli = Resolve-HfCli
    if (-not $cli) { throw "huggingface_hub was installed but no CLI was found. Open a new terminal and retry." }
  }
  else {
    throw "Hugging Face CLI not found. Run: python -m pip install -U huggingface_hub   (or re-run with -AutoInstallCli)"
  }
}
Ok "using $($cli.Exe) $($cli.Args -join ' ')"

# ---------------------------------------------------------------------- downloader
function Invoke-Job($job) {
  $destDir = Join-Path $Root $job.Sub
  if (-not $DryRun) { New-Item -ItemType Directory -Force -Path $destDir | Out-Null }

  $needed = @()
  foreach ($file in $job.Files) {
    $leaf = Split-Path $file -Leaf
    $dest = Join-Path $destDir $leaf
    if ((Test-Path $dest) -and ((Get-Item $dest).Length -gt 1MB)) {
      Write-Host "    exists, skip: $leaf"
      continue
    }
    $needed += $file
  }
  if ($needed.Count -eq 0) { return }

  Write-Host "`n--- $($job.Repo) -> $($job.Sub) ($($needed.Count) file(s))" -ForegroundColor White

  $argv = @()
  $argv += $cli.Args
  $argv += @("download", $job.Repo)
  $argv += $needed
  $argv += @("--local-dir", "<stage>")

  if ($DryRun) {
    Write-Host ("    " + $cli.Exe + " " + ($argv -join " "))
    foreach ($file in $needed) {
      Write-Host ("    -> " + (Join-Path $destDir (Split-Path $file -Leaf)))
    }
    return
  }

  $stage = Join-Path $env:TEMP ("tela-models-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
  New-Item -ItemType Directory -Force -Path $stage | Out-Null
  $argv = @()
  $argv += $cli.Args
  $argv += @("download", $job.Repo)
  $argv += $needed
  $argv += @("--local-dir", $stage)

  try {
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try { & $cli.Exe @argv }
    finally { $ErrorActionPreference = $prevEap }
    if ($LASTEXITCODE -ne 0) { throw "hf download exited with $LASTEXITCODE for $($job.Repo)" }

    foreach ($file in $needed) {
      $leaf = Split-Path $file -Leaf
      $src = Join-Path $stage ($file -replace '/', [IO.Path]::DirectorySeparatorChar)
      if (-not (Test-Path $src)) {
        $found = Get-ChildItem -Path $stage -Recurse -Filter $leaf -File | Select-Object -First 1
        if ($found) { $src = $found.FullName }
      }
      if (-not (Test-Path $src)) { throw "downloaded file not found: $file" }

      $dest = Join-Path $destDir $leaf
      Move-Item -Path $src -Destination $dest -Force
      Ok ("{0}  {1:N1} GB" -f $leaf, ((Get-Item $dest).Length / 1GB))
    }
  }
  finally {
    Remove-Item -Path $stage -Recurse -Force -ErrorAction SilentlyContinue
  }
}

Step "Downloading weights"
foreach ($job in $jobs) { Invoke-Job $job }

# ------------------------------------------------------------------------ summary
Step "Summary"
if ($DryRun) {
  Write-Host "    dry run only - nothing was downloaded"
}
else {
  foreach ($sub in @("diffusion_models", "text_encoders", "vae", "loras")) {
    $dir = Join-Path $Root $sub
    if (-not (Test-Path $dir)) { continue }
    $files = @(Get-ChildItem -Path $dir -Filter "*.safetensors" -File -ErrorAction SilentlyContinue)
    $size = ($files | Measure-Object -Property Length -Sum).Sum
    if (-not $size) { $size = 0 }
    Write-Host ("    {0,-16} {1,2} file(s)  {2,6:N1} GB" -f $sub, $files.Count, ($size / 1GB))
  }
}
Write-Host ""
Write-Host "Next: tela doctor    (then see SKILL.md section 4 for render recipes)" -ForegroundColor Green
