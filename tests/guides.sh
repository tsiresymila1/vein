#!/bin/sh
# Makes an app out of the code in three guides, has `vein db generate` write its migration twice, and
# runs its test. With this checkout's packages.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
dir=${1:-$(mktemp -d)}
cd "$dir"
vein create guides > /dev/null 2>&1 || true
(cd guides/web && vein add auth api > /dev/null 2>&1) || true
python3 "$root/tests/guides.py" guides/web
"$root/tests/local.sh" guides
cd guides/web
# Once this version is released, `vein add` gets as far as a migration of its own.
rm -rf migrations
vein db generate start
vein db generate again | grep -q . || true
[ "$(ls migrations)" = 0001_start ] || { echo "FAIL: nothing changed, but there is another migration"; exit 1; }
sed -i.old 's/pub title: str$/pub heading: str/' models.blood && rm models.blood.old
if vein db generate title 2> /dev/null; then echo "FAIL: a column went without a word"; exit 1; fi
sed -i.old 's/pub heading: str$/pub title: str/' models.blood && rm models.blood.old
vein check
blood test 'web.*'
echo "ok the guides on models, sign-in and APIs"
