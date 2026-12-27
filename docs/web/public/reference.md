# Reference

Every file, parameter and function on one page.

## Files in app/

| File | Exports | |
|---|---|---|
| `page.bloodx` | `page` | [a URL](/routing) |
| | `metadata` | title, description and more |
| | `static_params` | pages to render ahead of time |
| | `tags` | names for `revalidate_tag` |
| | `REVALIDATE`, `PPR` | [how long to keep it](/rendering) |
| | `after` | work once the visitor has the answer |
| `page.md` | | [a page in Markdown](/markup#pages-in-markdown) |
| `layout.bloodx` | `layout`, `layout_metadata` | wraps the pages below |
| `template.bloodx` | `template` | a layout that starts over on each page |
| `loading.bloodx` | `loading` | shown until the page is ready |
| `not_found.bloodx`, `error.bloodx`, `forbidden.bloodx`, `unauthorized.bloodx` | a function of the same name | shown when a page [fails](/routing#not-found-forbidden-and-errors) |
| `default.bloodx` | `default` | what a slot shows when it has nothing |
| `route.blood` | `get`, `post`, `put`, `patch`, `delete` | [an HTTP answer](/routing#route-handlers) |
| `actions.blood` | any `pub fn` | [called by forms](/actions) |
| any `.tsx` or `.ts` | functions | [components with npm packages](/javascript) |
| `opengraph_image.bloodx` | `opengraph_image` | [the picture for link previews](/assets#pictures-for-link-previews) |
| `global.css` | CSS | [styles for every page, with Tailwind if you like](/assets#styles); in `app/` only |
| `sitemap.blood`, `robots.blood` | `sitemap`, `robots` | in `app/` only |
| `icon.bloodx`, `apple_icon.bloodx` | `icon`, `apple_icon` | [a drawn icon](/assets#icons); in `app/` only |
| `manifest.blood` | `manifest` | [an app people can install](/assets#an-app-people-can-install); in `app/` only |

Files with markup end in `.bloodx`. Others can end in `.blood`.

## Files beside app/

| File | Exports |
|---|---|
| `proxy.blood` | `proxy(ctx: vein.Ctx) -> Option<http.Response>`, and `paths` for [where it runs](/config#proxy) |
| `config.blood` | `redirects`, `rewrites`, `headers`, `security`, `image_hosts`, `max_body` |
| `jobs.blood` | functions, each with a `NAME_EVERY` constant: [jobs](/fullstack#jobs) |
| `.env`, `.env.local` | [settings](/fullstack#settings-and-secrets) |
| `main.blood` | `main`, which provides services and calls `vein.serve()?` |

## What you can ask for

VeinJs reads the types in your signature, so the order and names of parameters are yours.

| Parameter | Holds | Makes a page dynamic |
|---|---|---|
| `params: vein.Params` | `[segments]` of the URL | no |
| `draft: vein.Draft` | `draft.on` | no |
| `ctx: vein.Ctx` | the URL, cookies and languages | yes |
| `req: http.Request` | everything, with the body | yes |
| `form: vein.Form` | the fields sent to an action | |
| `mut cookies: vein.Cookies` | cookies to set, in an action | |
| `move children: html.Html` | the page, in a layout | |
| `move modal: html.Html` | the slot `@modal`, in a layout | |

## vein.Ctx

| | |
|---|---|
| `ctx.path` | the path, such as `/blog/hello` |
| `ctx.param("slug")` | a segment, `""` when there is none |
| `ctx.param_list("path")` | the segments of `[...path]` |
| `ctx.query("q")` | `?q=`, or `None` |
| `ctx.cookie("name")` | a cookie, or `None` |
| `ctx.language(["en", "fr"])` | the visitor's favorite of these |
| `ctx.ip()` | the address that the proxy in front saw, or `""` |

`vein.Params` has `get`, `list` and, to make one, `vein.Params.of([("slug", "hello")])`.

## vein.Form

| | |
|---|---|
| `text(name)` | trimmed text, `""` when missing |
| `secret(name)` | text as typed |
| `u64(name)` | a whole number, or `None` |
| `has(name)` | whether the field was sent |
| `file(name)` | an `Upload` with `name`, `content_type` and `bytes`, or `None` |

## vein.Cookies

| | |
|---|---|
| `set(name, value)` | lasts until the browser closes; `HttpOnly`, `Secure`, `SameSite=Lax` |
| `set(name, value, http.CookieOptions { max_age: .Some(3600) })` | also `http_only`, `secure`, `same_site`, `path` |
| `delete(name)` | removes it |

## Stop a page

| | |
|---|---|
| `fail vein.Halt.NotFound` | 404 |
| `fail vein.Halt.Unauthorized` | 401 |
| `fail vein.Halt.Forbidden` | 403 |
| `fail vein.Halt.Redirect("/x")` | 307 from a page, 303 from an action |

## vein.Metadata

| Field | |
|---|---|
| `title`, `description` | for the tab, search engines and link previews |
| `image` | the link preview's picture, a full URL |
| `canonical` | this page's one true address |
| `robots` | such as `noindex` |
| `base` | your site's address, once, in the root layout |
| `icon`, `apple_icon`, `manifest` | URLs; [found by themselves](/assets#icons) |
| `theme`, `theme_dark` | the color of the browser's bars |
| `viewport` | instead of `width=device-width, initial-scale=1` |
| `extra` | any other markup for the head |

## Tags

| | |
|---|---|
| `<vein.Link href>` | a link that changes the page without a reload |
| `<vein.Field rules name label value problems type>` | [an input with its label and problem](/actions#check-what-was-sent) |
| `<vein.Form action>` | [a search whose fields go into the URL](/routing#search-forms) |
| `<vein.Image src alt width height>` | [an image](/assets#images) |
| `<vein.Island src props>` | [a JavaScript module](/client#javascript-islands) |
| `<vein.Suspense fallback>` | [a part that comes later](/rendering#send-the-slow-parts-later) |
| `<vein.Live on every>` | [renders the page again when a topic changes](/fullstack#live-pages) |
| `<vein.Context name value>` | [a value for the components inside](/client#context) |
| `<vein.Script src when>` | [a script from elsewhere](/assets#scripts-from-elsewhere) |
| `<vein.GoogleFont family>` | [a font that `vein font` copied](/assets#google-fonts) |
| `<vein.Retry>` | [asks for a failed page again](/routing#not-found-forbidden-and-errors) |
| `<vein.Text font text x y size fill width>` | [text in a generated picture](/assets#pictures-for-link-previews) |

`{...vein.submit_on("input")}` on a form submits it [while typing](/actions#submit-while-typing).

## Cache

| | |
|---|---|
| `vein.remember(key, seconds, tags) { => .. }` | keeps a value; needs `vein.Cache` and `std.sys.Clock` |
| `vein.Cache.revalidate_path("/posts")` | renders that page again |
| `vein.Cache.revalidate_tag("posts")` | pages and values with that tag |
| `vein.Cache.revalidate_all()` | everything |

## Responses

For `route.blood` and `proxy.blood`:

| | |
|---|---|
| `http.Response.json(200, value)` | a type with `@derive(std.Json)` |
| `http.Response.text(200, "..")`, `.html(200, markup)`, `.bytes(200, bytes)` | |
| `http.Response.status(404)` | no content of its own |
| `.with_header(name, value)`, `.with_content_type(type)` | a copy with that header |
| `vein.redirect("/x")` | 307; `vein.redirect("/x", 303)` for another status |
| `vein.rewrite("/x")` | another page under this URL, from the proxy; also an `https://` URL |
| `vein.image_response(<svg>..</svg>)` | a PNG |
| `vein.at_edge(response, 300)` | [kept near visitors](/performance#close-to-your-visitors) for so many seconds, on Vercel |

## In client components

[Hooks](/client#hooks), and from a handler or effect: `vein.push(url)`, `vein.replace(url)`, `vein.back()`, `vein.refresh()`, `vein.invoke(selector, method)`, `vein.copy(text)`, `vein.set_title(text)`, `vein.focus(selector)`, `e.prevent_default()`, and [actions](/client#call-an-action) such as `action.todos.toggle(id: 3)`.

## Services

| Ask for | To |
|---|---|
| `std.sys.Clock` | read the time |
| `std.sys.Env` | read environment variables |
| `std.sys.Fs` | read and write files |
| `std.sys.Random` | make random values |
| `vein.Cache` | keep and forget pages and values |
| `vein.Live` | tell pages that something changed |
| `vein.Limits` | [`vein.allow(key, times, secs)`](/data#sign-up-in-and-out), for how often something may happen |
| `vein.Mailer` | [send e-mail](/fullstack#e-mail) |
| `vein.Outbound` | [call other servers](/recipes#call-another-api) |
| `sql.Db`, `auth.Services` | [use a database and accounts](/data) |

## In the browser

| CSS | Matches |
|---|---|
| `a[aria-current="page"]` | a link to the page you are on |
| `a[aria-busy]` | a link whose page is on its way |
| `form[aria-busy]` | a form whose action is running |
