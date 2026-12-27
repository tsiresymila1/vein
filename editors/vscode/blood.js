// Hover, go to definition and references for the Blood in .blood and .bloodx files, for every editor.
//
// `blood lsp` answers about .blood files. A .bloodx file is compiled to gen/<same path>.blood with
// each piece of code on its own line number, so a question about one becomes a question about the
// other. What `blood lsp` doesn't know yet, local names and fields, is read from the text.
"use strict"
const { spawn } = require("node:child_process")
const fs = require("node:fs"), os = require("node:os"), path = require("node:path")
const { fileURLToPath, pathToFileURL } = require("node:url")
const { HOOKS, TAGS, complete, symbolAt, signature } = require("./language")
const { format } = require("./format")
const { Index, Reader } = require("./types")

const WORD = /[A-Za-z0-9_]/
const DECLARES = /^\s*(?:@\w+(?:\([^)]*\))?\s*)*(?:pub |priv )?(?:fn|struct|enum|const|type|service|layer|trait|bundle)\s+([\w.]+)/
const read = (file) => { try { return fs.readFileSync(file, "utf8") } catch { return null } }
const snake = (s) => s.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase()
const pascal = (s) => s.split("_").map((p) => p.slice(0, 1).toUpperCase() + p.slice(1)).join("")

/** The app a file belongs to: the nearest folder above it with `app/` and `package.blood`. */
function appOf(file) {
  if (!file) return null
  for (let dir = path.dirname(file); dir !== path.dirname(dir); dir = path.dirname(dir)) {
    if (path.basename(dir) !== "gen" && fs.existsSync(path.join(dir, "package.blood")) && fs.existsSync(path.join(dir, "app"))) return dir
  }
  return null
}

/** The folder with `workspace.blood`, or else the package's. */
function rootOf(file) {
  let found = null
  for (let dir = path.dirname(file); dir !== path.dirname(dir); dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, "workspace.blood"))) return dir
    if (!found && fs.existsSync(path.join(dir, "package.blood"))) found = dir
  }
  return found
}

/** Every Blood file under `dir` that a person wrote, or with `gen` those that vein wrote too. */
function* written(dir, gen = false) {
  let all
  try { all = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
  for (const e of all) {
    if (e.name.startsWith(".") || (e.name === "gen" && !gen) || e.name === "node_modules" || e.name === "out") continue
    const at = path.join(dir, e.name)
    if (e.isDirectory()) yield* written(at, gen)
    else if (/\.bloodx?$/.test(e.name)) yield at
  }
}

/** The word at `character` of a line: `{ word, start, end }`, or null. */
function wordAt(line, character) {
  let start = character, end = character
  while (start > 0 && WORD.test(line[start - 1])) start--
  while (end < line.length && WORD.test(line[end])) end++
  return end > start && !/^\d/.test(line.slice(start, end)) ? { word: line.slice(start, end), start, end } : null
}
function places(line, word) {
  const out = []
  for (let at = line.indexOf(word); at >= 0; at = line.indexOf(word, at + 1)) if (!WORD.test(line[at - 1] || " ") && !WORD.test(line[at + word.length] || " ")) out.push(at)
  return out
}
const inComment = (line, at) => { const c = line.indexOf("//"); return c >= 0 && c < at && line[c - 1] !== ":" }

/** The compiled file of a `.bloodx`, and the other way around; a file that stays as it is, itself. */
function compiled(file) {
  if (!file.endsWith(".bloodx")) return file
  const app = appOf(file)
  return app ? path.join(app, "gen", path.relative(app, file).slice(0, -1)) : null
}
function original(file) {
  const app = appOf(file)
  if (!app) return file
  const inside = path.relative(path.join(app, "gen"), file)
  if (inside.startsWith("..")) return file
  const from = path.join(app, inside + "x")
  // Routes and links are made up by vein: nobody wrote them.
  return fs.existsSync(from) ? from : null
}

/** `blood lsp` for one workspace. */
class Server {
  constructor(root, env) {
    this.waits = new Map()
    this.open = new Map() // file -> { text, version }
    this.next = 0
    this.root = root
    this.seen = Date.now() // files that changed later have to be sent
    this.child = spawn("blood", ["lsp"], { cwd: root, env, stdio: ["pipe", "pipe", "ignore"] })
    this.gone = false
    const end = () => { this.gone = true; for (const done of this.waits.values()) done(null); this.waits.clear() }
    this.child.on("error", end).on("exit", end)
    this.child.stdin.on("error", () => {})
    let input = Buffer.alloc(0)
    this.child.stdout.on("data", (chunk) => {
      input = Buffer.concat([input, chunk])
      for (;;) {
        const head = input.indexOf("\r\n\r\n")
        if (head < 0) return
        const size = Number((/content-length: *(\d+)/i.exec(input.subarray(0, head)) || [])[1])
        if (input.length < head + 4 + size) return
        const m = JSON.parse(input.subarray(head + 4, head + 4 + size))
        input = input.subarray(head + 4 + size)
        if (this.waits.has(m.id)) { this.waits.get(m.id)(m.result ?? null); this.waits.delete(m.id) }
      }
    })
    const uri = pathToFileURL(root).href
    this.ready = this.ask("initialize", { processId: process.pid, rootUri: uri, capabilities: {}, workspaceFolders: [{ uri, name: path.basename(root) }] }).then(() => this.send({ method: "initialized", params: {} }))
  }
  send(message) {
    if (this.gone) return
    const body = Buffer.from(JSON.stringify({ jsonrpc: "2.0", ...message }))
    this.child.stdin.write(`Content-Length: ${body.length}\r\n\r\n`)
    this.child.stdin.write(body)
  }
  ask(method, params) {
    if (this.gone) return Promise.resolve(null)
    const id = ++this.next
    return new Promise((done) => {
      const late = setTimeout(() => { this.waits.delete(id); done(null) }, 15_000)
      this.waits.set(id, (result) => { clearTimeout(late); done(result) })
      this.send({ id, method, params })
    })
  }
  /** It reads files once, when it starts. Those that changed on the disk since then are sent. */
  catchUp(text) {
    const now = Date.now()
    if (now - this.seen < 500) return
    for (const file of written(this.root, true)) {
      if (!file.endsWith(".blood")) continue
      let changed = 0
      try { changed = fs.statSync(file).mtimeMs } catch {}
      const is = changed >= this.seen - 1000 ? text(file) : null
      if (is !== null) this.show(file, is)
    }
    this.seen = now
  }
  show(file, text) {
    const uri = pathToFileURL(file).href, had = this.open.get(file)
    if (!had) { this.open.set(file, { text, version: 1 }); this.send({ method: "textDocument/didOpen", params: { textDocument: { uri, languageId: "blood", version: 1, text } } }) }
    else if (had.text !== text) { had.text = text; this.send({ method: "textDocument/didChange", params: { textDocument: { uri, version: ++had.version }, contentChanges: [{ text }] } }) }
  }
}

/** An editor started from the Dock doesn't have the terminal's PATH. */
const environment = () => ({ ...process.env, PATH: [process.env.PATH, path.join(os.homedir(), ".blood", "bin")].join(path.delimiter) })

class Blood {
  /** `live(file)` gives the text of a file that is open in the editor, or undefined; `symbols(file)` what `vein symbols` said about its app. */
  constructor(live, symbols) { this.live = live; this.symbols = symbols; this.servers = new Map(); this.indexes = new Map() }
  close() { for (const s of this.servers.values()) s.child.kill(); this.servers.clear() }

  text(file) { return this.live(file) ?? read(file) }
  /** Starts what takes a moment, so it is there when the first question comes; after a save, reads what changed. */
  warm(file) {
    this.server(file)
    const index = this.index(file)
    if (index && index.loaded) index.refresh()
  }
  index(file) {
    const root = rootOf(file)
    if (!root) return null
    let index = this.indexes.get(root)
    if (!index) {
      this.indexes.set(root, (index = new Index(root, environment())))
      index.refresh().then(() => { index.loaded = true })
    }
    return index
  }
  /** `{ from, to, text }`: the lines to replace so that the file is laid out well; null when it is, or when it can't be read, as while a bracket is missing. */
  format(file, unit) {
    const text = this.text(file), good = text && format(text, file.endsWith(".bloodx"), unit)
    if (!good || good === text) return null
    const old = text.split("\n"), now = good.split("\n")
    let from = 0, end = 0
    while (from < old.length && old[from] === now[from]) from++
    while (end < Math.min(old.length, now.length) - from && old[old.length - 1 - end] === now[now.length - 1 - end]) end++
    // Whole lines, but the last one has no line break to take along.
    if (!end) { const last = old.length - 1; return { from, to: last, character: old[last].length, text: now.slice(from).join("\n") } }
    return { from, to: old.length - end, character: 0, text: now.slice(from, now.length - end).map((l) => l + "\n").join("") }
  }

  server(file) {
    const root = rootOf(file)
    if (!root) return null
    let s = this.servers.get(root)
    if (!s || s.gone) {
      if (s && s.failed) return null
      const fresh = new Server(root, environment())
      // One that ended before is started once more, not for ever.
      fresh.failed = !!s
      this.servers.set(root, (s = fresh))
    }
    return s
  }

  /** Asks about the word at a place in a file as a person wrote it. */
  async about(method, file, line, character) {
    const to = compiled(file)
    if (!to) return null
    const from = (this.text(file) || "").split("\n")[line] || "", at = wordAt(from, character)
    // The compiled file is as old as the last save.
    const text = to === file ? this.text(file) : read(to)
    if (!at || text === null) return null
    let there = character
    if (to !== file) {
      const row = text.split("\n")[line] || "", nth = places(from, at.word).indexOf(at.start)
      const same = places(row, at.word).length ? places(row, at.word) : places(row, snake(at.word))
      // `finder` in `<app.finder.Finder` is a namespace there too, not the function.
      const found = from[at.end] === "." ? same.filter((p) => row[p + at.word.length] === ".") : same
      if (!found.length) return null
      there = found[Math.min(nth, found.length - 1)]
    }
    return this.compiledAsk(method, to, text, line, there)
  }
  async compiledAsk(method, file, text, line, character) {
    const s = this.server(file)
    if (!s) return null
    await s.ready
    s.catchUp((f) => this.text(f))
    s.show(file, text)
    return s.ask(method, { textDocument: { uri: pathToFileURL(file).href }, position: { line, character } })
  }

  /** The word at a place, with its line; null in a comment. */
  word(file, line, character) {
    const row = (this.text(file) || "").split("\n")[line] || "", at = wordAt(row, character)
    return at && !inComment(row, at.start) ? { row, ...at } : null
  }
  /** A component's tag or an action, which `vein symbols` knows best. */
  symbol(file, line, at) {
    if (!file.endsWith(".bloodx")) return null
    const text = this.text(file), before = text.split("\n").slice(0, line).join("\n").length + (line ? 1 : 0), hit = symbolAt(text, before + at.start, this.symbols(file))
    return hit && hit.symbol
  }

  /** `{ value, start, end }`: Markdown for the word at a place, or null. */
  async hover(file, line, character) {
    const at = this.word(file, line, character)
    if (!at) return null
    const say = (code, more) => ({ value: "```blood\n" + code + "\n```" + (more ? "\n\n" + more : ""), start: at.start, end: at.end })
    const symbol = this.symbol(file, line, at)
    if (symbol) return say(symbol.name + signature(symbol), symbol.doc)
    const before = at.row.slice(0, at.start)
    if (file.endsWith(".bloodx") && /<\/?$/.test(before) && TAGS.includes(at.word)) return say(`<${at.word}>`, `[HTML element on MDN](https://developer.mozilla.org/docs/Web/HTML/Element/${at.word})`)
    if (Object.hasOwn(HOOKS, at.word) && !before.endsWith(".")) return say(at.word + "(…)", HOOKS[at.word][1])
    const local = this.local(file, line, at)
    if (local) {
      const asked = local.typed ? null : await this.called(file, local)
      return say(local.shown, asked && "from\n\n```blood\n" + asked + "\n```")
    }
    const fields = await this.fieldsAt(file, line, at)
    if (fields.length) return say(fields.map((f) => f.shown).join("\n"))
    const asked = await this.about("textDocument/hover", file, line, character)
    if (asked && /\b(?:service|enum) \w+(?:<[^>]*>)?\s*\n```/.test(asked.contents.value)) {
      const to = await this.definition(file, line, character)
      if (to && to.shown) return say(to.shown)
    }
    return asked ? { value: asked.contents.value, start: at.start, end: at.end } : null
  }

  /** `{ file, line, start, end }`, in a file that someone wrote, or null. */
  async definition(file, line, character) {
    const at = this.word(file, line, character)
    if (!at) return null
    const symbol = this.symbol(file, line, at)
    if (symbol && symbol.file) return { file: path.join(appOf(file), symbol.file), line: symbol.line - 1, start: 0, end: 0 }
    const local = this.local(file, line, at)
    if (local) return { file, line: local.line, start: local.start, end: local.start + at.word.length }
    const fields = await this.fieldsAt(file, line, at)
    if (fields.length) return fields.length === 1 ? fields[0] : null
    const found = await this.about("textDocument/definition", file, line, character)
    const to = found && this.wrote(found)
    return to && (this.part(to, at.word) || to)
  }

  /** `all` in `web.Todos.all`: `blood lsp` stops at the service, or the enum, that has it. */
  part({ file, line }, word) {
    const lines = (this.text(file) || "").split("\n"), head = /\b(?:service|enum) (\w+)/.exec(lines[line] || "")
    if (!head || head[1] === word) return null
    for (let i = line; i < lines.length; i++) {
      const start = places(lines[i], word).find((p) => !inComment(lines[i], p) && (i > line || p > head.index + head[0].length) && /(?:^|[{,}]|\bfn)\s*$/.test(lines[i].slice(0, p)))
      if (start !== undefined) return { file, line: i, start, end: start + word.length, shown: `${head[1]}: ${lines[i].trim().replace(/[,{]$/, "").trim()}` }
      if (/\}\s*$/.test(lines[i]) && /^\S/.test(lines[i])) return null
    }
    return null
  }

  /** The signature of the function whose result a local name holds, or null. */
  async called(file, local) {
    const call = /(?:=| in )\s*(?:[\w]+\.)*([a-z_]\w*)\s*(?:<[^>]*>)?\(/.exec(local.row.slice(local.start))
    if (!call) return null
    const asked = await this.about("textDocument/hover", file, local.line, local.start + call.index + call[0].lastIndexOf(call[1]))
    return ((asked && /```blood\n([\s\S]*?)\n```/.exec(asked.contents.value)) || [])[1] || null
  }

  /** Text that names the type of what ends at `end` on a line, or "". */
  async typeOf(file, line, end) {
    const at = this.word(file, line, end)
    if (!at) return ""
    const local = this.local(file, line, at)
    if (!local) return (await this.fieldsAt(file, line, at)).map((f) => f.type).join(" ")
    if (local.typed) return local.shown.slice(local.shown.indexOf(":") + 1)
    const asked = await this.called(file, local)
    if (asked) return asked.slice(asked.lastIndexOf("->")).replace(/\b(?:needs|fails)\b[\s\S]*/, "")
    return (/^\w+\s*(?::([^=]+)=|=\s*([\w.]+)\s*\{)/.exec(local.row.slice(local.start)) || []).slice(1).join(" ")
  }

  /** What `x.name` may be: the field of the type of `x`, or else every field of that name when there are few. */
  async fieldsAt(file, line, at) {
    if (at.row[at.start - 1] !== "." || /^\s*(?:<[^>]*>)?\(/.test(at.row.slice(at.end))) return []
    const all = this.fields(file, at.word)
    if (!all.length) return all
    const type = await this.typeOf(file, line, at.start - 1), sure = all.filter((f) => new RegExp(`\\b${f.struct}\\b`).test(type))
    return sure.length ? sure : type || all.length > 3 ? [] : all
  }

  /** A place that `blood lsp` named, in the file a person wrote. */
  wrote({ uri, range }) {
    const file = fileURLToPath(uri), from = original(file), row = (read(file) || "").split("\n")[range.start.line] || ""
    if (!from) return this.page(file, row, range.start.line)
    if (from === file) return { file, line: range.start.line, start: range.start.character, end: range.end.character }
    const name = row.slice(range.start.character, range.end.character), start = Math.max((this.text(from) || "").split("\n")[range.start.line]?.indexOf(name) ?? 0, 0)
    return { file: from, line: range.start.line, start, end: start + name.length }
  }

  /** `to.blog.slug` leads to the page itself: its generated function names the address. */
  page(file, row, at) {
    const app = appOf(file)
    if (!app) return null
    // A component of the browser is called through `client.<its name>`.
    const made = /^pub fn (\w+)\(/.exec(row), address = /vein\.fill\("([^"]+)"/.exec(row)
    if (!address) {
      const lines = (read(file) || "").split("\n"), above = lines.slice(0, Math.max(at, 0)).reverse().find((l) => l.startsWith("namespace "))
      const component = made && above && this.symbols(file).components.find((c) => snake(c.name) === above.slice(10).replace(/^client\./, "") + "." + made[1])
      return component ? { file: path.join(app, component.file), line: component.line - 1, start: 0, end: 0 } : null
    }
    for (const f of written(path.join(app, "app"))) {
      if (!/^page\.bloodx?$/.test(path.basename(f)) || f.includes("/@")) continue
      const parts = path.relative(path.join(app, "app"), path.dirname(f)).split(path.sep).filter((p) => p && !p.startsWith("("))
      const url = "/" + parts.map((p) => p.replace(/^\[\[?\.\.\.(\w+)\]\]?$/, "*$1").replace(/^\[(\w+)\]$/, "{$1}")).join("/")
      if (url === address[1]) { const line = Math.max((read(f) || "").split("\n").findIndex((l) => /fn page\(/.test(l)), 0); return { file: f, line, start: 0, end: 0 } }
    }
    return null
  }

  /** The function around a line: its first line and the one after its last. */
  around(lines, line) {
    const starts = (l) => /^(?:pub |priv )?fn |^test |^(?:pub |priv )?layer /.test(l)
    let from = line, to = line + 1
    while (from > 0 && !starts(lines[from])) from--
    while (to < lines.length && !starts(lines[to])) to++
    return starts(lines[from] || "") ? [from, to] : null
  }

  /** Where a parameter or a local name comes from. */
  local(file, line, at) {
    const lines = (this.text(file) || "").split("\n"), row = lines[line], part = this.around(lines, line)
    if (!part || row[at.start - 1] === "." || /^\s*:(?!:)/.test(row.slice(at.end)) && line !== part[0]) return null
    const n = at.word
    if (new RegExp(`<\\/?$`).test(row.slice(0, at.start))) return null
    for (let i = line; i >= part[0]; i--) {
      const l = lines[i], head = i === part[0]
      const tries = head
        ? [[new RegExp(`([(,]\\s*(?:mut |move )?)(${n}\\s*:\\s*(?:[^,()]|\\([^()]*\\))+)`), 2]]
        : [[new RegExp(`(\\blet (?:mut )?(?:[\\[(][^=]*?\\b)?)(${n})\\b[^=]*=`), 0], [new RegExp(`(\\blet \\.\\w+\\([^)]*?\\b)(${n})\\b`), 0]]
      tries.push([new RegExp(`(\\bfor (?:\\([^)]*?\\b)?)(${n})\\b[^{]*? in `), 0], [new RegExp(`(\\{ ?(?:mut |move )?\\(?(?:\\w+, )*)(${n})(?:, \\w+)*\\)? (?:=>|->)`), 0], [new RegExp(`(\\bis \\.\\w+\\([^)]*?\\b)(${n})\\b`), 0], [new RegExp(`(\\.\\w+\\([^)]*?\\b)(${n})\\b[^)]*\\) =>`), 0], [new RegExp(`(\\bcatch \\{?[^=]*?\\b)(${n})\\b[^=]* =>`), 0])
      for (const [look, what] of tries) {
        const hit = look.exec(l)
        if (!hit) continue
        const start = hit.index + hit[1].length
        // On its own line, only what stands before counts, or the name itself.
        if (i === line && start > at.start) continue
        return { line: i, start, row: l, typed: !!what, shown: what ? hit[what].trim() : l.trim().slice(0, 200) }
      }
    }
    return null
  }

  /** Fields of that name in the app's own structs. */
  fields(file, name) {
    const out = []
    for (const f of this.near(file)) {
      const text = this.text(f)
      if (!text || !text.includes(name)) continue
      let struct = ""
      text.split("\n").forEach((l, line) => {
        struct = (/^(?:pub |priv )?struct (\w+)/.exec(l) || [])[1] || struct
        const hit = struct && new RegExp(`(^\\s*|[{,]\\s*)((?:pub |priv )?)(${name}): ([^=,}]+)`).exec(l)
        if (hit) { const start = hit.index + hit[1].length + hit[2].length; out.push({ file: f, line, start, end: start + name.length, struct, type: hit[4].trim(), shown: `${struct}.${name}: ${hit[4].trim()}` }) }
        if (/\}\s*$/.test(l)) struct = ""
      })
    }
    return out
  }

  /** Every place that means the same thing: `[{ file, line, start, end }]`; `within` keeps to one file. */
  async references(file, line, character, declaration = true, within = null) {
    const lines = (this.text(file) || "").split("\n"), at = this.word(file, line, character)
    if (!at) return []
    // `app` in `<app.cards.Card` stands for the component.
    const last = this.symbol(file, line, at) && /^(?:\.\w+)*\.(?=\w)/.exec(at.row.slice(at.end))
    if (last) return this.references(file, line, at.end + last[0].length, declaration, within)
    const local = this.local(file, line, at)
    if (local) {
      const [from, to] = this.around(lines, line), out = []
      for (let i = from; i < to; i++) for (const start of places(lines[i], at.word)) {
        const here = this.local(file, i, { word: at.word, start, end: start + at.word.length })
        if (here && here.line === local.line && here.start === local.start && (declaration || i !== local.line || start !== local.start) && !inComment(lines[i], start)) out.push({ file, line: i, start, end: start + at.word.length })
      }
      return out
    }
    const chainAt = (row, start) => /(?:\w+\.)*$/.exec(row.slice(0, start))[0], out = []
    const add = (f, i, start, name) => out.push({ file: f, line: i, start, end: start + name.length })
    // `to.blog.slug` is an address: it is written the same way everywhere.
    const chain = chainAt(at.row, at.start), link = chain.startsWith("to.") && chain + at.word
    const row = at.row, declared = DECLARES.exec(row), field = this.fields(file, at.word).find((f) => f.file === file && f.line === line && f.start === at.start)
    // On the declaration itself there is no question to ask: it is what others lead to.
    const own = field || (declared && declared[1].split(".").pop() === at.word) || (/\bfn $/.test(row.slice(0, at.start)) && this.owner(lines, line))
    const target = own ? { file, line, start: at.start } : link ? { file, line: -1 } : await this.definition(file, line, character)
    if (!target) return []

    const there = (this.text(target.file) || "").split("\n"), is = there[target.line] || "", symbol = this.symbol(file, line, at)
    const isField = field || (target.struct !== undefined && target)
    const says = DECLARES.exec(is), owner = isField ? null : (says && says[1].split(".").slice(0, -1).join(".")) || this.owner(there, target.line)
    // A component in TypeScript has no line of Blood that declares it.
    const [space, name] = isField ? ["", at.word] : says || owner ? [(/^namespace ([\w.]+)/m.exec(there.join("\n")) || [])[1] || "", says ? says[1].split(".").pop() : at.word] : symbol ? [symbol.name.slice(0, symbol.name.lastIndexOf(".")), symbol.name.split(".").pop()] : ["", at.word]
    const names = link || isField ? [at.word] : [...new Set([name, pascal(name)])]

    for (const f of within ? [within] : this.reach(file, target.file)) {
      const text = this.text(f)
      if (!text || !names.some((n) => text.includes(n))) continue
      const all = text.split("\n"), here = (/^namespace ([\w.]+)/m.exec(text) || [])[1] || ""
      for (let i = 0; i < all.length; i++) for (const n of names) for (const start of places(all[i], n)) {
        if (inComment(all[i], start)) continue
        if (f === target.file && i === target.line) { if (declaration && n === name && (!isField || start === target.start)) add(f, i, start, n); continue }
        const before = chainAt(all[i], start), tag = /<\/?$/.test(all[i].slice(0, start - before.length)), path = before.slice(0, -1).replace(/^action(?=\.|$)/, "app")
        if (link) { if (before + n === link) add(f, i, start, n); continue }
        if (n !== name && !tag) continue
        // Before a dot it is a namespace or a value, unless a constant or a type is meant.
        if (!isField && all[i][start + n.length] === "." && !/^[A-Z]/.test(n)) continue
        let same
        if (isField) same = before || all[i][start - 1] === "." ? null : false
        else if (owner) same = path === `${space}.${owner}` || (path === owner && here === space) || (!/\bservice /.test(is) && all[i][start - 1] === "." && says ? null : false)
        else same = path ? path === space : tag ? here === space : here === space ? null : false
        // Only what the text doesn't settle is asked: a file that is asked about for the first time takes a second.
        if (same === null) { const to = await this.definition(f, i, start); same = !!to && to.file === target.file && to.line === target.line }
        if (same) add(f, i, start, n)
      }
    }
    return out
  }

  /** The service or enum around a line that declares one of its members, or "". */
  owner(lines, line) {
    if (!/^\s/.test(lines[line] || "") && !/\benum\b/.test(lines[line] || "")) return ""
    for (let i = line; i >= 0; i--) {
      const head = /^(?:pub |priv )?(?:service|enum) (\w+)/.exec(lines[i])
      if (head) return head[1]
      if (i < line && /^\S/.test(lines[i])) return ""
    }
    return ""
  }

  /** The packages of the workspace: `[{ dir, name, text, files }]`, the ones nearest to its root first. */
  packages(root) {
    const all = [], homes = new Map()
    const home = (dir) => {
      if (!homes.has(dir)) {
        const text = read(path.join(dir, "package.blood"))
        if (text !== null) { const p = { dir, name: (/^\s*name: "([\w-]+)"/m.exec(text) || [])[1], text, files: [] }; homes.set(dir, p); all.push(p) }
        else homes.set(dir, dir === root || dir === path.dirname(dir) ? null : home(path.dirname(dir)))
      }
      return homes.get(dir)
    }
    for (const f of written(root)) home(path.dirname(f))?.files.push(f)
    return all.sort((a, b) => a.dir.length - b.dir.length)
  }
  /** The files that can name something of `to`: its package and those that depend on it; for something from outside, this file's package. */
  reach(file, to) {
    const root = rootOf(file), all = root ? this.packages(root) : [], own = all.find((p) => p.files.includes(to))
    if (!own) return all.find((p) => p.files.includes(file))?.files || [file]
    return all.filter((p) => p === own || p.text.includes(`name: "${own.name}"`) && p.name !== own.name).flatMap((p) => p.files)
  }
  /** The files whose names a file can use: its package and what that depends on. */
  near(file) {
    const root = rootOf(file), all = root ? this.packages(root) : [], own = all.find((p) => p.files.includes(file)), had = new Set()
    if (!own) return [file]
    // A workspace may have a copy of a package: the first one counts.
    return all.filter((p) => p === own || (p.name !== own.name && own.text.includes(`name: "${p.name}"`) && !had.has(p.name) && had.add(p.name))).flatMap((p) => p.files)
  }

  /** Everything to offer at a place: markup, hooks, names and what follows a dot. */
  async complete(file, line, character, trigger) {
    const text = this.text(file) || "", offset = text.split("\n").slice(0, line).reduce((n, l) => n + l.length + 1, 0) + character
    // Markup only exists in .bloodx files.
    const markup = file.endsWith(".bloodx") ? complete(text, offset, this.symbols(file)) : []
    if (markup.some((c) => c.detail !== "hook")) return markup
    // A space asks for attributes, not for every name there is.
    if (trigger === " ") return []
    const names = await this.offered(file, line, character), had = new Set(markup.map((c) => c.label))
    return names.length ? [...markup, ...names.filter((n) => !had.has(n.label))] : []
  }

  /**
   * What may be written at a place: after a dot what the value, the type or the namespace has, elsewhere the names in scope.
   * `[{ label, detail, doc, kind, insert }]`; `insert` is a snippet.
   */
  async offered(file, line, character) {
    const text = this.text(file), index = this.index(file)
    if (text === null || !index) return []
    let offset = character
    for (let i = 0, at = 0; i < line; i++) { const next = text.indexOf("\n", at); if (next < 0) return []; offset += next + 1 - at; at = next + 1 }
    if (!index.all.size) await Promise.race([index.busy, new Promise((done) => setTimeout(done, 10_000))])
    const structs = (name) => this.near(file).flatMap((f) => this.structs(f, name))
    let reader = new Reader(index, text, offset, file.endsWith(".bloodx"), structs)
    // In `"${p.` the place is in a string, but in code all the same.
    if (reader.where === "string") {
      const start = text.lastIndexOf("${", offset - 1)
      if (start < Math.max(text.lastIndexOf("\n", offset - 1), 0) || /[}"]/.test(text.slice(start, offset))) return []
      const last = reader.tokens[reader.tokens.length - 1], plain = `${text.slice(0, last.start)} ${text.slice(start + 2, offset)}`
      reader = new Reader(index, plain, plain.length, file.endsWith(".bloodx"), structs)
    }
    if (reader.where !== "code") return []
    const typed = /(\.?)\w*$/.exec(text.slice(0, offset))
    // A call that is there already keeps its arguments.
    const bare = /^\w*\(/.test(text.slice(offset))
    const found = typed[1] ? reader.after() || [] : /^\d/.test(typed[0]) ? [] : reader.names()
    return found.map((o) => ({ ...o, insert: bare ? o.label : o.insert }))
  }
  /** The fields of a struct as the file has it now, compiled or not. */
  structs(file, name) {
    const text = this.text(file), head = text && new RegExp(`^(?:pub |priv )?struct ${name}\\b[^{]*\\{`, "m").exec(text)
    if (!head) return []
    const body = text.slice(head.index + head[0].length).split("}")[0]
    return [...body.replace(/\/\/.*$/gm, "").matchAll(/(?:^|[,\n{])\s*(?:pub |priv )?([a-z_]\w*)\s*:\s*((?:[^,\n=<(]|<[^\n]*?>|\([^)]*\))+)/g)].map((m) => ({ name: m[1], type: m[2].trim() }))
  }

  /** The outline of a file: `[{ name, line, kind }]`. */
  outline(file) {
    return (this.text(file) || "").split("\n").flatMap((l, line) => { const hit = DECLARES.exec(l); return hit ? [{ name: hit[1], line, length: l.length, kind: /\b(?:struct|enum|type|service|trait)\s/.test(hit[0]) ? "type" : /\bconst\s/.test(hit[0]) ? "constant" : "function" }] : [] })
  }
}

module.exports = { Blood, appOf, rootOf }
