# Coming from Next.js

The names you know, where they live in vein, and what is missing.

## Files

| Next.js | vein |
|---|---|
| `page.tsx`, `layout.tsx`, `template.tsx` | `page.bloodx`, `layout.bloodx`, `template.bloodx` |
| `loading.tsx`, `error.tsx` | `loading.bloodx`, `error.bloodx` |
| `not-found.tsx` | `not_found.bloodx` |
| `forbidden.tsx`, `unauthorized.tsx` | `forbidden.bloodx`, `unauthorized.bloodx` |
| `route.ts` | `route.blood` |
| `default.tsx` in `@slot` | `default.bloodx` in `@slot` |
| `sitemap.ts`, `robots.ts` | `app/sitemap.blood`, `app/robots.blood` |
| `proxy.ts` (middleware) | `proxy.blood` |
| `next.config.ts` | `config.blood` for redirects, rewrites and headers |
| `[slug]`, `[...path]`, `[[...path]]`, `(group)`, `_private`, `@slot`, `(.)photo` | the same |

A file without markup can end in `.blood` instead.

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
| `after()` | `pub fn after(..)`, or `after_add` for the action `add` |
| `NextResponse.rewrite()` | `vein.rewrite("/x")` in `proxy.blood` |
| typed routes | `to.blog.slug("hello")` |
| `"use client"` | [the same](/client) |
| `useState`, `useEffect` | `use_state`, `use_effect` |
| `useRouter().push`, `.refresh` | `vein.push`, `vein.refresh` |
| `usePathname`, `useSearchParams` | `use_pathname`, `use_search_param` |
| JSX | [the same, in `.bloodx`](/markup) |
| `<Link>`, `<Image>`, `next/font/local` | `<vein.Link>`, `<vein.Image>`, `vein.font` |
| `output: "export"`, `basePath` | `vein export --base /folder` |

## Differences

- **Namespaces.** Blood has no imports. A file in `app/blog/[slug]/` starts with `namespace app.blog.slug`. vein tells you the right one if it's wrong.
- **Client components are WebAssembly.** They are written in Blood, with hooks. npm packages need a [JavaScript island](/client#javascript-islands).
- **Pages run before their layouts.** Don't check who is signed in from a layout: do it in `proxy.blood`, the page or the action.
- **One thread renders pages.** See [Deployment](/deploy) for running several processes.
- **`basePath` only applies to an export.**

## Not available

Effect cleanup functions, `useContext` and refs, Rewrites to other sites, built-in locale routing (see [languages](/config#languages) for the `[lang]` pattern), partial prerendering, `generateImageMetadata`, `ImageResponse`, and remote images.
