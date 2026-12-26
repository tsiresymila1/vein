# Rendering & caching

vein decides how to render a page from what its functions ask for.

## How it is decided

| The page, its layouts and slots | Rendered |
|---|---|
| take no `vein.Ctx` or `http.Request`, and need no service | once, by `vein build` |
| set `REVALIDATE` and take no `vein.Ctx` or `http.Request` | in the background, when older than that |
| anything else | for each request |

`vein build` lists the result: `○` is prerendered, `ƒ` is rendered on demand. In `vein dev` nothing is cached.

## Pages with parameters

`static_params` names the pages to render ahead of time. Others are rendered on their first visit and then kept.

```blood app/blog/[slug]/page.blood
pub fn static_params() -> Vec<vein.Params> {
    [vein.Params.of([("slug", s.clone())]) for s in ["hello", "news"]]
}
```

Take `vein.Params` here, not `vein.Ctx`: a context can read cookies, which makes the page dynamic.

## Refresh on a schedule

```blood
pub const REVALIDATE: u64 = 60

pub fn page() -> html.Html needs { web.Posts } { .. }
```

A visitor who arrives after 60 seconds gets the old page right away, and starts the render of the new one.

## Refresh on demand

An action or route handler can say that something changed:

```blood app/posts/actions.blood
namespace app.posts

pub fn publish(form: vein.Form) needs { web.Posts, vein.Cache } {
    web.Posts.add(form.text("title"))
    vein.Cache.revalidate_path("/posts")
    vein.Cache.revalidate_tag("posts")
}
```

A page declares its tags with a function. It can use the parameters:

```blood
pub fn tags(params: vein.Params) -> Vec<str> { ["posts", "post-${params.get("slug")}"] }
```

## Cache data

`vein.remember` keeps the result of slow work, such as a query or a call to another server. It takes a key, a lifetime in seconds (`0` for no limit) and tags.

```blood
pub fn page() -> html.Html needs { web.Weather, vein.Cache, std.sys.Clock } {
    let now = vein.remember("weather", 300, ["weather"]) { => web.Weather.fetch() }
    html"<p>${now.summary}</p>"
}
```

The result must have `@derive(std.Json)`. Put everything it depends on in the key.

## Draft mode

Let editors see unpublished content while everyone else keeps the cached page. Set `VEIN_SECRET` to a long random value, and take a `vein.Draft`:

```blood
pub fn page(draft: vein.Draft) -> html.Html needs { web.Posts } {
    let posts = if draft.on { web.Posts.all() } else { web.Posts.published() }
    ..
}
```

`vein.Draft.enable(mut cookies)` in an action turns it on for a day, and `vein.Draft.disable(mut cookies)` turns it off. Check who is asking first.

## Where the cache lives

In memory, in each process. After a restart it is filled from the last `vein build`, and pages with `REVALIDATE` are refreshed on their first visit.
