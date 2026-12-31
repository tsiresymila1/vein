#!/bin/sh
# Two apps built as Cloudflare Workers, the second with a database. Leaves them in the folder it
# prints, for tests/worker.mjs.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
dir=${1:-$(mktemp -d)}
cd "$dir"
for name in edge data; do
  vein create $name > /dev/null 2>&1 || true
  [ $name = edge ] || (cd $name/web && vein add db auth > /dev/null 2>&1) || true
  "$root/tests/local.sh" $name
  if [ $name = edge ]; then cp -R "$root/tests/worker/app" edge/web/; else cp -R "$root/tests/worker/data/." data/web/; fi
  (cd $name/web && if [ $name = data ]; then rm -rf migrations app.db*; vein db generate start; fi && vein build --cloudflare) >&2
done
echo "$dir"
