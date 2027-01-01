#!/usr/bin/env bash
set -euo pipefail
for side in before after; do
 cp "$(dirname "$0")/concurrent.mjs" "$1/$side/"
 opt=original
 if [[ $side == after ]]; then opt=fixed; fi
 (cd "$1/$side"; node --unhandled-rejections=strict --expose-gc --import tsx concurrent.mjs "$opt")
done
