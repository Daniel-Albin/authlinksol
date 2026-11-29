#!/usr/bin/env bash
# Runs a command (anchor, solana, cargo, ...) inside the official Anchor image, so building the
# program needs Docker but no local Rust or Solana install. Cargo caches live in named volumes.
#
#   scripts/in-docker.sh anchor build
#   scripts/in-docker.sh solana address
set -euo pipefail

IMAGE="solanafoundation/anchor:v1.0.2"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SOLANA_CONFIG="${SOLANA_CONFIG_DIR:-$HOME/.config/solana}"
mkdir -p "$SOLANA_CONFIG"

tty_flag=""
if [ -t 0 ] && [ -t 1 ]; then tty_flag="-it"; fi

exec docker run --rm $tty_flag --platform linux/amd64 \
  -v "$ROOT":/workdir -w /workdir \
  -v authlink-cargo-registry:/root/.cargo/registry \
  -v authlink-cargo-git:/root/.cargo/git \
  -v "$SOLANA_CONFIG":/root/.config/solana \
  "$IMAGE" "$@"
