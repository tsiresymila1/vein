# More ways to sign in

The package `auth` also has GitHub and Google, codes from an app, links instead of passwords, and keys for programs. Start with [Database & accounts](/data#sign-up-in-and-out).

> Neither Blood's cryptography nor its TLS has been audited. Don't protect anything with them that would hurt to lose.

## Add the tables

With [`db`](/database), run `vein db generate accounts`. Otherwise add a migration of your own, after the ones with `auth.schema()` and `auth.links_schema()`:

```blood
sql.Migration { version: 4, name: "more", up: auth.more_schema() }
```

## GitHub, Google and others

Register your app at [GitHub](https://github.com/settings/developers) or [Google](https://console.cloud.google.com/apis/credentials). Give it the address `https://your-site/enter/github?back`, and put the id and the secret into `.env`.

```blood web/providers.blood
namespace web

pub fn provider(name: str) -> Option<auth.Provider> needs { std.sys.Env } {
    let id = std.sys.Env.var("${std.text.upper(name)}_ID") ?? return .None
    let secret = std.sys.Env.var("${std.text.upper(name)}_SECRET") ?? return .None
    match name {
        "github" => .Some(auth.github(id, secret))
        "google" => .Some(auth.google(id, secret))
        _ => .None
    }
}

/// As it is registered there, to the letter.
pub fn back(name: str) -> str needs { std.sys.Env } { "${std.sys.Env.var("SITE_URL") ?? "http://localhost:3000"}/enter/$name?back" }
```

One route sends people there and takes them back:

```blood web/app/enter/[provider]/route.blood
namespace app.enter.provider

pub fn get(ctx: vein.Ctx) -> http.Response needs { auth.Services, vein.Outbound } fails { sql.Error, std.os.Errno } {
    let name = ctx.param("provider")
    let p = web.provider(name) ?? return http.Response.status(404)
    let cookies = vein.Cookies.new()
    if ctx.query("back") is .None {
        let to = auth.start_provider(p, web.back(name), ctx.query("next") ?? "/", mut cookies)?
        return vein.with_cookies(vein.redirect(to, 303), cookies)
    }
    match auth.finish_provider(p, web.back(name), ctx, mut cookies)? {
        .Ok(arrived) => vein.with_cookies(vein.redirect(arrived.next, 303), cookies)
        .Err(.NeedsCode) => vein.with_cookies(vein.redirect("/code", 303), cookies)
        .Err(why) => vein.with_cookies(http.Response.text(403, why.message()), cookies)
    }
}
```

```bloodx
<a href="/enter/github?next=/notes">Continue with GitHub</a>
```

Use a plain `<a>`, not `<vein.Link>`: the visitor leaves your site.

Someone new gets an account. Someone who is signed in connects the account there to the one here. If there is an account with the same address already, both sides must have checked that address; otherwise the visitor is asked to sign in first. That way nobody can open an account with your address and wait for you.

`auth.connected(who)?` lists the providers, and `auth.disconnect(who, "github")?` takes one away, unless it is the only way in. For another service, fill in an `auth.Provider` yourself: it has to support OAuth 2 with a code.

## Codes from an app

With a second step, a stolen password isn't enough.

| | |
|---|---|
| `auth.start_codes(who, "My app")?` | a secret for Google Authenticator, 1Password and the like: `text` to type in, `link` for a QR code |
| `auth.confirm_codes(who, code)?` | turns it on after a right code, and gives eight spare codes to show once |
| `auth.has_codes(who)?` | whether it is on |
| `auth.stop_codes(who)?` | turns it off. Ask `auth.check_password(who, password)?` first |

From then on, **every way of signing in** answers `.Err(.NeedsCode)`, also links and providers. Show a field for the code:

```blood web/app/code/actions.blood
namespace app.code

pub fn enter(form: vein.Form, ctx: vein.Ctx, mut cookies: vein.Cookies) -> html.Html needs { auth.Services } fails { sql.Error, std.os.Errno, vein.Halt } {
    match auth.finish_code(ctx, form.text("code"), mut cookies)? {
        .Ok(_) => fail vein.Halt.Redirect("/")
        .Err(why) => code_form(why.message())
    }
}
```

```bloodx web/app/code/page.bloodx
namespace app.code

pub fn page() -> html.Html { <CodeForm problem="" /> }

pub fn code_form(problem: str) -> html.Html {
    <form action={action.code.enter}>
        {!problem.is_empty() && <p role="alert">{problem}</p>}
        <label>Code <input name="code" inputmode="numeric" autocomplete="one-time-code" required /></label>
        <button>Continue</button>
    </form>
}
```

In your sign-in action, send people there: `.Err(.NeedsCode) => fail vein.Halt.Redirect("/code")`. They have five minutes and ten tries. A code works once.

## Links instead of passwords

`auth.start_link(email)?` gives a secret for a link that signs in, good for 15 minutes, or `None` without such an account. Send it [by e-mail](/data#links-by-e-mail), and answer the same in both cases.

Put a button on the page it leads to, whose action calls `auth.finish_link(token, mut cookies)?`. Mail programs open links to look at them, which would use up one that signs in at once.

## Where someone is signed in

`auth.sessions(ctx)?` lists the browsers with `since`, `until` and `here`. `auth.end_session(who, id)?` signs one of them out, and `auth.end_others(ctx)?` all but this one.

## Keys for programs

`auth.make_key(who, "phone", 90)?` gives a secret that starts with `vk_` and works for 90 days; with 0, it never expires. Show it once: the database has only its hash. `auth.key_user(secret)?` says whose it is, for [an API](/api#ask-who-is-there). `auth.keys(who)?` lists them, and `auth.drop_key(who, id)?` ends one.

## What there isn't

Passkeys, organizations and single sign-on with SAML aren't there yet. A session doesn't know which browser or place it belongs to.
