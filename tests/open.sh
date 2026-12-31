#!/bin/sh
# An app with sockets, relayed answers and answers in parts. Leaves it in the folder it prints, for
# tests/open.mjs.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
dir=${1:-$(mktemp -d)}
cd "$dir"
vein create open > /dev/null 2>&1 || true
(cd open/web && vein add api > /dev/null 2>&1) || true
"$root/tests/local.sh" open
cp -R "$root/tests/open/app" open/web/
cd open/web
vein check
vein build
echo "$dir/open/web"
