<#
.SYNOPSIS
  Install the tela (sfumato-ai/tela) prebuilt Windows binary and check the environment.

.DESCRIPTION
  Downloads tela-windows-x86_64.zip from GitHub Releases (latest by default), verifies it
  against SHA256SUMS.txt when available, extracts it into the install directory (the archive
  contains bin/, lib/, assets/, presets/, include/), adds <install>\bin to the user PATH,
  installs ffmpeg via winget when missing, creates the TELA_MODELS folder tree, then runs
  `tela --version` and `tela doctor`.

.PARAMETER Version
  Release tag to install, e.g. v0.5.1. Default: latest.

.PARAMETER InstallDir
  Install root. Default: %USERPROFILE%\.local  (binary lands in <InstallDir>\bin\tela.exe).

.PARAMETER ModelsDir
  Model root to create. Default: $env:TELA_MODELS, else %USERPROFILE%\.tela\models.

.PARAMETER SkipFfmpeg
  Do not try to install ffmpeg.

.PARAMETER NoPathUpdate
  Do not modify the user PATH.

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-tela.ps1

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-tela.ps1 -Version v0.5.1 -InstallDir D:\tools\tela
#>
[CmdletBinding()]
param(
  [string]$Version = "latest",
  [string]$InstallDir = (Join-Path $env:USERPROFILE ".local"),
  [string]$ModelsDir = "",
  [switch]$SkipFfmpeg,
  [switch]$NoPathUpdate
)

$ErrorActionPreference = "Stop"
$ApiBase = "https://api.github.com/repos/sfumato-ai/tela/releases"
$Headers = @{ "User-Agent" = "opencode-tela-skill" }

function Step([string]$msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }
function Note([string]$msg) { Write-Host "    $msg" -ForegroundColor Gray }
function Ok([string]$msg) { Write-Host "    [ok] $msg" -ForegroundColor Green }
function Warn([string]$msg) { Write-Host "    [!]  $msg" -ForegroundColor Yellow }

function Invoke-Download([string]$Url, [string]$OutFile) {
  if (Get-Command curl.exe -ErrorAction SilentlyContinue) {
    & curl.exe -fL --retry 3 --progress-bar $Url -o $OutFile
    if ($LASTEXITCODE -ne 0) { throw "curl failed with exit code $LASTEXITCODE for $Url" }
  }
  else {
    $old = $ProgressPreference
    $ProgressPreference = "SilentlyContinue"
    try { Invoke-WebRequest -Uri $Url -OutFile $OutFile -UseBasicParsing }
    finally { $ProgressPreference = $old }
  }
}

function Add-UserPath([string]$Dir) {
  $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
  $parts = @()
  if ($userPath) { $parts = @($userPath -split ";" | Where-Object { $_ -and $_.Trim() }) }
  $already = $parts | Where-Object { $_.TrimEnd('\') -ieq $Dir.TrimEnd('\') } | Select-Object -First 1
  if ($already) { Ok "already on user PATH: $Dir"; return }
  $newPath = (@($parts) + $Dir) -join ";"
  [Environment]::SetEnvironmentVariable("Path", $newPath, "User")
  Ok "added to user PATH: $Dir (new terminals only)"
}

function Refresh-ProcessPath {
  $machine = [Environment]::GetEnvironmentVariable("Path", "Machine")
  $user = [Environment]::GetEnvironmentVariable("Path", "User")
  $env:Path = (@($machine, $user) | Where-Object { $_ }) -join ";"
}

function Ensure-Ffmpeg {
  if ((Get-Command ffmpeg -ErrorAction SilentlyContinue) -and (Get-Command ffprobe -ErrorAction SilentlyContinue)) {
    Ok "ffmpeg and ffprobe found"
    return $true
  }
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    Warn "ffmpeg is missing and winget is unavailable. Install ffmpeg manually and put ffmpeg.exe/ffprobe.exe on PATH."
    return $false
  }
  Warn "ffmpeg is missing; running: winget install --id Gyan.FFmpeg -e"
  try {
    & winget install --id Gyan.FFmpeg -e --accept-source-agreements --accept-package-agreements --silent
  }
  catch {
    Warn "winget failed: $($_.Exception.Message)"
    return $false
  }
  Refresh-ProcessPath
  $links = Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Links"
  if (Test-Path (Join-Path $links "ffmpeg.exe")) { $env:Path = "$links;$env:Path" }
  if ((Get-Command ffmpeg -ErrorAction SilentlyContinue) -and (Get-Command ffprobe -ErrorAction SilentlyContinue)) {
    Ok "ffmpeg installed"
    return $true
  }
  Warn "winget finished but ffmpeg is not on this shell's PATH yet. Open a new terminal and run: ffmpeg -version"
  return $false
}

# ---------------------------------------------------------------- resolve release
Step "Resolving tela release ($Version)"
if ($Version -eq "latest") {
  $release = Invoke-RestMethod -Uri "$ApiBase/latest" -Headers $Headers
}
else {
  $tag = if ($Version.StartsWith("v")) { $Version } else { "v$Version" }
  $release = Invoke-RestMethod -Uri "$ApiBase/tags/$tag" -Headers $Headers
}
$asset = @($release.assets) | Where-Object { $_.name -eq "tela-windows-x86_64.zip" } | Select-Object -First 1
if (-not $asset) { throw "Release $($release.tag_name) has no tela-windows-x86_64.zip asset." }
Ok "$($release.tag_name): $($asset.name) ($([math]::Round($asset.size / 1MB, 0)) MB)"

$work = Join-Path $env:TEMP ("tela-install-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
New-Item -ItemType Directory -Force -Path $work | Out-Null
$zip = Join-Path $work "tela-windows-x86_64.zip"

try {
  # ------------------------------------------------------------- download + verify
  Step "Downloading"
  Invoke-Download -Url $asset.browser_download_url -OutFile $zip
  Ok "$([math]::Round((Get-Item $zip).Length / 1MB, 0)) MB downloaded"

  Step "Verifying SHA256"
  $mismatch = $false
  try {
    $sumsUrl = "https://github.com/sfumato-ai/tela/releases/download/$($release.tag_name)/SHA256SUMS.txt"
    $raw = (Invoke-WebRequest -Uri $sumsUrl -UseBasicParsing -Headers $Headers).Content
    if ($raw -is [byte[]]) { $sums = [Text.Encoding]::UTF8.GetString($raw) } else { $sums = [string]$raw }
    $line = @($sums -split "\r?\n") | Where-Object { $_ -match [regex]::Escape($asset.name) } | Select-Object -First 1
    if ($line) {
      $expected = ($line.Trim() -split '\s+')[0].ToLowerInvariant()
      $actual = (Get-FileHash -Path $zip -Algorithm SHA256).Hash.ToLowerInvariant()
      if ($expected -eq $actual) { Ok "checksum matches" } else { $mismatch = $true }
    }
    else {
      Warn "no checksum entry for $($asset.name); skipping verification"
    }
  }
  catch {
    Warn "checksum check skipped: $($_.Exception.Message)"
  }
  if ($mismatch) { throw "SHA256 mismatch for $($asset.name) - download may be corrupted." }

  # ---------------------------------------------------------------------- extract
  Step "Extracting to $InstallDir"
  New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
  if (Get-Command tar.exe -ErrorAction SilentlyContinue) {
    & tar.exe -xf $zip -C $InstallDir
    if ($LASTEXITCODE -ne 0) { throw "tar extraction failed with exit code $LASTEXITCODE" }
  }
  else {
    Expand-Archive -Path $zip -DestinationPath $InstallDir -Force
  }
  $exe = Join-Path $InstallDir "bin\tela.exe"
  if (-not (Test-Path $exe)) {
    $found = Get-ChildItem -Path $InstallDir -Recurse -Filter "tela.exe" -File -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $found) { throw "tela.exe was not found under $InstallDir after extraction." }
    $exe = $found.FullName
  }
  Ok $exe

  # ------------------------------------------------------------------------- PATH
  $binDir = Split-Path -Parent $exe
  if (-not $NoPathUpdate) {
    Step "Updating user PATH"
    Add-UserPath -Dir $binDir
  }
  $env:Path = "$binDir;$env:Path"

  # ---------------------------------------------------------------------- ffmpeg
  if (-not $SkipFfmpeg) {
    Step "Checking ffmpeg"
    [void](Ensure-Ffmpeg)
  }

  # ---------------------------------------------------------------------- models
  Step "Preparing model directories"
  if (-not $ModelsDir) {
    $ModelsDir = if ($env:TELA_MODELS) { $env:TELA_MODELS } else { Join-Path $env:USERPROFILE ".tela\models" }
  }
  foreach ($sub in @("diffusion_models", "text_encoders", "vae", "loras", "refmods")) {
    New-Item -ItemType Directory -Force -Path (Join-Path $ModelsDir $sub) | Out-Null
  }
  Ok $ModelsDir

  # -------------------------------------------------------------------- validate
  Step "tela --version"
  & $exe --version
  if ($LASTEXITCODE -ne 0) { Warn "tela --version returned $LASTEXITCODE" }

  Step "tela doctor"
  & $exe doctor
  if ($LASTEXITCODE -ne 0) {
    Warn "doctor exited with $LASTEXITCODE. Missing weights are expected before running download-models.ps1."
  }

  Write-Host ""
  Write-Host "Install complete." -ForegroundColor Green
  Write-Host "  binary : $exe"
  Write-Host "  models : $ModelsDir"
  Write-Host "  next   : scripts\download-models.ps1   (downloads NVFP4 or INT4 weights)"
  Write-Host "  verify : tela doctor   (in a new terminal, so PATH is refreshed)"
}
finally {
  Remove-Item -Path $work -Recurse -Force -ErrorAction SilentlyContinue
}
