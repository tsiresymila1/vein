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

## Fonts

```blood
vein.Metadata { extra: vein.font("Inter", "/fonts/inter.woff2") }
```

This preloads the file and declares the family for your CSS. Text shows in a fallback font until it arrives.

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

They answer `/sitemap.xml` and `/robots.txt`. A sitemap can ask for services to list pages from a database.
