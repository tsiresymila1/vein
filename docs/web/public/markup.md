# Markup

In a `.bloodx` file, HTML is part of the language: an element is a value like any other, and the compiler checks it.

```bloodx app/todos/page.bloodx
namespace app.todos

pub fn page() -> html.Html needs { web.Todos } {
    let todos = web.Todos.all()
    <>
        <h1>Todos</h1>
        <ul class="list">
            {for t in todos { <TodoRow todo={t} /> }}
        </ul>
        {todos.is_empty() && <p>Nothing to do.</p>}
    </>
}

priv fn todo_row(todo: web.Todo) -> html.Html {
    <li>{todo.text}</li>
}
```

VeinJs compiles it to a `.blood` file in `gen/`. Errors point at the line you wrote.

## Values

Braces hold any Blood expression: text, numbers, `html.Html`, an `Option` or a list of those.

```bloodx
<p title={post.title}>By {post.author.name}, {post.words / 200} min</p>
```

Everything is escaped for the place it is in. A URL such as `javascript:` in `href` becomes harmless.

## Conditions and lists

| Write | |
|---|---|
| `{ok && <p>Saved</p>}` | the element, or nothing |
| `{if ok { <p>Saved</p> } else { <p>Failed</p> }}` | `else` is optional |
| `{for x in items { <li>{x}</li> }}` | one per item; `for (name, url) in links` works too |
| `{match state { .Open => <b>Open</b>, _ => <i>Closed</i> }}` | |

Markup is a value, so you can also keep it in a variable, return it or push it to a `Vec<html.Html>`.

## Components

A component is a function. `<TodoRow todo={t} />` calls `todo_row(todo: ..)`, in any order of props.

```bloodx components/card.bloodx
namespace ui

pub fn card(title: str, move children: html.Html, wide: bool = false) -> html.Html {
    <section class={if wide { "card wide" } else { "card" }}>
        <h2>{title}</h2>
        {children}
    </section>
}
```

```bloodx
<ui.Card title="News" wide>
    <p>Content between the tags is `children`.</p>
</ui.Card>
```

- Functions of the same namespace need no prefix. For others, write it: `<ui.Card>`.
- A parameter with a default is optional. Forgetting another one, or misspelling it, stops the build.
- `wide` alone means `wide={true}`.
- With a parameter `attrs: html.Attrs`, a component takes any other attribute as well, and passes it on with `{...attrs}`. `<vein.Link>` does: `<vein.Link href="/" class="button">`.

## Pages in Markdown

A `page.md` is a page like any other, with the same layouts around it:

```md app/about/page.md
---
title: About us
description: Who we are and what we make
---
# About us

We sell **tea**, and have done so [since 1998](/history).

<Note kind="tip">

Open every day but *Monday*.

</Note>
```

```bloodx app/about/note.bloodx
namespace app.about

pub fn note(kind: str, move children: html.Html) -> html.Html {
    <aside class={kind}>{children}</aside>
}
```

- Between the lines of `---`: `title`, `description`, `image`, `canonical` and `robots`. Without a title, the first heading is used.
- A component starts a line and goes on to the next empty line. Markdown can stand between its tags, with empty lines around it. Client components and React components work too.
- A line that starts with `{` is Blood, such as `{for x in items { <li>{x}</li> }}`.
- Headings have an `id`, so `/about#about-us` leads to one.
- The page is rendered by the build. For text that visitors write, see [Show Markdown](/recipes#show-markdown).

## Attributes

- Use the HTML names. `className` and `htmlFor` work as well.
- `disabled={value}`, `checked={value}` and the like appear only when the value is true.
- `{...attrs}` adds an `html.Attrs`, for attributes you compute.
- `action={action.todos.add}` connects a form to an [action](/actions).
- `onClick` and other events work in [client components](/client), files that start with `"use client"`.
- `style={..}` takes an `html.Style`: `html.Style.new().set("color", html.Css.Value.keyword("red")?)`.

## Whitespace and comments

As in JSX, line breaks between elements disappear. Write `{" "}` where you want a space. Comments are `{/* like this */}`.

Inside `<style>` and `<script>`, braces belong to CSS and JavaScript.

## Without markup files

The compiler's output is ordinary Blood, and you can write it yourself in a `.blood` file:

```blood
html"<p class=\"note\">$text</p>"
```
