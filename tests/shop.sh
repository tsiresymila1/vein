#!/bin/sh
# The example shop with this checkout's packages: checks, tests and builds it. Prints its folder, for
# tests/shop.mjs.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
dir=${1:-$(mktemp -d)}
cp -R "$root/examples/shop" "$dir/shop"
"$root/tests/local.sh" "$dir/shop" >&2
cd "$dir/shop/web"
vein check >&2
blood test 'web.*' >&2
vein build >&2
echo "$dir/shop/web"
