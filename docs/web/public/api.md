# HTTP APIs

Pages don't need an API: [actions](/actions) are shorter and checked. For phones, scripts and other sites, the package `api` puts all routes into one block.

```blood web/package.blood
Dep { name: "api", source: .Git { url: "https://github.com/tsiresymila1/vein.git", tag: "v0.13.0", path: "api" }, caps: [.Clock, .Env, .Fs, .Net, .Process, .Random, .Scheduler, .Stdio] }
```

## Write the routes

The folder `[[...path]]` gives everything under `/api` to one file.

```blood web/app/api/[[...path]]/route.blood
namespace app.api.path

@derive(std.Json)
struct NewPost { title: str }

@derive(std.Json)
struct Shown { id: i64, title: str }

fn shown(p: web.Post) -> Shown { Shown { id: p.id, title: p.title.clone() } }

pub fn handle(req: http.Request) -> http.Response needs { sql.Db } fails { http.Answered, sql.Error } {
    let p = web.Post.c()
    api.serve(req, "/api") { mut c =>
        c.get("/posts") { c =>
            let most = c.number("limit", 20, 1, 100)
            c.json([shown(x) for x in db.table<web.Post>().sort(db.desc(p.id)).limit(most).all()?])
        }?
        c.post("/posts") { c =>
            let new = c.body<NewPost>()?
            c.must(!new.title.is_empty(), "Give it a title.")?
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

`get`, `post`, `put`, `patch` and `delete` take a path and a block; `c.on("PURGE", "/x")` takes any method. `{id}` stands for one part of the path, `*rest` at the end for all that is left.

What you don't write is there as well: 404 and 405 as JSON, `HEAD`, and `OPTIONS`.

## What was asked

| | |
|---|---|
| `c.param("slug")` | a part of the path, decoded |
| `c.id("id")?` | the same as a number; 404 when it isn't one |
| `c.query("q")` | `?q=..`, or `None` |
| `c.number("limit", 20, 1, 100)` | a number in the address: usually 20, from 1 to 100 |
| `c.body<NewPost>()?` | the JSON body; 400 says which field doesn't fit |
| `c.bearer()` | the secret in `Authorization: Bearer ..` |
| `c.ctx()` | what pages get: cookies, `ip()`, the user |
| `c.req` | the whole `http.Request` |

## What to answer

`c.json(x)`, `c.created(x)`, `c.text("..")`, `c.done()` for 204, `c.redirect("/")`, or any `http.Response`.

`fail c.refuse(403, "Not yours.")` stops anywhere and answers `{"error": "Not yours."}`. `c.must(ok, "..")?` does so with 422 unless `ok`.

Any other failure is a 500, and says nothing about its reason.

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

To slow someone down: `if !vein.allow("api ${c.ctx().ip()}", 100, 60) { fail c.refuse(429, "Slow down.") }`, with `vein.Limits` and `std.sys.Clock` in `needs`.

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
