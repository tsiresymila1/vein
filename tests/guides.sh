#!/bin/sh
# Makes an app out of the code in three guides, has `vein db generate` write its migration twice, and
# runs its test. With this checkout's packages.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
dir=${1:-$(mktemp -d)}
cd "$dir"
vein create guides > /dev/null 2>&1 || true
cd guides
cp -R "$root/vein" "$root/auth" "$root/db" "$root/api" .
all='[.Clock, .Env, .Fs, .Net, .Process, .Random, .Scheduler, .Stdio]'
# `auth` is a member here, so what it gives `tls` stands in its own package.
sed -i.old '/via: \["http", "tls"\]/d' workspace.blood
sed -i.old 's/members: \["web"\]/members: ["web", "vein", "auth", "db", "api"]/; s/grants: \[/grants: [ Grant { via: ["sql.sqlite", "bsqlite"], caps: [.Clock, .Fs, .Stdio] }/' workspace.blood
sed -i.old "s/, source: \.Git {[^}]*}//; s/deps: \[/deps: [ Dep { name: \"auth\", caps: $all }, Dep { name: \"db\", caps: [.Clock, .Env, .Fs, .Stdio] }, Dep { name: \"api\", caps: $all }, Dep { name: \"sql\", source: .Blood, caps: [.Clock] }, Dep { name: \"sql.sqlite\", source: .Blood, caps: [.Clock, .Fs, .Stdio] }/" web/package.blood
rm workspace.blood.old web/package.blood.old
python3 "$root/tests/guides.py" web
blood pkg lock > /dev/null
cd web
vein db generate start
vein db generate again | grep -q . || true
[ "$(ls migrations)" = 0001_start ] || { echo "FAIL: nothing changed, but there is another migration"; exit 1; }
sed -i.old 's/pub title: str$/pub heading: str/' models.blood && rm models.blood.old
if vein db generate title 2> /dev/null; then echo "FAIL: a column went without a word"; exit 1; fi
sed -i.old 's/pub heading: str$/pub title: str/' models.blood && rm models.blood.old
vein check
blood test 'web.*'
echo "ok the guides on models, sign-in and APIs"
