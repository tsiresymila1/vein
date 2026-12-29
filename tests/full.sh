#!/bin/sh
# Makes an app with `vein create --full` and runs its tests, with this checkout's packages in place
# of the release's. Leaves it in the folder it prints, for tests/full.mjs.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
dir=${1:-$(mktemp -d)}
cd "$dir"
# Fetching this version fails until it is released; the files are there by then.
vein create tasks --full > /dev/null 2>&1 || true
"$root/tests/local.sh" tasks
cd tasks/web
[ -d migrations ] || vein db generate start
cp .env.example .env
vein check
blood test 'web.*'
vein build
echo "$dir/tasks/web"
