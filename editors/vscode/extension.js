"use strict"
const vscode = require("vscode")
const { execFile } = require("node:child_process")
const fs = require("node:fs"), os = require("node:os"), path = require("node:path")
const { problems, INSTALL } = require("./language")
const { Blood, appOf } = require("./blood")

const NONE = { components: [], actions: [], links: [] }
const apps = new Map() // folder -> { symbols, busy, again }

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
      if (!told) vscode.window.showWarningMessage("vein was not found. Install it, or set its full path in the setting vein.path. Then save a file.", "Install").then((choice) => {
        if (choice !== "Install") return
        const terminal = vscode.window.createTerminal("vein")
        terminal.show()
        terminal.sendText(INSTALL)
      })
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
    // Once it is compiled, what the file now has can be offered elsewhere.
    if (dir) refresh(dir, bad).then(() => blood.warm(doc.fileName))
  }
  const symbols = (file) => (apps.get(appOf(file)) || { symbols: NONE }).symbols
  const kinds = { component: "Class", element: "Property", property: "Field", event: "Event", function: "Function", constant: "Constant", type: "Struct", keyword: "Keyword" }
  const blood = new Blood((file) => vscode.workspace.textDocuments.find((d) => d.fileName === file)?.getText(), symbols)
  const range = ({ line, start, end }) => new vscode.Range(line, start, line, end)
  const place = (p) => new vscode.Location(vscode.Uri.file(p.file), range(p))
  const both = [{ language: "bloodx", scheme: "file" }, { language: "blood", scheme: "file" }]
  context.subscriptions.push(
    bad,
    { dispose: () => blood.close() },
    vscode.workspace.onDidSaveTextDocument(look),
    vscode.workspace.onDidOpenTextDocument((doc) => {
      if (doc.uri.scheme === "file" && /\.bloodx?$/.test(doc.fileName)) blood.warm(doc.fileName)
      if (doc.languageId === "bloodx" && !apps.has(appOf(doc.fileName))) look(doc)
    }),
    vscode.languages.registerCompletionItemProvider(both, {
      async provideCompletionItems(doc, at, _, { triggerCharacter }) {
        const found = await blood.complete(doc.fileName, at.line, at.character, triggerCharacter), markup = found.some((c) => c.detail === "element" || c.kind === "component" || c.detail === "attribute")
        // `aria-label` is one word in markup; `a-b` isn't in code.
        const typed = (markup ? /[\w-]*$/ : /\w*$/).exec(doc.lineAt(at).text.slice(0, at.character))[0], range = new vscode.Range(at.translate(0, -typed.length), at)
        return found.map((c, i) => {
          const item = new vscode.CompletionItem(c.label, vscode.CompletionItemKind[kinds[c.kind]])
          item.insertText = new vscode.SnippetString(c.insert)
          item.detail = c.detail
          item.documentation = c.doc && new vscode.MarkdownString(c.doc)
          // Names from the app come before plain HTML, and the nearest names first.
          item.sortText = (c.kind === "element" ? "2" : "1") + (markup ? c.label : String(i).padStart(5, "0"))
          item.range = range
          return item
        })
      },
    }, "<", ".", " "),
    vscode.languages.registerDocumentFormattingEditProvider(both, {
      provideDocumentFormattingEdits(doc, options) {
        const edit = blood.format(doc.fileName, options.insertSpaces ? undefined : "\t")
        return edit ? [vscode.TextEdit.replace(new vscode.Range(edit.from, 0, edit.to, edit.character), edit.text)] : []
      },
    }),
    vscode.languages.registerHoverProvider(both, {
      async provideHover(doc, at) {
        const found = await blood.hover(doc.fileName, at.line, at.character)
        return found && new vscode.Hover(new vscode.MarkdownString(found.value), range({ line: at.line, ...found }))
      },
    }),
    vscode.languages.registerDefinitionProvider(both, {
      async provideDefinition(doc, at) {
        const found = await blood.definition(doc.fileName, at.line, at.character)
        return found && place(found)
      },
    }),
    vscode.languages.registerReferenceProvider(both, {
      provideReferences: async (doc, at, { includeDeclaration }) => (await blood.references(doc.fileName, at.line, at.character, includeDeclaration)).map(place),
    }),
    vscode.languages.registerDocumentHighlightProvider(both, {
      provideDocumentHighlights: async (doc, at) => (await blood.references(doc.fileName, at.line, at.character, true, doc.fileName)).map((p) => new vscode.DocumentHighlight(range(p))),
    }),
    vscode.languages.registerDocumentSymbolProvider(both, {
      provideDocumentSymbols: (doc) => blood.outline(doc.fileName).map((o) => {
        const whole = range({ line: o.line, start: 0, end: o.length })
        return new vscode.DocumentSymbol(o.name, "", vscode.SymbolKind[kinds[o.kind]], whole, whole)
      }),
    }),
  )
  vscode.workspace.textDocuments.forEach(look)
}
