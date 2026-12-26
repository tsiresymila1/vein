# Deployment

A vein app is one binary, its `public/` folder and its prerendered pages.

## Run it on a server

Build on the same kind of machine you deploy to:

```sh
vein build
PORT=3000 vein start
```

To deploy without the toolchain, copy `.vein/server`, `.vein/static` and `public/`, keep their layout, and run `.vein/server` from the folder that holds them. Let systemd or your platform restart it: a runtime trap ends the process.

## Put a proxy in front

Blood's TLS is unaudited, so let another server handle HTTPS. With Caddy:

```text Caddyfile
example.com {
    encode
    reverse_proxy localhost:3000
}
```

nginx needs two settings: actions compare `Host` with the browser's `Origin`, and streaming needs buffering off.

```text nginx.conf
location / {
    proxy_pass http://localhost:3000;
    proxy_set_header Host $http_host;
    proxy_buffering off;
}
```

vein doesn't compress responses. The proxy should.

## Several processes

Each process renders one page at a time, so a slow page holds up the others. On Linux, run more:

```sh
WORKERS=4 vein start
```

In our test, eight pages of 1.5 seconds took 3 seconds instead of 12. The processes share the port, and one that crashes is replaced while the others go on. Revalidating a page reaches all of them. Everything else in memory is separate, so keep your data in a database. macOS sends all connections to one process, so this only helps on Linux.

## Static export

An app with no `ƒ` route and no action can be served by any file host:

```sh
vein export
vein export --base /docs    # when it lives in a folder
```

The site is in `out/`. `config.blood` and `proxy.blood` don't apply, and `vein.image` uses the original files. With `--base`, links and other attributes are adjusted; in CSS, use relative URLs.

This documentation is exported that way. To put yours on Vercel:

```sh
vein export
vercel deploy out --prod
```
