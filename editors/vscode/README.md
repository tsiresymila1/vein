# .bloodx for VS Code

Blood with JSX-like markup, for apps built with [VeinJs](https://veinjs.vercel.app).

- Highlighting
- Errors from `vein check`, under the code you wrote, each time you save
- Completion for your components and their props, HTML, `action.`, `to.` links, hooks in client components, the names in scope, and after a dot the methods and fields of the value
- Format Document: indentation, spaces and empty lines; it doesn't break or join lines
- Hover: the signature and the documentation of a function, a component or a type, and where a local name's value comes from
- Go to Definition, Find All References and an outline

Install the `.vsix` from the [latest release](https://github.com/tsiresymila1/vein/releases/latest). It works in Antigravity, Cursor and Windsurf too, with their own command instead of `code`. For Zed, see [zed-bloodx](https://github.com/tsiresymila1/zed-bloodx).

```sh
code --install-extension vein-bloodx.vsix
```

It runs `vein` from your `PATH` or `~/.blood/bin`. If yours is elsewhere, set `vein.path` to its full path. Nothing runs until you trust the folder.

All but the highlighting works in `.blood` files too. For that, add Blood's own extension.

## Working on it

`npm test` checks what is offered where. `test/editor.js` runs in a real editor; its first line says how.
