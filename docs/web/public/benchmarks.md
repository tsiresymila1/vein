# Benchmarks

The same three small pages in VeinJs, Next.js and Vessel. VeinJs answers faster and uses far less memory. It is the slowest to show a change in Blood code, and its browser code isn't the smallest.

Measured on 27 December 2026 with VeinJs 0.8.0, Next.js 16.5.3 and Vessel 0.2.0-alpha.18, on a GitHub Actions machine (Ubuntu 24.04). [This run](https://github.com/tsiresymila1/vein/actions/runs/52078907679) has the full output.

## Requests

32 connections at once, one server process each. The numbers are medians of three rounds.

| | VeinJs | Next.js | Vessel |
|---|---|---|---|
| Fixed page, requests per second | **47,312** | 2,811 | 8,598 |
| 100-row page, requests per second | **5,954** | 315 | 2,381 |
| 100-row page, median response | **4 ms** | 98 ms | 13 ms |
| 100-row page, slowest 1% | **9 ms** | 132 ms | 26 ms |

The 100-row page is rendered for each request. The fixed page comes from a cache in VeinJs and Next.js, while Vessel renders it each time. The program that sends requests shared the machine and was probably at its own limit with VeinJs's fixed page.

These pages do no work beyond markup. In an app that waits for a database, the difference shrinks to what rendering costs. A slow page also holds up a VeinJs process, where Node goes on with other requests while it waits: see [several processes](/deploy#several-processes).

## Memory and size

| | VeinJs | Next.js | Vessel |
|---|---|---|---|
| Memory at rest | **8 MB** | 100 MB | 220 MB |
| Memory after the load | **8 MB** | 399 MB | 404 MB |
| Files to deploy | **4 MB** | 36 MB | 57 MB |

Next.js and Vessel also need Node.js, which isn't in their 36 and 57 MB. Since 0.9.0, a second VeinJs process watches the first and replaces it after a crash. That adds about 5 MB, which these numbers don't have yet.

## What the browser downloads

| | VeinJs | Next.js | Vessel |
|---|---|---|---|
| Page without client code | **10 kB** | 148 kB | 76 kB |
| Page with a counter | 108 kB | 148 kB | **76 kB** |

This is everything the page loads, compressed. One client component is enough to add VeinJs's WebAssembly module, about 100 kB; further components add little.

## Development

From saving a file to seeing the change in the browser.

| | VeinJs | Next.js | Vessel |
|---|---|---|---|
| Changed text | 100 ms | 84 ms | **33 ms** |
| Changed Blood or TypeScript | 1,216 ms | 105 ms | **34 ms** |
| Production build | 1.0 s | 5.3 s | **0.6 s** |

VeinJs compiles your app again for each change in code. Text and attributes show [before that is done](/start#make-your-first-edit). On our Mac a change in code took about 2 seconds, because macOS checks every new program. A change in a [TypeScript component](/javascript#while-you-edit) isn't in the table: it took about a quarter of a second there.

An earlier version of this page had higher times for all three. The tool that waited for the change looked only now and then; it now looks at every frame. Requests per second also depend on which machine GitHub hands out, so compare columns, not runs.

The build times start without the last build's output, but Blood keeps a cache elsewhere. Its first build on a machine took 8 to 11 seconds on our Mac.

## Run it yourself

```sh
npm i --prefix /tmp/tools autocannon playwright-core
TOOLS=/tmp/tools node bench/run.mjs /tmp/work
```

The pages and the script are in [`bench/`](https://github.com/tsiresymila1/vein/tree/main/bench). Tell us if one of the other two could be set up better.
