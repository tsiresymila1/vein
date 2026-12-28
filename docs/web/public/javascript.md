# TypeScript & npm

Use React components and packages from npm beside your Blood pages. VeinJs compiles and bundles them; there is nothing to configure.

## Your first component

In the app's folder, `web/`, install React and esbuild:

```sh
npm install react react-dom
npm install --save-dev esbuild typescript @types/react oxc-transform react-refresh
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

VeinJs reads the props from your types. Forgetting `points` or misspelling `title` stops the build and names the `.tsx` file. When the type is imported from another file or extends one, VeinJs passes on whatever you write.

Values travel as JSON, so a type of your own needs `@derive(std.Json)`, and a function can't be a prop. VeinJs checks names, not whether a value has the right type.

Markup between the tags arrives as `children`:

```bloodx
<Box><em>Rendered by the server</em></Box>
```

When an action changes the data, the component gets new props and keeps its state.

## What the visitor sees first

`vein build` renders React components on [static pages](/rendering) to HTML. Visitors and search engines get the real content, and React then takes over what is there. Here the build runs JavaScript, with Node.js; the server doesn't. To render components for each request too, see [below](#react-for-each-request).

| The component | On the page | In the browser |
|---|---|---|
| has state, effects or handlers | its HTML | React takes over |
| has none of those | its HTML | nothing: no React, no script |
| can't run without a browser | `fallback` | React draws it |

VeinJs finds out by rendering it, so there is nothing to mark. The build names each component it couldn't render, and why. Most often that is `window` used outside of an effect or a handler.

A page that is rendered for each request can't wait for a build. If it shows a component with the same props as a static page did, it uses that HTML. Otherwise it sends `fallback`, and React draws the component in the browser. Two things change that: a [component in Blood](/client), or the package `react`.

## React for each request

The package `react` puts a small JavaScript engine, [QuickJS](https://github.com/quickjs-ng/quickjs), inside your server. Components then come as HTML on every page, whatever their props are. No Node.js runs beside it, and the build doesn't need Node.js to render either.

```blood web/package.blood
Dep { name: "react", source: .Git { url: "https://github.com/tsiresymila1/vein.git", tag: "v0.12.10", path: "react" }, caps: [.Fs, .Clock], allow_ffi: true }
```

```blood web/main.blood
provide { std.sys.Host, react.Server, gen.App, vein.Runtime } { vein.serve()? }
```

Add the first line to `deps`, run `blood pkg lock`, and name `react.Server` before `gen.App`. That's all.

`react.Server` has to be provided in `main` itself. In an app from `vein create --full`, `main` calls `run`, so it takes two changes:

```blood web/main.blood
provide { std.sys.Host, react.Server } {                      // in `main`
fn run() needs { std.sys.Host, react.Components, sql.Db } ..  // so that `run` may use it
```

It adds about 1 MB to the server and a few MB of memory. It is much slower than Node.js at running JavaScript: a list of 100 rows took 3 milliseconds, where Node.js needs 0.08. That is fine for cards, tables and forms. For very large React pages, keep them static, or write the big part in Blood.

A component that takes longer than a second, or needs a browser, is left to the browser, and the log says so once. While it renders, that process serves nobody else.

As with React elsewhere, the first render in the browser must match the HTML. Read the time, the window's size or stored settings in an effect.

## Talk to the server

Import from `"vein"`. VeinJs writes that module for your app, so your editor completes the names of your own actions and pages.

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

An action that [returns a value](/actions#answer-with-a-value) gives it to the component. TypeScript knows its type from the Blood `struct`, so renaming a field there is a mistake here:

```tsx
const answer = await action.seats.free({ wanted: 3 })
if (answer) setFree(answer.free)
```

The answer is `undefined` when the action failed or led to another page. `vein check` finds a wrong field name.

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

React adds about 70 kB compressed to a page with an interactive component. If it only needs a toggle, HTML or a [Blood component](/client) may do.

## While you edit

Install two more packages, and React components keep their state when you change them:

```sh
npm install --save-dev oxc-transform react-refresh
```

A change then shows in about a quarter of a second in our tests: only your code is compiled and loaded again, and neither the server nor the page restarts. A component whose hooks changed starts over, and so do scripts without React. Without these packages, every script component starts over.

In `vein dev`, components are drawn in the browser, so you see `fallback` first. Mistakes appear on the page with their line.

## How it is built

[esbuild](https://esbuild.github.io), a native program, bundles your code with its packages. While you edit, [Oxc](https://oxc.rs) prepares components so that React can exchange them.

`vein check` also runs TypeScript, if it is installed. The first time, VeinJs writes a `tsconfig.json`; it's yours to change.

Node.js is needed to install packages, and to render components during the build unless you use the [package `react`](#react-for-each-request). It never runs on the server. The `Dockerfile` of a new app installs it for the build and runs `npm ci` when there is a `package.json`, so commit `package-lock.json`.
