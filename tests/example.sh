#!/bin/sh
# An app of examples/ with this checkout's packages: checks, tests and builds it. Prints its folder, for
# tests/shop.mjs and tests/desk.mjs:  tests/example.sh shop [FOLDER]
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
dir=${2:-$(mktemp -d)}
cp -R "$root/examples/$1" "$dir/$1"
"$root/tests/local.sh" "$dir/$1" >&2
cd "$dir/$1/web"
vein check >&2
blood test 'web.*' >&2
vein build >&2
echo "$dir/$1/web"
