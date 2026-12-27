# How VeinJs works

A few ideas explain most of VeinJs. Read them once, and the guides will hold few surprises.

## One program

`vein build` turns your pages, your server code and your data access into one native program. It answers requests, runs scheduled work, watches itself and starts again after a crash. Copy it to a server with its files, and that's the deployment.

Nothing has to run beside it. The database can be a file, live updates need no extra service, and there is no JavaScript engine on the server.

## Folders are addresses

A page is a file in `app/`. Its folder is its URL: `app/shop/cart/page.bloodx` answers `/shop/cart`. Layouts wrap the pages below them. [Routing](/routing) has the rest.

## Signatures say everything

A function names what it uses and how it can fail:

```blood
pub fn page(ctx: vein.Ctx) -> html.Html needs { sql.Db } fails { sql.Error, vein.Halt } { .. }
```

VeinJs reads that line and decides:

| The signature | So |
|---|---|
| asks for nothing | the page is rendered once, during the build |
| takes `vein.Ctx` | it can read cookies and the URL, and is rendered for each visitor |
| needs `sql.Db` | `main.blood` must provide a database, and a test can provide another |
| fails with `vein.Halt` | the page may be missing, forbidden or lead elsewhere |

You don't configure any of this, and you can't forget it: the compiler refuses a page that uses what it doesn't name.

## Changes go through actions

A form calls a function in `actions.blood`. The function changes the data, and the visitor sees the page again with only the differences applied. What they typed elsewhere stays.

```bloodx
<form action={action.cart.add}><input name="product" /><button>Add</button></form>
```

It works before any script has loaded. A form that points to a function you renamed doesn't compile. [Forms & actions](/actions)

## Pages can follow each other

When an action publishes a topic, every open page that listens renders again, each for its own visitor. You write the page once, and it stays right. [Live pages](/fullstack#live-pages)

## The browser gets what it needs

| You write | The browser gets |
|---|---|
| a page | HTML, and a small script for links and forms |
| a [client component](/client) in Blood | HTML first, then WebAssembly for typing, toggles and timers |
| a [component in TypeScript](/javascript) | HTML first where possible, then only the packages it uses |

Most pages need only the first row.

## Mistakes come early

A missing prop, an unclosed tag, a link to a page that isn't there, an error nobody handles, a query with the wrong type: these stop the build and name the line. While you work, the message appears on the page, and the last working version keeps running.

## Two languages

Server code and pages are in [Blood](/blood), a young language that compiles to native code. Components for the browser can be in Blood or in TypeScript. If you know JavaScript, an hour is enough to read it.

Next: [create an app](/start), or build one step by step in the [tutorial](/tutorial).
