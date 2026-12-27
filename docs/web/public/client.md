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

The server renders the component into the page, so visitors see it at once. VeinJs also compiles it to WebAssembly, which takes over in the browser.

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
| `let (shown, set_shown) = use_optimistic(todos)` | the server's value, until you set another one while an action runs |
| `use_ref(0)` | a value that is kept but doesn't cause a render: `r.get()`, `r.set(1)` |
| `use_context("theme", "light")` | the value of the nearest `<vein.Context>`, or the fallback |
| `use_pending()` | whether a page or an action is on its way |
| `use_interval(1000, () => ..)` | runs every second while the component is on the page |
| `use_fetch("/api/x")` | the text at a URL, or `None` until it arrives |
| `use_pathname()`, `use_search_param("q")` | the page's URL |

As in React, call hooks in the same order on each render. The setter is always `set_` and the name. State can be anything with `@derive(std.Json)`; a plain `0` is an `i64`.

To clean up after an effect, end it with `return () => ..`. That runs before the next time and when the component leaves the page, with the values from before:

```bloodx
use_effect(() => {
    vein.set_title("Room $n")
    return () => vein.set_title("Lobby")
}, [n])
```

Timers from `use_interval` stop by themselves.

## Context

```bloodx
<vein.Context name="theme" value={theme}>
    <Toolbar />
</vein.Context>
```

Any client component inside finds the value with `use_context`. It doesn't cross from one component on the page to another: put the shared state in a parent.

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
| `vein.replace("/x")`, `vein.back()` | the same without a new step, and one step back |
| `vein.refresh()` | asks the server for this page again; state is kept |
| `vein.set_title("..")` | changes the title |
| `vein.focus("#name")` | puts the cursor there |
| `vein.invoke("#dialog", "showModal")` | calls a method of an element, such as `play` or `scrollIntoView` |
| `vein.copy("..")` | puts text on the clipboard |

## Call an action

A handler can run a server [action](/actions) without a form. Name each value; they arrive as the form's fields.

```bloodx
<button onClick={() => action.todos.toggle(id: todo.id)}>Done</button>
```

The page then shows what the action changed, and components keep their state. A form with `action={action.todos.add}` works in a component as well, and before the module has loaded.

## Don't wait for the server

`use_optimistic` shows a result before the action is done. When it is, the server's value counts again, so an action that failed corrects itself.

```bloodx
pub fn like(count: u64) -> html.Html {
    let (shown, set_shown) = use_optimistic(count)
    <button onClick={() => { set_shown(n => n + 1); action.likes.add() }}>♥ {shown}</button>
}
```

## What it costs

The browser downloads one module for all your components, on pages that have one. Ours, with six components, is 109 kB compressed. An event runs the whole component again in WebAssembly and changes only what differs on the page.

A component has no access to services, files or secrets. The compiler refuses `needs` there.

## JavaScript islands

For React and packages from npm, see [TypeScript & npm](/javascript). To use a module as it is, without compiling, put it in `public/`. It exports a function that takes the element and its props:

```js public/islands/clock.js
export default function (el, props) {
  const timer = setInterval(() => { el.textContent = new Date().toLocaleTimeString(props.locale); }, 1000);
  return { update(next) { props = next; }, unmount() { clearInterval(timer); } };
}
```

```bloodx
<vein.Island src="/islands/clock.js" props={Clock { locale: "fr" }}><p>…</p></vein.Island>
```

VeinJs leaves the element's content alone and doesn't bundle: import a build that browsers can load.
