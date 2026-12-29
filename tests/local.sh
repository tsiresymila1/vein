#!/bin/sh
# Gives the app in the folder $1 this checkout's packages in place of the release's, which may not
# exist yet: `vein create` and `vein add` stop at fetching them, with all files written.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
cd "$1"
members='"web"'
for p in vein auth db api studio; do
  if grep -q "path: \"$p\"" web/package.blood || [ "$p" = vein ]; then
    rm -rf "$p"; cp -R "$root/$p" .; members="$members, \"$p\""
  fi
done
sed -i.old "s/members: \[[^]]*\]/members: [$members]/" workspace.blood
# `auth` is a member here, so what it gives `tls` stands in its own package.
case "$members" in *auth*) sed -i.old '/via: \["http", "tls"\]/d' workspace.blood ;; esac
sed -i.old 's/, source: \.Git {[^}]*}//' web/package.blood
rm -f workspace.blood.old web/package.blood.old
blood pkg lock > /dev/null
