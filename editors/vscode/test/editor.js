// Runs inside VS Code: `code --extensionDevelopmentPath=editors/vscode --extensionTestsPath=editors/vscode/test/editor.js example`
"use strict"
const vscode = require("vscode"), assert = require("node:assert"), path = require("node:path"), fs = require("node:fs")

const until = async (what, get) => {
  for (let i = 0; i < 300; i++) { const v = await get(); if (v) return v; await new Promise((r) => setTimeout(r, 200)) }
  throw new Error("waited too long for " + what)
}
exports.run = async () => {
  const root = vscode.workspace.workspaceFolders[0].uri.fsPath, file = path.join(root, "app/counter/page.bloodx"), first = fs.readFileSync(file, "utf8")
  const doc = await vscode.workspace.openTextDocument(file)
  assert.equal(doc.languageId, "bloodx")
  const complete = async (at) => (await vscode.commands.executeCommand("vscode.executeCompletionItemProvider", doc.uri, doc.positionAt(at))).items.map((i) => i.label.label || i.label)
  const tag = doc.getText().indexOf("<Counter") + 1
  await until("components", async () => (await complete(tag)).includes("Counter"))
  assert.ok((await complete(doc.getText().indexOf("action.counter.") + 15)).includes("step"))
  const [to] = await vscode.commands.executeCommand("vscode.executeDefinitionProvider", doc.uri, doc.positionAt(tag + 2))
  assert.ok(to.uri.fsPath.endsWith("counter/page.bloodx") && to.range.start.line > 10)
  assert.ok((await vscode.commands.executeCommand("vscode.executeHoverProvider", doc.uri, doc.positionAt(tag + 2))).length)
  const used = await vscode.commands.executeCommand("vscode.executeReferenceProvider", doc.uri, doc.positionAt(tag + 2))
  assert.ok(used.length > 1 && used.some((u) => /^counter$/.test(doc.getText(u.range))), used.map((u) => u.uri.fsPath + ":" + u.range.start.line).join())
  assert.ok((await vscode.commands.executeCommand("vscode.executeDocumentSymbolProvider", doc.uri)).some((s) => s.name === "page"))

  const page = await vscode.workspace.openTextDocument(path.join(root, "app/photos/[id]/page.bloodx")), after = page.getText().indexOf("params.get") + 7
  const offered = await until("methods", async () => { const all = (await vscode.commands.executeCommand("vscode.executeCompletionItemProvider", page.uri, page.positionAt(after))).items.map((i) => i.label.label || i.label); return all.includes("get") && all })
  assert.ok(!offered.includes("onClick"))
  const edits = await vscode.commands.executeCommand("vscode.executeFormatDocumentProvider", doc.uri, { tabSize: 4, insertSpaces: true })
  assert.equal((edits || []).length, 0) // it is laid out well already

  const change = async (from, to) => {
    const at = doc.getText().indexOf(from), edit = new vscode.WorkspaceEdit()
    edit.replace(doc.uri, new vscode.Range(doc.positionAt(at), doc.positionAt(at + from.length)), to)
    await vscode.workspace.applyEdit(edit); await doc.save()
  }
  const errors = () => vscode.languages.getDiagnostics(doc.uri)
  try {
    for (const [from, to] of [["n: u64) -> html.Html", "n: u64) -> html.Htmll"], ["<h1>Counters</h1>", "<h1>Counters</h2>"]]) {
      await change(from, to)
      const [error] = await until("an error for " + to, () => errors().length && errors())
      console.log("shown:", error.range.start.line + 1, error.range.start.character + 1, error.message)
      assert.equal(error.range.start.line, doc.positionAt(doc.getText().indexOf(to)).line)
      await change(to, from)
      await until("no error", () => !errors().length)
    }
  } finally { fs.writeFileSync(file, first) }
}
