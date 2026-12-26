# Browser code

Most pages need none. When one does, mount an ES module.

## What vein does for you

Links, forms, back and forward work without a full reload, and [actions can hold state](/actions#components-with-state). Start there.

## Islands

An island is a component that runs in the browser. Put a module in `public/` and export a function that takes the element and its props:

```js public/islands/counter.js
export default function (el, start) {
  let n = start;
  const button = el.appendChild(document.createElement("button"));
  const draw = () => { button.textContent = `Count: ${n}`; };
  button.onclick = () => { n += 1; draw(); };
  draw();
}
```

```bloodx
<vein.Island src="/islands/counter.js" props={5u64}>
    <p>Loading…</p>
</vein.Island>
```

Props can be anything with `@derive(std.Json)`. The content is shown until the module has loaded, and to visitors without JavaScript.

## Updates and cleanup

vein leaves an island's DOM alone when the page around it changes, so its state survives. Return an object to hear about it:

```js
return {
  update(props) { /* the server sent new props */ },
  unmount() { /* stop timers, close sockets */ },
};
```

## React, Vue and others

vein doesn't bundle. Import a build that browsers can load, or point your own bundler's output at `public/`.

```js public/islands/chart.js
import { createElement, useState } from "https://esm.sh/react@19";
import { createRoot } from "https://esm.sh/react-dom@19/client";

function Chart({ points }) {
  const [i, pick] = useState(0);
  return createElement("button", { onClick: () => pick((i + 1) % points.length) }, points[i]);
}

export default function (el, props) {
  const root = createRoot(el);
  const draw = (props) => root.render(createElement(Chart, props));
  draw(props);
  return { update: draw, unmount: () => root.unmount() };
}
```

## Scripts on every page

Add a `<script src="..." defer></script>` to `extra` in your root `layout_metadata`. It runs once: moving between pages doesn't load it again, so listen for events on `document`.
