# Client components

State, events and effects in the browser, written in Blood as you would write React.

## When you need one

Links, back and forward already work without a full reload, and [actions can hold state](/actions#components-with-state) with no code in the browser. Use a client component for what must answer at once: typing, toggles, timers.

## Your first one

Start the file with `"use client"`:

```bloodx app/counter/counter.bloodx
"use client"
namespace app.counter.widget

pub fn counter(start: i64) -> html.Html {
    let (n, set_n) = use_state(start)
    <button onClick={() => set_n(n + 1)}>Clicked {n} times</button>
}
```

```bloodx app/counter/page.bloodx
<app.counter.widget.Counter start={5} />
```

The server renders the component into the page, so visitors see it at once. vein also compiles it to WebAssembly, which takes over in the browser.

## Set up

Two things are needed once:

- LLVM, which makes the WebAssembly: `brew install llvm lld` on macOS, `apt install clang lld` on Debian and Ubuntu.
- This line in `package.blood`. Apps from `vein create` have it.

```blood package.blood
ffi: Ffi { symbols: ["vein_client"] }
```

## Hooks

| Hook | |
|---|---|
| `let (n, set_n) = use_state(0)` | a value that is kept between renders |
| `set_n(n => n + 1)` | starts from the latest value |
| `use_effect(() => { .. }, [a, b])` | runs after the first render, and when `a` or `b` changes |
| `use_interval(1000, () => ..)` | runs every second while the component is on the page |
| `use_fetch("/api/x")` | the text at a URL, or `None` until it arrives |
| `use_pathname()`, `use_search_param("q")` | the page's URL |

As in React, call hooks in the same order on each render. The setter is always `set_` and the name. State can be anything with `@derive(std.Json)`; a plain `0` is an `i64`.

An effect has no cleanup function. Use `use_interval` for timers: it stops by itself.

## Events

```bloodx
<input value={draft} onInput={e => set_draft(e.value)} />
<input type="checkbox" checked={done} onChange={e => set_done(e.checked)} />
<form onSubmit={() => save()}>..</form>
```

An event has `value`, `checked`, `key`, `x` and `y`. `onSubmit` doesn't leave the page; for other events, call `e.prevent_default()`.

Supported: `onClick`, `onDoubleClick`, `onInput`, `onChange`, `onSubmit`, `onKeyDown`, `onKeyUp`, `onFocus`, `onBlur`, `onMouseEnter`, `onMouseLeave`, `onPointerDown`, `onPointerMove` and `onPointerUp`.

## Components inside components

Client components can use each other and pass functions down. Give items of a list a `key`, so each keeps its own state when the list changes.

```bloodx
{for t in todos { <Row key={t.id} todo={t} on_pick={id => set_picked(id)} /> }}
```

```bloodx
fn row(todo: Todo, on_pick: u64 -> ()) -> html.Html {
    <li onClick={() => on_pick(todo.id)}>{todo.text}</li>
}
```

A page can pass its own markup as children: `<Tabs><ServerPart /></Tabs>`. Props that come from the server need `@derive(std.Json)`, and can't be functions.

## Talk to the page and the server

From a handler or an effect:

| Call | |
|---|---|
| `vein.push("/x")` | goes to a page |
| `vein.refresh()` | asks the server for this page again; state is kept |
| `vein.set_title("..")` | changes the title |
| `vein.focus("#name")` | puts the cursor there |

To change data, use a form with an [action](/actions), inside the component as well.

## What it costs

The browser downloads one module for all your components, on pages that have one. Ours, with six components, is 109 kB compressed. An event runs the whole component again in WebAssembly and changes only what differs on the page.

A component has no access to services, files or secrets. The compiler refuses `needs` there.

## JavaScript islands

For a chart library or an editor, mount an ES module from `public/`. It exports a function that takes the element and its props:

```js public/islands/clock.js
export default function (el, props) {
  const timer = setInterval(() => { el.textContent = new Date().toLocaleTimeString(props.locale); }, 1000);
  return { update(next) { props = next; }, unmount() { clearInterval(timer); } };
}
```

```bloodx
<vein.Island src="/islands/clock.js" props={Clock { locale: "fr" }}><p>…</p></vein.Island>
```

vein leaves the element's content alone and doesn't bundle: import a build that browsers can load.
