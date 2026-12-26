# Routing

Folders in `app/` are URLs. A few file names have a job.

## Pages and layouts

A `page.blood` makes a folder reachable. A `layout.blood` wraps every page below it and stays on screen when you move between them. The root layout holds `<html>` and `<body>`; vein fills in `<head>`.

```blood app/layout.blood
namespace app

pub fn layout(move children: html.Html) -> html.Html {
    html"<html lang=\"en\"><body><main>$children</main></body></html>"
}
```

A `template.blood` looks the same, but is rebuilt on each navigation, so entrance animations play again.

## Dynamic segments

| Folder | Matches | Read with |
|---|---|---|
| `blog/[slug]` | `/blog/hello` | `params.get("slug")` |
| `docs/[...path]` | `/docs/a/b` | `params.list("path")` |
| `docs/[[...path]]` | `/docs` as well | `params.list("path")` |

```blood app/blog/[slug]/page.blood
namespace app.blog.slug

pub fn page(params: vein.Params) -> html.Html {
    html"<h1>${params.get("slug")}</h1>"
}
```

Values are already decoded. Templates escape them.

## Folders that aren't in the URL

`(shop)/cart` answers `/cart`. Use groups to give some pages their own layout. vein ignores folders that start with `_`.

## Links

```blood
vein.link("/blog/hello", html"Read it")
```

This is an ordinary `<a>`. In the browser it is fetched on hover and swapped in without a full reload. The link to the current page gets `aria-current="page"`, which you can style.

## Loading

With a `loading.blood`, the visitor sees that at once, inside the layouts above it. The page follows in the same response when it's ready.

```blood app/report/loading.blood
namespace app.report

pub fn loading() -> html.Html { html"<p>Loading the report…</p>" }
```

The status is already sent by then, so a page that turns out to be missing shows your 404 page with status 200, as in Next.js. Replacing the loading screen needs JavaScript.

## Not found, forbidden and errors

Stop a page by failing with `vein.Halt`:

```blood
pub fn page(ctx: vein.Ctx) -> html.Html fails { vein.Halt } {
    let user = ctx.cookie("user") ?? fail vein.Halt.Unauthorized
    if user != "ada" { fail vein.Halt.Forbidden }
    html"<h1>Admin</h1>"
}
```

| Failure | Status | File |
|---|---|---|
| `vein.Halt.NotFound` | 404 | `not_found.blood` |
| `vein.Halt.Forbidden` | 403 | `forbidden.blood` |
| `vein.Halt.Unauthorized` | 401 | `unauthorized.blood` |
| `vein.Halt.Redirect("/login")` | 307 | |
| any other failure | 500 | `error.blood` |

The nearest file wins and keeps the layouts around it. The compiler makes you declare failures, so you can see which pages have them.

> A trap, such as an index out of range, isn't a failure: it ends the process. `vein start` brings it back, but open requests are lost. Use `v.get(i)` and `checked_add` for data you don't control.

## Route handlers

```blood app/api/hello/route.blood
namespace app.api.hello

@derive(std.Json)
struct Hello { message: str }

pub fn get(ctx: vein.Ctx) -> http.Response {
    http.Response.json(200, Hello { message: "hi ${ctx.query("name") ?? "there"}" })
}
```

Export `get`, `post`, `put`, `patch` or `delete`. Take `req: http.Request` for the body and headers.

## Parallel routes

A folder named `@modal` fills the layout's `modal` parameter. It needs a `default.blood` for URLs where it has nothing to show.

```blood app/photos/layout.blood
namespace app.photos

pub fn layout(move children: html.Html, move modal: html.Html) -> html.Html {
    html"$children$modal"
}
```

## Intercepting routes

`app/photos/@modal/(.)[id]/page.blood` shows a photo over the grid when you click it. Opening `/photos/2` directly, or reloading, shows `app/photos/[id]/page.blood`.

`(.)` starts from the folder that holds the slot, `(..)` one level up, and `(...)` from `app/`.
