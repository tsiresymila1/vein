---
name: veinjs
description: Build full-stack web apps with VeinJs, a web framework in the Blood language (`.blood` and `.bloodx` files, the `vein` command). Use it whenever the user wants to create, extend, debug, test or deploy a VeinJs app, or a website, dashboard, shop, blog, chat or API in Blood; whenever a project has `package.blood`, `.bloodx` files, or imports the package `vein`; and when they mention VeinJs, `vein dev`, server actions in Blood, `<vein.Link>`, or React components inside a Blood app.
---

# VeinJs

A VeinJs app is one native program: pages, server actions, database and accounts, written in Blood. Folders in `web/app/` are URLs. HTML is written in `.bloodx` files and checked by the compiler. You won't know Blood from training, so **don't guess from Rust, TypeScript or Next.js**: read the reference for what you need, copy the patterns below, and let `vein check` tell you the rest.

The references are in `references/`, beside this file. Where that folder is missing, each is at `https://veinjs.vercel.app/NAME.md`.

## Workflow

1. **Tools.** `blood --version` must say 0.0.28, and `vein --version` must answer. If not, run `curl -fsSL https://veinjs.vercel.app/install.sh | sh`, or see `references/start.md`. Both live in `~/.blood/bin`.
2. **Create.** `vein create NAME` for a small app. `vein create NAME --full` when it needs a database, accounts, e-mail or live pages: it has all of them, working and tested. Then `cd NAME/web`; run every `vein` command there.
3. **Write** pages, actions and queries, a little at a time.
4. **Check after each file:** `vein check`. It names the file, the line and often the fix. The first time takes about ten seconds, later ones a second or two. Its hints are usually right.
5. **Test:** `vein test` sends requests to the whole app in memory. Write one test for each action that changes data.
6. **Look:** `vein dev` serves on port 3000 and never ends, so run it in the background. `PORT=4000 vein dev` for another port. Errors show in its output and in the browser.
7. **Before you say it's done:** `vein check && vein test && vein build`.

## A page, an action, a component

```bloodx web/app/notes/page.bloodx
namespace app.notes

pub fn metadata() -> vein.Metadata { vein.Metadata { title: "Notes" } }

pub fn page(ctx: vein.Ctx) -> html.Html {
    let shown = ctx.query("added") ?? ""
    <>
        <h1>Notes</h1>
        {!shown.is_empty() && <p role="status">Added {shown}.</p>}
        <NoteForm text="" problem="" />
        <ul>{for name in ["Tea", "Milk"] { <Item name={name} /> }}</ul>
        <vein.Link href={to.home()}>Home</vein.Link>
    </>
}

pub fn note_form(text: str, problem: str) -> html.Html {
    <form action={action.notes.add}>
        {!problem.is_empty() && <p role="alert">{problem}</p>}
        <input name="text" value={text} aria-label="Note" required />
        <button>Add</button>
    </form>
}

fn item(name: str) -> html.Html { <li>{name}</li> }
```

```blood web/app/notes/actions.blood
namespace app.notes

/// Markup as the answer replaces the form. `fail vein.Halt.Redirect` goes to another page.
pub fn add(form: vein.Form) -> html.Html fails { vein.Halt } {
    let text = form.text("text")
    if text.len() > 200 { return note_form(text, "Keep it under 200 characters.") }
    fail vein.Halt.Redirect("/notes?added=1")
}
```

```bloodx web/app/notes/counter.bloodx
"use client"
namespace app.notes.counter

pub fn counter(start: i64) -> html.Html {
    let (n, set_n) = use_state(start)
    <button onClick={() => set_n(n + 1)}>Clicked {n} times</button>
}
```

Use the last one as `<app.notes.counter.Counter start={5} />`.

## A database

In an app from `--full`, tables and queries are in `web/models.blood`, as models: see below. Plain SQL works beside them. `sql"..."` turns each `$value` into a parameter, so it is safe; never build SQL with `push`.

```blood
@derive(sql.Row)
pub struct Note { pub id: i64, pub text: str, pub done_at: Option<i64> }

pub fn notes(user: i64) -> Vec<Note> needs { sql.Db } fails { sql.Error } {
    sql"SELECT id, text, done_at FROM notes WHERE user_id = $user ORDER BY id DESC LIMIT 100".query_as<Note>()?
}

pub fn add_note(user: i64, text: str) needs { sql.Db } fails { sql.Error } {
    let _ = sql"INSERT INTO notes(user_id, text) VALUES($user, $text)".exec()?
}
```

Never change a migration that has run. A page that queries takes `needs { sql.Db } fails { sql.Error }`; `auth.require(ctx)?` also needs `std.sys.Clock` and fails with `vein.Halt`.

**Add parts with one command**, in `web/`: `vein add auth db api studio`, or some of them. It writes dependencies, `main.blood`, migrations and working pages. Never write these lines into `package.blood` by hand.

**Models** (`references/database.md`). A table is a struct with `@derive(sql.Table, db.Model)`. After you change one, run `vein db generate NAME` and never write into `migrations/` yourself.

```blood
Note.rows().filter { n => n.owner.eq(id).and(n.done.eq(false)) }.sort { n => n.id.desc() }.limit(20).all()?
Note.add(Note { text })?          // the row with its id
note.save()?                      // every column
Note.rows().filter { n => n.id.eq(id) }.update { n => [n.done.to(true)] }?
Author.rows().with_many(Post.rows())?   // also .with_one, .with_linked, .that_have, .that_lack
db.tx() { .. }?                   // all or nothing
```

Never query inside a loop: relations take one query. A block can't stand in the head of an `if`: name the answer first. In tests, provide `sql.sqlite.Memory, db.Session`.

**An API** for phones or other sites (`references/api.md`): `c.route<In, Out>("POST /notes") { c, x => .. }?` in `app/api/[[...path]]/route.blood`, with rules on the struct by `@api.Valid(..)`. `vein api FILE` writes a TypeScript client. Your own pages need none: they have actions. Guards such as `c.slow(..)?` stand above the routes or at the top of a `c.group`.

**Sign-in** with two-factor codes, passkeys, GitHub, Google and others, links and keys, as well as organizations, guests and tools for administrators: `references/signin.md`. Put `auth.require_role(ctx, "admin")?` before each function for administrators. Don't write any of it yourself.

## What goes wrong most often

**Files and names**
- The first line of each file is its folder as a namespace: `app/blog/[slug]/page.bloodx` is `namespace app.blog.slug`. Brackets, groups and `@` disappear, `-` becomes `_`. There are no imports: write full names, such as `web.notes(id)`.
- Markup only works in `.bloodx`. In a `.blood` file, `<p>` is an error.
- `<NoteForm>` calls `note_form` of the same namespace; for another one, `<ui.Card>`. Forgetting a prop or inventing one stops the build.
- Never edit `gen/`: `vein` writes it.

**Signatures**
- A function says what it uses and how it fails: `needs { sql.Db } fails { sql.Error }`, in that order. Callers must say so too, or handle it. `unhandled_failure` and `service_wiring` mean that something is missing there; the message names it.
- `x()?` passes a failure on, `x() ?? other` replaces it. There are no exceptions and no `null`: `Option` is `.Some(v)` or `.None`, read with `??`, `if x is .Some(v) { .. }` or `let .Some(v) = x else { return .. }`.
- `vein` fills in parameters **by type**: `vein.Ctx`, `vein.Params`, `vein.Form`, `mut cookies: vein.Cookies`, `http.Request`. Nothing else; ask for services with `needs`.
- Each `pub fn` in `actions.blood` can be called by **anyone** on the internet. Make helpers `priv`, and check who is asking and what they sent inside each action.

**Values**
- Parameters are borrowed. To keep, return or push one, write `.clone()`. That is the fix for `moved_read_param`, `use_after_move` and `view_escapes`.
- No `+` for text, no `;`, no ternary: `"$a and ${b.name}"`, `if ok { a } else { b }`. A dollar sign is `$$`. The last expression is the result.
- Numbers don't mix: `n.to_i64()`, `n.to_u64()`. `list.len()` is a `u64`. Subtracting below zero in a `u64` and `list[i]` past the end end the process: check first, or use `list.get(i)`.
- A closure is `{ x => x.name.clone() }`: `list.map({ t => t.name.clone() })`, `list.filter({ t => t.done })`.
- A list literal passed where a `Vec` is wanted may need `.to_vec()`.

**Markup**
- `{for x in xs { <li>{x}</li> }}`, `{ok && <p>Yes</p>}`, `{if a { <A /> } else { <B /> }}`. Not `.map(..)` with JSX.
- `onClick` and hooks only in a file that starts with `"use client"`. Such a component has no services: pass data as props, with `@derive(std.Json)` on their types.
- Client components need LLVM: `brew install llvm lld`, or `apt install clang lld`.
- `html.Html.raw_trusted(text)` puts HTML in unescaped. Only for HTML that you made.

**Caching**
- A page that takes neither `vein.Ctx` nor `http.Request`, and needs no service, is rendered once by `vein build`. With `needs { sql.Db }` it is rendered for each visit, unless it says `pub const REVALIDATE: u64 = 60`. For `[slug]`, take `vein.Params`, not `vein.Ctx`, to keep it cacheable.
- After an action changed data, call `vein.Cache.revalidate_path("/notes")`, with `vein.Cache` in `needs`.

## Which part does it

| The user wants | Use | Read |
|---|---|---|
| Pages, layouts, `[slug]`, 404, modals | files in `app/` | `references/routing.md` |
| A form, an upload, checks | `actions.blood`, `vein.Rules` | `references/actions.md` |
| Accounts, roles, passwords | the package `auth`, from `--full` | `references/data.md` |
| Chat, a list that others change | `<vein.Live on="..">` and `vein.Live.publish` | `references/fullstack.md` |
| WebSockets, server-sent events, the words of a language model as they come | `socket.blood`, `vein.follow`, `vein.relay` | `references/api.md` |
| E-mail, scheduled work, settings | `vein.send_mail`, `jobs.blood`, `.env` | `references/fullstack.md` |
| Clicks and typing that answer at once | `"use client"` in Blood | `references/client.md` |
| A chart, a React or npm package | a `.tsx` file, used as a tag | `references/javascript.md` |
| Tailwind, images, fonts, icons, SEO | `app/global.css`, `<vein.Image>`, `vein font` | `references/assets.md` |
| A JSON API, a webhook, another API | `route.blood`, `vein.Outbound` | `references/recipes.md` |
| Speed, caching | `REVALIDATE`, `<vein.Suspense>` | `references/rendering.md`, `references/performance.md` |
| Languages, redirects, a proxy, CSP | `config.blood`, `proxy.blood` | `references/config.md` |
| Vercel, Docker, a server | the `Dockerfile` of the app | `references/deploy.md` |
| Any name, parameter or file | | `references/reference.md` |
| A message you don't understand | | `references/troubleshooting.md` |

New to Blood? Read `references/blood.md` first: it is short. For the language and its library beyond that, the compiler has its own guide: `blood guide language`, `blood guide std`, `blood show std.text.join`.

## Say it to the user

VeinJs and Blood are pre-alpha. If the user plans something that must not break, tell them once, and let them choose.
