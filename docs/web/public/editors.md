# Editors

Mistakes under your code when you save, completion, documentation when you hover, and a formatter. It works in VS Code and its relatives, in Zed, and in any editor that speaks the language server protocol.

| | `.bloodx` | `.blood` |
|---|---|---|
| Errors from `vein check`, when you save | yes | yes |
| Completion of names, methods and fields | yes | yes |
| Completion of components, props, HTML, actions and links | yes | |
| Hover, go to definition, find references, outline | yes | yes |
| Format | yes | yes |
| Colours | yes | from Blood's own extension |

First [install VeinJs](/start#install). The editor looks for `vein` on your `PATH` and in `~/.blood/bin`.

## VS Code, Antigravity, Cursor and Windsurf

```sh
curl -fsSLO https://github.com/tsiresymila1/vein/releases/latest/download/vein-bloodx.vsix
code --install-extension vein-bloodx.vsix
```

In another editor, use its own command for `code`: `cursor`, `windsurf` or, on a Mac, `"/Applications/Antigravity IDE.app/Contents/Resources/app/bin/antigravity-ide"`. Or open the list of extensions, then the `...` menu, and choose **Install from VSIX**.

Then run **Developer: Reload Window** from the command palette. Everything works without settings. These are useful:

```json settings.json
{
  "[bloodx]": { "editor.formatOnSave": true },
  "[blood]": { "editor.formatOnSave": true },
  "files.exclude": { "**/gen": true }
}
```

`gen/` holds the Blood that VeinJs writes from your files, so you never edit it. If `vein` is somewhere else, set `"vein.path"` to its full path.

## Zed

[Our extension](https://github.com/tsiresymila1/zed-bloodx) isn't in Zed's list yet. It needs [Rust from rustup](https://rustup.rs) to be built:

```sh
git clone --depth 1 https://github.com/tsiresymila1/zed-bloodx
```

Open the command palette, run **zed: install dev extension** and choose the folder. For the colours of plain `.blood` files, install [Blood's own](https://github.com/anomalyco/blood/tree/HEAD/editors/zed) the same way.

Zed gets the newest language server when it starts. After an update of VeinJs, quit Zed and open it again.

If `vein` is somewhere else, give its full path:

```json settings.json
{
  "lsp": {
    "vein-lsp": { "initialization_options": { "path": "/full/path/to/vein" } }
  }
}
```

## Tailwind class names

[Tailwind](/assets#tailwind) itself needs no setting. These are for completing class names, and for seeing their CSS when you hover.

**VS Code and its relatives:** install [Tailwind CSS IntelliSense](https://marketplace.visualstudio.com/items?itemName=bradlc.vscode-tailwindcss). Our extension tells it about `.bloodx`, from version 0.12.8 on. With an older one, add:

```json settings.json
{
  "tailwindCSS.includeLanguages": { "bloodx": "html" }
}
```

**Zed** has it built in. Turn it on for `.bloodx`:

```json settings.json
{
  "languages": {
    "Bloodx": { "language_servers": ["vein-lsp", "tailwindcss-language-server", "..."] }
  },
  "lsp": {
    "tailwindcss-language-server": {
      "settings": { "includeLanguages": { "bloodx": "html" } }
    }
  }
}
```

If your settings have `"languages"` or `"lsp"` already, add these lines inside them: the second of two equal names wins.

## Neovim and others

`vein-lsp.js`, in [each release](https://github.com/tsiresymila1/vein/releases/latest), is the language server. It needs Node.js 18 or newer, and speaks over stdin and stdout.

```lua init.lua
vim.filetype.add({ extension = { bloodx = "bloodx", blood = "blood" } })
vim.lsp.config("vein", {
  cmd = { "node", "/path/to/vein-lsp.js" },
  filetypes = { "bloodx", "blood" },
  root_markers = { "package.blood" },
})
vim.lsp.enable("vein")
```

## When something is missing

- **"vein was not found".** Choose **Install** in that message, or run the [installer](/start#install). Then save a file, or open the editor again.
- **No completion after a dot.** The first time, the names of your app and its packages are read, which takes a few seconds. They come from the last version that compiled: a new function shows up in other files after you save it without mistakes.
- **Nothing at all.** Run `vein doctor` in your app's folder. In Zed, **dev: open language server logs** shows what the server said; in VS Code, look under **Output**.
- **Format does nothing.** The file is laid out well already, or a bracket or tag isn't closed. The formatter doesn't break or join lines.
