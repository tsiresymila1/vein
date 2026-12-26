# vein

The Next.js App Router, written in [Blood](https://github.com/anomalyco/blood). Pages render on the
server, forms call typed server actions, and one small script swaps pages in without a reload.

> Blood is pre-alpha (pinned to 0.0.23) and its TLS is unaudited. Put Caddy or nginx in front, and
> have it pass the original `Host` header: actions compare it with `Origin`.

**[Documentation](https://tsiresymila1.github.io/vein/)** · [Quick start](https://tsiresymila1.github.io/vein/start/) · [Coming from Next.js](https://tsiresymila1.github.io/vein/nextjs/)

```blood
pub fn page() -> html.Html needs { web.Todos } {
    let items = [html"<li>${t.text}</li>" for t in web.Todos.all()]
    html"<form ${action.todos.add()}><input name=\"text\"></form><ul>$items</ul>"
}
```

- Layouts, loading states, parallel and intercepting routes, route handlers
- Server actions with uploads and state, that work without JavaScript
- Static rendering, revalidation by time, path or tag, draft mode
- Streaming, image resizing, metadata, sitemap, static export
- `vein create`, `dev`, `build`, `start`, `export`

## Work on vein

Needs [Blood](https://github.com/anomalyco/blood) 0.0.23.

```sh
export PATH="$HOME/.blood/bin:$PWD/bin:$PATH"
mkdir -p bin && blood build vein.cli.main -o bin/vein
blood check && blood test && tests/smoke.sh
cd example && vein dev                        # an app that uses every feature
cp -R vein docs/ && cd docs/web && vein dev   # the documentation
```

| | |
|---|---|
| `vein/` | the runtime: `vein.blood` is what apps call, `server.blood` serves, `client.blood` runs in the browser |
| `cli/` | turns `app/` into `routes.gen.blood`, then builds, serves and watches |
| `example/` | the test app. Its `routes.gen.blood` is committed, because one workspace checks everything together |
| `docs/` | the documentation, itself a vein app, in a workspace of its own |

If a change to the generator breaks the example's old `routes.gen.blood`, copy `cli/` to an empty folder and build it there first.
