# VeinJs

Your whole app in one program: a full-stack web framework, written in [Blood](https://github.com/anomalyco/blood). Pages render on the
server, forms call typed server actions, and one small script swaps pages in without a reload.

> Blood is pre-alpha (pinned to 0.0.28) and its TLS is unaudited. Put Caddy or nginx in front, and
> have it pass the original `Host` header: actions compare it with `Origin`.

**[Documentation](https://veinjs.vercel.app)** · [For AI agents](https://veinjs.vercel.app/agents) (`npx skills add https://veinjs.vercel.app`) · [Quick start](https://veinjs.vercel.app/start) · [How it works](https://veinjs.vercel.app/ideas)

[![VeinJs in one minute: play the video](docs/web/public/intro.jpg)](https://veinjs.vercel.app/intro.mp4)

```jsx
pub fn page() -> html.Html needs { web.Todos } {
    let todos = web.Todos.all()
    <>
        <form action={action.todos.add}><input name="text" required /></form>
        <ul>{for t in todos { <TodoRow todo={t} /> }}</ul>
    </>
}
```

- JSX in `.bloodx` files, compiled to Blood, with props checked at build time
- Client components with hooks, `"use client"`, compiled to WebAssembly
- [React components and npm packages](https://veinjs.vercel.app/javascript) in `.tsx` files, bundled without configuration and rendered to HTML by the build
- Layouts, loading states, parallel and intercepting routes, route handlers
- Server actions with uploads and state, that work without JavaScript
- Form rules for the browser and the server, actions that answer TypeScript with typed values, Tailwind
- A strict content security policy in one line, that static pages keep
- React rendered [for each request](https://veinjs.vercel.app/javascript#react-for-each-request) by a 1 MB engine inside the server, without Node.js
- Pages in Markdown with components, Google Fonts from your own server, sites people can install
- Typed links, redirects, rewrites, work after the response
- Static rendering, revalidation by time, path or tag, draft mode
- Streaming, `<vein.Suspense>`, partial prerendering, generated preview pictures
- A `Dockerfile` that runs on Vercel and other hosts ([live example](https://vein-example.vercel.app))
- [Models](https://veinjs.vercel.app/database): tables as structs, queries that the compiler checks, and migrations written for you: `vein add db`
- [HTTP APIs](https://veinjs.vercel.app/api) with types on both sides, and a TypeScript client written for you: `vein add api`
- [WebSockets](https://veinjs.vercel.app/api#both-directions-at-once), server-sent events, and the words of a language model as they come
- [Two-factor codes, passkeys, GitHub, Google, Apple and others, SAML, text messages, organizations and keys](https://veinjs.vercel.app/signin)
- [Accounts, sessions and roles](https://veinjs.vercel.app/data) on SQLite or Postgres ([live blog](https://vein-blog.vercel.app))
- [Full-stack apps](https://veinjs.vercel.app/fullstack): `vein create my-app --full` has accounts, a database, e-mail, live pages, jobs and tests
- Image resizing, metadata, sitemap, static export
- Versioned scripts and stylesheets, gzip, links fetched ahead
- Errors and completion [in VS Code, Zed and others](https://veinjs.vercel.app/editors)
- `vein create`, `add`, `font`, `dev`, `build`, `start`, `export`, `check`, `test`

## Example apps

- [Radicle](examples/shop), a seed shop: catalogue, cart, orders, Stripe, a back office and an API
- [Doorbell](examples/desk), a help desk for many companies: teams, roles, live tickets, keys and outgoing webhooks
- [The blog](demo) ([live](https://vein-blog.vercel.app)), with several authors, an editor and comments
- [Every feature](example), one page for each ([live](https://vein-example.vercel.app))

## Work on VeinJs

Needs [Blood](https://github.com/anomalyco/blood) 0.0.28.

```sh
export PATH="$HOME/.blood/bin:$PWD/bin:$PATH"
mkdir -p bin && blood build vein.cli.main -o bin/vein
blood check && blood test && tests/smoke.sh && tests/full.sh
(cd example && npm ci)
cd example && vein dev                        # an app that uses every feature
cp -R vein docs/ && cd docs/web && vein dev   # the documentation
cp -R vein auth demo/ && cd demo/web && vein dev   # the blog
```

To publish the documentation: `python3 docs/agents.py`, then `cd docs/web && vein export && vercel deploy out --prod --project veinjs`.
The video comes from `docs/video/`, and the leaf on the home page from `docs/leaf.sculta` and `docs/leaf.py`.

| | |
|---|---|
| `vein/` | the runtime: `vein.blood` is what apps call, `server.blood` serves, `client.blood` runs in the browser |
| `cli/` | compiles `.bloodx` (`jsx.blood`), finds components in `.tsx` files and runs esbuild (`script.blood`), and turns `app/` into routes (`gen.blood`), then builds, serves and watches |
| `example/` | the test app. Its `gen/` is committed, because one workspace checks everything together |
| `auth/`, `db/`, `api/`, `studio/` | accounts, models, HTTP APIs and pages to look at data, each a package of its own |
| `demo/` | a blog with several authors, in a workspace of its own |
| `bench/` | the same three pages in Next.js, Vessel and VeinJs; `run.mjs` measures them |
| `editors/vscode/` | highlighting, errors and completion for `.bloodx` |
| `docs/` | the documentation, itself a VeinJs app, in a workspace of its own |

If a change to the generator breaks the example's old `gen/`, copy `cli/` to an empty folder and build it there first.

## License

[MIT](LICENSE). `editors/vscode` includes Blood's grammar, also MIT.
