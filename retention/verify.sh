#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(mktemp -d)
echo "Outputs in $root"
git clone --quiet https://github.com/exa-labs/exa-mcp-server.git "$root/before"
cd "$root/before"
git checkout -q --detach 54f2e2d196b21b4cfc6d6464aed220cdb7b16752
git worktree add -q --detach "$root/after" HEAD
npm ci --ignore-scripts --no-fund --no-audit
ln -s "$root/before/node_modules" "$root/after/node_modules"
git apply --include='tests/*' "$here/fix.patch"
if npm test -- tests/unit/tools/agentRun.test.ts >"$root/red.log" 2>&1; then
  echo 'Expected the retention test to fail. Use Node 20.20.2 or 24.22.3.' >&2; exit 1
fi
grep 'expected 100 to be less than or equal to 2' "$root/red.log"
cd "$root/after"
git apply "$here/fix.patch"
git diff --check
npm run ci
npm run build
bash "$here/stress.sh" "$root" | tee "$root/stress.jsonl"
bash "$here/matrix.sh" "$root" | tee "$root/wire.jsonl"
python3 "$here/summary.py" "$root/wire.jsonl"
