# Quick start

VeinJs is a full-stack web framework that builds your app into one native program. Create one here, change a page and add another. [How it works](/ideas) has the ideas behind it.

## Install

VeinJs needs [Blood](https://github.com/anomalyco/blood) 0.0.24 and Clang 16 or newer. It runs on macOS 15+ with Apple Silicon and on Linux x86-64.

```sh Blood
curl -fsSLO https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh
sh install.sh --version 0.0.24
export PATH="$HOME/.blood/bin:$PATH"
```

```sh vein, on macOS
curl -fsSL https://github.com/tsiresymila1/vein/releases/latest/download/vein-macos-arm64.tar.gz | tar -xz -C ~/.blood/bin
```

```sh vein, on Linux
curl -fsSL https://github.com/tsiresymila1/vein/releases/latest/download/vein-linux-x64.tar.gz | tar -xz -C ~/.blood/bin
```

## Create an app

```sh
vein create my-app
cd my-app/web
vein dev
```

Open [localhost:3000](http://localhost:3000). `PORT=4000 vein dev` picks another port.

## Set up your editor

### VS Code, Antigravity, Cursor and Windsurf

The same extension works in all of them. It colours `.bloodx` files, shows mistakes when you save, and completes your components, their props, actions and links. After a dot it lists what the value has: `params.` offers `get`, with its arguments. Hover over a name for its type and its documentation, go to where it is defined, or list everywhere it is used. **Format Document** indents and spaces the file, without breaking or joining lines. All of that works in `.blood` files too.

```sh
curl -fsSLO https://github.com/tsiresymila1/vein/releases/latest/download/vein-bloodx.vsix
code --install-extension vein-bloodx.vsix
```

In another editor, use its own command for `code`: `cursor`, `windsurf` or, on a Mac, `"/Applications/Antigravity IDE.app/Contents/Resources/app/bin/antigravity-ide"`. Or open the list of extensions, then the `...` menu, and choose **Install from VSIX**.

### Zed

[Our extension](https://github.com/tsiresymila1/zed-bloodx) does the same, with indentation and an outline too. It isn't in Zed's list yet:

```sh
git clone --depth 1 https://github.com/tsiresymila1/zed-bloodx
```

In Zed, open the command palette, run **zed: install dev extension** and choose the folder. For the colours of plain `.blood` files, install [Blood's own](https://github.com/anomalyco/blood/tree/HEAD/editors/zed) the same way.

### Neovim and others

`vein-lsp.js`, in [each release](https://github.com/tsiresymila1/vein/releases/latest), is a language server: errors, completion, hover, go to definition, references, an outline and formatting. It needs Node.js 18 or newer, and speaks over stdin and stdout.

```lua init.lua
vim.filetype.add({ extension = { bloodx = "bloodx" } })
vim.lsp.config("vein", { cmd = { "node", "/path/to/vein-lsp.js" }, filetypes = { "bloodx", "blood" }, root_markers = { "package.blood" } })
vim.lsp.enable("vein")
```

## Make your first edit

Change the heading in `app/page.bloodx` and save. The page updates in place: what you typed or opened stays.

```bloodx app/page.bloodx
namespace app

pub fn page() -> html.Html {
    <h1>Hello from Blood</h1>
}
```

A `.bloodx` file is Blood with [JSX-like markup](/markup).

Changed text, attributes and tags show at once, while the compiler still works. Changed code takes as long as the build: a second or two for a small app.

If the code doesn't compile, the page shows the error and the last working version keeps running.

> On a Mac, macOS checks each new build before its first run, which took 0.8 seconds in our tests. Apple lets you exempt what a terminal starts: add your terminal under **System Settings → Privacy & Security → Developer Tools**. That turns the check off for everything you run from it, so decide whether you want that.

## Add a route

The folder name gives the page its URL, and the file says which folder it is in.

```bloodx app/weather/page.bloodx
namespace app.weather

pub fn page() -> html.Html {
    <>
        <h1>Weather</h1>
        <ul>{for day in ["Sunny", "Rain", "Fog"] { <li>{day}</li> }}</ul>
    </>
}
```

Open `/weather`. To link to it, write `<vein.Link href="/weather">Weather</vein.Link>`.

## What is in the project

| Path | |
|---|---|
| `workspace.blood` | the Blood version and what packages may access |
| `web/app/` | pages, layouts, actions |
| `web/public/` | files served as they are |
| `web/main.blood` | provides the services pages ask for |
| `web/gen/` | written by VeinJs: compiled `.bloodx` files and the routes. Don't edit it |

## Commands

| Command | |
|---|---|
| `vein create NAME` | starts a new app |
| `vein create NAME --full` | starts one with a database, accounts and more |
| `vein dev` | builds, serves and reloads on save |
| `vein build` | makes an optimized server and prerenders static pages |
| `vein start` | runs that server and restarts it after a crash |
| `vein check` | finds mistakes without building |
| `vein test` | runs your tests |
| `vein export` | writes a static site to `out/` |
| `vein gen` | only writes `gen/` |
| `vein symbols` | lists components, actions and links as JSON, for editors |

## Where to go next

Working with an AI agent? [Give it the skill](/agents). Build something real with the [tutorial](/tutorial), or start from a [full-stack app](/fullstack) that has accounts and a database. New to Blood? [This page](/blood) puts it next to TypeScript.
