# Full-stack apps

A database, accounts, e-mail, live pages and scheduled work, in one program and one repository. No second service to run beside it, except the database if you choose Postgres.

## Start with everything in place

```sh
vein create my-app --full
cd my-app/web
cp .env.example .env
vein dev
```

You get a shared task list that already works:

| | |
|---|---|
| Accounts | join, sign in, two-factor codes, passkeys, GitHub and others, a new password by e-mail |
| Data | SQLite in a file, or Postgres when `DATABASE_URL` is set |
| API | routes with types at `/api`, and a [TypeScript client](/api#a-client-with-types) from `vein api` |
| Studio | your data at `/studio`, on your own computer |
| Live | everyone sees a task as soon as someone adds it |
| Jobs | done tasks are cleared once a day |
| Tests | `vein test` sends requests to the whole app, on a database in memory |
| Deployment | a `Dockerfile` for Vercel, Fly.io, Railway and others |

For something larger to read, there are two complete apps: [a seed shop](https://github.com/tsiresymila1/vein/tree/main/examples/shop) with orders, stock and payments, and [a help desk](https://github.com/tsiresymila1/vein/tree/main/examples/desk) for many companies, with teams, live tickets and webhooks.

It needs LLVM for its [client component](/client#set-up). To add the same to an app you have: `vein add auth api studio`, or only some of them.

## Settings and secrets

VeinJs reads `.env` and `.env.local` when it runs `dev`, `build` or `start`:

```sh web/.env
SITE_URL=http://localhost:3000
MAIL_FROM="Tasks <tasks@example.com>"
```

What the environment already has wins, then `.env.local`, then `.env`. On a host, set the same names in its settings. Don't commit either file: `vein create` lists them in `.gitignore`.

```blood
let site = std.sys.Env.var("SITE_URL") ?? "http://localhost:3000"
```

Settings stay on the server. To show one in the browser, pass it to a component as a prop.

## Live pages

Put `<vein.Live>` in a page and give it a topic:

```bloodx web/app/chat/page.bloodx
namespace app.chat

pub fn page() -> html.Html needs { sql.Db } fails { sql.Error } {
    let messages = web.messages()?
    <>
        <vein.Live on="chat" />
        <ul>{for m in messages { <li>{m.text}</li> }}</ul>
        <form action={action.chat.say}><input name="text" required /><button>Send</button></form>
    </>
}
```

Then say when the topic changed:

```blood web/app/chat/actions.blood
namespace app.chat

pub fn say(form: vein.Form) needs { sql.Db, vein.Live } fails { sql.Error } {
    web.add_message(form.text("text"))?
    vein.Live.publish("chat")
}
```

Every open page with that topic asks the server for itself again, and only the differences are applied. What someone is typing stays, and so does the state of components. In our test, a second browser showed a message 0.1 seconds after it was sent.

The message says only that something changed. The page is rendered for each visitor as usual, so nobody sees more than they may. Topic names aren't secret: don't put private information in them.

Use one topic per thing people look at, such as `"room-$id"`. Several `<vein.Live>` on a page share one connection, which closes while the tab is hidden.

`WORKERS=4` works too. On hosts that run separate copies of the app, such as Vercel, a message only reaches visitors of the same copy. Add a time there: `<vein.Live on="chat" every={10} />` also looks every ten seconds.

## Jobs

Work that nobody asks for goes in `jobs.blood`, beside `app/`. Each function says how often it runs, in seconds:

```blood web/jobs.blood
namespace jobs

pub const TIDY_EVERY: u64 = 86_400

pub fn tidy() needs { sql.Db } fails { sql.Error } { web.forget_old()? }
```

The first run is one period after the app first started. The time of the last one is kept in `.vein/jobs`, so a restart changes nothing. A failure is logged, and the job runs again when it is next due. With several workers, one does the jobs. While a job runs, its process serves nobody, so keep it short.

Hosts that stop an idle app can call a job by its URL instead. Set `CRON_SECRET`, and `VEIN_JOBS=0` to turn the clock inside the app off:

```sh
curl -H "Authorization: Bearer $CRON_SECRET" https://example.com/_vein/jobs/tidy
```

On Vercel, this is what a cron job in `vercel.json` does by itself:

```json vercel.json
{ "crons": [{ "path": "/_vein/jobs/tidy", "schedule": "0 4 * * *" }] }
```

## E-mail

```blood web/app/invite/actions.blood
namespace app.invite

pub fn send(form: vein.Form) needs { vein.Mailer } fails { vein.MailError } {
    vein.send_mail(vein.Mail {
        to: form.text("to")
        subject: "Come and join us"
        text: "Open https://example.com/join"
        html: html"<p>Open <a href=\"https://example.com/join\">the invitation</a>.</p>"
    })?
}
```

Messages go through [Resend](https://resend.com). Set `MAIL_KEY` and `MAIL_FROM`; for a service with the same interface, set `MAIL_API` to its address. Without a key, messages appear in the terminal, links included, which is all you need to develop.

Send from an [`after_` function](/actions#work-after-the-response), so the visitor doesn't wait. Never let strangers choose both the address and the text.

## Larger uploads

A request can hold 1 MiB. Allow more in `config.blood`:

```blood web/config.blood
namespace config

pub fn max_body() -> u64 { 10_000_000 }
```

The whole request is kept in memory while it is read. Some hosts have a limit of their own: Vercel's is 4.5 MB.

Keep files under a name you made, never the visitor's, and outside of `public/`:

```blood web/app/files/actions.blood
namespace app.files

pub fn keep(form: vein.Form) needs { std.sys.Fs, std.sys.Random } fails { std.sys.IoError, std.os.Errno, vein.Halt } {
    let .Some(file) = form.file("doc") else { fail vein.Halt.Redirect("/files") }
    let name = ""
    std.enc.push_hex(mut name, std.sys.Random.bytes(16)?, 16)
    std.sys.Fs.make_dir_all("uploads")?
    std.sys.Fs.write_atomic("uploads/$name", file.bytes)?
}
```

A disk like that is lost on hosts that don't keep files. Put them in the database or in an object store there.

## What is missing

There are no WebSockets: `<vein.Live>` tells pages about changes, and actions carry what people send. There is no queue either. For work that takes minutes, write a row in a table and let a job or another program pick it up.
