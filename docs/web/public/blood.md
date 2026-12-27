# Blood for JavaScript developers

The part of Blood you need to write a VeinJs app, next to the TypeScript you know. The full guide is one command away: `blood guide language`.

## Files and names

There are no imports. Each file starts with a namespace, and everything else is reached by its full name.

```blood web/shop.blood
namespace web

pub struct Product { pub name: str, pub cents: u64, pub sold_out: bool = false }

pub fn price(p: Product) -> str {
    "$$${p.cents / 100}.${p.cents % 100 / 10}${p.cents % 10}"
}
```

Another file calls `web.price(product)`. Files that share a namespace see each other's names without the prefix. `pub` is for everyone, and `priv` for what stays in the namespace.

## Side by side

| TypeScript | Blood |
|---|---|
| `const n = 3`, `let n = 3` | `let n = 3`, which you can always change |
| `string`, `number`, `boolean` | `str`, `u64` / `i64` / `f64`, `bool` |
| `string[]` | `Vec<str>` |
| `string \| undefined` | `Option<str>` |
| `` `Hi ${user.name}` `` | `"Hi ${user.name}"`, or `"Hi $name"` for one name |
| `a ?? b` | `a ?? b` |
| `ok ? a : b` | `if ok { a } else { b }` |
| `list.filter(t => t.done)` | `list.filter({ t => t.done })` |
| `list.map(t => t.name)` | `list.map({ t => t.name.clone() })` |
| `for (const t of list)` | `for t in list` |
| `text.toUpperCase()` | `std.text.upper(text)` |
| `text.split(",")`, `.trim()`, `.includes("x")` | `.split(",")`, `.trim()`, `.contains("x")` |
| `items.join(", ")` | `std.text.join(items, ", ")` |
| `Number(text)` | `std.num.parse_u64(text) ?? 0` |
| `JSON.stringify(x)` | `std.json.encode(x)`, with `@derive(std.Json)` on its type |
| `throw`, `try`, `catch` | `fail`, `try`, `catch`, declared in the signature |
| `// note` | `// note`, and `///` for documentation |

The last expression of a function is its result, so `return` is only for leaving early. There are no semicolons, and no `+` for text: use `"$a$b"`, or `text.push(more)`.

## Values that may be missing

An `Option` is `.Some(value)` or `.None`. You can't use the value before you have checked.

```blood
let name = ctx.query("name") ?? "stranger"

if ctx.cookie("session") is .Some(token) { open(token) }

let .Some(product) = find(id) else { fail vein.Halt.NotFound }
```

## Functions say what they use and how they fail

This is the biggest difference. A signature has two more parts:

```blood
pub fn page(ctx: vein.Ctx) -> html.Html needs { sql.Db } fails { sql.Error, vein.Halt } { .. }
```

- `needs` lists the services it uses: a database, the clock, files. `main.blood` provides them, and a test can provide others.
- `fails` lists what can go wrong. A call that can fail needs an answer on the spot:

| Write | When it fails |
|---|---|
| `load(id)?` | this function fails the same way, so its `fails` must say so |
| `load(id) ?? other` | use `other` |
| `try { load(id)? } catch { e => .. }` | decide here |

VeinJs turns these into behavior. A page that needs nothing can be [rendered once](/rendering). A failure picks the [error page](/routing#not-found-forbidden-and-errors).

## Choices

`match` handles every case. The compiler tells you when you forget one.

```blood
pub enum State { Draft, Published { at: i64 }, Archived }

fn label(s: State) -> str {
    match s {
        .Draft => "Draft"
        .Published { at } => "Published at $at"
        .Archived => "Archived"
    }
}
```

## Borrowed and owned

Blood has no garbage collector. A parameter is borrowed: you may read it, not keep it. To keep it, copy it with `.clone()`.

```blood
fn remember(mut names: Vec<str>, name: str) { names.push(name.clone()) }
```

| Parameter | The function may | You call it with |
|---|---|---|
| `x: T` | read it | `f(x)` |
| `mut x: T` | change it | `f(mut x)` |
| `move x: T` | keep it | `f(move x)`, and you can't use `x` afterwards |

That is why a layout takes `move children: html.Html`: it puts them in its own markup. When the compiler complains that something was moved or is borrowed, `.clone()` is nearly always the fix, and cheap for what a page handles.

## When something stops

Numbers check for overflow, and `list[i]` checks its index. Breaking either rule ends the process, and `vein start` starts it again. For values from a visitor, use the versions that return an `Option`, such as `list.get(i)`.

## Find out more

```sh
blood guide list               # every topic
blood guide std                # the standard library on one card
blood show std.text.join       # source and documentation of one function
```
