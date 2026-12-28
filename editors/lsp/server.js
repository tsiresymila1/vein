#!/usr/bin/env node
// A language server for .bloodx, for Zed, Neovim and other editors: errors from `vein check` when a
// file is opened or saved, completion, hover, go to definition, references, an outline and formatting. It speaks
// over stdin and stdout. What it offers is decided in ../vscode/language.js and blood.js, which the
// VS Code extension uses too.
"use strict"
const { execFile } = require("node:child_process")
const fs = require("node:fs"), os = require("node:os"), path = require("node:path")
const { fileURLToPath, pathToFileURL } = require("node:url")
const { problems, INSTALL } = require("../vscode/language")
const { Blood, appOf } = require("../vscode/blood")

const NONE = { components: [], actions: [], links: [] }
const docs = new Map() // uri -> text
const apps = new Map() // folder -> { symbols, busy, again, bad: uris with errors }

// ── Messages ──
const send = (message) => {
  const body = Buffer.from(JSON.stringify({ jsonrpc: "2.0", ...message }))
  process.stdout.write(`Content-Length: ${body.length}\r\n\r\n`)
  process.stdout.write(body)
}
const notify = (method, params) => send({ method, params })
const answers = new Map() // what the editor was asked
const ask = (method, params) => new Promise((done) => { const id = `vein-${answers.size}`; answers.set(id, done); send({ id, method, params }) })

let input = Buffer.alloc(0)
process.stdin.on("data", (chunk) => {
  input = Buffer.concat([input, chunk])
  for (;;) {
    const end = input.indexOf("\r\n\r\n")
    if (end < 0) return
    const size = /content-length: *(\d+)/i.exec(input.subarray(0, end).toString())
    if (!size) { input = input.subarray(end + 4); continue }
    const from = end + 4, to = from + Number(size[1])
    if (input.length < to) return
    const text = input.subarray(from, to).toString()
    input = input.subarray(to)
    let message
    try { message = JSON.parse(text) } catch { continue }
    receive(message)
  }
})
process.stdin.on("end", () => process.exit(0))

async function receive({ id, method, params, result }) {
  if (!method) { answers.get(id)?.(result); answers.delete(id); return }
  const handler = handlers[method]
  if (id === undefined) { try { await handler?.(params) } catch (e) { console.error(e) } return }
  if (!handler) return send({ id, error: { code: -32601, message: `${method} isn't supported` } })
  try { send({ id, result: (await handler(params)) ?? null }) } catch (e) { send({ id, error: { code: -32603, message: String(e && e.message) } }) }
}

// ── Places ──
/** LSP counts lines from 0, and characters in UTF-16 units, as JavaScript does. */
function offsetOf(text, { line, character }) {
  let at = 0
  for (; line > 0; line--) { const next = text.indexOf("\n", at); if (next < 0) return text.length; at = next + 1 }
  const end = text.indexOf("\n", at)
  return Math.min(at + character, end < 0 ? text.length : end)
}
const fileOf = (uri) => uri.startsWith("file:") ? fileURLToPath(uri) : null

const symbolsFor = (file) => (apps.get(appOf(file)) || { symbols: NONE }).symbols
const blood = new Blood((file) => docs.get(pathToFileURL(file).href), symbolsFor)
process.on("exit", () => blood.close())
const rangeOf = ({ line, start, end }) => ({ start: { line, character: start }, end: { line, character: end } })
const placeOf = (p) => ({ uri: pathToFileURL(p.file).href, range: rangeOf(p) })
/** The file and place a request is about, or null for one that isn't on the disk. */
const asked = ({ textDocument: { uri }, position }) => { const file = fileOf(uri); return file && [file, position.line, position.character] }

// ── Asking vein ──
let program = "vein", told = false
function vein(cwd, command) {
  // An editor started from the Dock doesn't have the terminal's PATH.
  const PATH = [process.env.PATH, path.join(os.homedir(), ".blood", "bin")].join(path.delimiter)
  return new Promise((done) => execFile(program, [command], { cwd, env: { ...process.env, PATH }, maxBuffer: 1 << 26 },
    (error, stdout, stderr) => done({ missing: error && error.code === "ENOENT", stdout, stderr })))
}

async function offer(dir) {
  const choice = await ask("window/showMessageRequest", { type: 2, message: `vein was not found. Install it with \`${INSTALL}\`? If you have it, set its full path in this server's settings.`, actions: [{ title: "Install" }] })
  if (choice?.title !== "Install") return
  notify("window/showMessage", { type: 3, message: "Installing vein. This takes a minute." })
  // First the whole script: `curl .. | sh` would call a failed download a success.
  execFile("sh", ["-c", `script=$(${INSTALL.split(" | ")[0]}) && printf '%s\\n' "$script" | sh`], { maxBuffer: 1 << 26 }, (error, _, stderr) => {
    notify("window/showMessage", error ? { type: 1, message: `vein was not installed: ${stderr.trim().split("\n").pop() || error.message}` } : { type: 3, message: "vein is installed." })
    if (!error) refresh(dir)
  })
}

async function refresh(dir) {
  const app = apps.get(dir) || { symbols: NONE, bad: new Set() }
  apps.set(dir, app)
  if (app.busy) { app.again = true; return }
  app.busy = true
  try {
    const listed = await vein(dir, "symbols")
    if (listed.missing) {
      if (!told) offer(dir)
      told = true
      return
    }
    try { app.symbols = JSON.parse(listed.stdout) } catch {} // while something doesn't compile, the last ones will do
    const checked = await vein(dir, "check"), found = new Map()
    for (const p of problems(checked.stdout + "\n" + checked.stderr)) {
      // Blood names files from the workspace's folder, vein from the app's.
      const file = [dir, path.dirname(dir), path.dirname(path.dirname(dir))].map((d) => path.resolve(d, p.file)).find((f) => fs.existsSync(f))
      if (!file) continue
      const line = fs.readFileSync(file, "utf8").split("\n")[p.line - 1] || ""
      const from = Math.min(p.column - 1, line.length), word = /^[\w.]+/.exec(line.slice(from)), uri = pathToFileURL(file).href
      const range = { start: { line: p.line - 1, character: from }, end: { line: p.line - 1, character: word ? from + word[0].length : line.length } }
      found.set(uri, [...(found.get(uri) || []), { range, severity: 1, source: "vein", message: p.message }])
    }
    for (const uri of app.bad) if (!found.has(uri)) notify("textDocument/publishDiagnostics", { uri, diagnostics: [] })
    for (const [uri, diagnostics] of found) notify("textDocument/publishDiagnostics", { uri, diagnostics })
    app.bad = new Set(found.keys())
  } finally {
    app.busy = false
    if (app.again) { app.again = false; refresh(dir) }
  }
}
// Once it is compiled, what the file now has can be offered elsewhere.
const look = (uri) => { const dir = appOf(fileOf(uri)); if (dir) refresh(dir).then(() => blood.warm(fileOf(uri))) }

// ── What an editor asks ──
const KINDS = { component: 7, element: 10, property: 5, event: 23, function: 3, constant: 21, type: 22, keyword: 14 }
const OUTLINE = { function: 12, constant: 14, type: 23 }
const configure = (settings) => { const at = settings?.vein?.path || settings?.path; if (typeof at === "string" && at) program = at }

const handlers = {
  initialize({ initializationOptions }) {
    configure(initializationOptions)
    return {
      serverInfo: { name: "vein-lsp" },
      capabilities: {
        textDocumentSync: { openClose: true, change: 1, save: true },
        completionProvider: { triggerCharacters: ["<", ".", " "] },
        hoverProvider: true,
        definitionProvider: true,
        referencesProvider: true,
        documentHighlightProvider: true,
        documentSymbolProvider: true,
        documentFormattingProvider: true,
      },
    }
  },
  shutdown: () => null,
  exit: () => process.exit(0),
  "workspace/didChangeConfiguration": ({ settings }) => configure(settings),
  "textDocument/didOpen"({ textDocument: { uri, text } }) {
    docs.set(uri, text)
    if (fileOf(uri)) blood.warm(fileOf(uri))
    if (!apps.has(appOf(fileOf(uri)))) look(uri)
  },
  "textDocument/didChange"({ textDocument: { uri }, contentChanges }) { if (contentChanges.length) docs.set(uri, contentChanges[contentChanges.length - 1].text) },
  "textDocument/didSave": ({ textDocument: { uri } }) => look(uri),
  "textDocument/didClose": ({ textDocument: { uri } }) => { docs.delete(uri) },
  async "textDocument/completion"(params) {
    const at = asked(params)
    if (!at) return null
    const { position } = params, before = (docs.get(params.textDocument.uri) || "").split("\n")[position.line]?.slice(0, position.character) || ""
    const found = await blood.complete(...at, params.context?.triggerCharacter), markup = found.some((c) => c.detail === "element" || c.kind === "component" || c.detail === "attribute")
    // `aria-label` is one word in markup; `a-b` isn't in code.
    const range = { start: { line: position.line, character: position.character - (markup ? /[\w-]*$/ : /\w*$/).exec(before)[0].length }, end: position }
    return found.map((c, i) => ({
      label: c.label, kind: KINDS[c.kind], detail: c.detail || undefined, documentation: c.doc ? { kind: "markdown", value: c.doc } : undefined, insertTextFormat: 2, textEdit: { range, newText: c.insert },
      // Names from the app come before plain HTML, and the nearest names first.
      sortText: (c.kind === "element" ? "2" : "1") + (markup ? c.label : String(i).padStart(5, "0")),
    }))
  },
  "textDocument/formatting"({ textDocument: { uri }, options }) {
    const file = fileOf(uri), edit = file && blood.format(file, options?.insertSpaces === false ? "\t" : undefined)
    return edit ? [{ range: { start: { line: edit.from, character: 0 }, end: { line: edit.to, character: edit.character } }, newText: edit.text }] : []
  },
  async "textDocument/hover"(params) {
    const at = asked(params), found = at && (await blood.hover(...at))
    return found && { contents: { kind: "markdown", value: found.value }, range: rangeOf({ line: at[1], ...found }) }
  },
  async "textDocument/definition"(params) {
    const at = asked(params), found = at && (await blood.definition(...at))
    return found && placeOf(found)
  },
  async "textDocument/references"(params) {
    const at = asked(params)
    return at && (await blood.references(...at, params.context?.includeDeclaration !== false)).map(placeOf)
  },
  async "textDocument/documentHighlight"(params) {
    const at = asked(params)
    return at && (await blood.references(...at, true, at[0])).map((p) => ({ range: rangeOf(p) }))
  },
  "textDocument/documentSymbol"({ textDocument: { uri } }) {
    const file = fileOf(uri)
    return file && blood.outline(file).map((o) => { const range = rangeOf({ line: o.line, start: 0, end: o.length }); return { name: o.name, kind: OUTLINE[o.kind], range, selectionRange: range } })
  },
}
