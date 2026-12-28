# Quick start

VeinJs is a full-stack web framework that builds your app into one native program. Create one here, change a page and add another. [How it works](/ideas) has the ideas behind it.

## Install

```sh
curl -fsSL https://veinjs.vercel.app/install.sh | sh
```

It runs on macOS 15+ with Apple Silicon and on Linux x86-64. [The script](https://veinjs.vercel.app/install.sh) puts `vein` and the version of [Blood](https://github.com/anomalyco/blood) it needs into `~/.blood`, and adds that to your `PATH`. Then open a new terminal and ask what is missing:

```sh
vein doctor
```

It tells you how to get Clang 16 or newer, which VeinJs needs, and LLVM, which only [client components](/client#set-up) need.

`vein upgrade` gets the newest version. An app keeps the one in its `package.blood` until you change it there; `vein doctor`, run in the app's folder, says how.

## Create an app

```sh
vein create my-app
cd my-app/web
vein dev
```

Open [localhost:3000](http://localhost:3000). `PORT=4000 vein dev` picks another port.

## Set up your editor

In VS Code:

```sh
curl -fsSLO https://github.com/tsiresymila1/vein/releases/latest/download/vein-bloodx.vsix
code --install-extension vein-bloodx.vsix
```

[Editors](/editors) has Antigravity, Cursor, Zed and Neovim, and the settings for Tailwind and for formatting when you save.

## Make your first edit

Change the heading in `app/page.bloodx` and save. The page updates in place: what you typed or opened stays.

```bloodx app/page.bloodx
namespace app

pub fn page() -> html.Html {
    <h1>Hello from Blood</h1>
}
```

A `.bloodx` file is Blood with [JSX-like markup](/markup).

Changed text, attributes and tags show at once, while the compiler still works. So does a changed calculation or condition, between tags or in an attribute, such as `{price * 3}` made `{price * 4}`, `class={if n > 3 { "many" } else { "few" }}` or `disabled={!open}`. It has to be one before and after, with names that were already in it: `{price}` made `{price * 3}` waits for the build.

Small functions and constants of the same `.bloodx` file count too. Change `fn weight(id: u64) -> u64 { id * 3 }` or `const LIMIT: u64 = 3`, and every value that uses them follows. Such a function takes and returns numbers, texts or `bool`, and has nothing but `let`s and one expression in it, without other calls than to functions like it. A `let` in the page itself, a loop or a query waits for the build.

For this, `vein dev` writes what a value was made from into the page, as comments and `data-v-` attributes: the price here, and `n`. `vein build` never does, and neither does `vein dev` with `HOST=0.0.0.0`. Keep it in mind when you share your dev server in another way. Changed code takes as long as the build: a second or two for a small app.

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
