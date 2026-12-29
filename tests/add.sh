#!/bin/sh
# Puts everything that `vein add` knows into a new app, twice, and builds it. Leaves it in the folder
# it prints, for tests/add.mjs.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
dir=${1:-$(mktemp -d)}
cd "$dir"
vein create parts > /dev/null 2>&1 || true
cd parts/web
vein add auth api studio > /dev/null 2>&1 || true
cp package.blood once; cp ../workspace.blood once-more
vein add studio db > /dev/null 2>&1 || true
cmp package.blood once && cmp ../workspace.blood once-more || { echo "FAIL: the second time changed something"; exit 1; }
rm once once-more
"$root/tests/local.sh" ..
vein db generate start
vein check
vein api api.ts
grep -q '"GET /api/hello": { in: { "name"?: string }; out: { "text": string } };' api.ts || { echo "FAIL: no client"; exit 1; }
vein build
echo "$dir/parts/web"
