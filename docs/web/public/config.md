# Proxy, config & languages

Things that apply to the whole site. These files sit beside `app/`.

## Proxy

`proxy.blood` sees each request before routing. Return a response to answer it, or `.None` to go on.

```blood proxy.blood
namespace proxy

pub fn proxy(ctx: vein.Ctx) -> Option<http.Response> {
    if ctx.path.starts_with("/account") && ctx.cookie("session") is .None {
        return .Some(vein.redirect("/login"))
    }
    .None
}
```

It also runs for files in `public/`, prerendered pages and actions.

Name the paths it is for, if it isn't for all of them:

```blood proxy.blood
pub fn paths() -> Vec<str> { ["/account/*rest"] }
```

`/account/*rest` includes `/account` itself. Other pages and files don't wait for the proxy, and a [CDN may keep them](/performance#close-to-your-visitors). What the proxy sees never goes there. If it protects pages, list each of them: a page that isn't listed is public.

To show another page while the URL stays, return `vein.rewrite("/other/page")`.

## Redirects, rewrites and headers

```blood config.blood
namespace config

pub fn redirects() -> Vec<vein.Redirect> {
    [
        vein.Redirect { from: "/articles/{slug}", to: "/blog/{slug}", permanent: true }
        vein.Redirect { from: "/docs/*rest", to: "https://docs.example.com/*rest" }
    ]
}

pub fn rewrites() -> Vec<vein.Rewrite> { [vein.Rewrite { from: "/u/{name}", to: "/users/{name}" }] }

pub fn headers() -> Vec<vein.Header> {
    [vein.Header { path: "/*all", name: "X-Frame-Options", value: "DENY" }]
}
```

`{name}` matches one segment and `*name` the rest. Redirects run before the proxy. A rewrite applies when no page or file answers the URL, and leads to a page of this site.

## Security

One function stops scripts that aren't yours, even if someone finds a way to put one on a page:

```blood config.blood
pub fn security() -> vein.Security { vein.Security {} }
```

Browsers then run only files from your site and the scripts written out in your own `.bloodx` files, which VeinJs lists by itself. Inline handlers such as `onclick="..."` and `eval` are refused. So are frames, images and requests to other sites, until you name them:

```blood config.blood
pub fn security() -> vein.Security {
    vein.Security {
        images: ["https://images.example.com"], connect: ["https://api.example.com"]
        frames: ["https://js.stripe.com"], framed_by: ["https://partner.example.com"]
    }
}
```

There are also `scripts`, `styles` and `fonts`. The sites of `<vein.Script src="https://..">` are added for you. A form can only be sent to your own site.

Try it with `report_only: true` first: the browser's console names what it would refuse, and refuses nothing.

This is a [content security policy](https://developer.mozilla.org/docs/Web/HTTP/CSP) without nonces: scripts are named by their hash, so pages can still be [made once and kept close to visitors](/performance#close-to-your-visitors). Styles in attributes stay allowed. If visitors can upload files, serve those from another domain: a script among them would count as yours.

## Pass requests on

A rewrite can lead to another site. Visitors see your address, and the browser needs no permission to call it.

```blood config.blood
pub fn rewrites() -> Vec<vein.Rewrite> {
    [vein.Rewrite { from: "/api/*path", to: "https://api.example.com/v1/*path" }]
}
```

Method, body, query and the usual headers go along. Cookies don't, in either direction: they belong to your site. The visitor's part of the URL can't change the host or leave the folder. Answers can hold up to 10 MB and take up to 15 seconds, during which this process serves nobody else.

A target that starts with `http://` may also be a service on your own network, such as `http://localhost:9000/*path`.

## Languages

Give each language a URL, and send visitors to theirs from the proxy:

```blood proxy.blood
if ctx.path == "/" {
    return .Some(vein.redirect("/${ctx.language(["en", "fr"])}"))
}
```

`ctx.language` picks from your list using the browser's preferences, and falls back to the first. The pages live under a `[lang]` folder:

```bloodx app/[lang]/page.bloodx
namespace app.lang

pub fn static_params() -> Vec<vein.Params> {
    [vein.Params.of([("lang", l.clone())]) for l in ["en", "fr"]]
}

pub fn page(params: vein.Params) -> html.Html fails { vein.Halt } {
    match params.get("lang") {
        "en" => <h1>Hello</h1>
        "fr" => <h1>Bonjour</h1>
        _ => fail vein.Halt.NotFound
    }
}
```

## Services

A page asks for a database, a clock or an API client with `needs`. `main.blood` decides which one it gets:

```blood main.blood
pub fn main() fails { std.sys.IoError, http.RouteConflict } {
    provide { std.sys.Host, web.Todos.Memory, gen.App, vein.Runtime } { vein.serve()? }
}
```

Forget one and the app doesn't compile. In a [test](/testing) you can provide a different one.

## Environment variables

| Variable | |
|---|---|
| `PORT` | the port, 3000 by default |
| `HOST` | `0.0.0.0` listens on every address, not only this machine |
| `WORKERS` | how many processes answer requests, or `auto` |
| `VEIN_SECRET` | signs draft mode cookies; without it draft mode stays off |
| `VEIN_JOBS` | `0` leaves [jobs](/fullstack#jobs) to the host |
| `CRON_SECRET` | lets a host start jobs by URL |
| `MAIL_KEY`, `MAIL_FROM`, `MAIL_API` | for [e-mail](/fullstack#e-mail) |

VeinJs also reads them from [`.env`](/fullstack#settings-and-secrets).

Read your own with `std.sys.Env.var("NAME")`, which returns an `Option`.
