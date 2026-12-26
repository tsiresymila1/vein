# vein

The Next.js App Router, written in [Blood](https://github.com/anomalyco/blood). Pages render on the
server, forms call typed server actions, and one small script swaps pages in without a reload.

> Blood is pre-alpha (pinned to 0.0.23) and its TLS is unaudited. Put Caddy or nginx in front, and
> have it pass the original `Host` header: actions compare it with `Origin`.

## Start

```sh
export PATH="$HOME/.blood/bin:$PWD/bin:$PATH"
blood build vein.cli.main -o bin/vein
vein create ../my-app
cd ../my-app/web && vein dev        # http://localhost:3000
```

`example/` uses every feature below: `cd example && vein dev`.

| Command | |
|---|---|
| `vein dev` | builds, serves, reloads the browser on save, shows compile errors in the page |
| `vein build` | optimized server in `.vein/server`, static pages prerendered |
| `vein start` | runs it and restarts it after a crash. `PORT`, `HOST=0.0.0.0` |
| `vein export` | a static site in `out/`, for an app with no dynamic route or action |

## Conventions

| Next.js | vein |
|---|---|
| `app/page.tsx` | `app/page.blood`: `pub fn page() -> html.Html` |
| `layout.tsx`, `template.tsx` | `layout.blood`, `template.blood`: `pub fn layout(move children: html.Html) -> html.Html` |
| `loading.tsx` | `loading.blood`: `pub fn loading()`. Sent at once, the page streams in after |
| `not-found.tsx`, `error.tsx` | `not_found.blood`, `error.blood` |
| `route.ts` | `route.blood`: `get`, `post`, `put`, `patch`, `delete` |
| `[slug]`, `[...path]`, `[[...path]]`, `(group)`, `_private` | the same |
| `@modal`, `default.tsx` | `@modal/`, `default.blood` (`pub fn default()`); the layout takes `move modal: html.Html` |
| `(.)photo`, `(..)photo`, `(...)photo` | the same, inside an `@slot` |
| `params` | `params: vein.Params`: `params.get("slug")` |
| `searchParams`, `cookies()` | `ctx: vein.Ctx`: `ctx.query("q")`, `ctx.cookie("id")` |
| `metadata`, `generateMetadata` | `pub fn metadata(..) -> vein.Metadata`; in a layout, `layout_metadata` |
| `generateStaticParams` | `pub fn static_params() -> Vec<vein.Params>` |
| `export const revalidate = 60` | `pub const REVALIDATE: u64 = 60` |
| `revalidatePath("/x")` | `vein.Cache.revalidate_path("/x")`, with `needs { vein.Cache }` |
| `notFound()`, `redirect()` | `fail vein.Halt.NotFound`, `fail vein.Halt.Redirect("/x")` |
| `"use server"` | every `pub fn` in an `actions.blood` |
| `<form action={add}>` | `<form ${action.todos.add()}>` |
| `useState`, `useActionState` | an action that returns `html.Html` replaces its form; state travels in hidden fields |
| `onChange` | `${vein.submit_on("input")}` on the form |
| `"use client"` | `vein.island("/islands/x.js", props, fallback)`: an ES module in `public/` |
| `<Link>`, `<Image>`, `next/font` | `vein.link`, `vein.image`, `vein.font` |
| `proxy.ts` (middleware) | `proxy.blood`: `pub fn proxy(ctx: vein.Ctx) -> Option<http.Response>` |

- **Namespaces.** Each file declares its folder: `app/blog/[slug]/page.blood` is
  `namespace app.blog.slug`. `vein` says what to write if it's wrong.
- **Parameters.** Functions take only what they use, matched by type.
- **Caching follows from types.** A page is static when it, its layouts and slots take no
  `vein.Ctx` or `http.Request` and ask for no service. `REVALIDATE` also caches a page that uses
  services. Anything else renders on every request. `vein build` prints which is which.
- **Services.** A page asks for what it uses with `needs { web.Todos }`; `main.blood` provides it.
- **Auth.** A page runs before its layouts, so guard it in `proxy.blood`, the page or the action.

## Differences from Next.js

- Client components are written in JavaScript, not Blood. Blood runs on the server.
- One thread renders pages, so a slow page holds up the others. Blood's `sql.Db` can't be shared
  between threads yet.
- The cache is in memory: one per process, lost on restart, then refilled from the last build.
- A `loading` page needs JavaScript to be replaced. A redirect or 404 after it has been sent keeps
  status 200, as in Next.
- A slot with no page for the URL always shows `default.blood`, also on soft navigation. A URL that
  only a slot answers doesn't exist.
- No `revalidateTag`, `fetch` cache, internationalized routing, draft mode or Turbopack-style
  module reload: `vein dev` reloads the page.

## Layout

- `vein/`: the runtime. `vein.blood` is what apps call, `server.blood` serves, `client.blood` runs
  in the browser.
- `cli/`: turns `app/` into `routes.gen.blood`, then builds, serves and watches.
- `example/`: its `routes.gen.blood` is committed, because one workspace checks everything together.
