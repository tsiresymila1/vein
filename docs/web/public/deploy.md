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

## Deploy to Cloudflare Workers

This is new, and made for small apps. It fits Cloudflare's free plan:

```sh
vein build --cloudflare
npx wrangler dev       # try it here
npx wrangler deploy
```

Your app becomes WebAssembly in `.vein/worker/`, about 0.8 MB compressed for a new app and 1.1 MB with a database and accounts. The first build writes `wrangler.jsonc`, which is yours to change. Settings and secrets come from `npx wrangler secret put NAME`, and from `.dev.vars` on your computer; read them with `std.sys.Env.var` as usual.

Pages, actions, forms, cookies, client components, `route.blood`, `proxy.blood`, accounts, a database, e-mail, sign-in with Google and others, `vein.relay`, WebSockets, live pages and jobs work. These don't:

- Files other than those in `public/`, `vein.image`'s resizing, and the package `react`.

Three more things differ from a server:

- Each request starts afresh. What you keep in memory is gone at the next one, the page cache included. `vein.allow` needs an app that runs in one place, as below: elsewhere it never says no.
- Cloudflare sends the files in `public/` itself, before your app runs. `proxy.blood` can't protect them, and `headers` in `config.blood` don't apply to them.
- An answer in parts, from `loading.bloodx`, `vein.Suspense`, `more` or `c.stream`, sends what is ready each time your app waits for another service. Parts that it computes or reads from its database arrive together, and `sleep` doesn't wait. The whole answer has up to 4 MB.

In `main`, only `std.sys.Host`, a database and `db.Session` may stand around `provide { .., gen.App, vein.Runtime } { vein.serve()? }`. An older app also needs `symbols: ["vein_*"]` in its `package.blood`.

The free plan allows 10 ms of processor time per request. Pages of our test app take 1 to 6 ms. A sign-up takes more, as passwords are made slow to guess: 80 ms at Cloudflare with VeinJs 0.15.0, and 200 ms with an e-mail. That is no trouble: accounts need a database, so the app runs [in one place](#one-place), and there Cloudflare [allows 30 seconds](https://developers.cloudflare.com/durable-objects/platform/limits/).

### Other services

Send requests with `vein.Fetch(false)`, as in [the recipes](/recipes). `http.ClientFetch` opens connections of its own, which a Worker can't, and the build says where you use it.

While your app waits, its request is put aside. It then runs again from the start, with the same time and random bytes, and takes the answers it already has. Nothing is written or sent twice, but the processor time counts again. The free plan allows 50 requests to others for each visit. Don't ask others inside a `db.tx`: everyone else waits meanwhile, and after 20 seconds there is no answer.

### One place

An app with a database, WebSockets, live pages or jobs runs in a Durable Object of Cloudflare: in one place, one request after another. The build adds it to `wrangler.jsonc`, or says which lines are missing there.

- Jobs start with the first visit after the first deployment, and go on without visitors from then on. Each run counts as a request and writes two or three rows, of 100,000 a day in the free plan: a job every ten seconds uses about a quarter.
- Sockets stay open while the app sleeps, which costs nothing. An open live page keeps it awake. The free plan has just enough for one app that is awake all day.
- A socket remembers the request it began with, cookies included. More than 12,000 characters are refused.

### The database

An app with `vein add db` keeps its data in a SQLite database at Cloudflare, in a Durable Object. It isn't your local `app.db`, and `DATABASE_URL` isn't used. Migrations run at the first request after a deployment.

- A request that takes back a transaction runs again from its start, without that part. Visitors only notice the time.
- A statement takes up to 100 values. Whole numbers above 9,007,199,254,740,991 can be written but not read: store them as text.

### With void

[void](https://void.cloud) deploys the same build. Install `void` and `vite` with npm, and add this file:

```ts vite.config.ts
import { voidPlugin } from "void";

export default { plugins: [voidPlugin()] };
```

`npx void deploy --platform cloudflare` then turns `wrangler.jsonc` into its own `void.config.ts`. Add `--atomic` the first time an app with a database is deployed.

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
