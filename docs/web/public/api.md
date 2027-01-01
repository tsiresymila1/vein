# HTTP APIs

Pages don't need an API: [actions](/actions) are shorter and checked. For phones, scripts and other sites, the package `api` puts all routes into one block.

```sh
vein add api
```

## Write the routes

The folder `[[...path]]` gives everything under `/api` to one file. Here are all methods for posts, with a check of what is sent and of who sends it. To answer with a model as it is, add `std.Json` to its `@derive`.

```blood web/app/api/[[...path]]/route.blood
namespace app.api.path

/// POST and PUT: the whole post.
@derive(std.Json, api.Valid)
struct NewPost {
    @api.Valid(min: 1, max: 80) title: str
    draft: bool = true
}

/// PATCH: only what changes.
@derive(std.Json, api.Valid)
struct EditPost {
    @api.Valid(min: 1, max: 80) title: Option<str> = .None
    draft: Option<bool> = .None
}

/// Middleware: reading is open to everyone, writing needs the key.
fn need_key(c: api.Call) needs { std.sys.Env } fails { http.Answered } {
    if c.method() == "GET" { return }
    let key = std.sys.Env.var("API_KEY") ?? ""
    if key.is_empty() { fail c.refuse(500, "API_KEY is not set.") }
    c.key(key)?
}

/// The post in the address, or 404.
fn find_post(c: api.Call) -> web.Post needs { sql.Db } fails { http.Answered, sql.Error } {
    web.Post.find(c.id("id")?)? ?? fail c.refuse(404, "No such post.")
}

pub fn handle(req: http.Request) -> http.Response needs { sql.Db, std.sys.Env } fails { http.Answered, sql.Error } {
    api.serve(req, "/api") { mut c =>
        // Middleware, for every route below.
        c.secure()
        c.limit_body(100_000)?
        need_key(c)?

        c.get("/posts") { c =>
            c.json(web.Post.rows().sort { p => p.id.desc() }.limit(50).all()?)
        }?

        c.get("/posts/{id}") { c => c.json(find_post(c)?) }?

        c.post("/posts") { c =>
            let new = c.valid<NewPost>()?
            c.created(web.Post.add(web.Post { title: new.title, draft: new.draft })?)
        }?

        c.put("/posts/{id}") { c =>
            let old = find_post(c)?
            let new = c.valid<NewPost>()?
            let post = web.Post { title: new.title, draft: new.draft, ..old }
            let _ = post.save()?
            c.json(post)
        }?

        c.patch("/posts/{id}") { c =>
            let old = find_post(c)?
            let edit = c.valid<EditPost>()?
            let post = web.Post { title: edit.title ?? old.title, draft: edit.draft ?? old.draft, ..old }
            let _ = post.save()?
            c.json(post)
        }?

        c.delete("/posts/{id}") { c =>
            let id = find_post(c)?.id
            let _ = web.Post.rows().filter { p => p.id.eq(id) }.delete()?
            c.done()
        }?
    }?
}
```

```sh
curl localhost:3000/api/posts
curl localhost:3000/api/posts -H "Authorization: Bearer secret" -d '{"title":"Hello"}'
curl -X PATCH localhost:3000/api/posts/1 -H "Authorization: Bearer secret" -d '{"draft":false}'
curl -X DELETE localhost:3000/api/posts/1 -H "Authorization: Bearer secret"
```

`API_KEY=secret` goes into `.env`. Without the key the answer is 401, a title that is missing gives 400, an empty one 422 with [a message for its field](#check-what-is-sent), and a post that isn't there 404.

## Routes with types

With `c.route`, each route says what it takes and what it answers. That gives you a description of the API and [a client for TypeScript](#a-client-with-types). The same file, with two of the methods:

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
    api.serve(req, "/api") { mut c =>
        c.docs(gen.api_docs())

        // Finds posts, the newest first.
        c.route<Asked, Vec<Shown>>("GET /posts") { _, asked =>
            let found = web.Post.rows().filter_some(asked.word) { p, w => p.title.contains(w) }.sort { p => p.id.desc() }.limit(asked.limit.to_u64()).all()?
            [shown(p) for p in found]
        }?
        // Adds a post.
        c.route<NewPost, Shown>("POST /posts") { _, new => shown(web.Post.add(web.Post { title: new.title.clone() })?) }?
        c.route<api.Nothing, Shown>("GET /posts/{id:number}") { c, _ => shown(web.Post.find(c.id("id")?)? ?? fail c.refuse(404, "No such post.")) }?
    }?
}
```

The first type comes from the address for `GET` and `DELETE`, and from the JSON body otherwise. [Its rules](#check-what-is-sent) are checked before your block runs. `api.Nothing` stands for nothing, on either side.

## A client with types

```sh
vein api web-client/api.ts
```

This writes one file for a website or an app in TypeScript, without any package. Names, inputs and answers are checked as you type:

```ts
import { client } from "./api";

const api = client("https://your-site.com", { headers: { authorization: `Bearer ${key}` } });
const posts = await api("GET /api/posts", { limit: 5 });
await api("POST /api/posts", { title: "Hello" });
await api("GET /api/posts/{id}", { id: posts[0].id });
```

What the server refuses is thrown as an `ApiError` with `status`, `message` and `fields`. Run `vein api` again after a change to the routes.

`c.docs(gen.api_docs())` describes the same routes at `/api/openapi.json` for Postman, Swagger and others (OpenAPI 3.1). The comment above a route is its description, and a route below `c.key(..)` or `c.bearer()` is marked as locked. `vein` reads all this from the lines with `c.route<..>("..")`, so write the types and the address right there, and the one of `api.serve` as plain text. For a part that changes, such as a company, put the routes into `c.group("/{org}")` and ask for `c.param("org")`.

`c.docs_page(gen.api_docs())` shows them to people, at `/api/docs`: what each route takes and answers, without any script. `gen.api_docs().named("Shop", "2.0")` sets what stands at the top.

**Long lists.** Answer with `api.List<Shown>`, which has `items` and `next`. Both come from [`.slice`](/database#long-lists) of the package `db`:

```blood
c.route<Asked, api.List<Shown>>("GET /posts") { _, asked =>
    let some = web.Post.rows().sort { p => p.id.desc() }.slice(asked.after, 20)?
    api.List { items: [shown(p) for p in some.rows], next: some.next }
}?
```

## Routes that answer something else

`c.route` is for JSON. For files, pages and redirects there are `c.get`, `post`, `put`, `patch` and `delete`; `c.on("PURGE", "/x")` takes any method, and `c.all` every one. They aren't in the client.

```blood
c.get("/posts.csv") { c =>
    let lines = ["${p.id},${p.title}" for p in web.Post.rows().all()?]
    c.download("posts.csv", "text/csv", std.bytes.of_str(std.text.join(lines, "\n")))
}?
```

The block is read from top to bottom for each request, and the first route that fits answers. A route sees the names around it. Write `?` after one that can fail.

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

A middleware is a function that takes the call. It refuses, adds headers, or finds something out and keeps it for the routes with `c.set`:

```blood web/middleware.blood
namespace web

@derive(std.Json)
pub struct Member { pub id: i64, pub name: str }

/// Where the member is kept, and its type.
pub const MEMBER: api.Key<Member> = api.Key<Member> { name: "member" }

/// Lets in who is signed in, or sends a key.
pub fn need_member(mut c: api.Call) needs { auth.Services } fails { http.Answered, sql.Error } {
    let who = auth.user(c.ctx())? ?? auth.key_user(c.bearer() ?? "")? ?? fail c.refuse(401, "Sign in first.")
    c.set(MEMBER, Member { id: who.id, name: who.name })
}
```

`c.use` runs it before what stands below, for the addresses you name: `"*"` for all, `"/admin/*"` for a part. A route can be a function too, and so can a group. That keeps each in a file of its own:

```blood web/notes_api.blood
namespace web

pub fn notes(mut c: api.Call) needs { sql.Db } fails { http.Answered, sql.Error } {
    c.get("/", list_notes)?
    c.post("/", add_note)?
}

@derive(std.Json, api.Valid)
struct NewNote { @api.Valid(min: 1, max: 80) title: str }

fn list_notes(c: api.Call) -> http.Response needs { sql.Db } fails { sql.Error } { c.json(Post.rows().all()?) }

fn add_note(c: api.Call) -> http.Response needs { sql.Db } fails { http.Answered, sql.Error } {
    let member = c.var(MEMBER)?
    let new = c.valid<NewNote>()?
    c.created(Post.add(Post { title: "${new.title}, by ${member.name}" })?)
}
```

```blood web/app/v1/[[...path]]/route.blood
namespace app.v1.path

pub fn handle(req: http.Request) -> http.Response needs { auth.Services } fails { http.Answered, sql.Error } {
    api.serve(req, "/v1") { mut c =>
        c.secure()
        c.get("/health") { c => c.text("fine") }

        c.use("*", web.need_member)?
        c.use("/notes/*") { mut c => c.limit_body(100_000)? }?

        c.group("/notes", web.notes)?
    }?
}
```

The order counts: `/health` stands above `need_member` and is open to all. `c.var(MEMBER)?` is a `Member`: the compiler checks both sides. It answers 500 when no middleware above has set it.

If you know Hono:

| Hono | VeinJs |
|---|---|
| `app.use("*", mw())` | `c.use("*", mw)?` |
| `createFactory<{ Variables: { user: User } }>()` | `const USER: api.Key<User> = api.Key<User> { name: "user" }` |
| `c.set("user", user)`, `c.get("user")` | `c.set(USER, user)`, `c.var(USER)?` |
| `return next()` | nothing: a middleware that doesn't refuse goes on |
| `return c.json({ error }, 401)` | `fail c.refuse(401, "..")` |
| `const getUser = factory.defineHandler((c) => ..)` | `fn get_user(c: api.Call) -> http.Response { .. }` |
| `app.get("/users/:id", getUser)` | `c.get("/users/{id}", get_user)?` |
| `const needRole = (role) => createMiddleware(..)` | `fn need_role(mut c: api.Call, role: str)`, and `c.use("/admin/*") { mut c => need_role(mut c, "admin")? }?` |
| `zValidator("json", schema)` | `c.valid<NewNote>()?` |
| `.route("/notes", router)` | `c.group("/notes", notes)?` |
| `stream`, `streamText`, `streamSSE` | [`c.stream(..)`](#answers-bit-by-bit) |
| `upgradeWebSocket(..)` | [`c.socket("/live", live)?`](#both-directions-at-once) |
| `toSSG(app)` | nothing: pages without a request are [static](/rendering), and [`vein export`](/deploy#static-export) writes a whole site |

For one handler alone, call the check in its first line and let it give the member back: `let member = member_of(c)?`.

These are ready, for a line of their own or inside `c.use`:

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
        let _ = web.Post.rows().filter { p => p.id.eq(id) }.delete()?
        c.done()
    }?
}?
```

`auth.make_key(who, "phone", 90)?` makes [a key](/signin#keys-for-programs). For visitors with a session, ask `auth.user(c.ctx())?` instead.

A key can be limited to some things: [`auth.key_may(secret, "posts.read")?`](/signin#keys-for-programs).

**Tokens.** `api.token(claims, secret, 900)` makes a JSON Web Token (HS256) from a struct, good for 900 seconds, and `api.read_token<Claims>(token, secret)` gives the struct back, or `None` when it was changed or is too old. Use them between servers. Nobody can take a token back before it ends, so sessions and keys are better for people. `api.sign(value, secret)` and `api.unsign(..)` do the same for a single text, such as a cookie.

## Hear from other services

A payment service tells you of a payment by a request of its own. Anyone could send one, so it is signed:

```blood
c.post("/hooks/stripe") { c =>
    c.signature("Stripe-Signature", std.sys.Env.var("STRIPE_HOOK_SECRET") ?? "")?
    let event = c.body<Event>()?
    // ..
    c.done()
}?
```

`c.signature` refuses with 401 what wasn't signed with this secret within the last five minutes. Such services send a message again until you answer, so do nothing the second time. To send signed requests yourself, put `api.signature(body, secret)` into a header; whoever gets them checks it in the same way.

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
    c.get("/") { c => c.json(web.Post.rows().count()?) }?
}

// in the block
c.group("/posts") { mut c => posts(mut c)? }?
```

## News as they happen

An answer can stay open and pass on what you send later (server-sent events):

```blood web/app/api-news/route.blood
namespace app.api_news

/// Check here who may listen.
pub fn get() -> http.Response { vein.follow(["posts"]) }

pub fn post() -> http.Response needs { vein.Live } {
    vein.send("posts", "Something new")
    http.Response.status(204)
}
```

In a route of the package, write `c.get("/news") { c => c.follow(["posts"]) }`. `vein.send` takes anything with `@derive(std.Json)`, from an action, a route or a job. In a browser:

```ts
new EventSource("/api-news").onmessage = (e) => console.log(JSON.parse(e.data));
```

Only those who are listening at that moment get it. A page that should show its newest state needs no code: use [`<vein.Live>`](/fullstack#live-pages).

## Both directions at once

For a chat or a game, a file `socket.blood` keeps a WebSocket open. The folder is its address, here `/room/[name]/live`:

```blood web/app/room/[name]/live/socket.blood
namespace app.room.name.live

@derive(std.Json)
pub struct Said { pub from: str, pub text: str }

/// Before anyone is let in. `fail vein.Halt.Unauthorized` refuses.
pub fn open(ctx: vein.Ctx, socket: vein.Socket) needs { vein.Sockets } fails { vein.Halt } {
    if ctx.query("from") is .None { fail vein.Halt.Unauthorized }
    socket.join(ctx.param("name"))
}

pub fn message(ctx: vein.Ctx, said: Said) needs { vein.Live } { vein.send(ctx.param("name"), said) }

pub fn closed(ctx: vein.Ctx) needs { vein.Live } { vein.send(ctx.param("name"), Said { from: "", text: "Someone left." }) }
```

```ts
const socket = new WebSocket(`wss://${location.host}/room/red/live?from=Ada`);
socket.onmessage = (e) => show(JSON.parse(e.data));
socket.send(JSON.stringify({ from: "Ada", text: "Hello" }));
```

- Only `message` is required. Its text comes as the type you ask for, or as a `str`; what doesn't fit ends the connection.
- `socket.send(x)` answers this one, `socket.text("..")` sends a text as it is, `socket.close()` ends it. After `socket.join(topic)`, everything that `vein.send(topic, x)` sends arrives, from actions and jobs too, and with several `WORKERS`.
- `ctx` is the request that opened it. Ask `auth.user(ctx)?` in `open`. Someone who is signed out later stays connected, so ask again in `message` where it matters.
- Pages of other sites can't connect. A message has at most 1 MB. A connection that has gone silent ends after 70 seconds.
- A page and a socket can't share an address, so give the socket a folder of its own.

**Among your routes.** With `c.socket`, the middleware above it works for a socket as well. It runs again for each message, so someone who is signed out is out at their next one:

```blood
c.socket("/rooms/{room}", room)?

fn room(c: api.Call, socket: vein.Socket, what: api.Heard) needs { vein.Sockets, vein.Live } fails { http.Answered } {
    let member = c.var(web.MEMBER)?
    match what {
        .Opened => socket.join(c.param("room"))
        .Said(text) => vein.send(c.param("room"), "${member.name}: $text")
        .Left => {}
    }
}
```

`fail c.refuse(403, "..")` keeps someone out, or ends the connection later.

## Answers bit by bit

**Among your routes.** `c.stream` asks for part 1, 2 and so on, until it gets `None`. `api.event` writes a server-sent event:

```blood
c.get("/export") { c =>
    c.stream("text/csv") { n =>
        let rows = web.Post.rows().sort { p => p.id.asc() }.skip((n - 1) * 500).limit(500).all()?
        if rows.is_empty() { .None } else { .Some(std.text.join(["${p.id},${p.title}\n" for p in rows], "")) }
    }?
}?
c.get("/steps") { c => c.stream("text/event-stream") { n => if n > 3 { .None } else { .Some(api.event(n, "step")) } } }
```

The block runs again for each part, so this is for `GET`, and a route shouldn't change anything there. For news that come later, use [`c.follow`](#news-as-they-happen).

**The words of a language model.** `vein.relay` passes on what another service answers, as it arrives. Others are served meanwhile, and your key stays on the server:

```blood web/app/ask/route.blood
namespace app.ask

@derive(std.Json)
struct Question { text: str }
@derive(std.Json)
struct Line { role: str, content: str }
@derive(std.Json)
struct Ask { model: str, stream: bool, messages: Vec<Line> }

pub fn post(req: http.Request) -> http.Response needs { std.sys.Env } fails { http.Answered } {
    let question = req.json<Question>()?
    vein.relay(vein.Relay {
        url: "https://api.example.com/v1/chat/completions"
        headers: [vein.Pair { name: "Authorization", value: "Bearer ${std.sys.Env.var("MODEL_KEY") ?? ""}" }]
        body: std.json.encode(Ask { model: "some-model", stream: true, messages: [Line { role: "user", content: question.text }] })
    })
}
```

Ask who it is first, and slow them down with `vein.allow`: each answer costs you. Never put what a visitor sent into `url`. Services without TLS or on this computer work in `vein dev`, and on a server with `RELAY_NEAR=1`.

**A long file.** With `more` beside `get`, the answer goes out in parts, and is never whole in memory. It is asked for part 1, 2, and so on, until it gives `None`:

```blood web/app/export/route.blood
namespace app.export

pub fn get() -> http.Response { http.Response.text(200, "id,title\n").with_content_type("text/csv") }

pub fn more(n: u64) -> Option<str> needs { sql.Db } {
    let rows = web.Post.rows().sort { p => p.id.asc() }.skip((n - 1) * 500).limit(500).all() ?? []
    if rows.is_empty() { .None } else { .Some(std.text.join(["${p.id},${p.title}\n" for p in rows], "")) }
}
```

## Test it

`handle` is a function from a request to an answer:

```blood web/api_tests.blood
namespace web

test "a post needs a title" {
    provide { std.sys.Clock.Live, std.sys.Random.Live, sql.sqlite.Memory, db.Session } {
        let _ = sql.migrate(gen.migrations())?
        let ask = api.request(http.TestReq.post("/api/posts").body_json("{\"title\":\"\"}"))?
        let status = try { app.api.path.handle(ask)?.status } catch { http.Answered { answer } => answer.status, _ => 500 }
        assert status == 422
    }
}
```

## Limits

- `vein` looks at sockets a hundred times a second, so a message takes up to ten milliseconds longer than it has to.
- What `vein.relay` passes on can't be changed or kept on its way.
