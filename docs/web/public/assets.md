# Metadata, images & fonts

What goes in `<head>`, and files from `public/`.

## Metadata

```blood app/blog/[slug]/page.bloodx
pub fn metadata(params: vein.Params) -> vein.Metadata {
    vein.Metadata {
        title: "Post: ${params.get("slug")}"
        description: "Shown by search engines and in link previews."
        image: "https://example.com/card.png"
        canonical: "https://example.com/blog/${params.get("slug")}"
    }
}
```

A layout does the same with `layout_metadata`. The page wins, field by field. `robots` takes a value like `noindex`, and `extra` any other markup, such as your stylesheet.

## Icons

Put an `icon.svg` or `icon.png` in `public/`, and an `apple-icon.png` of 180 by 180 pixels for iPhones. Every page links to them; there is nothing to write.

You can also draw the icon. VeinJs turns it into a PNG:

```bloodx app/icon.bloodx
namespace app

pub fn icon() -> html.Html {
    <svg width="512" height="512" viewBox="0 0 512 512">
        <rect width="512" height="512" rx="96" fill="#b3122d" />
        <circle cx="256" cy="256" r="120" fill="white" />
    </svg>
}
```

`app/apple_icon.bloodx` does the same for iPhones.

## An app people can install

With a manifest, visitors can put your site on their home screen or desktop, where it opens in a window of its own:

```blood app/manifest.blood
namespace app

pub fn manifest() -> vein.Manifest {
    vein.Manifest {
        name: "Tea house", short_name: "Tea"
        theme: "#b3122d", background: "#ffffff"
    }
}
```

It uses your icon. To name others, add `icons: [vein.Icon { src: "/big.png", sizes: "512x512", maskable: true }]`. Say `maskable` when nothing is lost if the corners are cut off.

Two more fields of the root layout's metadata color the browser's own bars: `theme: "#ffffff"`, and `theme_dark: "#140c0f"` for visitors who prefer dark. `viewport` replaces the usual `width=device-width, initial-scale=1`.

## Styles

Write CSS in `app/global.css`. Every page gets it, minified, with a version in its URL. It can import other files and packages, which needs `npm install --save-dev esbuild`.

```css app/global.css
@import "./buttons.css";

body { font-family: system-ui; background: url("/paper.png"); }
```

An address that starts with `/` is a file in `public/`. In `vein dev`, a change shows without a reload.

You can also put a finished stylesheet in `public/` and link it from the root layout, with `extra: <link rel="stylesheet" href="/style.css" />` in its metadata.

## Tailwind

```sh
npm install --save-dev tailwindcss @tailwindcss/cli
```

```css app/global.css
@import "tailwindcss";
```

That's all. Classes in your `.bloodx` and `.tsx` files are found by themselves:

```bloodx
<h1 class="text-4xl font-bold text-red-700">Hello</h1>
```

Write class names in full. Tailwind reads your files as text, so it can't find `"text-$color"`.

To complete class names in VS Code and its relatives, install [Tailwind CSS IntelliSense](https://marketplace.visualstudio.com/items?itemName=bradlc.vscode-tailwindcss). Our extension tells it about `.bloodx`. Zed has it built in, but needs to be told, in its settings:

```json
"languages": {
  "Bloodx": { "language_servers": ["vein-lsp", "tailwindcss-language-server", "..."] }
},
"lsp": {
  "tailwindcss-language-server": { "settings": { "includeLanguages": { "bloodx": "html" } } }
}
```

## Images

```bloodx
<vein.Image src="/photo.jpg" alt="Dunes at noon" width={600} height={375} />
```

Give it a file in `public/`, a description, and the size it is shown at. The browser downloads a version that fits the screen, when it's about to scroll into view. The size is reserved, so the page doesn't jump.

VeinJs makes the smaller versions on first use and keeps them in `.vein/images`. It reads JPEG, PNG, WebP, GIF and BMP, up to 32 megapixels.

To use images from another site, list its host. VeinJs fetches them over HTTPS, and only from there:

```blood config.blood
pub fn image_hosts() -> Vec<str> { ["images.example.com"] }
```

## Pictures for link previews

An `opengraph_image.bloodx` beside a page draws the picture shown when someone shares it. It returns an SVG, which VeinJs turns into a PNG.

```bloodx app/blog/[slug]/opengraph_image.bloodx
namespace app.blog.slug

pub fn opengraph_image(params: vein.Params) -> html.Html needs { std.sys.Fs } {
    <svg width="1200" height="630" viewBox="0 0 1200 630">
        <rect width="1200" height="630" fill="#140c0f" />
        <vein.Text font="fonts/inter.ttf" text={params.get("slug")}
            x={80.0} y={320.0} size={96.0} fill="white" width={1000.0} />
    </svg>
}
```

The page links to it by itself. Give your address once, as `base` in the root layout's metadata: `base: "https://example.com"`.

`<vein.Text>` draws with a `.ttf` file and breaks lines at `width`. It has no kerning and no right-to-left scripts. For pictures elsewhere, return `vein.image_response(<svg>..</svg>)` from a route handler.

## Google Fonts

```sh
vein font Inter
```

This copies the family into `public/fonts/`, once. Your visitors get it from your own server, so Google never hears of them, and a build needs no network. Load it in the root layout, and use it in your CSS:

```bloodx
extra: <vein.GoogleFont family="Inter" />
```

```css
body { font-family: var(--font-inter); }
```

Until the font arrives, text shows in Arial, stretched to the same size, so nothing jumps.

You get weights 400 and 700, for Latin letters. Ask for others by name: `vein font "Source Serif 4" 400 600 italic latin-ext serif`. Add `serif` for a serif family, so that Times New Roman stands in for it.

## Your own fonts

```blood
vein.Metadata { extra: vein.font("Brand", "/fonts/brand.woff2") }
```

This preloads the file and declares the family for your CSS. Text shows in a fallback font until it arrives.

## Scripts from elsewhere

For analytics, a chat window or a payment form:

```bloodx
<vein.Script src="https://plausible.io/js/script.js" data-domain="example.com" />
<vein.Script src="https://chat.example.com/widget.js" when="idle" />
```

Put them in a layout. Each loads once, in the order you wrote them, however many pages are visited. They wait until the page works; `when="idle"` waits until the browser has nothing else to do. For one that must run before anything else, write an ordinary `<script src>` in the layout's metadata, in `extra`.

## Sitemap and robots

```blood app/sitemap.blood
namespace app

pub fn sitemap() -> Vec<vein.SitemapEntry> {
    [vein.SitemapEntry { url: "https://example.com$p" } for p in ["/", "/about"]]
}
```

```blood app/robots.blood
namespace app

pub fn robots() -> str { "User-agent: *\nAllow: /\n" }
```

They answer `/sitemap.xml` and `/robots.txt`. A sitemap can ask for services to list pages from a database. Search engines take at most 50,000 pages per file: with more, VeinJs makes several and an index of them.
