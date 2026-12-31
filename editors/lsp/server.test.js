// node --test editors/lsp/server.test.js [SERVER]: needs `vein` on the PATH, and the example app.
"use strict"
const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path")
const { spawn } = require("node:child_process"), { fileURLToPath, pathToFileURL } = require("node:url")

test("without vein, it offers to install it", { timeout: 20_000 }, async () => {
  const app = path.resolve(__dirname, "../../example"), uri = pathToFileURL(path.join(app, "app/still/page.bloodx")).href
  const server = spawn(process.execPath, [process.env.SERVER || path.join(__dirname, "server.js")], { stdio: ["pipe", "pipe", "inherit"], env: { ...process.env, HOME: "/nowhere", PATH: "/usr/bin:/bin" } })
  const write = (m) => { const b = JSON.stringify({ jsonrpc: "2.0", ...m }); server.stdin.write(`Content-Length: ${Buffer.byteLength(b)}\r\n\r\n${b}`) }
  try {
    let said = ""
    const asked = new Promise((done) => server.stdout.on("data", (c) => { said += c; if (/showMessageRequest.*install\.sh.*"Install"/.test(said)) done() }))
    write({ id: 1, method: "initialize", params: { capabilities: {} } })
    write({ method: "textDocument/didOpen", params: { textDocument: { uri, languageId: "bloodx", version: 1, text: "namespace app.still\n" } } })
    await asked
    // Without a choice nothing is installed, and the server goes on.
    write({ id: "vein-0", result: null })
    write({ id: 2, method: "shutdown" })
    while (!/"id":2/.test(said)) await new Promise((r) => setTimeout(r, 50))
    assert.ok(!/Installing/.test(said))
  } finally { server.kill() }
})

test("errors, completion, hover, definition and references", { timeout: 120_000 }, async () => {
  const app = path.resolve(__dirname, "../../example"), file = path.join(app, "app/still/page.bloodx"), was = fs.readFileSync(file, "utf8"), uri = pathToFileURL(file).href
  const server = spawn(process.execPath, [process.env.SERVER || path.join(__dirname, "server.js")], { stdio: ["pipe", "pipe", "inherit"] })
  let input = Buffer.alloc(0), id = 0
  const waits = new Map(), said = []
  let hear = () => {}
  server.stdout.on("data", (chunk) => {
    input = Buffer.concat([input, chunk])
    for (;;) {
      const end = input.indexOf("\r\n\r\n"); if (end < 0) return
      const size = Number(/(\d+)/.exec(input.subarray(0, end))[1]); if (input.length < end + 4 + size) return
      const m = JSON.parse(input.subarray(end + 4, end + 4 + size)); input = input.subarray(end + 4 + size)
      if (m.id !== undefined) waits.get(m.id)(m); else { said.push(m); hear() }
    }
  })
  // In two pieces, as a pipe may deliver it.
  const write = (m) => { const b = Buffer.from(JSON.stringify({ jsonrpc: "2.0", ...m })), all = Buffer.concat([Buffer.from(`Content-Length: ${b.length}\r\n\r\n`), b]); server.stdin.write(all.subarray(0, 30)); server.stdin.write(all.subarray(30)) }
  const ask = (method, params) => new Promise((done) => { waits.set(++id, done); write({ id, method, params }) })
  const until = (want) => new Promise((done) => { hear = () => { const hit = said.find(want); if (hit) { said.splice(said.indexOf(hit), 1); done(hit) } }; hear() })
  const textDocument = { uri }
  try {
    assert.ok((await ask("initialize", { capabilities: {} })).result.capabilities.completionProvider)
    write({ method: "initialized", params: {} })
    const wrong = "namespace app.still\n\npub fn page() -> html.Html { <h1>é {nope}</h1> }\n"
    fs.writeFileSync(file, wrong)
    write({ method: "textDocument/didOpen", params: { textDocument: { ...textDocument, languageId: "bloodx", version: 1, text: wrong } } })
    const bad = await until((m) => m.method === "textDocument/publishDiagnostics" && m.params.uri === uri && m.params.diagnostics.length)
    assert.equal(bad.params.diagnostics[0].range.start.line, 2)
    assert.match(bad.params.diagnostics[0].message, /nope/)

    fs.writeFileSync(file, was)
    write({ method: "textDocument/didSave", params: { textDocument } })
    await until((m) => m.method === "textDocument/publishDiagnostics" && m.params.uri === uri && !m.params.diagnostics.length)

    const text = "namespace app.still\nfn a() -> html.Html { <app.cards.Card na }\n"
    write({ method: "textDocument/didChange", params: { textDocument: { ...textDocument, version: 2 }, contentChanges: [{ text }] } })
    const offered = (await ask("textDocument/completion", { textDocument, position: { line: 1, character: 40 } })).result
    const name = offered.find((c) => c.label === "name")
    assert.deepEqual([name.textEdit.newText, name.textEdit.range.start.character], ['name="$1"', 38])
    const over = { textDocument, position: { line: 1, character: 30 } }
    assert.match((await ask("textDocument/hover", over)).result.contents.value, /app\.cards\.Card\(name: str/)
    assert.match((await ask("textDocument/definition", over)).result.uri, /app\/cards\/card\.tsx$/)

    // The rest of Blood, in a file as it is on the disk.
    const page = path.join(app, "app/todos/page.bloodx"), rows = fs.readFileSync(page, "utf8").split("\n"), there = { uri: pathToFileURL(page).href }
    const on = (word, back = 1) => { const line = rows.findIndex((r) => r.includes(word)); return { textDocument: there, position: { line, character: rows[line].indexOf(word) + word.length - back } } }
    write({ method: "textDocument/didOpen", params: { textDocument: { ...there, languageId: "bloodx", version: 1, text: rows.join("\n") } } })
    const hover = async (at) => (await ask("textDocument/hover", at)).result?.contents.value
    // Blood 0.0.28 answers with the service, versions before it with the function.
    assert.match(await hover(on("web.Todos.all")), /fn .*all\(|service web\.Todos/)
    assert.match(await hover(on("let todos")), /let todos = web\.Todos\.all\(\)/)
    assert.match(await hover(on("todo.done")), /Todo\.done: bool/)
    assert.match(await hover(on("<form")), /MDN/)
    const leads = async (at) => { const { uri, range } = (await ask("textDocument/definition", at)).result; return [path.basename(fileURLToPath(uri)), range.start.line] }
    assert.deepEqual(await leads(on("<TodoRow")), ["page.bloodx", rows.findIndex((r) => r.includes("fn todo_row"))])
    assert.equal((await leads(on("action.todos.add")))[0], "actions.blood")
    const used = async (at) => (await ask("textDocument/references", { ...at, context: { includeDeclaration: true } })).result.map((p) => `${path.basename(fileURLToPath(p.uri))}:${p.range.start.line}`)
    const lines = (word) => rows.flatMap((r, i) => r.includes(word) ? [`page.bloodx:${i}`] : [])
    assert.deepEqual(await used(on("let todos")), [...lines("let todos"), ...lines("for t in todos"), ...lines("todos.is_empty")])
    assert.deepEqual(await used(on("fn todo_row")), [...lines("<TodoRow"), ...lines("fn todo_row")])
    assert.ok((await used(on("todo.done"))).length > 1)
    assert.deepEqual((await ask("textDocument/documentSymbol", { textDocument: there })).result.map((s) => s.name), ["metadata", "page", "todo_row"])
    const fields = (await ask("textDocument/completion", on("todo.done", 4))).result.map((c) => c.label)
    assert.ok(fields.includes("done") && fields.includes("text"), String(fields))

    // While it is typed, in a file that doesn't compile.
    const typing = async (body, edit = "") => {
      const text = `namespace app.todos\n\npub fn page(params: vein.Params, ctx: vein.Ctx) -> html.Html needs { web.Todos } {\n${body}`
      write({ method: "textDocument/didChange", params: { textDocument: { ...there, version: 2 }, contentChanges: [{ text: text + edit }] } })
      const lines = text.split("\n")
      return (await ask("textDocument/completion", { textDocument: there, position: { line: lines.length - 1, character: lines[lines.length - 1].length } })).result
    }
    const labels = async (...a) => (await typing(...a)).map((c) => c.label)
    const got = (await typing("    params.", "\n}\n")).find((c) => c.label === "get")
    assert.equal(got.textEdit.newText, "get(${1:name})")
    assert.ok((await labels("    <h1>{params.get(\"id\").tr", "}</h1>\n}\n")).includes("trim"))
    assert.ok((await labels("    <h1>${\"a\"}{ctx.")).includes("query"))
    assert.ok((await labels("    let all = web.Todos.all()\n    <ul>{for t in all { <li>{t.")).includes("done"))
    assert.ok((await labels("    let all = web.Todos.all()\n    let first = al")).includes("all"))
    assert.deepEqual(await labels("    <p>Hello wor"), [])

    const ugly = "namespace app.todos\npub fn page()->html.Html{\n<ul>\n<li   class=\"a\">{1+2}</li>\n</ul>\n}\n"
    write({ method: "textDocument/didChange", params: { textDocument: { ...there, version: 3 }, contentChanges: [{ text: ugly }] } })
    const [edit] = (await ask("textDocument/formatting", { textDocument: there, options: { tabSize: 4, insertSpaces: true } })).result
    assert.equal(ugly.split("\n").slice(0, edit.range.start.line).join("\n") + "\n" + edit.newText + ugly.split("\n").slice(edit.range.end.line).join("\n"),
      "namespace app.todos\npub fn page() -> html.Html {\n    <ul>\n        <li class=\"a\">{1 + 2}</li>\n    </ul>\n}\n")
    assert.equal((await ask("textDocument/nope", {})).error.code, -32601)
    assert.equal((await ask("shutdown")).result, null)
    const left = new Promise((done) => server.on("exit", done))
    write({ method: "exit" })
    assert.equal(await left, 0)
  } finally { fs.writeFileSync(file, was); server.kill() }
})
