# Moving from Next.js

The names you know, where they live in VeinJs, and what is missing.

## Files

| Next.js | VeinJs |
|---|---|
| `page.tsx`, `layout.tsx`, `template.tsx` | `page.bloodx`, `layout.bloodx`, `template.bloodx` |
| `loading.tsx`, `error.tsx` | `loading.bloodx`, `error.bloodx` |
| `not-found.tsx` | `not_found.bloodx` |
| `forbidden.tsx`, `unauthorized.tsx` | `forbidden.bloodx`, `unauthorized.bloodx` |
| `route.ts` | `route.blood` |
| `default.tsx` in `@slot` | `default.bloodx` in `@slot` |
| `sitemap.ts`, `robots.ts` | `app/sitemap.blood`, `app/robots.blood` |
| `icon.png`, `apple-icon.png` in `app/` | the same in `public/` |
| `icon.tsx`, `manifest.ts` | `app/icon.bloodx`, `app/manifest.blood` |
| `page.mdx` | [`page.md`](/markup#pages-in-markdown), with components |
| `proxy.ts` (middleware) | `proxy.blood` |
| `next.config.ts` | `config.blood` for redirects, rewrites and headers |
| `[slug]`, `[...path]`, `[[...path]]`, `(group)`, `_private`, `@slot`, `(.)photo` | the same |

A file without markup can end in `.blood` instead.

## Functions

| Next.js | VeinJs |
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
| a value returned from a server function | [the same](/actions#answer-with-a-value), typed in TypeScript |
| form validation with a schema library | [`vein.Rules`](/actions#check-what-was-sent) |
| `globals.css`, Tailwind | [`app/global.css`](/assets#styles) |
| `useFormStatus` | `form[aria-busy]` in CSS |
| `usePathname` for active links | `a[aria-current]` in CSS |
| `after()` | `pub fn after(..)`, or `after_add` for the action `add` |
| `matcher` in `proxy.ts` | `pub fn paths()` in `proxy.blood` |
| `NextResponse.rewrite()` | `vein.rewrite("/x")` in `proxy.blood` |
| typed routes | `to.blog.slug("hello")` |
| `"use client"` | [the same](/client) |
| `useState`, `useEffect`, `useRef`, `useContext` | `use_state`, `use_effect`, `use_ref`, `use_context` |
| `useTransition`, `useOptimistic` | `use_pending`, `use_optimistic` |
| a ref to an element | `vein.invoke("#dialog", "showModal")` |
| `<Suspense>` | `<vein.Suspense>` |
| partial prerendering | `pub const PPR: bool = true` |
| `opengraph-image.tsx`, `ImageResponse` | `opengraph_image.bloodx`, `vein.image_response` |
| `images.remotePatterns` | `image_hosts()` in `config.blood` |
| `useRouter()` | `vein.push`, `vein.replace`, `vein.back`, `vein.refresh` |
| `usePathname`, `useSearchParams` | `use_pathname`, `use_search_param` |
| JSX | [the same, in `.bloodx`](/markup) |
| `<Link>`, `<Image>`, `<Form>`, `next/font/local` | `<vein.Link>`, `<vein.Image>`, `<vein.Form>`, `vein.font` |
| `next/font/google` | [`vein font Inter`, then `<vein.GoogleFont>`](/assets#google-fonts) |
| `<Script strategy>` | `<vein.Script when>` |
| `viewport`, `themeColor` | fields of `vein.Metadata` |
| `reset()` in `error.tsx` | `<vein.Retry>` |
| `useLinkStatus` | `a[aria-busy]` in CSS |
| `generateSitemaps` | nothing to do: long sitemaps are split |
| React components and npm packages | [the same, in `.tsx` files](/javascript) |
| `rewrites` to another site | [the same](/config#pass-requests-on) |
| Auth.js or Better Auth | [`auth`](/signin) |
| Drizzle or Prisma | [`db`](/database) |
| Hono in a route handler | [`api`](/api) |
| `.env`, `.env.local` | [the same](/fullstack#settings-and-secrets) |
| cron jobs | [`jobs.blood`](/fullstack#jobs) |
| a realtime service | [`<vein.Live>`](/fullstack#live-pages) |
| `output: "export"`, `basePath` | `vein export --base /folder` |

## Differences

- **Namespaces.** Blood has no imports. A file in `app/blog/[slug]/` starts with `namespace app.blog.slug`. VeinJs tells you the right one if it's wrong.
- **Two kinds of client components.** Those in Blood become WebAssembly and are rendered on the server first. Those in [TypeScript](/javascript) can use npm packages; the build renders them to HTML where it can, and the server does for each request with the [package `react`](/javascript#react-for-each-request).
- **Pages run before their layouts.** Don't check who is signed in from a layout: do it in `proxy.blood`, the page or the action.
- **A process renders one page at a time.** Run [several](/deploy#several-processes) with `WORKERS`.
- **`basePath` only applies to an export.**

## Not available

Built-in locale routing (see [languages](/config#languages) for the `[lang]` pattern), and `generateImageMetadata`.
