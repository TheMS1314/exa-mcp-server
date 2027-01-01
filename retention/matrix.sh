#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
for side in before after; do cp "$here/wire.mjs" "$1/$side/"; done
for pass in 1 2 3; do
  order="before after"
  if [[ $pass == 2 ]]; then order="after before"; fi
  for params in "1000 256" "10000 256" "5000 4096" "10000 4096"; do
    for side in $order; do
      (cd "$1/$side"; node --expose-gc --import tsx wire.mjs $params) | sed -n "s/^{/{\"side\":\"$side\",\"pass\":$pass,/p"
    done
  done
done
