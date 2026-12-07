#!/usr/bin/env bash
# Install tela (sfumato-ai/tela) on Linux and optionally download MiniMax-H3 weights.
#
# Usage:
#   bash setup-linux.sh                 # install binary + check environment
#   bash setup-linux.sh --models        # also download weights (auto NVFP4/INT4)
#   bash setup-linux.sh --models --profile int4 --root /data/models
#
# Env:
#   TELA_MODELS   model root (default: ~/.tela/models)
#   TELA_PROFILE  nvfp4 | int4 (otherwise auto from compute capability)
#   TELA_TEXT     int4 | nvfp4 (text encoder, default: int4 under 48 GB RAM)
set -euo pipefail

INSTALL_DIR="${HOME}/.local"
WITH_MODELS=0
PROFILE="${TELA_PROFILE:-auto}"
ROOT="${TELA_MODELS:-$HOME/.tela/models}"
TEXT="${TELA_TEXT:-auto}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --models) WITH_MODELS=1; shift ;;
    --profile) PROFILE="$2"; shift 2 ;;
    --text) TEXT="$2"; shift 2 ;;
    --root) ROOT="$2"; shift 2 ;;
    --install-dir) INSTALL_DIR="$2"; shift 2 ;;
    -h|--help) sed -n '2,20p' "$0"; exit 0 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

say()  { printf '\n==> %s\n' "$*"; }
ok()   { printf '    [ok] %s\n' "$*"; }
warn() { printf '    [!]  %s\n' "$*"; }

command -v curl >/dev/null || { echo "curl is required" >&2; exit 1; }

# ------------------------------------------------------------------------ ffmpeg
if ! command -v ffmpeg >/dev/null || ! command -v ffprobe >/dev/null; then
  say "Installing ffmpeg"
  if command -v apt-get >/dev/null; then
    sudo apt-get update && sudo apt-get install -y ffmpeg
  elif command -v dnf >/dev/null; then
    sudo dnf install -y ffmpeg
  else
    warn "Install ffmpeg + ffprobe manually and put them on PATH"
  fi
else
  ok "ffmpeg found"
fi

# ------------------------------------------------------------------------- binary
say "Resolving latest tela release"
TAG=$(curl -fsSL https://api.github.com/repos/sfumato-ai/tela/releases/latest \
  | grep -o '"tag_name": *"[^"]*"' | head -1 | cut -d'"' -f4)
[[ -n "$TAG" ]] || { echo "could not resolve release tag" >&2; exit 1; }
ok "$TAG"

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
say "Downloading tela-linux-x86_64.tar.gz"
curl -fL "https://github.com/sfumato-ai/tela/releases/download/${TAG}/tela-linux-x86_64.tar.gz" -o "$TMP/tela.tar.gz"
if curl -fsSL "https://github.com/sfumato-ai/tela/releases/download/${TAG}/SHA256SUMS.txt" -o "$TMP/SHA256SUMS.txt"; then
  ( cd "$TMP" && grep 'tela-linux-x86_64.tar.gz' SHA256SUMS.txt | sha256sum -c - ) && ok "checksum verified"
else
  warn "checksum file unavailable; skipping verification"
fi

say "Extracting to $INSTALL_DIR"
mkdir -p "$INSTALL_DIR"
tar -xzf "$TMP/tela.tar.gz" -C "$INSTALL_DIR"
export PATH="$INSTALL_DIR/bin:$PATH"
ok "$INSTALL_DIR/bin/tela"

if ! grep -qF "$INSTALL_DIR/bin" "$HOME/.profile" 2>/dev/null; then
  printf '\nexport PATH="%s/bin:$PATH"\n' "$INSTALL_DIR" >> "$HOME/.profile"
  ok "added $INSTALL_DIR/bin to ~/.profile"
fi

# -------------------------------------------------------------------------- check
say "tela --version"
tela --version
say "tela doctor"
tela doctor || warn "doctor reported problems (missing weights are expected before --models)"

# ------------------------------------------------------------------------- models
if [[ "$WITH_MODELS" == "1" ]]; then
  command -v nvidia-smi >/dev/null || { echo "nvidia-smi not found" >&2; exit 1; }

  CAP=$(nvidia-smi --query-gpu=compute_cap --format=csv,noheader 2>/dev/null | head -1 | tr -d ' ' || true)
  if [[ -z "${CAP:-}" ]]; then
    NAME=$(nvidia-smi --query-gpu=name --format=csv,noheader 2>/dev/null | head -1 || true)
    case "$NAME" in
      *"RTX 50"*|*"PRO 6000"*|*DGX*) CAP=12.0 ;;
      *"RTX 40"*) CAP=8.9 ;;
      *"RTX 30"*) CAP=8.6 ;;
    esac
  fi

  if [[ "$PROFILE" == "auto" ]]; then
    if [[ -n "${CAP:-}" ]] && awk -v c="$CAP" 'BEGIN{exit !(c>=12.0)}'; then PROFILE=nvfp4; else PROFILE=int4; fi
  fi

  RAM_GB=$(awk '/MemTotal/{printf "%d", $2/1048576}' /proc/meminfo)
  if [[ "$TEXT" == "auto" ]]; then
    if [[ "$PROFILE" == "int4" || "$RAM_GB" -lt 48 ]]; then TEXT=int4; else TEXT=nvfp4; fi
  fi

  say "Weights plan: profile=$PROFILE text=$TEXT root=$ROOT ram=${RAM_GB}GB cap=${CAP:-unknown}"

  if command -v hf >/dev/null; then HF=(hf)
  elif command -v huggingface-cli >/dev/null; then HF=(huggingface-cli)
  else
    echo "Hugging Face CLI not found. Run: python -m pip install -U huggingface_hub" >&2
    exit 1
  fi

  mkdir -p "$ROOT"/{diffusion_models,text_encoders,vae,loras,refmods}

  dl() { # dl <repo> <subdir> <file...>
    local repo="$1" sub="$2"; shift 2
    local stage leaf found
    stage=$(mktemp -d)
    "${HF[@]}" download "$repo" "$@" --local-dir "$stage"
    mkdir -p "$ROOT/$sub"
    for f in "$@"; do
      leaf=$(basename "$f")
      if [[ -f "$stage/$f" ]]; then
        mv -f "$stage/$f" "$ROOT/$sub/$leaf"
      else
        found=$(find "$stage" -name "$leaf" -type f | head -1)
        if [[ -n "$found" ]]; then mv -f "$found" "$ROOT/$sub/$leaf"; else echo "missing $f" >&2; exit 1; fi
      fi
      ok "$sub/$leaf"
    done
    rm -rf "$stage"
  }

  if [[ "$PROFILE" == "nvfp4" ]]; then
    dl sfumato-ai/MiniMax-H3-NVFP4 diffusion_models \
      dit/minimax-h3-ref2va-nvfp4.safetensors \
      dit/minimax-h3-fl2va-nvfp4.safetensors \
      dit/minimax-h3-image-nvfp4.safetensors
  else
    dl sfumato-ai/MiniMax-H3-INT4 diffusion_models \
      dit/minimax-h3-ref2va-int4.safetensors \
      dit/minimax-h3-fl2va-int4.safetensors \
      dit/minimax-h3-image-int4.safetensors
  fi

  if [[ "$TEXT" == "nvfp4" ]]; then
    dl Comfy-Org/MiniMax-H3 text_encoders text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors
  else
    dl sfumato-ai/MiniMax-H3-INT4 text_encoders text_encoders/qwen3vl_32b_minimax_h3_int4.safetensors
  fi

  dl Comfy-Org/MiniMax-H3 vae \
    vae/minimax_h3_video_vae_int8_convrot.safetensors \
    vae/minimax_h3_audio_vae_fp32.safetensors
  dl ostris/ostris_h3_image_vae vae ostris_h3_image_vae_fp16.safetensors
  dl Pika-Labs/Pika-H3-Flex loras comfy/loras/pika_h3_flex_ref2va_comfy_bf16.safetensors

  say "Final check"
  tela doctor || true
fi

printf '\ntela is ready. Run renders from SKILL.md section 4.\n'
