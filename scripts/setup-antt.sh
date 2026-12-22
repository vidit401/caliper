#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TOOLCHAIN_DIR="$ROOT_DIR/toolchain"
UPSTREAM_DIR="$TOOLCHAIN_DIR/rattle-upstream"
ANTT_DIR="$UPSTREAM_DIR/antt"

mkdir -p "$TOOLCHAIN_DIR"

if [ ! -d "$UPSTREAM_DIR/.git" ]; then
  echo "Cloning anthropics/rattle (sparse, skipping Mathlib)..."
  git clone --depth 1 --filter=blob:none --sparse \
    https://github.com/anthropics/rattle.git "$UPSTREAM_DIR"
fi

cd "$UPSTREAM_DIR"
git sparse-checkout set --no-cone '/antt/*' '!/antt/mathlib/*' '/skills/*'

cd "$ANTT_DIR"
if [ "$(uname -s)" = "Linux" ]; then
  echo "Building antt for Linux..."
  cargo build -p antt
else
  echo "Building antt with any-unix config for $(uname -s)/$(uname -m)..."
  cargo build -p antt --config tools/cfg/any-unix.toml
fi

echo "Done. Binary ready at: $ANTT_DIR/target/debug/antt"
