#!/bin/sh
# Makes an app with `vein create --full` and runs its tests, with this checkout's packages in place
# of the release's. Leaves it in the folder it prints, for tests/full.mjs.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
dir=${1:-$(mktemp -d)}
cd "$dir"
# Fetching this version fails until it is released; the files are there by then.
vein create tasks --full > /dev/null 2>&1 || true
cd tasks
cp -R "$root/vein" "$root/auth" .
# `auth` is a member here, so what it gives `tls` stands in its own package.
sed -i.old '/via: \["http", "tls"\]/d' workspace.blood
sed -i.old 's/members: \["web"\]/members: ["web", "vein", "auth"]/' workspace.blood
sed -i.old 's/, source: \.Git {[^}]*}//' web/package.blood
rm workspace.blood.old web/package.blood.old
blood pkg lock > /dev/null
cd web
cp .env.example .env
vein check
blood test 'web.*'
vein build
echo "$dir/tasks/web"
