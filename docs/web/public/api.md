# HTTP APIs

Pages don't need an API: [actions](/actions) are shorter and checked. For phones, scripts and other sites, the package `api` puts all routes into one block.

```blood web/package.blood
Dep { name: "api", source: .Git { url: "https://github.com/tsiresymila1/vein.git", tag: "v0.13.0", path: "api" }, caps: [.Clock, .Env, .Fs, .Net, .Process, .Random, .Scheduler, .Stdio] }
```

## Write the routes

The folder `[[...path]]` gives everything under `/api` to one file.

```blood web/app/api/[[...path]]/route.blood
namespace app.api.path

@derive(std.Json, std.JsonSchema, api.Valid)
struct NewPost { @api.Valid(min: 1, max: 80) title: str }

@derive(std.Json, std.JsonSchema, api.Valid)
struct Asked { @api.Valid(min: 1, max: 100) limit: i64 = 20, word: Option<str> = .None }

@derive(std.Json, std.JsonSchema)
struct Shown { id: i64, title: str }

fn shown(p: web.Post) -> Shown { Shown { id: p.id, title: p.title.clone() } }

pub fn handle(req: http.Request) -> http.Response needs { sql.Db } fails { http.Answered, sql.Error } {
    let p = web.Post.c()
    api.serve(req, "/api") { mut c =>
        c.get("/posts") { c =>
            let asked = c.query_as<Asked>()?
            c.json([shown(x) for x in db.table<web.Post>().filter_some(asked.word, { w => db.contains(p.title, w) }).sort(db.desc(p.id)).limit(asked.limit.to_u64()).all()?])
        }?
        c.post("/posts") { c =>
            let new = c.valid<NewPost>()?
            c.created(shown(db.insert(web.Post { title: new.title })?))
        }?
        c.get("/posts/{id}") { c =>
            let post = web.Post.find(c.id("id")?)? ?? fail c.refuse(404, "No such post.")
            c.json(shown(post))
        }?
    }?
}
```

The block is read from top to bottom for each request, and the first route that fits answers. A route sees the names around it, such as `p` here. Write `?` after a route that can fail.

`get`, `post`, `put`, `patch` and `delete` take a path and a block; `c.on("PURGE", "/x")` takes any method. `c.all` takes every method.

| In a path | |
|---|---|
| `{id}` | one part |
| `{id:number}` | one part that is a number; another route may take the rest |
| `{page?}` | one part that may be missing, at the end |
| `*rest` | all that is left, at the end |

What you don't write is there as well: 404 and 405 as JSON, `HEAD`, and `OPTIONS`.

## What was asked

| | |
|---|---|
| `c.param("slug")` | a part of the path, decoded |
| `c.id("id")?` | the same as a number; 404 when it isn't one |
| `c.query("q")` | `?q=..`, or `None` |
| `c.number("limit", 20, 1, 100)` | a number in the address: usually 20, from 1 to 100 |
| `c.body<NewPost>()?` | the JSON body; 400 says which field doesn't fit |
| `c.valid<NewPost>()?` | the same, [checked by its rules](#check-what-is-sent) |
| `c.query_as<Asked>()?`, `c.params_as<..>()?` | the address as a struct, checked by its rules |
| `c.queries("tag")` | every `?tag=a&tag=b` |
| `c.form()` | a form, with its files |
| `c.cookie("theme")`, `c.head("Accept")` | a cookie, a header |
| `c.bearer()` | the secret in `Authorization: Bearer ..` |
| `c.ctx()` | what pages get: cookies, `ip()`, the user |
| `c.req` | the whole `http.Request` |

## Check what is sent

Write the rules on the struct. `c.valid`, `c.query_as` and `c.params_as` apply them, and `c.check(x)?` does for a value from anywhere.

```blood web/rules.blood
namespace web

@derive(std.Json, api.Valid)
pub struct Order {
    @api.Valid(min: 1, max: 80) pub name: str
    @api.Valid(email: true, say: "We need your address.") pub email: str
    @api.Valid(one_of: "small, large") pub size: str = "small"
    @api.Valid(url: true) pub site: Option<str> = .None
    @api.Valid(min: 1, max: 20, inside: true) pub lines: Vec<OrderLine>
}

@derive(std.Json, api.Valid)
pub struct OrderLine { @api.Valid(min: 1) pub amount: i64, pub product: i64 }
```

`min` and `max` count the characters of a text, the things in a list, or are the limits of a number. `inside` also checks what is in a struct, an `Option` or a `Vec`. An empty `Option` breaks no rule. `say` is your own message.

What doesn't fit goes back with 422, so that a form can show each message at its field:

```json
{"error": "Some fields don't fit.", "fields": {"name": "Fill this in.", "lines.1.amount": "Use 1 or more."}}
```

For what only your code can know: `fail c.wrong("name", "This name is taken.")`.

## What to answer

`c.json(x)`, `c.created(x)`, `c.answer(202, x)`, `c.text("..")`, `c.html(<p>..</p>)`, `c.download("a.csv", "text/csv", bytes)`, `c.done()` for 204, `c.redirect("/")`, or any `http.Response`.

`fail c.refuse(403, "Not yours.")` stops anywhere and answers `{"error": "Not yours."}`. `c.must(ok, "..")?` does so with 422 unless `ok`.

Any other failure is a 500, and says nothing about its reason.

## Middleware

What stands above the routes, or at the top of a group, concerns all that comes below. Put your own checks into a group, or above every route: a line runs even when a route further up has answered. These are ready:

```blood
c.secure()                              // headers that keep browsers careful
c.etag()                                // 304 for those who have the same answer
c.not_found("Try /api/posts.")          // instead of the usual message
c.limit_body(100_000)?                  // 413 above it
if c.query("pretty") is .Some(_) { c.pretty() }
```

| | |
|---|---|
| `c.slow("api", 100, 60)?` | 429 above 100 requests in 60 seconds from one address; without a proxy that tells addresses, from all together. Needs `vein.Limits` and `std.sys.Clock` |
| `c.same_site()?` | refuses what other sites send with your visitor's cookie |
| `c.key(secret)?` | one key for one program |
| `c.basic("team", password)?` | the browser's own window for a name and password, for a preview |
| `c.only_from(["10.0.0.0/8"])?` | by address |
| `c.request_id()?` | a number for your logs, also in `X-Request-Id` |
| `c.cors([..])`, `c.header(..)` | [see below](#let-other-sites-in) |

Some go around the routes, because they do something afterwards. `api.logged` writes a line with the status and the time, `api.timed` tells the browser how long it took. Yours look the same: `next` is the block of routes.

```blood web/around.blood
namespace web

/// Closes the routes inside at night, and marks what they answer.
pub fn by_day(mut c: api.Call, hour: i64, next: |mut api.Call| -> () fails E) fails { http.Answered, E } {
    if c.is_answered() { return }
    if hour < 6 { fail c.refuse(503, "We open at six.") }
    next(mut c)?
    c.after({ move res => (move res).with_header("X-Open", "yes") })
}
```

```blood
web.by_day(mut c, 12) { mut c =>
    c.get("/open") { c => c.text("yes") }
}?
```

A refusal passes `next(mut c)?` by, so nothing after it runs; use `defer` for what must. `c.status()` has its status there.

To answer failures in one place, put `try { api.serve(..)? } catch { sql.Error.UniqueViolation => http.Response.text(409, "That exists."), _ => ? }` into `handle`.

## Ask who is there

What stands in a `group` before its routes runs only for its addresses.

```blood
c.group("/admin") { mut c =>
    let who = auth.key_user(c.bearer() ?? "")? ?? fail c.refuse(401, "Send a key.")
    if who.role != "admin" { fail c.refuse(403, "Not for you.") }

    c.delete("/posts/{id}") { c =>
        let id = c.id("id")?
        let _ = db.table<web.Post>().filter(db.eq(p.id, id)).delete()?
        c.done()
    }?
}?
```

`auth.make_key(who, "phone", 90)?` makes [a key](/signin#keys-for-programs). For visitors with a session, ask `auth.user(c.ctx())?` instead.

A key can be limited to some things: [`auth.key_may(secret, "posts.read")?`](/signin#keys-for-programs).

**Tokens.** `api.token(claims, secret, 900)` makes a JSON Web Token (HS256) from a struct, good for 900 seconds, and `api.read_token<Claims>(token, secret)` gives the struct back, or `None` when it was changed or is too old. Use them between servers. Nobody can take a token back before it ends, so sessions and keys are better for people. `api.sign(value, secret)` and `api.unsign(..)` do the same for a single text, such as a cookie.

## Let other sites in

Browsers keep scripts of other sites away from your answers. Name those you want, before the routes:

```blood
c.cors(["https://app.example.com"])
c.header("Cache-Control", "no-store")
```

`["*"]` lets everyone in. Neither sends cookies along; `c.cors_with(http.CorsConfig { .. })` has all settings. `c.header` adds a header to every answer below it.

## Split it up

A group can be a function:

```blood
fn posts(mut c: api.Call) needs { sql.Db } fails { http.Answered, sql.Error } {
    c.get("/") { c => c.json(db.table<web.Post>().count()?) }?
}

// in the block
c.group("/posts") { mut c => posts(mut c)? }?
```

## Describe it for other programs

```blood web/described.blood
namespace web

pub fn described() -> str {
    api.Docs.new("Posts", "1.0")
        .route("POST", "/api/orders", "Orders something").takes<Ordered>().gives<Ordered>(201)
        .route("DELETE", "/api/posts/{id}", "Deletes a post").locked()
        .json()
}

@derive(std.Json, std.JsonSchema)
pub struct Ordered { pub name: str, pub amount: i64 }
```

```blood
c.get("/openapi.json") { _ => http.Response.text(200, web.described()).with_content_type("application/json") }
```

This is OpenAPI 3.1, which Postman and Swagger read. `asks<T>()` describes what [`query_as`](#what-was-asked) takes. For a typed client, run:

```sh
npx openapi-typescript https://your-site/api/openapi.json -o api.d.ts
```

You write the list yourself: nothing checks that it says the same as the routes.

## Test it

`handle` is a function from a request to an answer:

```blood web/api_tests.blood
namespace web

test "a post needs a title" {
    provide { std.sys.Clock.Live, sql.sqlite.Memory } {
        let _ = sql.migrate(gen.migrations())?
        let ask = api.request(http.TestReq.post("/api/posts").body_json("{\"title\":\"\"}"))?
        let status = try { app.api.path.handle(ask)?.status } catch { http.Answered { answer } => answer.status, _ => 500 }
        assert status == 422
    }
}
```

## Limits

An answer is sent when it is complete, so there are no streams here, and there are no WebSockets. For news as they happen, use [`vein.Live`](/fullstack).
