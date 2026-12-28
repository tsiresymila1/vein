# Benchmarks

The same three small pages in VeinJs, Next.js and Vessel. VeinJs answers faster and uses far less memory. It is the slowest to show a change in Blood code, and its browser code isn't the smallest.

Measured on 28 December 2026 with VeinJs 0.12.9, Next.js 16.5.3 and Vessel 0.2.0-alpha.18, on a GitHub Actions machine (Ubuntu 24.04). [This run](https://github.com/tsiresymila1/vein/actions/runs/52244396226) has the full output.

## Requests

32 connections at once, one server process each. The numbers are medians of three rounds.

| | VeinJs | Next.js | Vessel |
|---|---|---|---|
| Fixed page, requests per second | **62,276** | 3,986 | 16,364 |
| 100-row page, requests per second | **9,269** | 433 | 3,191 |
| 100-row page, median response | **3 ms** | 72 ms | 9 ms |
| 100-row page, slowest 1% | **6 ms** | 99 ms | 21 ms |

The 100-row page is rendered for each request. The fixed page comes from a cache in VeinJs and Next.js, while Vessel renders it each time. The program that sends requests shared the machine and was probably at its own limit with VeinJs's fixed page.

These pages do no work beyond markup. In an app that waits for a database, the difference shrinks to what rendering costs. A slow page also holds up a VeinJs process, where Node goes on with other requests while it waits: see [several processes](/deploy#several-processes).

## Memory and size

| | VeinJs | Next.js | Vessel |
|---|---|---|---|
| Memory at rest | **14 MB** | 100 MB | 221 MB |
| Memory after the load | **14 MB** | 400 MB | 405 MB |
| Files to deploy | **4 MB** | 36 MB | 57 MB |

Next.js and Vessel also need Node.js, which isn't in their 36 and 57 MB. VeinJs's memory includes a second process, which watches the first and replaces it after a crash.

## What the browser downloads

| | VeinJs | Next.js | Vessel |
|---|---|---|---|
| Page without client code | **13 kB** | 148 kB | 76 kB |
| Page with a counter | 111 kB | 148 kB | **76 kB** |

This is everything the page loads, compressed. One client component is enough to add VeinJs's WebAssembly module, about 100 kB; further components add little.

## Development

From saving a file to seeing the change in the browser.

| | VeinJs | Next.js | Vessel |
|---|---|---|---|
| Changed text | 83 ms | 83 ms | **17 ms** |
| Changed Blood or TypeScript | 1,200 ms | 99 ms | **25 ms** |
| Production build | 0.9 s | 4.2 s | **0.5 s** |

VeinJs compiles your app again for each change in code. Text and attributes show [before that is done](/start#make-your-first-edit). On our Mac a change in code took about 2 seconds, because macOS checks every new program. A change in a [TypeScript component](/javascript#while-you-edit) isn't in the table: it took about a quarter of a second there.

An earlier version of this page had higher times for all three. The tool that waited for the change looked only now and then; it now looks at every frame. Requests per second also depend on which machine GitHub hands out, so compare columns, not runs.

The build times start without the last build's output, but Blood keeps a cache elsewhere. Its first build on a machine took 8 to 11 seconds on our Mac.

## Run it yourself

```sh
npm i --prefix /tmp/tools autocannon playwright-core
TOOLS=/tmp/tools node bench/run.mjs /tmp/work
```

The pages and the script are in [`bench/`](https://github.com/tsiresymila1/vein/tree/main/bench). Tell us if one of the other two could be set up better.
