# Troubleshooting

What the common messages mean, and what to do.

## While building

### ``write `namespace app.blog.slug` (found `app.blog`)``

The first line of a file names its folder: brackets, groups and `@` disappear, and each folder is one word.

### `` `<Card>` needs a function `app.shop.card` ``

A tag without a prefix looks in the file's own namespace. Write the full name, as in `<ui.Card>`, or put the function there.

### `` `page` can't be given the parameter `..` ``

VeinJs fills in parameters by type. [These types](/reference#what-you-can-ask-for) are available; ask for anything else with `needs`.

### `` REVALIDATE needs a page that doesn't read the request ``

The page or a layout above it takes `vein.Ctx`. If it only reads `[segments]`, take `vein.Params`.

### `unhandled_failure`

Something in the function can fail and the signature doesn't say so. Add the type to `fails { .. }`, or [handle it](/blood#functions-say-what-they-use-and-how-they-fail).

### `moved_read_param`, `use_after_move`, `live_view`

A value is needed in two places. Add `.clone()` where it is stored. [Why](/blood#borrowed-and-owned).

### `client components need LLVM's WebAssembly tools`

Run `brew install llvm lld`, or `apt install clang lld`.

### `` Could not resolve "react" ``

A `.tsx` file uses a package that isn't there. Run `npm install react react-dom` in the app's folder, the one with `package.blood`.

### `can't be rendered during the build, so its fallback is shown first`

A React component needs a browser right away. That may be fine. To have its HTML in the page, move `window` and `document` into an effect or a handler. [More](/javascript#what-the-visitor-sees-first).

### `is left to the browser`

The same, from the server, with the [package `react`](/javascript#react-for-each-request).

### `Refused to execute inline script` in the browser's console

[`security()`](/config#security) blocks it. Write the script out in a `.bloodx` file, without values in it, or put it in `public/` and load it with `src`.

### `this markup can't hold its values here`

Blood's HTML checker refuses values in a few places, such as inside `<iframe>`. Put the value in an attribute, or outside the element.

## While running

### An action answers 403

Its `Origin` isn't the address the app thinks it has. Behind nginx, pass `Host` on with [these two settings](/deploy#put-a-proxy-in-front). In a test or with `curl`, send an `Origin` header.

### Nobody stays signed in on `http://`

Cookies are `Secure`, so browsers only send them over HTTPS. `localhost` is an exception in most browsers; Safari doesn't make it. For a test over plain HTTP on another address, use `http.CookieOptions { secure: false }`.

### A page shows old data

It is static: `vein build` marks it `○`. Add `REVALIDATE`, or [tell the cache](/rendering#refresh-on-demand) when the data changes. In `vein dev` nothing is cached, so this only shows after a build.

### It works in development, and the server can't find a file

Pages that read files need them next to the server. Add a `COPY` line for them to the `Dockerfile`.

### The connection drops on one request

Its process hit a trap, such as an index past the end of a list. The server prints what happened and starts another. Look for `list[i]` and arithmetic on what the visitor sent.

### Port 3000 is taken

`PORT=4000 vein dev`.

## In development

### A change takes two seconds

Changed markup shows at once, but changed code has to compile. On a Mac, [one setting](/start#make-your-first-edit) saves the system's check of each new build.

### The page doesn't change at all

Look at the terminal: the last build may have failed. If it is quiet, check that the file is inside the folder where you started `vein dev`.

## Still stuck

Search or ask in the [issues](https://github.com/tsiresymila1/vein/issues). Include the message, `vein --version`, and the smallest page that shows the problem.
