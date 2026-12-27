# Performance

What VeinJs does for speed by itself, and what is left to you.

## What you get without asking

| | |
|---|---|
| Pages that read nothing | rendered once, at build time |
| Links | fetched when a mouse, a finger or the keyboard reaches them, and kept for 30 seconds |
| A new page | only the differences are applied; scripts and stylesheets both pages use stay |
| `/style.css` in the head | gets a version in its URL, so the browser keeps it for a year and never asks again |
| Client components | their module starts loading with the page and compiles while it downloads |
| React components on static pages | rendered by the build; without interaction, no script at all |
| Scripts from npm | split by page, with shared code loaded once |
| Text, scripts and WebAssembly | compressed with gzip |
| Images | sized for the screen and loaded when they are about to be seen |

You write `href="/style.css"` and the browser sees `href="/style.css?v=935e10dc647a"`. When the file changes, so does the version. This works for `.css` and `.js` files from `public/` in the `<head>`. Fonts are kept for a week; rename the file if you change one.

## Keep pages static

`vein build` marks each page with `○` or `ƒ`. If you expected `○`, look at the signature of the page and of its layouts: `ctx: vein.Ctx`, `http.Request` or a service in `needs` makes it `ƒ`.

A common cause is a layout that reads a cookie to show who is signed in. That makes every page under it dynamic. Show it from a client component that asks a [route handler](/routing#route-handlers), or [cache the rest](/rendering#keep-the-page-around-them) with `PPR`.

## Do less per request

- Put `REVALIDATE` on pages that may be a minute old.
- Wrap slow queries and calls in [`vein.remember`](/rendering#cache-data).
- Load a list with one query, not one per item.
- Send the slowest part later with [`<vein.Suspense>`](/rendering#send-the-slow-parts-later).

A process renders one page at a time. On Linux, `WORKERS=4 vein start` uses more cores.

## Put it near its data

Distance is often the largest part of the wait. Our blog runs in the eastern United States: from southern Africa each request takes about 0.33 seconds, and nearly all of it is travel. Choose the region closest to your visitors, and the database in the same region as the app.

## Keep client components few

The first one adds about 100 kB to the pages that use it. A menu or a tab rarely needs one: `<details>`, `<dialog>` and CSS go far. What the module contains matters too. The Markdown preview in our blog's editor brings it to about 270 kB, because it includes a Markdown parser.

## Measure

Open your browser's network panel with the cache on, and load a page twice. The second time, only the page itself should reach the server.

```sh
npx autocannon -c 32 -d 10 http://localhost:3000/    # requests per second
```

Measure `vein build` and `vein start`. `vein dev` compiles without optimization and caches nothing. Our own numbers are in [Benchmarks](/benchmarks).
