# Quick start

Create an app, change a page and add a route.

## Install

vein needs [Blood](https://github.com/anomalyco/blood) 0.0.23 and Clang 16 or newer. It runs on macOS 15+ with Apple Silicon and on Linux x86-64.

```sh Blood
curl -fsSLO https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh
sh install.sh --version 0.0.23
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

## Make your first edit

Change the heading in `app/page.blood` and save. The browser reloads by itself.

```blood app/page.blood
namespace app

pub fn page() -> html.Html {
    html"<h1>Hello from Blood</h1>"
}
```

If the code doesn't compile, the page shows the error and the last working version keeps running.

## Add a route

The folder name gives the page its URL, and the file says which folder it is in.

```blood app/weather/page.blood
namespace app.weather

pub fn page() -> html.Html {
    let days = [html"<li>$d</li>" for d in ["Sunny", "Rain", "Fog"]]
    html"<h1>Weather</h1><ul>$days</ul>"
}
```

Open `/weather`. To link to it, write `vein.link("/weather", html"Weather")`.

## What is in the project

| Path | |
|---|---|
| `workspace.blood` | the Blood version and what packages may access |
| `web/app/` | pages, layouts, actions |
| `web/public/` | files served as they are |
| `web/main.blood` | provides the services pages ask for |
| `web/routes.gen.blood` | written by vein from `app/`; don't edit it |

## Commands

| Command | |
|---|---|
| `vein create NAME` | starts a new app |
| `vein dev` | builds, serves and reloads on save |
| `vein build` | makes an optimized server and prerenders static pages |
| `vein start` | runs that server and restarts it after a crash |
| `vein export` | writes a static site to `out/` |
| `vein gen` | only writes `routes.gen.blood` |
