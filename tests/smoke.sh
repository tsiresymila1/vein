#!/bin/sh
# Runs the built example app and checks what unit tests can't: real sockets and processes.
set -eu
cd "$(dirname "$0")/../example"
export PORT=3911 WORKERS="${WORKERS:-1}" VEIN_SECRET=smoke-test-only-smoke-test-only
vein build
vein start & server=$!
trap 'kill $server 2>/dev/null || true' EXIT
url=http://localhost:$PORT
for _ in 1 2 3 4 5 6 7 8 9 10; do curl -sf -o /dev/null $url/ && break; sleep 1; done
want() { got=$(curl -s -o /dev/null -w '%{http_code}' "$2"); [ "$got" = "$1" ] || { echo "FAIL $2: $got, expected $1"; exit 1; }; echo "ok $1 $2"; }
want 200 $url/; want 200 $url/todos; want 404 $url/nope; want 401 $url/admin; want 308 $url/articles/x
want 200 $url/client; want 200 $url/parts; want 200 $url/blog/a/opengraph-image.png; want 200 $url/_vein/client.wasm; want 200 $url/sitemap.xml; want 200 "$url/_vein/image?url=%2Fdunes.jpg&w=640"
# Of the hidden files in public/, only these are for others.
want 200 $url/.well-known/security.txt; want 404 $url/.hidden; want 404 $url/.well-known/.hidden
for p in '/.well-known/../.hidden' '/.well-known/%2e%2e/.hidden'; do
  [ "$(curl -s --path-as-is -o /dev/null -w '%{http_code}' "$url$p")" != 200 ] || { echo "FAIL $p can be read"; exit 1; }
done; echo "ok hidden files"
# As many headers as a browser behind a proxy sends.
many=$(for i in $(seq 60); do printf ' -H X-Test-%s:1' "$i"; done)
[ "$(curl -s -o /dev/null -w '%{http_code}' $many $url/)" = 200 ] && echo "ok 60 headers"
curl -sN $url/slow | grep -q 'Ready\.' && echo "ok streaming"

# Compressed, the same once unpacked, and not sent twice.
curl -s --compressed $url/_vein/client.wasm | cmp - .vein/client.wasm
size=$(curl -s -o /dev/null -w '%{size_download}' -H 'Accept-Encoding: gzip' $url/_vein/client.wasm)
[ "$size" -lt $(($(wc -c < .vein/client.wasm) / 2)) ] || { echo "FAIL gzip: $size bytes"; exit 1; }
tag=$(curl -s -D- -o /dev/null $url/_vein/client.js | tr -d '\r' | sed -n 's/^ETag: //p')
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "If-None-Match: $tag" $url/_vein/client.js)" = 304 ] && echo "ok gzip and 304"

# A stylesheet has a version in its URL, and is then kept for good.
css=$(curl -s $url/ | grep -o '/style\.css?v=[0-9a-f]*')
curl -s -D- -o /dev/null "$url$css" | grep -qi '^cache-control: .*immutable' && echo "ok versioned $css"

# What a CDN may keep, and what it must not: pages of one visitor, and those the proxy looks at.
edge() { curl -s -D- -o /dev/null "$url$1" | tr -d '\r' | sed -n 's/^vercel-cdn-cache-control: //ip'; }
for p in /about /guide /style.css /icon.png /_vein/client.js; do case "$(edge $p)" in max-age=31536000*) ;; *) echo "FAIL $p isn't kept: $(edge $p)"; exit 1;; esac; done
for p in /todos /admin /likes /photos/1 /nope; do [ -z "$(edge $p)" ] || { echo "FAIL $p is kept: $(edge $p)"; exit 1; }; done
[ "$(edge /hi)" = no-store ] && [ "$(edge '/%61bout')" = no-store ] && echo "ok shared pages"

# TypeScript, bundled with its packages and found by the page.
js=$(curl -s $url/scripts | grep -o '/_vein/js/app.scripts.chart.js?v=[0-9a-f]*' | head -1)
curl -s "$url$js" | grep -q 'From React' && echo "ok bundled $js"

# React rendered by the build; no script for what has nothing to click.
curl -s $url/cards | grep -q '<h2>Tom &amp; &quot;Ada&quot; &lt;3</h2>' && echo "ok React in the page"
! curl -s $url/still | grep -q 'modulepreload' && echo "ok no script for still React"

# React for each request, by the engine inside the server.
curl -s "$url/moving?name=Eve%3Cb%3E" | grep -q '<h2>Eve&lt;b&gt;</h2>' && echo "ok React per request"

# A page written in Markdown, and what makes the site an app.
page=$(curl -s $url/guide)
echo "$page" | grep -q '<strong>Markdown</strong>' && echo "$page" | grep -q '<aside class="tip">' && echo "ok Markdown"
if echo "$page" | grep -q '?v=[0-9a-f]*?v='; then echo "FAIL two versions in one URL"; exit 1; fi
curl -s $url/manifest.webmanifest | grep -q '"src":"./icon.png"' && echo "ok manifest"
curl -s $url/icon.png | head -c 4 | grep -aq PNG && echo "ok icon"

# A message reaches a page that listens, through whichever process gets it.
curl -sN -m 6 "$url/_vein/live?on=chat" > .vein/heard & heard=$!
sleep 1; curl -s -o /dev/null -H "Origin: $url" -d text=hi $url/_vein/action/app.chat.say
wait $heard || true
grep -q '^event: change' .vein/heard && echo "ok live"

# Limits count the address that the nearest proxy added, not one that a visitor made up. Each
# process counts to three by itself, so of 13 requests to at most four, one is refused.
seen=""; for i in 1 2 3 4 5 6 7 8 9 10 11 12 13; do seen="$seen $(curl -s -o /dev/null -w '%{http_code}' -H "X-Forwarded-For: 9.9.9.$i" -H 'X-Forwarded-For: 1.2.3.4' $url/api/limited)"; done
case "$seen" in " 200"*" 429"*) echo "ok limits";; *) echo "FAIL limits:$seen"; exit 1;; esac
[ "$(curl -s -H 'X-Forwarded-For: 6.6.6.6, 5.6.7.8' $url/api/limited)" = 5.6.7.8 ] && echo "ok the visitor's address"

# A process that dies is replaced; the others go on meanwhile.
kill -9 $(pgrep -P "$(pgrep -P $server)")
sleep 3; want 200 $url/about; echo "ok after a crash"

# Eight pages that each take 1.5 s, all at once.
from=$(date +%s); pids=""
for _ in 1 2 3 4 5 6 7 8; do curl -s -o /dev/null $url/slow & pids="$pids $!"; done
wait $pids
echo "8 slow pages with WORKERS=$WORKERS: $(($(date +%s) - from)) s"

# A revalidation reaches every process: nobody serves the old value afterwards.
tick() { curl -s $url/news | grep -o 'tick">[0-9]*'; }
for _ in $(seq 40); do tick; done > /dev/null; sleep 1
old=$(for _ in $(seq 40); do tick; done | sort -u)
curl -s -o /dev/null -H "Origin: $url" -X POST $url/_vein/action/app.news.publish
new=$(for _ in $(seq 40); do tick; done | sort -u)
for o in $old; do if echo "$new" | grep -q "$o"; then echo "FAIL stale $o"; exit 1; fi; done
echo "ok revalidation"
