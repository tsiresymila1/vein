#!/bin/sh
# Makes an app with `vein create --full` and runs its tests, with this checkout's packages in place
# of the release's. Leaves it in the folder it prints, for tests/full.mjs.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
dir=${1:-$(mktemp -d)}
cd "$dir"
# A `blood` that says yes to everything, to see that `create` goes all the way, also when it is called
# by its path: up to the first migration, in the app's folder.
mkdir fake
printf '#!/bin/sh\necho "$PWD $*" >> "%s/fake/log"\n' "$dir" > fake/blood && chmod +x fake/blood
cli=$(command -v vein)
PATH="$dir/fake:/usr/bin:/bin" "$cli" create reach --full > /dev/null 2>&1 || true
grep -q 'reach/web run --dev gen.tables.main -- start$' fake/log || { echo "FAIL: create --full stops before the migration"; cat fake/log; exit 1; }
rm -rf fake reach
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
