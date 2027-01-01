# More ways to sign in

The package `auth` also has GitHub, Google and others, two-factor codes, passkeys, links and codes by e-mail, guests, organizations, tools for administrators, and keys for programs. Start with [Database & accounts](/data#sign-up-in-and-out).

> Neither Blood's cryptography nor its TLS has been audited. Don't protect anything with them that would hurt to lose.

## Add the pages

```sh
vein add auth
```

This writes working pages into your app: join, sign in, a forgotten password, a confirmed address, two-factor codes, passkeys, and an account page with the browsers someone is signed in with. They are yours to change. The tables come with them, and a file that exists is never touched. Then open `/join`.

In an app that has its own migrations with `auth.schema()`, add one for what is new:

```blood
sql.Migration { version: 4, name: "more", up: auth.more_schema() }
```

## GitHub, Google and others

Put the keys into `.env`, and the button is there:

```sh
GITHUB_ID=..
GITHUB_SECRET=..
```

The same works with `GOOGLE`, `MICROSOFT`, `DISCORD`, `GITLAB`, `SLACK` and `FACEBOOK`. Get the keys at [GitHub](https://github.com/settings/developers) or [Google](https://console.cloud.google.com/apis/credentials), and give them the address `https://your-site/enter/github?back`. On a server, `SITE_URL` has to be the address that people see.

**Apple** takes four: `APPLE_ID` (the Services ID), `APPLE_TEAM`, `APPLE_KEY_ID`, and `APPLE_KEY`, the text of the `.p8` file with `\n` for its line breaks. It only works with a real domain and HTTPS.

Two lines do the rest, in a file that `vein add auth` has written:

```blood web/app/enter/[provider]/route.blood
namespace app.enter.provider

pub fn get(ctx: vein.Ctx) -> http.Response needs { auth.Services, vein.Outbound } fails { sql.Error, std.os.Errno } { auth.enter_with(ctx, ctx.param("provider"))? }

/// Apple comes back this way.
pub fn post(ctx: vein.Ctx, form: vein.Form) -> http.Response { auth.enter_by_form(ctx, form) }
```

`auth.providers()` lists those with keys. To link to one yourself:

```bloodx
<a href="/enter/github?next=/notes">Continue with GitHub</a>
```

Use a plain `<a>`, not `<vein.Link>`: the visitor leaves your site.

Someone new gets an account. Someone who is signed in connects the account there to the one here. If there is an account with the same address already, both sides must have checked that address; otherwise the visitor is asked to sign in first. That way nobody can open an account with your address and wait for you.

`auth.connected(who)?` lists the providers, and `auth.disconnect(who, "github")?` takes one away, unless it is the only way in. 
| Ready | Sign-in there |
|---|---|
| `auth.github`, `auth.google`, `auth.gitlab`, `auth.discord`, `auth.slack` | also finds an account with the same address |
| `auth.microsoft`, `auth.facebook` | don't say whether an address was checked, so someone who has an account here connects it first |
| `auth.openid("work", "https://login.example.com", id, secret)` | any OpenID Connect service: Okta, Auth0, Keycloak. It asks for its addresses, and gives `None` without an answer |

For `auth.openid`, or an `auth.Provider` that you fill in yourself, use `auth.start_provider` and `auth.finish_provider` in place of `auth.enter_with`.

## Two-factor codes

With a second step, a stolen password isn't enough. The code comes from an app, or by e-mail.

| | |
|---|---|
| `auth.start_codes(who, "My app")?` | a secret for Google Authenticator, 1Password and the like: `text` to type in, and `auth.qr(secret.link)` to scan |
| `auth.confirm_codes(who, code)?` | turns it on after a right code, and gives eight spare codes to show once |
| `auth.has_codes(who)?` | whether it is on |
| `auth.stop_codes(who)?` | turns it off. Ask `auth.check_password(who, password)?` first |
| `auth.new_spares(who)?`, `auth.spares_left(who)?` | eight new spare codes; how many are left |
| `auth.use_mail_codes(who)?` | codes by e-mail instead of an app |
| `auth.forget_browsers(who)?` | asks again in browsers that were trusted |

From then on, **every way of signing in** answers `.Err(.NeedsCode)`, also links and providers. Show a field for the code:

```blood web/app/code/actions.blood
namespace app.code

pub fn enter(form: vein.Form, ctx: vein.Ctx, mut cookies: vein.Cookies) -> html.Html needs { auth.Services } fails { sql.Error, std.os.Errno, vein.Halt } {
    match auth.finish_code(ctx, form.text("code"), mut cookies, form.has("trust"))? {
        .Ok(_) => fail vein.Halt.Redirect("/")
        .Err(why) => code_form(why.message())
    }
}

/// For codes by e-mail: the button that sends one.
pub fn send(ctx: vein.Ctx) -> html.Html needs { auth.Services, vein.Mailer } fails { sql.Error, std.os.Errno, vein.MailError } {
    if auth.mail_code(ctx)? is .Some(found) {
        let (who, code) = found
        vein.send_mail(vein.Mail { to: who.email.clone(), subject: "Your code: $code", text: "It works for ten minutes. If you didn't try to sign in, change your password." })?
    }
    code_form("If you can get codes by e-mail, one is on its way.")
}
```

```bloodx web/app/code/page.bloodx
namespace app.code

pub fn page() -> html.Html { <CodeForm problem="" /> }

pub fn code_form(problem: str) -> html.Html {
    <div>
        <form action={action.code.enter}>
            {!problem.is_empty() && <p role="alert">{problem}</p>}
            <label>Code <input name="code" inputmode="numeric" autocomplete="one-time-code" required /></label>
            <label><input type="checkbox" name="trust" /> Don't ask again in this browser for 30 days</label>
            <button>Continue</button>
        </form>
        <form action={action.code.send}><button>Send me a code</button></form>
    </div>
}
```

In your sign-in action, send people there: `.Err(.NeedsCode) => fail vein.Halt.Redirect("/code")`. They have five minutes and ten tries. A code works once.

Leave the button away if a mailbox shouldn't be enough for people who have an app.

## Passkeys

A fingerprint, a face or a security key instead of a password. A passkey can't be typed into a false site, and counts as both steps, so no code is asked for.

```bloodx web/app/keys/page.bloodx
namespace app.keys

pub fn page(ctx: vein.Ctx) -> html.Html needs { auth.Services } fails { sql.Error, std.os.Errno } { <main>{key_forms(ctx, "")?}</main> }

pub fn key_forms(ctx: vein.Ctx, problem: str) -> html.Html needs { auth.Services } fails { sql.Error, std.os.Errno } {
    let who = auth.user(ctx)?
    <div>
        {!problem.is_empty() && <p role="alert">{problem}</p>}
        {if who is .Some(me) {
            <form action={action.keys.add}>
                {auth.new_passkey_field(me, auth.site(), "My app")?}
                <p>{me.name}, you have {auth.passkeys(me)?.len()} passkeys.</p>
                <button>Add a passkey</button>
            </form>
        } else {
            <form action={action.keys.enter}>
                {auth.passkey_field(auth.site())?}
                <button>Sign in with a passkey</button>
            </form>
        }}
    </div>
}
```

```blood web/app/keys/actions.blood
namespace app.keys

pub fn add(ctx: vein.Ctx, form: vein.Form) -> html.Html needs { auth.Services } fails { sql.Error, std.os.Errno, vein.Halt } {
    let who = auth.require(ctx)?
    let added = auth.finish_passkey(who, auth.site(), form.secret("passkey"), "My device")?
    key_forms(ctx, if added { "" } else { "That didn't work. Try again." })?
}

pub fn enter(ctx: vein.Ctx, form: vein.Form, mut cookies: vein.Cookies) -> html.Html needs { auth.Services } fails { sql.Error, std.os.Errno, vein.Halt } {
    match auth.sign_in_passkey(auth.site(), form.secret("passkey"), mut cookies)? {
        .Ok(_) => fail vein.Halt.Redirect("/keys")
        .Err(why) => key_forms(ctx, why.message())?
    }
}
```

`auth.site()` is the address as visitors see it: `SITE_URL`, or this computer. A passkey belongs to its host for good.

The field carries the question for the browser. When the form is sent, `vein`'s script asks for the passkey first and puts the answer into the field, so there is no JavaScript to write. Each question can be answered once, within ten minutes.

`auth.passkeys(who)?` lists them, and `auth.drop_passkey(who, id)?` removes one. Keep another way in for people who lose their device.

## Links and codes instead of passwords

`auth.start_link(email)?` gives a secret for a link that signs in, good for 15 minutes, or `None` without such an account. Send it [by e-mail](/data#links-by-e-mail), and answer the same in both cases.

Put a button on the page it leads to, whose action calls `auth.finish_link(token, mut cookies)?`. Mail programs open links to look at them, which would use up one that signs in at once.

`auth.start_code(email)?` gives six digits instead, for someone who reads mail on another device; `auth.finish_start_code(email, code, mut cookies)?` signs in with them.

## Text messages

`vein.send_sms(number, text)` sends one through [Twilio](https://www.twilio.com), with `SMS_SID`, `SMS_TOKEN` and `SMS_FROM` in `.env`. Without a token it appears in the terminal.

| | |
|---|---|
| `auth.start_phone(who, "+33 6 12 34 56 78")?` | a code to send there |
| `auth.finish_phone(who, number, code)?` | keeps the number |
| `auth.phone(who)?`, `auth.drop_phone(who)?` | the number; takes it away |
| `auth.start_phone_code(number)?`, `auth.finish_phone_code(number, code, mut cookies)?` | signs in with a code |

The pages from `vein add auth` send the code of the second step there, if there is a number. An app with migrations by hand needs one more, with `auth.phones_schema()`.

Messages cost money, and some people make others pay for them: keep the `vein.allow(..)` before each. Someone can take over a number, so an app or a passkey is the safer second step.

## A company's own sign-in

Companies with Okta, Entra, Google Workspace and the like can let their people in themselves. With **OpenID Connect**, use `auth.openid`. With **SAML 2.0**:

```blood web/app/enter/acme/route.blood
namespace app.enter.acme

fn acme() -> auth.Saml needs { std.sys.Env } {
    auth.Saml {
        name: "acme"
        issuer: "https://idp.acme.com"
        sign_in: "https://idp.acme.com/sso"
        certificate: std.sys.Env.var("ACME_CERTIFICATE") ?? ""
        domains: ["acme.com"]
    }
}

pub fn get(ctx: vein.Ctx) -> http.Response needs { auth.Services } fails { sql.Error, std.os.Errno } { auth.enter_with_saml(ctx, acme())? }
pub fn post(ctx: vein.Ctx, form: vein.Form) -> http.Response needs { auth.Services } fails { sql.Error, std.os.Errno } { auth.saml_answer(ctx, form, acme())? }
```

The company gives you its `entityID`, address and certificate. You give it `https://your-site/enter/acme`, as the address for answers (ACS) and as the `entityID`; `?metadata` behind it says the same as XML. Then link to `/enter/acme`.

- `domains` says for whose addresses this company may speak. Everyone else is refused, so it can't open accounts of others.
- Its messages have to be signed with RSA and SHA-256 or more. Encrypted assertions, and sign-in that starts at the company's side, aren't supported.
- Someone who leaves the company can't sign in any more, but stays signed in for up to 30 days. End it with `auth.end_all(who)?`.

## Names, new addresses and guests

| | |
|---|---|
| `auth.set_name_tag(who, "ada")?` | a name of their own. From then on, `auth.sign_in` takes it in place of the address |
| `auth.name_tag(who)?`, `auth.tagged("ada")?` | the name of someone; who has a name |
| `auth.rename(who, "Ada L.")?` | the name that shows |
| `auth.start_new_email(who, email)?` | a secret for a link that you send **to the new address**; `auth.finish_new_email(token)?` changes it |
| `auth.sign_in_guest(mut cookies)?` | an account without a name, so that a cart has an owner |
| `auth.keep_guest(who, email, name, password, mut cookies)?` | makes it a real one. What they had stays theirs |
| `auth.forget_guests(30)?` | deletes guests older than 30 days, for [a job](/fullstack) |
| `auth.delete_user(who)?` | deletes the account and all that belongs to it |

## Organizations

People who share something, each with a role in it.

```blood web/teams.blood
namespace web

/// For `/[org]/members`: only its owners and admins get past this.
pub fn led_by(ctx: vein.Ctx) -> auth.Org needs { sql.Db, std.sys.Clock } fails { sql.Error, vein.Halt } {
    let who = auth.require(ctx)?
    auth.org_for(who, ctx.param("org"), ["owner", "admin"])? ?? fail vein.Halt.NotFound
}

pub fn invite(ctx: vein.Ctx, email: str) -> str needs { auth.Services, vein.Mailer } fails { sql.Error, std.os.Errno, vein.Halt, vein.MailError } {
    let org = led_by(ctx)?
    match auth.invite(org.id, email, "member")? {
        .Ok(token) => { vein.send_mail(vein.Mail { to: email.clone(), subject: "Join ${org.name}", text: "${auth.site()}/join-org?token=$token" })?; "" }
        .Err(why) => why.message()
    }
}
```

| | |
|---|---|
| `auth.make_org(who, "Acme", "acme")?` | creates one; `acme` is for addresses |
| `auth.orgs(who)?`, `auth.members(org.id)?` | where someone is; who is there |
| `auth.org_for(who, slug, roles)?` | the organization, if they have one of these roles in it |
| `auth.invite(org.id, email, role)?` | a secret for a link, good for a week |
| `auth.invited(token)?`, `auth.accept_invite(who, token)?` | what it is for; lets them in, if it went to their address |
| `auth.set_org_role(org.id, user_id, role)?`, `auth.leave_org(org.id, user_id)?` | both say `false` when nobody would own it any more |
| `auth.invites`, `auth.drop_invite`, `auth.rename_org`, `auth.drop_org` | |

Give your own tables `org TEXT NOT NULL REFERENCES auth_orgs(id) ON DELETE CASCADE`, or `@db.Model(references: "auth_orgs.id", on_delete: "cascade")`, and filter by it in every query. [The help desk](https://github.com/tsiresymila1/vein/tree/main/examples/desk) is built like that, and its tests try to get from one company into another.

`auth.allows([("admin", "*"), ("member", "posts.read")], org.role, "posts.write")` answers by a list of yours what a role may do.

## For administrators

**None of these ask who is calling.** Put `auth.require_role(ctx, "admin")?` before each.

| | |
|---|---|
| `auth.accounts("ada", 1)?` | accounts with this word, 50 a page |
| `auth.ban(who, "spam", 7)?`, `auth.unban(who)?` | closes an account for seven days, or for good with 0. Its sessions end and its keys stop |
| `auth.set_role`, `auth.set_password`, `auth.end_all` | |
| `auth.act_as(ctx, other, mut cookies)?` | shows the app as someone else, for an hour. This one checks for `admin` itself, and never becomes another one |
| `auth.acting(ctx)?`, `auth.stop_acting(ctx, mut cookies)?` | who is behind it, for a banner; back to oneself |

## Keep bad passwords and robots out

`auth.is_leaked(password)` asks haveibeenpwned.com whether a password is in a known leak. It sends five characters of a hash, never the password. Without an answer it is `false`.

`auth.is_person(.Turnstile, secret, form.text("cf-turnstile-response"))` checks the answer of Cloudflare Turnstile; `.HCaptcha` and `.ReCaptcha` work the same. Both need `vein.Outbound`.

## Where someone is signed in

`auth.sessions(ctx)?` lists the browsers with `since`, `until`, `here`, `ip` and `device()`, such as `Firefox on Windows`. `auth.end_session(who, id)?` signs one of them out, and `auth.end_others(ctx)?` all but this one.

A session lasts 30 days. `auth.keep_signed_in(ctx, mut cookies)?` in an action that people use often starts them again. `auth.is_fresh(ctx, 600)?` says whether they signed in within ten minutes, to ask again before something that matters.

In a `route.blood` that signs in, write `vein.Cookies.of(ctx)` instead of `vein.Cookies.new()`: a trusted browser is known by it, and `ip` and `device()` come from it. Actions do this by themselves.

## Keys for programs

`auth.make_key(who, "phone", 90)?` gives a secret that starts with `vk_` and works for 90 days; with 0, it never expires. Show it once: the database has only its hash. `auth.key_user(secret)?` says whose it is, for [an API](/api#ask-who-is-there). With `auth.make_key(who, "reader", 90, ["posts.read"])?` it may only do that: ask `auth.key_may(secret, "posts.read")?`. `auth.keys(who)?` lists them with `used_at`, and `auth.drop_key(who, id)?` ends one.

## What there isn't

SCIM, and being a provider for other apps.
