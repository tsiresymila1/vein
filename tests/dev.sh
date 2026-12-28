#!/bin/sh
# `vein dev` on the example app: an edit arrives, a mistake is shown, and images work although the
# program that dev builds can't scale them itself.
set -eu
cd "$(dirname "$0")/../example"
export PORT=3913
page=app/about/page.bloodx
[ -f $page ] || page=$(ls app/*/page.bloodx | head -1)
cp $page .vein-dev-page; rm -rf .vein/images
vein dev & dev=$!
trap 'cp .vein-dev-page $page; rm -f .vein-dev-page; kill $dev 2>/dev/null || true; wait $dev 2>/dev/null || true; vein gen' EXIT
url=http://localhost:$PORT
soon() { for _ in $(seq 600); do "$@" && return; sleep 0.1; done; echo "FAIL waited a minute for: $*"; exit 1; }
up() { curl -sf -o /dev/null $url/; }
soon up && echo "ok dev starts"

[ "$(curl -s -o .vein/small -w '%{http_code} %{content_type}' "$url/_vein/image?url=%2Fdunes.jpg&w=640")" = "200 image/jpeg" ] || { echo "FAIL image"; exit 1; }
[ "$(wc -c < .vein/small)" -lt "$(wc -c < public/dunes.jpg)" ] || { echo "FAIL the image isn't smaller"; exit 1; }
[ -z "$(ls .vein/aside)" ] || { echo "FAIL files stay in .vein/aside"; exit 1; }
echo "ok a smaller image"
[ "$(curl -s -o /dev/null -w '%{http_code}' "$url/_vein/image?url=%2Fstyle.css&w=640")" = 415 ] || { echo "FAIL a stylesheet passes for an image"; exit 1; }
echo "ok not an image"

id() { curl -s $url/_vein/dev | head -1; }
before=$(id)
printf '\nfn edited_by_the_test(n: u64) -> html.Html { <b class={if n > 1 { "a" } else { "b" }}>x</b> }\n' >> $page
newer() { now=$(id); [ -n "$now" ] && [ "$now" != "$before" ]; }
soon newer && echo "ok an edit"

# What an editor does at each save leaves the files that dev compiles alone.
grep -rq 'vein\.now(' gen/app || { echo "FAIL dev doesn't write vein.now"; exit 1; }
grep -rq 'vein\.seen(' gen/app || { echo "FAIL dev doesn't write vein.seen"; exit 1; }
vein check >/dev/null 2>&1 || { echo "FAIL vein check beside vein dev"; exit 1; }
vein symbols > /dev/null
grep -rq 'vein\.now(' gen/app && grep -q scale_aside gen/routes.blood || { echo "FAIL vein check changed what dev compiles"; exit 1; }
echo "ok beside an editor"

printf '\nfn wrong() -> u64 { nowhere }\n' >> $page
told() { curl -s $url/_vein/dev | grep -q nowhere; }
vein check >/dev/null 2>&1 && { echo "FAIL vein check misses the mistake"; exit 1; }
grep -rq 'vein\.now(' gen/app || { echo "FAIL a failed vein check changed what dev compiles"; exit 1; }
soon told && up && echo "ok a mistake is shown, and the last version still answers"
