// node --test editors/lsp/server.test.js [SERVER]: needs `vein` on the PATH, and the example app.
"use strict"
const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path")
const { spawn } = require("node:child_process"), { pathToFileURL } = require("node:url")

test("errors, completion, hover and definition", { timeout: 120_000 }, async () => {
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
    assert.equal((await ask("textDocument/nope", {})).error.code, -32601)
    assert.equal((await ask("shutdown")).result, null)
    const left = new Promise((done) => server.on("exit", done))
    write({ method: "exit" })
    assert.equal(await left, 0)
  } finally { fs.writeFileSync(file, was); server.kill() }
})
