"use strict"
const vscode = require("vscode")
const { execFile } = require("node:child_process")
const fs = require("node:fs"), os = require("node:os"), path = require("node:path")
const { complete, symbolAt, problems, signature } = require("./language")

const NONE = { components: [], actions: [], links: [] }
const apps = new Map() // folder -> { symbols, busy, again }

/** The app a file belongs to: the nearest folder above it with `app/` and `package.blood`. */
function appOf(file) {
  for (let dir = path.dirname(file); dir !== path.dirname(dir); dir = path.dirname(dir)) {
    if (path.basename(dir) !== "gen" && fs.existsSync(path.join(dir, "package.blood")) && fs.existsSync(path.join(dir, "app"))) return dir
  }
  return null
}

function vein(cwd, command) {
  // An editor started from the Dock doesn't have the terminal's PATH.
  const PATH = [process.env.PATH, path.join(os.homedir(), ".blood", "bin")].join(path.delimiter)
  const program = vscode.workspace.getConfiguration("vein").get("path") || "vein"
  return new Promise((done) => execFile(program, [command], { cwd, env: { ...process.env, PATH }, maxBuffer: 1 << 26 },
    (error, stdout, stderr) => done({ missing: error && error.code === "ENOENT", stdout, stderr })))
}

let told = false
async function refresh(dir, bad) {
  const app = apps.get(dir) || { symbols: NONE }
  apps.set(dir, app)
  if (app.busy) { app.again = true; return }
  app.busy = true
  try {
    const listed = await vein(dir, "symbols")
    if (listed.missing) {
      if (!told) vscode.window.showWarningMessage("vein was not found. Install it, or set its full path in the setting vein.path.")
      told = true
      return
    }
    try { app.symbols = JSON.parse(listed.stdout) } catch {} // an older vein has no `symbols`
    const checked = await vein(dir, "check")
    for (const [uri] of bad) if (appOf(uri.fsPath) === dir) bad.delete(uri)
    const byFile = new Map()
    for (const p of problems(checked.stdout + "\n" + checked.stderr)) {
      // Blood names files from the workspace's folder, vein from the app's.
      const file = [dir, path.dirname(dir), path.dirname(path.dirname(dir))].map((d) => path.resolve(d, p.file)).find((f) => fs.existsSync(f))
      if (!file) continue
      const text = fs.readFileSync(file, "utf8").split("\n")[p.line - 1] || ""
      const from = Math.min(p.column - 1, text.length), word = /^[\w.]+/.exec(text.slice(from))
      const d = new vscode.Diagnostic(new vscode.Range(p.line - 1, from, p.line - 1, word ? from + word[0].length : text.length), p.message, vscode.DiagnosticSeverity.Error)
      d.source = "vein"
      byFile.set(file, [...(byFile.get(file) || []), d])
    }
    for (const [file, list] of byFile) bad.set(vscode.Uri.file(file), list)
  } finally {
    app.busy = false
    if (app.again) { app.again = false; refresh(dir, bad) }
  }
}

exports.activate = (context) => {
  // It runs the app's compiler, so only for folders the person trusts.
  if (vscode.workspace.isTrusted) start(context)
  else context.subscriptions.push(vscode.workspace.onDidGrantWorkspaceTrust(() => start(context)))
}

function start(context) {
  const bad = vscode.languages.createDiagnosticCollection("vein")
  const look = (doc) => {
    if (doc.uri.scheme !== "file" || !/\.bloodx?$/.test(doc.fileName)) return
    const dir = appOf(doc.fileName)
    if (dir) refresh(dir, bad)
  }
  const symbols = (doc) => (apps.get(appOf(doc.fileName)) || { symbols: NONE }).symbols
  const kinds = { component: "Class", element: "Property", property: "Field", event: "Event", function: "Function" }
  context.subscriptions.push(
    bad,
    vscode.workspace.onDidSaveTextDocument(look),
    vscode.workspace.onDidOpenTextDocument((doc) => { if (doc.languageId === "bloodx" && !apps.has(appOf(doc.fileName))) look(doc) }),
    vscode.languages.registerCompletionItemProvider("bloodx", {
      provideCompletionItems(doc, at) {
        return complete(doc.getText(), doc.offsetAt(at), symbols(doc)).map((c) => {
          const item = new vscode.CompletionItem(c.label, vscode.CompletionItemKind[kinds[c.kind]])
          item.insertText = new vscode.SnippetString(c.insert)
          item.detail = c.detail
          item.documentation = c.doc
          // Names from the app come before plain HTML.
          item.sortText = (c.kind === "element" ? "2" : "1") + c.label
          const typed = /[\w-]*$/.exec(doc.lineAt(at).text.slice(0, at.character))[0]
          item.range = new vscode.Range(at.translate(0, -typed.length), at)
          return item
        })
      },
    }, "<", ".", " "),
    vscode.languages.registerHoverProvider("bloodx", {
      provideHover(doc, at) {
        const hit = symbolAt(doc.getText(), doc.offsetAt(at), symbols(doc))
        if (!hit) return
        const text = new vscode.MarkdownString().appendCodeblock(hit.symbol.name + signature(hit.symbol), "blood").appendText(hit.symbol.doc)
        return new vscode.Hover(text, new vscode.Range(doc.positionAt(hit.start), doc.positionAt(hit.end)))
      },
    }),
    vscode.languages.registerDefinitionProvider("bloodx", {
      provideDefinition(doc, at) {
        const hit = symbolAt(doc.getText(), doc.offsetAt(at), symbols(doc))
        if (hit && hit.symbol.file) return new vscode.Location(vscode.Uri.file(path.join(appOf(doc.fileName), hit.symbol.file)), new vscode.Position(hit.symbol.line - 1, 0))
      },
    }),
  )
  vscode.workspace.textDocuments.forEach(look)
}
