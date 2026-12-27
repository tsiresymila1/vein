# Recipes

Short answers to things most apps need. Each is complete: put the files where their titles say.

## Search and pages in the URL

`<vein.Form>` sends its fields in the URL, so a result can be shared and the back button works. It also works without JavaScript.

```bloodx web/app/products/page.bloodx
namespace app.products

const PER_PAGE: u64 = 20

pub fn page(ctx: vein.Ctx) -> html.Html {
    let search = ctx.query("q") ?? ""
    let at = std.num.max<u64>(std.num.parse_u64(ctx.query("page") ?? "1") ?? 1, 1)
    let names: Vec<str> = ["Product $n" for n in 1..=95]
    let found = names.filter({ n => std.text.lower(n).contains(std.text.lower(search)) })
    let pages = (found.len() + PER_PAGE - 1) / PER_PAGE
    <>
        <vein.Form action="/products"><input name="q" value={search} aria-label="Search" /><button>Search</button></vein.Form>
        <ul>{for i in 0..found.len() { if i / PER_PAGE == at - 1 { <li>{found[i]}</li> } }}</ul>
        <nav aria-label="Pages">
            {if at > 1 { <Turn search={search} to={at - 1} word="Previous" /> }}
            {if at < pages { <Turn search={search} to={at + 1} word="Next" /> }}
        </nav>
    </>
}

fn turn(search: str, to: u64, word: str) -> html.Html {
    let query = ""
    std.url.encode_component(mut query, search)
    <vein.Link href={"/products?q=$query&page=$to"}>{word}</vein.Link>
}
```

With a database, add `LIMIT` and `OFFSET` to the query instead of loading everything.

## A JSON API

Read the body into a type. Anything that doesn't fit gets a 400.

```blood web/app/api/orders/route.blood
namespace app.api.orders

@derive(std.Json)
struct Order { product: str, count: u64 }

@derive(std.Json)
struct Answer { message: str }

pub fn post(req: http.Request) -> http.Response {
    let order = std.json.decode_bytes<Order>(req.body_bytes()) ?? return http.Response.json(400, Answer { message: "Send a product and a count" })
    http.Response.json(201, Answer { message: "${order.count} × ${order.product}" })
}
```

```sh
curl localhost:3000/api/orders -d '{"product":"Tea","count":2}'
```

Unlike actions, route handlers accept requests from anywhere. Check a token or a session if that isn't what you want.

## Call another API

Ask for `vein.Outbound`, and keep the answer for a while so that visitors don't wait for the other server.

```bloodx web/app/rate/page.bloodx
namespace app.rate

@derive(std.Json)
struct Rate { base: str, eur: f64 }

fn fetch_rate() -> Rate needs { vein.Outbound } {
    let ask = http.ClientRequest.get("https://api.example.com/rate").with_timeout(http.ClientTimeout { total_ms: 5_000 })
    let res = provide { http.DnsLookup, http.ClientFetch(http.ClientFetchConfig.default()) } {
        (try http.Client.execute(ask)).ok() ?? return Rate { base: "?", eur: 0.0 }
    }
    std.json.decode_bytes<Rate>(res.body) ?? Rate { base: "?", eur: 0.0 }
}

pub fn page() -> html.Html needs { vein.Outbound, vein.Cache } {
    let rate = vein.remember("rate", 600, ["rate"]) { => fetch_rate() }
    <p>1 {rate.base} is {rate.eur} EUR</p>
}
```

A page waits for the answer and other visitors wait with it, so always set a timeout.

## Remember a choice

A cookie lets the server render the right theme from the start, without a flash.

```blood web/app/theme/actions.blood
namespace app.theme

pub fn choose(form: vein.Form, mut cookies: vein.Cookies) {
    let theme = if form.text("theme") == "dark" { "dark" } else { "light" }
    cookies.set("theme", theme, http.CookieOptions { max_age: .Some(31_536_000) })
}
```

```bloodx web/app/theme/page.bloodx
namespace app.theme

pub fn page(ctx: vein.Ctx) -> html.Html {
    let dark = ctx.cookie("theme") is .Some(t) && t == "dark"
    <section class={if dark { "dark" } else { "light" }}>
        <form action={action.theme.choose}>
            <button name="theme" value={if dark { "light" } else { "dark" }}>{if dark { "Light" } else { "Dark" }} theme</button>
        </form>
    </section>
}
```

A layout can take `ctx: vein.Ctx` too. Every page below it is then rendered for each request.

## Ask before deleting

HTML can do this alone, with a `<details>` element that opens to the real button:

```bloodx web/app/trash/page.bloodx
namespace app.trash

pub fn page() -> html.Html {
    <details>
        <summary>Delete account</summary>
        <p>This can't be undone.</p>
        <form action={action.trash.empty}><button>Delete it</button></form>
    </details>
}
```

```blood web/app/trash/actions.blood
namespace app.trash

pub fn empty() {}
```

## Say that it worked

After a redirect, one short-lived cookie carries the message to the next page.

```blood web/app/settings/actions.blood
namespace app.settings

pub fn save(form: vein.Form, mut cookies: vein.Cookies) fails { vein.Halt } {
    cookies.set("notice", "saved", http.CookieOptions { max_age: .Some(5) })
    fail vein.Halt.Redirect("/settings")
}
```

```bloodx web/app/settings/page.bloodx
namespace app.settings

pub fn page(ctx: vein.Ctx) -> html.Html {
    <>
        {ctx.cookie("notice") is .Some(_) && <p role="status">Your settings are saved.</p>}
        <form action={action.settings.save}><button>Save</button></form>
    </>
}
```

Compare the cookie with known values rather than showing what it says.

## Receive a webhook

Services such as Stripe and GitHub sign what they send. Check the signature over the exact bytes before you believe them. This one follows GitHub's format.

```blood web/app/api/hook/route.blood
namespace app.api.hook

pub fn post(req: http.Request) -> http.Response needs { std.sys.Env } {
    let secret = std.sys.Env.var("HOOK_SECRET") ?? return http.Response.status(500)
    let sent = req.header("X-Hub-Signature-256") ?? return http.Response.status(401)
    let right = "sha256=${std.enc.hex_32(std.crypto.hmac_sha256(std.bytes.of_str(secret), req.body_bytes()))}"
    if !std.crypto.ct_eq(std.bytes.of_str(sent), std.bytes.of_str(right)) { return http.Response.status(401) }
    http.Response.status(204)
}
```

## Show Markdown

For text from a database, such as comments or articles. Add the package to `web/package.blood`, run `blood pkg lock`, and render it:

```blood
Dep { name: "md", source: .Blood }
```

```bloodx
<article>{html.Html.raw_trusted(md.to_html_with(post.text, md.Options.gfm()))}</article>
```

`md` escapes HTML in the text and drops links such as `javascript:`, so `raw_trusted` is safe here. For pages that you write yourself, use a [`page.md`](/markup#pages-in-markdown).

## Offer a download

```blood web/app/export/route.blood
namespace app.export

pub fn get() -> http.Response {
    let rows = ["name,count", "Tea,2", "Coffee,5"]
    http.Response.text(200, std.text.join(rows.to_vec(), "\n"))
        .with_content_type("text/csv; charset=utf-8")
        .with_header("Content-Disposition", "attachment; filename=\"orders.csv\"")
}
```

Link to it with a plain `<a href="/export" download>`, not `<vein.Link>`.

## Security headers

```blood web/config.blood
namespace config

pub fn headers() -> Vec<vein.Header> {
    [
        vein.Header { path: "/*all", name: "X-Frame-Options", value: "DENY" }
        vein.Header { path: "/*all", name: "Referrer-Policy", value: "strict-origin-when-cross-origin" }
        vein.Header { path: "/*all", name: "Content-Security-Policy", value: "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'" }
    ]
}
```

Client components need `'wasm-unsafe-eval'`. Pages that [send slow parts later](/rendering#send-the-slow-parts-later) need `'unsafe-inline'` for scripts: VeinJs has no nonces yet.
