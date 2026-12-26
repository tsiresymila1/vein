# Coming from Next.js

The names you know, where they live in vein, and what is missing.

## Files

| Next.js | vein |
|---|---|
| `page.tsx`, `layout.tsx`, `template.tsx` | `page.blood`, `layout.blood`, `template.blood` |
| `loading.tsx`, `error.tsx` | `loading.blood`, `error.blood` |
| `not-found.tsx` | `not_found.blood` |
| `forbidden.tsx`, `unauthorized.tsx` | `forbidden.blood`, `unauthorized.blood` |
| `route.ts` | `route.blood` |
| `default.tsx` in `@slot` | `default.blood` in `@slot` |
| `sitemap.ts`, `robots.ts` | `app/sitemap.blood`, `app/robots.blood` |
| `proxy.ts` (middleware) | `proxy.blood` |
| `next.config.ts` | `config.blood` for redirects and headers |
| `[slug]`, `[...path]`, `[[...path]]`, `(group)`, `_private`, `@slot`, `(.)photo` | the same |

## Functions

| Next.js | vein |
|---|---|
| `params` | `params: vein.Params` |
| `searchParams`, `cookies()` | `ctx: vein.Ctx` |
| `metadata`, `generateMetadata` | `pub fn metadata(..)`, and `layout_metadata` in a layout |
| `generateStaticParams` | `pub fn static_params()` |
| `export const revalidate` | `pub const REVALIDATE: u64` |
| `unstable_cache`, `cacheTag` | `vein.remember`, `pub fn tags(..)` |
| `revalidatePath`, `revalidateTag` | `vein.Cache.revalidate_path`, `vein.Cache.revalidate_tag` |
| `draftMode()` | `draft: vein.Draft` |
| `notFound()`, `redirect()`, `forbidden()`, `unauthorized()` | `fail vein.Halt.NotFound`, `.Redirect("/x")`, `.Forbidden`, `.Unauthorized` |
| `"use server"` | every `pub fn` in `actions.blood` |
| `useActionState` | an action that returns markup |
| `useFormStatus` | `form[aria-busy]` in CSS |
| `usePathname` for active links | `a[aria-current]` in CSS |
| `"use client"` | `vein.island` |
| `<Link>`, `<Image>`, `next/font/local` | `vein.link`, `vein.image`, `vein.font` |
| `output: "export"`, `basePath` | `vein export --base /folder` |

## Differences

- **Namespaces.** Blood has no imports. A file in `app/blog/[slug]/` starts with `namespace app.blog.slug`. vein tells you the right one if it's wrong.
- **Client components are JavaScript.** Blood runs on the server only.
- **Pages run before their layouts.** Don't check who is signed in from a layout: do it in `proxy.blood`, the page or the action.
- **One thread renders pages.** See [Deployment](/deploy) for running several processes.
- **`basePath` only applies to an export.**

## Not available

`after()`, rewrites, built-in locale routing (see [languages](/config#languages) for the `[lang]` pattern), partial prerendering, `generateImageMetadata`, `ImageResponse`, module-level hot reload that keeps state, and remote images.
