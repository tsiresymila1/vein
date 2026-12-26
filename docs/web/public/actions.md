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

```blood app/todos/page.blood
html"<form ${action.todos.add()}><input name=\"text\"><button>Add</button></form>"
```

`action.todos.add()` writes the form's `method` and `action`. If the function doesn't exist, the page doesn't compile.

After the action, the visitor sees the page they came from, rendered again. With JavaScript only the differences are applied, so text typed in another form stays. Without it, the browser follows a redirect.

> Anyone can call an action with any values. Check permissions and input inside it. vein only refuses calls from other sites.

## Read the form

| | |
|---|---|
| `form.text("name")` | trimmed text, `""` when missing |
| `form.u64("id")` | a whole number, or `None` |
| `form.has("agree")` | whether a checkbox is ticked |
| `form.file("doc")` | an uploaded file, or `None` |

An action can also take `ctx: vein.Ctx`, `req: http.Request` and `mut cookies: vein.Cookies`.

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

```blood app/counter/page.blood
namespace app.counter

pub fn page() -> html.Html { counter(0) }

pub fn counter(n: u64) -> html.Html {
    html"<form ${action.counter.step()}><input type=\"hidden\" name=\"n\" value=\"$n\"><button>Count: $n</button></form>"
}
```

```blood app/counter/actions.blood
namespace app.counter

pub fn step(form: vein.Form) -> html.Html { counter((form.u64("n") ?? 0) + 1) }
```

Every `pub fn` in `actions.blood` is an action, so keep helpers out of it or mark them `priv`.

## Submit while typing

```blood
html"<form ${action.search.find()} ${vein.submit_on("input")}><input name=\"q\"></form>"
```

`"input"` submits shortly after each keystroke, `"change"` when a field is left. Focus and text stay in place.

## Show that it is working

While an action runs, its form has `aria-busy="true"`:

```css
form[aria-busy] button { opacity: .5; }
```

## Upload files

```blood
html"<form ${action.upload.send()} enctype=\"multipart/form-data\"><input type=\"file\" name=\"doc\"></form>"
```

```blood app/upload/actions.blood
pub fn send(form: vein.Form) -> html.Html {
    let .Some(file) = form.file("doc") else { return html"<p>No file chosen.</p>" }
    html"<p>${file.name}: ${file.bytes.len()} bytes</p>"
}
```

A request can hold up to 1 MiB. `file.name` and `file.content_type` come from the visitor, so don't use the name as a path or trust the type.
