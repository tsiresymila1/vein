# Routing

Folders in `app/` are URLs. A few file names have a job.

## Pages and layouts

A `page.bloodx` makes a folder reachable. A `layout.bloodx` wraps every page below it and stays on screen when you move between them. The root layout holds `<html>` and `<body>`; VeinJs fills in `<head>`.

```bloodx app/layout.bloodx
namespace app

pub fn layout(move children: html.Html) -> html.Html {
    <html lang="en">
        <body><main>{children}</main></body>
    </html>
}
```

A `template.bloodx` looks the same, but is rebuilt on each navigation, so entrance animations play again.

## Dynamic segments

| Folder | Matches | Read with |
|---|---|---|
| `blog/[slug]` | `/blog/hello` | `params.get("slug")` |
| `docs/[...path]` | `/docs/a/b` | `params.list("path")` |
| `docs/[[...path]]` | `/docs` as well | `params.list("path")` |

```bloodx app/blog/[slug]/page.bloodx
namespace app.blog.slug

pub fn page(params: vein.Params) -> html.Html {
    <h1>{params.get("slug")}</h1>
}
```

Values are already decoded. Markup escapes them.

## Folders that aren't in the URL

`(shop)/cart` answers `/cart`. Use groups to give some pages their own layout. VeinJs ignores folders that start with `_`.

## Links

```bloodx
<vein.Link href="/blog/hello">Read it</vein.Link>
```

This is an ordinary `<a>`. In the browser it is fetched when you point at it or touch it, and swapped in without a full reload. The link to the current page gets `aria-current="page"`, which you can style.

While the next page is on its way, the link has `aria-busy="true"`. Show it when that takes longer than a moment:

```css
a[aria-busy="true"] { opacity: .5; transition: opacity 0s .2s; }
```

VeinJs also writes a function for each page's URL, so a link to a page that doesn't exist won't compile:

```bloodx
<vein.Link href={to.blog.slug("hello")}>Read it</vein.Link>
<vein.Link href={to.home()}>Home</vein.Link>
```

## Search forms

`<vein.Form>` puts its fields in the URL of a page and goes there, without a reload:

```bloodx
<vein.Form action="/products"><input name="q" /><button>Search</button></vein.Form>
```

The page reads them with `ctx.query("q")`. To change data, use an [action](/actions) instead.

## Loading

With a `loading.bloodx`, the visitor sees that at once, inside the layouts above it. The page follows in the same response when it's ready.

```bloodx app/report/loading.bloodx
namespace app.report

pub fn loading() -> html.Html { <p>Loading the report…</p> }
```

When the loading screen and the layouts around it are the same for everyone, the browser fetches it as soon as a link to the page is in sight. A click then shows it at once, before the server has answered. Give your slowest pages one. Pages that [`proxy.blood`](/config#proxy) looks at are left out.

The status is already sent by then, so a page that turns out to be missing shows your 404 page with status 200. Replacing the loading screen needs JavaScript.

## Not found, forbidden and errors

Stop a page by failing with `vein.Halt`:

```bloodx
pub fn page(ctx: vein.Ctx) -> html.Html fails { vein.Halt } {
    let user = ctx.cookie("user") ?? fail vein.Halt.Unauthorized
    if user != "ada" { fail vein.Halt.Forbidden }
    <h1>Admin</h1>
}
```

| Failure | Status | File |
|---|---|---|
| `vein.Halt.NotFound` | 404 | `not_found.bloodx` |
| `vein.Halt.Forbidden` | 403 | `forbidden.bloodx` |
| `vein.Halt.Unauthorized` | 401 | `unauthorized.bloodx` |
| `vein.Halt.Redirect("/login")` | 307 | |
| any other failure | 500 | `error.bloodx` |

The nearest file wins and keeps the layouts around it. The compiler makes you declare failures, so you can see which pages have them.

An error may be gone a moment later. `<vein.Retry>` asks for the page again, without a reload:

```bloodx app/error.bloodx
namespace app

pub fn error() -> html.Html {
    <>
        <h1>That didn't work</h1>
        <p><vein.Retry>Try again</vein.Retry></p>
    </>
}
```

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

Export `get`, `post`, `put`, `patch` or `delete`, or `handle` for all of them. Take `req: http.Request` for the body and headers. For more than a route or two, [write them as one block](/api).

## Parallel routes

A folder named `@modal` fills the layout's `modal` parameter. It needs a `default.bloodx` for URLs where it has nothing to show.

```bloodx app/photos/layout.bloodx
namespace app.photos

pub fn layout(move children: html.Html, move modal: html.Html) -> html.Html {
    <>{children}{modal}</>
}
```

## Intercepting routes

`app/photos/@modal/(.)[id]/page.bloodx` shows a photo over the grid when you click it. Opening `/photos/2` directly, or reloading, shows `app/photos/[id]/page.bloodx`.

`(.)` starts from the folder that holds the slot, `(..)` one level up, and `(...)` from `app/`.
