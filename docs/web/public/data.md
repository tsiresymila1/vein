# Database & accounts

Keep data in SQLite or Postgres, and let people sign in. [vein-blog.vercel.app](https://vein-blog.vercel.app) does both; its code is in [`demo/`](https://github.com/tsiresymila1/vein/tree/main/demo).

> Neither Blood's cryptography nor its TLS has been audited. Don't protect anything with them that would hurt to lose.

> **The short way:** `vein add auth` puts the packages, the tables and all pages for accounts into your app. This guide shows the same step by step, with SQL of your own. See also [Models & migrations](/database) and [More ways to sign in](/signin).

## Add the packages

`sql` talks to the database. `auth` is VeinJs's own: accounts, passwords and sessions.

```blood web/package.blood
deps: [
    // vein, html and http stay as they are
    Dep { name: "auth", source: .Git { url: "https://github.com/tsiresymila1/vein.git", tag: "v0.16.0", path: "auth" }, caps: [.Clock, .Env, .Fs, .Net, .Process, .Random, .Scheduler, .Stdio] }
    Dep { name: "sql", source: .Blood, caps: [.Clock] }
    Dep { name: "sql.sqlite", source: .Blood, caps: [.Clock, .Fs, .Random, .Stdio] }
]
```

Blood asks you to allow what a package's own packages may do. Add this line to the `grants` in `workspace.blood`:

```blood workspace.blood
Grant { via: ["sql.sqlite", "bsqlite"], caps: [.Clock, .Fs, .Random, .Stdio] }
```

Then run `blood pkg lock`.

## Create the tables

Here you write the SQL yourself. With the package [`db`](/database), you describe tables as structs instead, and `vein db generate` writes the migrations.

Each migration runs once, in order. Never edit one that has run somewhere: add another.

```blood web/data.blood
namespace web

@derive(sql.Row)
pub struct Note { pub id: i64, pub text: str }

pub fn migrations() -> Vec<sql.Migration> needs { sql.Db } {
    [
        sql.Migration { version: 1, name: "accounts", up: auth.schema() }
        sql.Migration { version: 2, name: "notes", up: "CREATE TABLE notes (id INTEGER PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES auth_users(id), text TEXT NOT NULL)" }
    ]
}

pub fn notes_of(user: i64) -> Vec<Note> needs { sql.Db } fails { sql.Error } {
    sql"SELECT id, text FROM notes WHERE user_id = $user ORDER BY id DESC".query_as<Note>()?
}

pub fn add_note(user: i64, text: str) needs { sql.Db } fails { sql.Error } {
    let _ = sql"INSERT INTO notes(user_id, text) VALUES($user, $text)".exec()?
}
```

`sql"..."` sends each `$value` apart from the query, so a value can't change what the query does.

Open the database in `main.blood`. Every page and action can then ask for `sql.Db`.

```blood web/main.blood
namespace web

pub fn main() fails { std.sys.IoError, http.RouteConflict, sql.Error } {
    provide { std.sys.Host, sql.sqlite.Open("app.db", sql.sqlite.OpenOptions {}) } {
        let _ = sql.migrate(migrations())?
        provide { gen.App, vein.Runtime } { vein.serve()? }
    }
}
```

`vein build` starts this program to render static pages, so the database must also be reachable then.

## Sign up, in and out

An action that asks for `cookies` can open a session. The functions of `auth` answer with the user, or with a reason to show.

```blood web/app/login/actions.blood
namespace app.login

pub fn enter(form: vein.Form, mut cookies: vein.Cookies) -> html.Html needs { auth.Services } fails { sql.Error, std.os.Errno, vein.Halt } {
    match auth.sign_in(form.text("email"), form.secret("password"), mut cookies)? {
        .Ok(_) => fail vein.Halt.Redirect("/notes")
        .Err(why) => login_form(form.text("email"), why.message())
    }
}

pub fn join(form: vein.Form, mut cookies: vein.Cookies) -> html.Html needs { auth.Services } fails { sql.Error, std.os.Errno, vein.Halt } {
    match auth.sign_up(form.text("email"), form.text("name"), form.secret("password"), mut cookies)? {
        .Ok(_) => fail vein.Halt.Redirect("/notes")
        .Err(why) => login_form(form.text("email"), why.message())
    }
}

pub fn leave(ctx: vein.Ctx, mut cookies: vein.Cookies) needs { sql.Db } fails { sql.Error, vein.Halt } {
    auth.sign_out(ctx, mut cookies)?
    fail vein.Halt.Redirect("/")
}
```

`form.secret` returns a field as it was typed; `form.text` removes the spaces around it.

```bloodx web/app/login/page.bloodx
namespace app.login

pub fn page() -> html.Html { <LoginForm email="" problem="" /> }

pub fn login_form(email: str, problem: str) -> html.Html {
    <form action={action.login.enter}>
        {!problem.is_empty() && <p role="alert">{problem}</p>}
        <label>E-mail <input name="email" type="email" value={email} autocomplete="username" required /></label>
        <label>Password <input name="password" type="password" autocomplete="current-password" required /></label>
        <button>Sign in</button>
    </form>
}
```

## Protect a page

```bloodx web/app/notes/page.bloodx
namespace app.notes

pub fn page(ctx: vein.Ctx) -> html.Html needs { sql.Db, std.sys.Clock } fails { sql.Error, vein.Halt } {
    let who = auth.require(ctx)?
    let notes = web.notes_of(who.id)?
    <>
        <h1>{who.name}'s notes</h1>
        <form action={action.notes.add}><input name="text" required /><button>Add</button></form>
        <ul>{for n in notes { <li key={n.id}>{n.text}</li> }}</ul>
    </>
}
```

```blood web/app/notes/actions.blood
namespace app.notes

pub fn add(form: vein.Form, ctx: vein.Ctx) needs { sql.Db, std.sys.Clock } fails { sql.Error, vein.Halt } {
    let who = auth.require(ctx)?
    web.add_note(who.id, form.text("text"))?
}
```

**Check in the action too.** Anyone can send it a request without opening the page.

| | |
|---|---|
| `auth.user(ctx)?` | the user, or `None` |
| `auth.require(ctx)?` | the user; others see `unauthorized.bloodx` |
| `auth.require_role(ctx, "admin")?` | the same for a role; other users see `forbidden.bloodx` |
| `auth.set_role(id, "admin")?` | gives a role; everyone starts as `user` |
| `auth.change_password(who, old, new, mut cookies)?` | changes it, and ends every other session |

What it does for you:

- Passwords are kept as Argon2id hashes: 19 MiB and two passes each.
- The cookie holds a random token that scripts can't read. The database keeps only its hash. Sessions last 30 days.
- Ten wrong passwords for an address block it for 15 minutes.

It can't tell that someone tries one password on many addresses. Limit how often a visitor may ask, in your action:

```blood
if !vein.allow("login ${ctx.ip()}", 50, 900) { return login_form(form.text("email"), "Try again later.") }
```

`vein.allow` answers whether this may happen once more: here at most 50 times in 900 seconds. Take `ctx: vein.Ctx`, and add `vein.Limits` to `needs`. The address comes from the proxy in front of your app, so let nobody reach the app around it. Each process counts for itself.

## Links by e-mail

A forgotten password and an unconfirmed address both need a link that only the owner of the mailbox gets. Add their table as a migration of its own:

```blood
sql.Migration { version: 3, name: "links", up: auth.links_schema() }
```

| | |
|---|---|
| `auth.start_reset(email)?` | a token for a link, or `None` when there is no such account |
| `auth.finish_reset(token, password, mut cookies)?` | sets the password, ends every session and signs in |
| `auth.start_verify(who)?` | a token that proves the address |
| `auth.finish_verify(token)?` | whether it was good |
| `auth.is_verified(who)?` | whether that has happened |

Each token works once, for an hour or two days. You write the message and [send it](/fullstack#e-mail). Answer the same whether or not the account exists, and send afterwards, so that neither the text nor the wait gives it away.

`vein create my-app --full` has all of these pages. Copy them from there if your app has none yet.

Two-factor codes, passkeys, GitHub, Google and others, links instead of passwords, organizations, and keys for programs are in [More ways to sign in](/signin).

## Postgres

Add `pg` and `sql.pg`, both with `caps: [.Clock, .Fs, .Net, .Random]`, `tls` with `caps: [.Fs]` and `crypto`, and open a pool instead of a file. In `workspace.blood`, remove the grant for `["http", "tls"]`: Blood refuses it once the app names `tls` itself. The queries stay the same; only the `id` column is written differently.

```blood web/main.blood
let config = pg.Config.from_url(std.sys.Env.var("DATABASE_URL") ?? "")?
provide { tls.Unaudited, crypto.Unaudited } {
    let pool = sql.pg.Pool.open(sql.pg.PoolConfig { max_size: 5, stmt_cache: .Off, ..sql.pg.PoolConfig.from_pg(config) })?
    defer pool.close()
    provide { sql.pg.Pooled(pool) } { .. }
}
```

`stmt_cache: .Off` is for PgBouncer, which Neon and most hosts put in front of Postgres. Neon's address also ends in `channel_binding=require`, which `pg` doesn't support: remove that part. [`demo/web/main.blood`](https://github.com/tsiresymila1/vein/blob/main/demo/web/main.blood) does all of this and picks SQLite when `DATABASE_URL` is missing.

On hosts that don't keep files, such as Vercel, a SQLite file disappears with its copy of the app. Use Postgres there.
