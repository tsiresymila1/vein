# Tutorial: a reading list

Build an app that keeps links in a database: a page that lists them, a form with checks, a search that answers as you type, a page per link, and a test.

You need VeinJs from the [quick start](/start), and LLVM for the search: `brew install llvm lld`, or `apt install clang lld`.

## 1. Create the app

```sh
vein create reading
cd reading/web
```

Add SQLite to the `deps` in `package.blood`:

```blood web/package.blood
Dep { name: "sql", source: .Blood, caps: [.Clock] }
Dep { name: "sql.sqlite", source: .Blood, caps: [.Clock, .Fs, .Random, .Stdio] }
```

And let it reach the disk, in the `grants` of `workspace.blood`:

```blood workspace.blood
Grant { via: ["sql.sqlite", "bsqlite"], caps: [.Clock, .Fs, .Random, .Stdio] }
```

Run `blood pkg lock` to record the choice.

## 2. Keep links in a table

All queries live in one file. Pages call these functions and never see SQL.

```blood web/links.blood
namespace web

@derive(sql.Row, std.Json)
pub struct Link { pub id: i64, pub title: str, pub url: str, pub note: str }

pub fn migrations() -> Vec<sql.Migration> {
    [sql.Migration { version: 1, name: "links", up: "CREATE TABLE links (id INTEGER PRIMARY KEY, title TEXT NOT NULL, url TEXT NOT NULL UNIQUE, note TEXT NOT NULL)" }]
}

pub fn links() -> Vec<Link> needs { sql.Db } fails { sql.Error } {
    sql"SELECT id, title, url, note FROM links ORDER BY id DESC".query_as<Link>()?
}

pub fn link_by_id(id: i64) -> Option<Link> needs { sql.Db } fails { sql.Error } {
    sql"SELECT id, title, url, note FROM links WHERE id = $id".query_opt<Link>()?
}

pub fn add_link(title: str, url: str, note: str) needs { sql.Db } fails { sql.Error } {
    let _ = sql"INSERT INTO links(title, url, note) VALUES($title, $url, $note)".exec()?
}

pub fn remove_link(id: i64) needs { sql.Db } fails { sql.Error } {
    let _ = sql"DELETE FROM links WHERE id = $id".exec()?
}
```

Open the database when the app starts:

```blood web/main.blood
namespace web

pub fn main() fails { std.sys.IoError, http.RouteConflict, sql.Error } {
    provide { std.sys.Host, sql.sqlite.Open("links.db", sql.sqlite.OpenOptions {}) } {
        let _ = sql.migrate(migrations())?
        provide { gen.App, vein.Runtime } { vein.serve()? }
    }
}
```

## 3. Show them

```bloodx web/app/page.bloodx
namespace app

pub fn page() -> html.Html needs { sql.Db } fails { sql.Error } {
    let links = web.links()?
    <>
        <h1>Reading list</h1>
        <AddForm title="" url="" note="" problem="" />
        <app.search.Search links={links} />
    </>
}

/// The form, with what was typed and what was wrong with it.
pub fn add_form(title: str, url: str, note: str, problem: str) -> html.Html {
    <form action={action.add}>
        {!problem.is_empty() && <p role="alert">{problem}</p>}
        <label>Title <input name="title" value={title} required /></label>
        <label>Address <input name="url" type="url" value={url} required /></label>
        <label>Note <input name="note" value={note} /></label>
        <button>Add</button>
    </form>
}
```

`page` says that it needs the database and can fail. Nothing else is required: VeinJs sees it and renders the page for each request.

## 4. Add and remove

The browser checks `required` and `type="url"`, but anyone can send a request without your form. So the action checks again. It returns the form with a message, or goes back to a fresh page.

```blood web/app/actions.blood
namespace app

pub fn add(form: vein.Form) -> html.Html needs { sql.Db } fails { sql.Error, vein.Halt } {
    let (title, url, note) = (form.text("title"), form.text("url"), form.text("note"))
    let problem = if title.is_empty() { "Give it a title." }
        else if !url.starts_with("https://") && !url.starts_with("http://") { "Start the address with https://" }
        else { "" }
    if !problem.is_empty() { return add_form(title, url, note, problem) }
    try { web.add_link(title, url, note)? } catch {
        sql.Error.UniqueViolation => return add_form(title, url, note, "This address is already in the list.")
        _ => ?
    }
    fail vein.Halt.Redirect("/")
}

pub fn remove(form: vein.Form) needs { sql.Db } fails { sql.Error, vein.Halt } {
    web.remove_link(std.num.parse_i64(form.text("id")) ?? 0)?
    fail vein.Halt.Redirect("/")
}
```

Run `vein dev`, open [localhost:3000](http://localhost:3000) and add a link. Then add it again to see the message. Turn JavaScript off and try once more: it still works.

## 5. Search as you type

Filtering a list that is already on the page needs no server. This is a [client component](/client):

```bloodx web/app/search.bloodx
"use client"
namespace app.search

pub fn search(links: Vec<web.Link>) -> html.Html {
    let (text, set_text) = use_state("")
    let needle = std.text.lower(text)
    let found = links.filter({ l => std.text.lower("${l.title} ${l.note}").contains(needle) })
    <section>
        <input type="search" value={text} onInput={e => set_text(e.value)} aria-label="Search" placeholder="Search" />
        <ul>
            {for l in found { <li key={l.id}><a href={"/links/${l.id}"} data-vein-link="">{l.title}</a></li> }}
        </ul>
        {found.is_empty() && <p>Nothing found.</p>}
    </section>
}
```

The server renders the full list first, so it is there before the module has loaded and for search engines.

## 6. A page for each link

```bloodx web/app/links/[id]/page.bloodx
namespace app.links.id

fn found(ctx: vein.Ctx) -> web.Link needs { sql.Db } fails { sql.Error, vein.Halt } {
    let id = std.num.parse_i64(ctx.param("id")) ?? fail vein.Halt.NotFound
    web.link_by_id(id)? ?? fail vein.Halt.NotFound
}

pub fn metadata(ctx: vein.Ctx) -> vein.Metadata needs { sql.Db } fails { sql.Error, vein.Halt } {
    vein.Metadata { title: found(ctx)?.title.clone() }
}

pub fn page(ctx: vein.Ctx) -> html.Html needs { sql.Db } fails { sql.Error, vein.Halt } {
    let link = found(ctx)?
    <>
        <h1>{link.title}</h1>
        <p><a href={link.url}>{link.url}</a></p>
        <p>{link.note}</p>
        <form action={action.remove}><input type="hidden" name="id" value={link.id} /><button>Remove</button></form>
    </>
}
```

`/links/999` shows the 404 page with status 404.

## 7. Test it

A test provides an empty database in memory in place of the file, and sends requests to the whole app.

```blood web/web_tests.blood
namespace web

test "a link can be added, but not twice" {
    provide { std.sys.Host, sql.sqlite.Open(":memory:", sql.sqlite.OpenOptions {}) } {
        let _ = sql.migrate(migrations())?
        provide { gen.App, vein.Runtime } {
            let add = http.TestReq.post("/_vein/action/app.add").host("x.dev").header("Origin", "http://x.dev").body_text("title=Blood&url=https://example.com")
            assert http.call_exchange(add.clone()).status == 303
            assert http.call_exchange(http.TestReq.get("/")).body_text()?.contains("Blood")
            assert http.call_exchange(add).body_text()?.contains("already in the list")
            assert http.call_exchange(http.TestReq.get("/links/1")).status == 200
            assert http.call_exchange(http.TestReq.get("/links/2")).status == 404
        }
    }
}
```

```sh
vein test
```

## 8. Put it online

```sh
vein build
vein start
```

Copy the project to a server that keeps its disk, or use [Postgres](/data#postgres) on hosts that don't. [Deployment](/deploy) has the steps.

Next, let people [sign in](/data#sign-up-in-and-out), or read [recipes](/recipes) for things most apps need.
