// Reads .blood and .bloodx into tokens, and lays a file out again. No editor in here.
//
// The formatter only moves white space: it indents, puts one space where one belongs and drops empty
// lines. It doesn't break or join lines. A file it can't read stays as it is.
"use strict"

const VOID = new Set("area base br col embed hr img input link meta source track wbr".split(" "))
const OPERATORS = ["..=", "...", "=>", "->", "==", "!=", "<=", ">=", "&&", "||", "??", "+=", "-=", "*=", "/=", "%=", "|=", "&=", "^=", ".."]
const CLOSES = { ")": "(", "]": "[", "}": "{" }
const isWord = (c) => c !== undefined && /[A-Za-z0-9_]/.test(c)

/** The end of the string or character at `at`, or `at` when none starts there. */
function literalEnd(s, at) {
  const c = s[at], after = (found, n) => found < 0 ? s.length : found + n
  if (c === "'") return after(s.indexOf("'", at + (s[at + 1] === "\\" ? 3 : 1)), 1)
  if (c === "r" && !isWord(s[at - 1])) {
    const raw = /^r(#*)"/.exec(s.slice(at, at + 20))
    if (raw) return after(s.indexOf('"' + raw[1], at + raw[0].length), 1 + raw[1].length)
  }
  if (c !== '"') return at
  const quote = s.startsWith('"""', at) ? '"""' : '"'
  for (let i = at + quote.length; i < s.length;) {
    if (s[i] === "\\" || s.startsWith("$$", i)) i += 2
    else if (s.startsWith("${", i)) i = blockEnd(s, i + 1)
    else if (s.startsWith(quote, i)) return i + quote.length
    else i++
  }
  return s.length
}
function blockEnd(s, at) {
  let depth = 0
  for (let i = at; i < s.length;) {
    const end = literalEnd(s, i)
    if (end > i) { i = end; continue }
    if ("{([".includes(s[i])) depth++
    else if ("})]".includes(s[i]) && --depth <= 0) return i + 1
    i++
  }
  return s.length
}

/**
 * `{ tokens: [{ kind, start, end }], where, open, bad }`. `where` is what the end of the text is in: "code",
 * "text", "tag", "string" or "comment"; `open` the brackets and tags that are still open.
 */
function scan(s, markup) {
  const tokens = [], open = []
  let i = 0, bad = false, where = "code"
  const add = (kind, end) => { const t = { kind, start: i, end }; tokens.push(t); i = end; return t }
  const top = () => open[open.length - 1]
  const cut = (found, n) => { if (found < 0) { bad = true; return s.length } return found + n }

  // Whether `<` starts an element rather than a comparison or a type argument, as the compiler decides it.
  const startsMarkup = () => {
    if (!markup || !/[A-Za-z>]/.test(s[i + 1] || "")) return false
    const last = tokens[tokens.length - 1]
    if (!last || s.slice(last.end, i).includes("\n")) return true
    const text = s.slice(last.start, last.end)
    return ["=>", "&&", "||", "??", "return", "else", "{", "(", "[", ",", ";", ":", "=", "|"].includes(text)
  }
  while (i < s.length) {
    const c = s[i], at = top()
    if (at && at.kind === "element") {
      where = "text"
      if (at.name === "script" || at.name === "style") {
        const end = s.indexOf(`</${at.name}>`, i)
        if (end < 0) { bad = true; break }
        if (end > i) { add("raw", end); continue }
      }
      if (s.startsWith("</", i)) {
        const end = /^<\/([\w.-]*)\s*>/.exec(s.slice(i, i + 200))
        if (!end || end[1] !== at.name) { bad = true; break }
        add("close", i + end[0].length).of = open.pop()
      } else if (s.startsWith("<!--", i)) add("comment", cut(s.indexOf("-->", i), 3))
      else if (c === "<" && /[A-Za-z>]/.test(s[i + 1] || "")) tag()
      else if (c === "{") braces()
      else if (c === "<") { bad = true; break }
      else { const end = /[<{]/.exec(s.slice(i)); add("text", end ? i + end.index : s.length) }
      continue
    }
    if (/\s/.test(c)) { i++; continue }
    if (at && at.kind === "tag") {
      where = "tag"
      if (s.startsWith("/>", i)) { add("close", i + 2).of = open.pop() }
      else if (c === ">") {
        const t = add("gt", i + 1)
        open.pop()
        t.of = at
        if (!VOID.has(at.name)) open.push({ kind: "element", name: at.name, token: at.token })
      } else if (c === "{") braces()
      else if (c === '"' || c === "'") { const end = s.indexOf(c, i + 1); if (end < 0) where = "string"; add("string", cut(end, 1)) }
      else if (c === "=") add("equals", i + 1)
      else { const name = /^[\w:.@-]+/.exec(s.slice(i, i + 200)); if (!name) { bad = true; break } add("attribute", i + name[0].length) }
      continue
    }
    where = "code"
    if (s.startsWith("//", i)) { const end = s.indexOf("\n", i); if (end < 0) where = "comment"; add("comment", end < 0 ? s.length : end); continue }
    if (s.startsWith("/*", i) && at && at.markup) { add("comment", cut(s.indexOf("*/", i), 2)); continue }
    if (c === "<" && startsMarkup()) { tag(); continue }
    const literal = literalEnd(s, i)
    if (literal > i) {
      if (literal >= s.length && !(literal - i > 1 && s[literal - 1] === c)) where = "string"
      add("string", literal)
      continue
    }
    // `html"..."` and `sql"..."`.
    const made = /^[a-z]\w*(?=")/.exec(s.slice(i, i + 40))
    if (made && !isWord(s[i - 1])) {
      const end = literalEnd(s, i + made[0].length)
      if (end >= s.length && s[end - 1] !== '"') where = "string"
      add("string", end).made = made[0]
      continue
    }
    if (isWord(c)) { add("word", i + /^\w+/.exec(s.slice(i, i + 400))[0].length); continue }
    if ("([{".includes(c)) { const t = add("open", i + 1); open.push({ kind: c, token: t }); continue }
    if (CLOSES[c]) {
      if (!at || at.kind !== CLOSES[c]) { bad = true; break }
      const t = add("close", i + 1)
      t.of = open.pop()
      t.markup = t.of.markup
      continue
    }
    add("operator", i + (OPERATORS.find((o) => s.startsWith(o, i)) || c).length)
  }
  function tag() {
    const name = /^<([\w.-]*)/.exec(s.slice(i, i + 200)), t = add("tag", i + name[0].length)
    open.push({ kind: "tag", name: name[1], token: t })
    where = "tag"
  }
  function braces() { const t = add("open", i + 1); t.markup = true; open.push({ kind: "{", token: t, markup: true }); where = "code" }
  const now = top()
  if (now && now.kind === "element" && where !== "string" && where !== "comment") where = "text"
  else if (now && now.kind !== "tag" && where === "text") where = "code"
  return { tokens, where, open, bad }
}

const SPACED = new Set(["=", "=>", "->", "==", "!=", "<=", ">=", "&&", "||", "??", "+=", "-=", "*=", "/=", "%=", "|=", "&=", "^="])
const CARRIES = new Set([...SPACED, "+", "*", "/", "%"]) // the next line goes on after one of these
const CLAUSES = new Set(["needs", "fails", "requires", "ensures", "where"])

/** The space between two tokens of one line. */
function gap(s, a, b, z) {
  const had = s.slice(a.end, b.start), x = s.slice(a.start, a.end), y = s.slice(b.start, b.end)
  if (a.kind === "text" || b.kind === "text" || a.kind === "raw" || b.kind === "raw") return had
  if (b.kind === "comment") return a.markup ? had && " " : had || " "
  if (b.kind === "close" && y === "/>") return " "
  if (a.kind === "tag" || a.kind === "attribute" || b.kind === "gt" || b.kind === "attribute" || b.kind === "equals" || a.kind === "equals") {
    return b.kind === "gt" || b.kind === "equals" || a.kind === "equals" ? "" : had && " "
  }
  if (b.kind === "tag" && SPACED.has(x)) return " "
  if (a.kind === "gt" || b.kind === "tag" || (a.kind === "close" && a.of.kind !== "{" && !"([".includes(a.of.kind))) return had && " "
  if (a.markup && a.kind === "open") return had && " "
  if (b.markup && b.kind === "close") return had && " "
  if (x === "{" && y === "}") return ""
  if (x === "{" || y === "}") return " "
  if (x === "(" || x === "[" || y === ")" || y === "]") return ""
  if (y === "," || y === ";" || (y === ":" && a.kind !== "operator")) return ""
  if (x === "," || x === ";" || x === ":") return " "
  if (SPACED.has(x) || SPACED.has(y)) return " "
  // Between two values; `-1` and `*` in an address keep what they have.
  if ("+-*/%".includes(y) && ["word", "string", "close"].includes(a.kind) && !["return", "in", "if", "else", "match", "break"].includes(x)) return " "
  if (y === "{" && b.kind === "open" && (a.kind === "word" || a.kind === "close")) return x === "}" && !had ? "" : " "
  if (x === "}" && b.kind === "word") return " "
  if ("+-*/%".includes(x) && z && ["word", "string", "close"].includes(z.kind) && !["return", "in", "if", "else", "match", "break"].includes(s.slice(z.start, z.end))) return " "
  return had && " "
}

/** CSS moves with its tag; a script keeps its lines, as a string in it may have some. */
function rawLines(text, name, indent) {
  const lines = text.trimEnd().split("\n"), inner = lines.slice(1)
  if (name !== "style") return lines.join("\n")
  const least = Math.min(...inner.filter((l) => l.trim()).map((l) => l.length - l.trimStart().length))
  return [lines[0], ...inner.map((l) => (l.trim() ? indent + l.slice(least) : ""))].join("\n")
}

/** The file laid out again, or null when it can't be read. */
function format(s, markup, unit = "    ") {
  s = s.replace(/\r\n/g, "\n")
  const { tokens, open, bad } = scan(s, markup)
  if (bad || open.length) return null
  // Text and what a tag holds are cut into lines, as the compiler does.
  const parts = []
  for (const t of tokens) {
    if (t.kind !== "text") { parts.push(t); continue }
    let start = t.start
    const lines = s.slice(t.start, t.end).split("\n")
    lines.forEach((l, i) => {
      const from = i ? start + l.length - l.trimStart().length : start, to = i + 1 < lines.length ? start + l.trimEnd().length : start + l.length
      if (to > from) parts.push({ kind: "text", start: from, end: to })
      start += l.length + 1
    })
  }
  const out = [], base = new Map() // opening token -> the indent of what it belongs to
  const stack = []
  let line = "", before = null, earlier = null, first = null, depth = 0, ended = false
  for (const t of parts) {
    const text = s.slice(t.start, t.end), between = before ? s.slice(before.end, t.start) : "\n"
    const fresh = !before || ended || between.includes("\n")
    ended = false
    if (fresh) {
      if (before) { out.push(line.trimEnd()); if ((between.match(/\n/g) || []).length > 1) out.push("") }
      const around = stack[stack.length - 1]
      let clause = false
      if (t.kind === "close") depth = base.get(t.of.token)
      else if (t.kind === "gt") depth = base.get(t.of.token)
      else {
        depth = around ? base.get(around) + 1 : 0
        const last = before && before.kind !== "comment" ? s.slice(before.start, before.end) : ""
        const code = !around || around.kind === "open"
        clause = code && t.kind === "word" && CLAUSES.has(text) && s[t.end] !== ":" && last !== "{" && last !== ","
        const goesOn = (before && before.kind === "operator" && CARRIES.has(last) && !(around && !s.slice(around.start, before.start).includes("\n"))) ||
          (t.kind === "operator" && (["&&", "||", "??"].includes(text) || (text === "." && /[a-z_]/.test(s[t.end] || "") && last !== "," && last !== "{" && last !== "(" && last !== "[")))
        if (code && t.kind !== "comment" && (goesOn || clause)) depth++
      }
      line = unit.repeat(depth) + text
      first = clause ? depth - 1 : depth
    } else if (t.kind === "raw" && text.includes("\n")) {
      const tag = stack[stack.length - 1]
      line += rawLines(text, s.slice(tag.start + 1, tag.end), unit.repeat(base.get(tag) + 1))
      ended = /\n\s*$/.test(text)
    } else line += gap(s, before, t, earlier) + text
    if (t.kind === "open" || t.kind === "tag") { base.set(t, first); stack.push(t) }
    else if (t.kind === "close") stack.pop()
    else if (t.kind === "gt" && VOID.has(t.of.name)) stack.pop()
    earlier = fresh ? null : before
    before = t
  }
  out.push(line.trimEnd())
  const done = out.join("\n").replace(/^\n+/, "").trimEnd() + "\n", bare = (x) => x.replace(/\s+/g, "")
  // White space is all that may change.
  return bare(done) === bare(s) ? done : null
}

module.exports = { scan, format, literalEnd }
