"use strict"
const test = require("node:test"), assert = require("node:assert")
const { complete, symbolAt, problems } = require("../language")

const prop = (name, type, required = true) => ({ name, type, required })
const symbols = {
  components: [
    { name: "app.parts.Card", props: [prop("title", "str"), prop("wide", "bool", false), prop("children", "html.Html")], doc: "", file: "app/parts.bloodx", line: 3 },
    { name: "app.TodoRow", props: [prop("todo", "web.Todo")], doc: "One task.", file: "app/page.bloodx", line: 9 },
  ],
  actions: [{ name: "todos.add", props: [prop("form", "vein.Form")], doc: "", file: "app/todos/actions.blood", line: 1 }],
  links: [{ name: "about", props: [], doc: "" }, { name: "blog.slug", props: [prop("slug", "str")], doc: "" }],
}
// `|` is the cursor.
const at = (body, head = "namespace app\n") => { const t = head + body; return complete(t.replace("|", ""), t.indexOf("|"), symbols) }
const labels = (...a) => at(...a).map((c) => c.label)
const insert = (label, ...a) => at(...a).find((c) => c.label === label).insert

test("components", () => {
  assert.equal(insert("TodoRow", "<|"), "TodoRow todo={$1} />")
  assert.equal(insert("app.parts.Card", "<|"), 'app.parts.Card title="$1">$0</app.parts.Card>')
  assert.equal(insert("Card", "<app.parts.C|"), 'Card title="$1">$0</app.parts.Card>')
  assert.ok(labels("<|").includes("div") && !labels("<app.|").includes("div"))
})
test("attributes", () => {
  assert.deepEqual(labels('<app.parts.Card title="a > b" |'), ["wide"])
  assert.ok(labels('<input name="a" |').includes("placeholder") && !labels('<input name="a" |').includes("name"))
  assert.ok(!labels("<button |").includes("onClick"))
  assert.ok(labels("<button onClick={() => x} cl|", '"use client"\nnamespace app\n').includes("class"))
  assert.ok(labels("<button |", '"use client"\nnamespace app\n').includes("onClick"))
  assert.deepEqual(labels('<p class="a |'), [])
  assert.deepEqual(labels("<p>some text |"), [])
})
test("actions, links and hooks", () => {
  assert.equal(insert("todos.add", "<form action={action.|"), "todos.add")
  assert.deepEqual(labels("<form action={action.todos.|"), ["add"])
  assert.equal(insert("blog.slug", "<a href={to.|"), "blog.slug(${1:slug})")
  assert.ok(labels("let x = us|", '"use client"\nnamespace app\n').includes("use_state"))
  assert.deepEqual(labels("let x = us|"), [])
})
test("what a word names", () => {
  const t = "namespace app\n<TodoRow todo={t} /> action.todos.add"
  assert.equal(symbolAt(t, 18, symbols).symbol.line, 9)
  assert.equal(symbolAt(t, t.length, symbols).symbol.name, "todos.add")
  assert.equal(symbolAt(t, 2, symbols), null)
})
test("messages of vein check", () => {
  const got = problems(`[check] rejected type_mismatch: expected \`str\`, found \`u64\` (app.page) at example/app/page.bloodx:4:9 (expr 2)
   --> example/app/page.bloodx:4:9
    |
  4 |     let
  hint: use $n
 at x: borrowed
   --> example/app/page.bloodx:2:1
app/x.bloodx:7: \`<b>\` is never closed
error: 1 definition(s) refused`)
  assert.deepEqual(got, [
    { file: "example/app/page.bloodx", line: 4, column: 9, message: "expected `str`, found `u64`\nuse $n" },
    { file: "app/x.bloodx", line: 7, column: 1, message: "`<b>` is never closed" },
  ])
})
