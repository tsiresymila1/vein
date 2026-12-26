# Benchmarks

The same three small pages in vein, Next.js and Vessel. vein answers faster and uses far less memory. It is the slowest to show a change in your code, and its browser code isn't the smallest.

Measured on 26 December 2026 with vein 0.6.0, Next.js 16.5.3 and Vessel 0.2.0-alpha.18, on a GitHub Actions machine (Ubuntu 24.04). [This run](https://github.com/tsiresymila1/vein/actions/runs/52015690040) has the full output.

## Requests

32 connections at once, one server process each. The numbers are medians of three rounds.

| | vein | Next.js | Vessel |
|---|---|---|---|
| Fixed page, requests per second | **68,368** | 3,372 | 17,648 |
| 100-row page, requests per second | **8,233** | 330 | 2,835 |
| 100-row page, median response | **3 ms** | 93 ms | 10 ms |
| 100-row page, slowest 1% | **7 ms** | 133 ms | 23 ms |

The 100-row page is rendered for each request. The fixed page comes from a cache in vein and Next.js, while Vessel renders it each time. The program that sends requests shared the machine and was probably at its own limit with vein's fixed page.

These pages do no work beyond markup. In an app that waits for a database, the difference shrinks to what rendering costs. A slow page also holds up a vein process, where Node goes on with other requests while it waits: see [several processes](/deploy#several-processes).

## Memory and size

| | vein | Next.js | Vessel |
|---|---|---|---|
| Memory at rest | **8 MB** | 100 MB | 221 MB |
| Memory after the load | **8 MB** | 398 MB | 406 MB |
| Files to deploy | **4 MB** | 36 MB | 57 MB |

Next.js and Vessel also need Node.js, which isn't in their 36 and 57 MB.

## What the browser downloads

| | vein | Next.js | Vessel |
|---|---|---|---|
| Page without client code | **8 kB** | 148 kB | 76 kB |
| Page with a counter | 106 kB | 148 kB | **76 kB** |

This is everything the page loads, compressed. One client component is enough to add vein's WebAssembly module, about 100 kB; further components add little.

## Development

From saving a file to seeing the change in the browser.

| | vein | Next.js | Vessel |
|---|---|---|---|
| Changed text | 78 ms | 179 ms | **25 ms** |
| Changed code | 1,286 ms | 180 ms | **35 ms** |
| Production build | 1.0 s | 5.1 s | **0.6 s** |

vein compiles your app again for each change in code. Text and attributes show [before that is done](/start#make-your-first-edit). On our Mac a change in code took 2.3 seconds, because macOS checks every new program.

The build times start without the last build's output, but Blood keeps a cache elsewhere. Its first build on a machine took 8 to 11 seconds on our Mac.

## Run it yourself

```sh
npm i --prefix /tmp/tools autocannon playwright-core
TOOLS=/tmp/tools node bench/run.mjs /tmp/work
```

The pages and the script are in [`bench/`](https://github.com/tsiresymila1/vein/tree/main/bench). Tell us if one of the other two could be set up better.
