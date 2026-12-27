# TypeScript & npm

Use React components and packages from npm beside your Blood pages. vein compiles and bundles them; there is nothing to configure.

## Your first component

In the app's folder, `web/`, install React and esbuild:

```sh
npm install react react-dom
npm install --save-dev esbuild typescript @types/react
```

Write a component in a `.tsx` file under `app/`:

```tsx app/shop/chart.tsx
import { Bar, BarChart, XAxis } from "recharts"

interface Props {
  points: { day: string; count: number }[]
  title?: string
}

export function Chart({ points, title = "Visits" }: Props) {
  return (
    <figure>
      <figcaption>{title}</figcaption>
      <BarChart width={480} height={200} data={points}>
        <XAxis dataKey="day" />
        <Bar dataKey="count" fill="#c4133a" />
      </BarChart>
    </figure>
  )
}
```

`recharts` is a package like any other: `npm install recharts`.

Then use it as a tag:

```bloodx app/shop/page.bloodx
namespace app.shop

@derive(std.Json)
struct Point { day: str, count: u64 }

pub fn page() -> html.Html {
    let points = [Point { day: "Mon", count: 3 }, Point { day: "Tue", count: 5 }]
    <Chart points={points.to_vec()} fallback={<p>Drawing…</p>} />
}
```

The folder gives the name, as for other components: `app/shop/chart.tsx` exports `<app.shop.Chart>`, and pages in the same folder can leave out the prefix. Export components as named functions.

## Props

vein reads the props from your types. Forgetting `points` or misspelling `title` stops the build and names the `.tsx` file. When the type is imported from another file or extends one, vein passes on whatever you write.

Values travel as JSON, so a type of your own needs `@derive(std.Json)`, and a function can't be a prop. vein checks names, not whether a value has the right type.

Markup between the tags arrives as `children`:

```bloodx
<Box><em>Rendered by the server</em></Box>
```

When an action changes the data, the component gets new props and keeps its state.

## What the server renders

The server has no JavaScript engine, so it sends `fallback`, and React draws the component in the browser. Search engines and visitors without JavaScript see the fallback. Put text that matters in a page, or in a [client component](/client) written in Blood, which the server does render.

## Talk to the server

Import from `"vein"`. vein writes that module for your app, so your editor completes the names of your own actions and pages.

```tsx app/shop/buy.tsx
import { action, push, to } from "vein"

export function Buy({ id }: { id: number }) {
  return (
    <>
      <button onClick={() => action.shop.buy({ id })}>Buy</button>
      <button onClick={() => push(to.about())}>About us</button>
    </>
  )
}
```

| | |
|---|---|
| `action.shop.buy({ id })` | runs an [action](/actions) and shows what it changed; resolves when that is done |
| `to.blog.slug("hello")` | the URL of a page |
| `push(url)`, `replace(url)`, `back()` | change the page |
| `refresh()` | asks the server for this page again |

## Without React

In a `.ts` file, export a function that takes an element and its props. It can return `update` and `unmount`:

```ts app/shop/clock.ts
export function clock(el: HTMLElement, props: { zone: string }) {
  const show = () => { el.textContent = new Date().toLocaleTimeString("en", { timeZone: props.zone }) }
  const timer = setInterval(show, 1000)
  show()
  return {
    update(next: { zone: string }) { props = next; show() },
    unmount() { clearInterval(timer) },
  }
}
```

```bloodx
<Clock zone="Asia/Tokyo" />
```

This suits editors, maps and other packages that want an element. For Preact, install `preact` instead of React and set `"jsxImportSource": "preact"` in `tsconfig.json`.

## Styles and files

Import CSS where you need it. `chart.module.css` gives class names of its own. The styles are in the page before it shows. Images and fonts you import become URLs.

```tsx
import "./chart.css"
import styles from "./card.module.css"
import logo from "./logo.svg"
```

## What the browser downloads

Each file with components is a module, and only pages that use it load it. Code that several share, such as React, is split off and loaded once. Files have a version or a hash in their URL and are kept for good; the page names them in its head, so they start loading at once.

React adds about 70 kB compressed. If a page only needs a toggle, HTML or a [Blood component](/client) may do.

## How it is built

[esbuild](https://esbuild.github.io) does the work, a native program that bundles React and a chart library in about 0.1 seconds. In `vein dev`, a change in a `.tsx` file needs no Blood compiler: it shows in under a second without a reload, though components lose their state. Mistakes appear on the page.

`vein check` also runs TypeScript, if it is installed. The first time, vein writes a `tsconfig.json`; it's yours to change.

Node.js is needed to install packages, never on the server. The `Dockerfile` of a new app runs `npm ci` when there is a `package.json`, so commit `package-lock.json`.
