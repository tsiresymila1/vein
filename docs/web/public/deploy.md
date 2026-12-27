# Deployment

A VeinJs app is one binary, its `public/` folder and its prerendered pages.

## Deploy to Vercel

Apps from `vein create` have a `Dockerfile` and a `vercel.json`. With a current Vercel CLI, run this in the project's folder:

```sh
npx vercel@latest deploy --prod
```

Vercel builds the container and runs it as a function: [our example app](https://vein-example.vercel.app) is deployed this way. The first build takes about three minutes. The container holds little beside your app: 13 MB for our example, without a shell or a package manager. After a quiet period, the first request that needs the server can take several seconds; [fixed pages and files](/performance#close-to-your-visitors) don't need it.

The server runs in the eastern United States unless you choose another region in `vercel.json`, with `"regions": ["fra1"]` for Frankfurt. Pick the one closest to your database, or to your visitors.

Vercel runs as many copies as it needs and stops them when it likes, so memory and files don't last and aren't shared. That includes VeinJs's cache: `revalidate_path` reaches one copy only. Keep data in a database.

The same `Dockerfile` works on Fly.io, Railway, Cloud Run and others.

## Run it on a server

Build on the same kind of machine you deploy to:

```sh
vein build
PORT=3000 vein start
```

To deploy without the toolchain, copy the `.vein` folder and `public/`, keep their layout, and run `.vein/server` from the folder that holds them. It starts its own workers and replaces those that crash.

## Put a proxy in front

Blood's TLS is unaudited, so let another server handle HTTPS. With Caddy:

```text Caddyfile
example.com {
    encode
    reverse_proxy localhost:3000
}
```

nginx needs two settings: actions compare `Host` with the browser's `Origin`, and streaming needs buffering off.

```text nginx.conf
location / {
    proxy_pass http://localhost:3000;
    proxy_set_header Host $http_host;
    proxy_buffering off;
}
```

VeinJs compresses text and WebAssembly with gzip. Pages it [sends in parts](/rendering) go out uncompressed: let the proxy compress those if it can stream them.

## Several processes

The server watches itself. If a page hits a trap, only its process ends, and another takes its place within a second. That works in a container too, where nothing else would.

Each process renders one page at a time, so a slow page holds up the others. On Linux, run more:

```sh
WORKERS=4 vein start
```

`WORKERS=auto` starts one per processor, up to four, and an app from `vein create --full` does that in its container. In our test, eight pages of 1.5 seconds took 3 seconds instead of 12. macOS sends all connections to one process, so this only helps on Linux.

The processes share the port, the page cache's news and [live pages](/fullstack#live-pages). Everything else in memory is separate: keep your data in a database, or stay with one process, which is the default. SQLite is fine, as long as the processes run on one machine.

## Static export

An app with no `ƒ` route and no action can be served by any file host:

```sh
vein export
vein export --base /docs    # when it lives in a folder
```

The site is in `out/`. `config.blood` and `proxy.blood` don't apply, and `vein.image` uses the original files. With `--base`, links and other attributes are adjusted; in CSS, use relative URLs.

This documentation is exported that way.
