# Forms & actions

Every `pub fn` in an `actions.blood` can be called from a form.

## Your first action

```blood app/todos/actions.blood
namespace app.todos

pub fn add(form: vein.Form) needs { web.Todos } {
    let text = form.text("text")
    if !text.is_empty() { web.Todos.add(text) }
}
```

```bloodx app/todos/page.bloodx
<form action={action.todos.add}>
    <input name="text" required />
    <button>Add</button>
</form>
```

`action={action.todos.add}` writes the form's `method` and URL. If the function doesn't exist, the page doesn't compile.

After the action, the visitor sees the page they came from, rendered again. With JavaScript only the differences are applied, so text typed in another form stays. Without it, the browser follows a redirect.

> Anyone can call an action with any values. Check permissions and input inside it. VeinJs only refuses calls from other sites.

## Read the form

| | |
|---|---|
| `form.text("name")` | trimmed text, `""` when missing |
| `form.secret("password")` | the text exactly as typed |
| `form.u64("id")` | a whole number, or `None` |
| `form.has("agree")` | whether a checkbox is ticked |
| `form.file("doc")` | an uploaded file, or `None` |

An action can also take `ctx: vein.Ctx`, `req: http.Request` and `mut cookies: vein.Cookies`.

## Check what was sent

Say once what a form may hold. The browser gets it as attributes, and the action checks it again.

```bloodx web/app/booking/page.bloodx
namespace app.booking

priv fn rules() -> vein.Rules {
    vein.Rules.new().text("name", 2, 40).email("email").number("seats", 1, 8).say("We have room for 1 to 8.")
}

pub fn page() -> html.Html { <Booking name="" email="" seats="" problems={vein.Problems.none()} /> }

pub fn booking(name: str, email: str, seats: str, problems: vein.Problems) -> html.Html {
    let r = rules()
    <form action={action.booking.book}>
        <vein.Field rules={r} name="name" label="Name" value={name} problems={problems} />
        <vein.Field rules={r} name="email" label="E-mail" value={email} problems={problems} />
        <vein.Field rules={r} name="seats" label="Seats" value={seats} problems={problems} />
        <button>Book</button>
    </form>
}
```

```bloodx web/app/booking/actions.bloodx
namespace app.booking

pub fn book(form: vein.Form) -> html.Html {
    let problems = rules().check(form)
    if form.text("name") == "Admin" { problems.add("name", "This name is taken.") }
    if problems.any() { return booking(form.text("name"), form.text("email"), form.text("seats"), problems) }
    <p>Booked for {form.text("name")}.</p>
}
```

`<vein.Field>` writes the label, the input and the problem below it, tied together for screen readers. What was typed stays, except passwords.

| Rule | The field must hold |
|---|---|
| `text(name, min, max)` | that many characters; `0` allows none |
| `email(name)` | something that looks like an address |
| `number(name, min, max)` | a whole number in that range |
| `one_of(name, ["a", "b"])` | one of these, as from a `<select>` |
| `ticked(name)` | a ticked checkbox |
| `same(name, other)` | the same as another field |
| `.say("..")` | sets the message of the rule before it, in any language |

For an element of your own, `{...r.attrs("name")}` gives the attributes and `problems.of("name")` the message. Style a wrong field with `[aria-invalid]`.

## Redirect and cookies

```blood app/login/actions.blood
namespace app.login

pub fn login(form: vein.Form, mut cookies: vein.Cookies) needs { web.Sessions } fails { vein.Halt } {
    let id = web.Sessions.open(form.text("email"), form.text("password")) ?? fail vein.Halt.Redirect("/login?wrong=1")
    cookies.set("session", id)
    fail vein.Halt.Redirect("/account")
}
```

Cookies are `HttpOnly`, `Secure` and `SameSite=Lax` unless you pass other options.

## Components with state

An action that returns markup replaces the form that called it. What the component remembers travels in hidden fields.

```bloodx app/counter/page.bloodx
namespace app.counter

pub fn page() -> html.Html { <Counter n={0} /> }

pub fn counter(n: u64) -> html.Html {
    <form action={action.counter.step}>
        <input type="hidden" name="n" value={n} />
        <button>Count: {n}</button>
    </form>
}
```

```blood app/counter/actions.blood
namespace app.counter

pub fn step(form: vein.Form) -> html.Html { counter((form.u64("n") ?? 0) + 1) }
```

Every `pub fn` in `actions.blood` is an action, so keep helpers out of it or mark them `priv`.

## Answer with a value

An action can return a value of a type with `@derive(std.Json)`. A [TypeScript component](/javascript#talk-to-the-server) that calls it gets the value, typed:

```blood web/app/seats/actions.blood
namespace app.seats

@derive(std.Json)
pub struct Answer { pub free: u64, pub rows: Vec<str> }

pub fn free(form: vein.Form) -> Answer { Answer { free: 8 - (form.u64("wanted") ?? 0), rows: ["A", "C"] } }
```

A plain form that calls it goes back to its page, as after any action. Everything in the value reaches the browser, so return only what the visitor may see.

## Submit while typing

```bloodx
<form action={action.search.find} {...vein.submit_on("input")}>
    <input name="q" />
</form>
```

`"input"` submits shortly after each keystroke, `"change"` when a field is left. Focus and text stay in place.

## Work after the response

A function named `after_` and the action's name runs once the visitor has the answer. Use it for e-mails and logs.

```blood app/todos/actions.blood
pub fn after_add(form: vein.Form) needs { web.Mail } { web.Mail.send(form.text("text")) }
```

Pages and route handlers can export `after`. It still occupies the thread that renders pages, so hand long jobs to another program.

## Show that it is working

While an action runs, its form has `aria-busy="true"`:

```css
form[aria-busy] button { opacity: .5; }
```

## Upload files

```bloodx
<form action={action.upload.send} enctype="multipart/form-data">
    <input type="file" name="doc" />
</form>
```

```bloodx app/upload/actions.bloodx
pub fn send(form: vein.Form) -> html.Html {
    let .Some(file) = form.file("doc") else { return <p>No file chosen.</p> }
    <p>{file.name}: {file.bytes.len()} bytes</p>
}
```

A request can hold up to 1 MiB, [or more if you say so](/fullstack#larger-uploads). `file.name` and `file.content_type` come from the visitor, so don't use the name as a path or trust the type.
