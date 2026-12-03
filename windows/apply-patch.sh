#!/usr/bin/env bash
set -euo pipefail
if [[ $# -ne 1 || ! -f "$1" ]]; then
  echo 'Usage: bash windows/apply-patch.sh <changes.patch>' >&2
  exit 2
fi
patch_path="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
site_root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$site_root"
git apply --check -- "$patch_path"
git apply -- "$patch_path"
git diff --stat 2>/dev/null || true
