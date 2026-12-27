// What can follow a dot: the type of the value before it, worked out from the text and from every
// signature that `blood show` knows. While someone types, the file rarely compiles, so the compiler
// can't be asked about the place itself.
"use strict"
const { execFile } = require("node:child_process")
const { scan } = require("./format")

const NUMBERS = new Set(["i8", "i16", "i32", "i64", "u8", "u16", "u32", "u64", "f32", "f64"])
const PLAIN = new Set(["str", "bool", ...NUMBERS])

/** Cuts `s` at the commas that are in no bracket. */
function split(s, by = ",") {
  const out = [""]
  let depth = 0
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if ("<([{".includes(c)) depth++
    else if (")]}".includes(c) || (c === ">" && s[i - 1] !== "-" && s[i - 1] !== "=")) depth--
    if (c === by && !depth) out.push("")
    else out[out.length - 1] += c
  }
  return out.map((x) => x.trim()).filter(Boolean)
}

/** `pub fn a.B.c<T: X>(mut v: Vec<T>, n: u64 = 1) -> T needs { .. }`: `{ generics, params: [{ name, type, optional }], result }`. */
function signatureOf(sig) {
  const head = /\bfn ([\w.#]+)/.exec(sig)
  if (!head) return null
  let i = head.index + head[0].length, generics = []
  const until = (open, close) => {
    const from = ++i
    for (let depth = 1; i < sig.length; i++) {
      if (sig[i] === open) depth++
      else if (sig[i] === close && !(close === ">" && "-=".includes(sig[i - 1])) && !--depth) break
    }
    return sig.slice(from, i++)
  }
  if (sig[i] === "<") generics = split(until("<", ">")).map((g) => /^\w+/.exec(g)?.[0]).filter(Boolean)
  if (sig[i] !== "(") return null
  const params = split(until("(", ")")).map((p) => {
    const m = /^(?:(?:mut|move|view) )*(?:r#)?(\w+)\s*:\s*([\s\S]*)$/.exec(p)
    return m && { name: m[1], type: split(m[2], "=")[0].replace(/ fails .*$/, ""), optional: split(m[2], "=").length > 1 && !m[2].includes("=>") }
  }).filter(Boolean)
  const rest = /^\s*->\s*([\s\S]*)$/.exec(sig.slice(i))
  return { generics, params, fails: /\sfails\b/.test(sig.slice(i)), result: rest ? rest[1].split(/\s(?:needs|fails|requires|ensures|where)\b|\s=\s/)[0].trim() : "()" }
}

/** `{ name, args }`; a list is a `Vec`, a tuple is named `(`. */
function parse(type) {
  type = (type || "").trim().replace(/^(?:(?:view|mut|move) )+/, "")
  if (type.startsWith("(") && type.endsWith(")")) return { name: "(", args: split(type.slice(1, -1)).map(parse) }
  if (type.startsWith("[")) return { name: "std.Vec", args: [parse(split(type.slice(1, -1), ";")[0])] }
  const m = /^([\w.]+)(?:<([\s\S]*)>)?$/.exec(type)
  return m ? { name: m[1], args: m[2] ? split(m[2]).map(parse) : [] } : { name: "", args: [] }
}
const none = { name: "", args: [] }
const print = (t) => t.name === "(" ? `(${t.args.map(print).join(", ")})` : t.name.replace(/^std\.(?=[A-Z])/, "") + (t.args.length ? `<${t.args.map(print).join(", ")}>` : "")

/** Finds what the names in `generics` stand for when `is` is given where `wants` is asked. */
function bind(wants, is, generics, found) {
  if (generics.includes(wants.name) && !wants.args.length) { if (is.name && !found[wants.name]) found[wants.name] = is }
  else wants.args.forEach((a, i) => { if (is.args[i]) bind(a, is.args[i], generics, found) })
}
const fill = (t, found) => found[t.name] || { name: t.name, args: t.args.map((a) => fill(a, found)) }

/** Every definition of a workspace, by name. */
class Index {
  constructor(root, env) { this.root = root; this.env = env; this.all = new Map(); this.below = new Map(); this.busy = null; this.again = false }

  /** Reads it anew. What was known stays until then, and when nothing compiles. */
  refresh() {
    if (this.busy) { this.again = true; return this.busy }
    this.busy = this.look().catch(() => {}).then(() => {
      this.busy = null
      if (this.again) { this.again = false; return this.refresh() }
    })
    return this.busy
  }
  show(...args) {
    return new Promise((done) => execFile("blood", ["show", "--json", ...args], { cwd: this.root, env: this.env, maxBuffer: 1 << 28 }, (_, out) => {
      try { const read = JSON.parse(out); done(read.items || [read]) } catch { done([]) }
    }))
  }
  async look() {
    const items = await this.show("--sig", "--docs", "*")
    if (items.length < 2) return
    // What a service offers is only in its source.
    const services = items.filter((i) => /^pub [\w ]*\bservice /.test(i.sig || "")).map((i) => i.name)
    for (const { name, text } of services.length ? await this.show(...services) : []) {
      let doc = []
      for (const l of (text || "").split("\n")) {
        const said = /^\s+\/\/\/ ?(.*)$/.exec(l), fn = /^\s+(?:pub )?fn (\w+)(.*)$/.exec(l) || /\{ fn (\w+)(.*?) \}?$/.exec(l)
        if (said) doc.push(said[1])
        else { if (fn) items.push({ name: `${name}.${fn[1]}`, sig: `pub fn ${name}.${fn[1]}${fn[2].replace(/;\s*$/, "")}`, doc: doc.join("\n") }); doc = [] }
      }
    }
    this.take(items)
  }
  take(items) {
    const all = new Map(), below = new Map()
    for (const { name, sig, doc, member_docs, text } of items) {
      if (!sig || !/^[\w.]+$/.test(name) || /^(?:impl|test)\b/.test(sig)) continue
      const priv = [...(text || "").matchAll(/^  priv (\w+):/gm)].map((m) => m[1])
      all.set(name, { name, sig, doc: doc || "", members: member_docs || [], priv })
      const dot = name.lastIndexOf("."), home = name.slice(0, dot)
      if (dot > 0) below.set(home, [...(below.get(home) || []), name.slice(dot + 1)])
    }
    // `std.sys.Fs.read_text` makes `std` have `sys`, though nothing is called `std.sys`.
    for (const home of [...below.keys()]) for (let at = home; at.includes(".");) {
      const dot = at.lastIndexOf("."), up = at.slice(0, dot), kids = below.get(up) || []
      if (!kids.includes(at.slice(dot + 1))) below.set(up, [...kids, at.slice(dot + 1)])
      at = up
    }
    this.all = all
    this.below = below
  }

  /** `t` as someone in `space` wrote it, with full names. */
  full(t, space, generics = []) {
    const args = t.args.map((a) => this.full(a, space, generics))
    if (!t.name || t.name === "(" || PLAIN.has(t.name) || generics.includes(t.name)) return { name: t.name, args }
    for (let at = space; at; at = at.includes(".") ? at.slice(0, at.lastIndexOf(".")) : "") if (this.all.has(`${at}.${t.name}`)) return { name: `${at}.${t.name}`, args }
    return { name: !t.name.includes(".") && this.all.has("std." + t.name) ? "std." + t.name : t.name, args }
  }
  /** A function by its full name, with the types in full. */
  fn(name) {
    const def = this.all.get(name), s = def && signatureOf(def.sig)
    if (!s) return null
    const space = name.slice(0, name.lastIndexOf("."))
    return { ...s, name, doc: def.doc, params: s.params.map((p) => ({ ...p, of: this.full(parse(p.type), space, s.generics) })), of: this.full(parse(s.result), space, s.generics) }
  }
  /** Where the methods of a type are. */
  homes(t) { return t.name === "str" ? ["std.text", "std.str"] : PLAIN.has(t.name) ? ["std." + t.name] : t.name === "std.Vec" ? ["std.Vec", "std.slice"] : t.name && t.name !== "(" ? [t.name] : [] }
  method(t, name) {
    for (const home of this.homes(t)) { const f = this.fn(`${home}.${name}`); if (f && f.params[0] && this.takes(f, t)) return f }
    return null
  }
  takes(f, t) { const p = f.params[0].of; return p.name === t.name || (f.generics.includes(p.name) && t.name !== "str") }
  members(t) {
    const def = this.all.get(t.name)
    if (!def || !/\bstruct\b/.test(def.sig)) return []
    const generics = split((/<(.*)>/.exec(def.sig) || [])[1] || "").map((g) => /^\w+/.exec(g)?.[0]), found = {}
    generics.forEach((g, i) => { if (t.args[i]) found[g] = t.args[i] })
    return def.members.map((m) => ({ name: m.name, doc: m.doc, priv: def.priv.includes(m.name), of: fill(this.full(parse(m.ty), t.name, generics), found) }))
  }
}

/** Reads one file, up to a place in it. `fields(name)` gives the fields of a struct that isn't in the index yet. */
class Reader {
  constructor(index, text, offset, markup, structs) {
    this.index = index
    this.text = text
    this.markup = markup
    this.structs = structs
    this.space = (/^namespace ([\w.]+)/m.exec(text) || [])[1] || ""
    const { tokens, where, open } = scan(text.slice(0, offset), markup)
    tokens.forEach((t, i) => { t.at = i })
    this.tokens = tokens
    this.offset = offset
    this.where = where
    this.open = open
    this.steps = 0
    this.later()
  }
  word(i) { const t = this.tokens[i]; return t ? this.text.slice(t.start, t.end) : "" }
  members(t) {
    const known = this.index.members(t)
    return known.length ? known : this.structs(t.name.split(".").pop()).map((m) => ({ name: m.name, doc: "", priv: false, of: this.index.full(parse(m.type), this.space) }))
  }
  /** The place of the token that opens the bracket closed at `i`. */
  opener(i) { const t = this.tokens[i].of && this.tokens[i].of.token; return t ? t.at : -1 }

  /** Where the value that ends with token `i` starts. */
  start(i) {
    for (;;) {
      const t = this.tokens[i], w = this.word(i)
      if (!t) return i + 1
      if (w === "?") { i--; continue }
      if (t.kind === "close") {
        if (t.markup || !")]}".includes(w)) return i
        const from = this.opener(i), before = this.tokens[from - 1]
        if (from < 0) return i
        // `f(..)`, `xs[..]` and `Todo { .. }` go on to the left; `(a + b)` doesn't.
        if (before && before.end === this.tokens[from].start && w !== "}" && (before.kind === "word" || before.kind === "close" || ["?", ">"].includes(this.word(from - 1)))) {
          i = from - 1
          if (this.word(i) === ">") for (let depth = 0; i >= 0; i--) { if (this.word(i) === ">") depth++; else if (this.word(i) === "<" && !--depth) { i--; break } }
          continue
        }
        if (w === "}" && before && before.kind === "word" && /^[A-Z]/.test(this.word(from - 1))) { i = from - 1; continue }
        // `xs.map { x => .. }`
        if (w === "}" && before && before.kind === "word" && this.word(from - 2) === "." && /^[a-z]/.test(this.word(from - 1))) { i = from - 1; continue }
        return from
      }
      if (t.kind !== "word" && t.kind !== "string") return i + 1
      if (this.word(i - 1) === "." && this.tokens[i - 2] && (["word", "string", "close"].includes(this.tokens[i - 2].kind) || this.word(i - 2) === "?")) { i -= 2; continue }
      return i
    }
  }
  /** The token that closes the bracket opened at `i`, or the end. */
  closer(i) {
    if (!this.ending) this.ending = new Map(this.tokens.filter((t) => t.kind === "close" && t.of).map((t) => [t.of.token, t.at]))
    return this.ending.get(this.tokens[i]) ?? this.tokens.length
  }

  /** The type of the value that starts with token `i` and ends with `last`. */
  value(i, last = this.tokens.length - 1) { const is = this.raw(i, last); return is.path ? none : is }
  /** The same, or `{ path }` for a namespace or a type. */
  raw(i, last) {
    if (++this.steps > 400) return none
    while (["mut", "move", "view"].includes(this.word(i))) i++
    const t = this.tokens[i], w = this.word(i)
    if (!t || i > last) return none
    if (w === "try") return { name: "std.Result", args: [this.value(i + 1, last)] }
    let is, types = [], failing = false // a call that `fails` keeps its Option past `?` and `??`
    if (t.kind === "string") { is = { name: w.startsWith("'") ? "u8" : t.made === "html" ? "html.Html" : t.made === "sql" ? "sql.Query" : "str", args: [] }; i++ }
    else if (t.kind === "tag") return { name: "html.Html", args: [] }
    else if (/^\d/.test(w)) {
      const float = this.word(i + 1) === "." && /^\d/.test(this.word(i + 2)), suffix = /[iuf]\d+$/.exec(w)
      is = { name: suffix ? suffix[0] : float ? "f64" : "i64", args: [] }
      i += float ? 3 : 1
    } else if (w === "true" || w === "false" || w === "!") return { name: "bool", args: [] }
    else if (w === "[") { is = { name: "std.Vec", args: [this.element(i)] }; i = this.closer(i) + 1 }
    else if (w === "(") {
      const end = this.closer(i), parts = this.args(i)
      is = parts.length > 1 ? { name: "(", args: parts.map(([a, b]) => this.value(a, b)) } : this.value(i + 1, end - 1)
      i = end + 1
    } else if (w === "if" || w === "match") {
      let k = i + 1
      while (k <= last && !(this.word(k) === "{" && this.tokens[k].kind === "open" && !/^[A-Z]/.test(this.word(k - 1)))) k++
      return w === "if" ? this.tail(k, this.closer(k)) : none
    } else if (t.kind === "word") { is = this.local(w, i) || this.under("", w); i++ }
    else return none

    for (; i <= last; ) {
      const op = this.word(i)
      if (is.path) {
        if (op === "." && this.tokens[i + 1]?.kind === "word") { is = this.under(is.path, this.word(i + 1)); i += 2; continue }
        if (op === "<") { const from = i; for (let depth = 0; i <= last; i++) { if (this.word(i) === "<") depth++; else if (this.word(i) === ">" && !--depth) { i++; break } } types = this.given_types(from, i); continue }
        if (op === "(") { const f = this.callee(is.path); failing = !!f && f.fails; is = this.call(f, null, i, types); i = this.closer(i) + 1; continue }
        if (op === "{" && /^[A-Z]/.test(is.path.split(".").pop())) { is = this.index.full({ name: is.path, args: [] }, this.space); i = this.closer(i) + 1; continue }
        return is
      }
      if (op === "?") { if (failing) failing = false; else if (is.name === "std.Option" || is.name === "std.Result") is = is.args[0] || none; i++; continue }
      if (op === "??") { return !failing && is.name === "std.Option" || !failing && is.name === "std.Result" ? is.args[0] || none : is }
      if (op === "[") {
        const range = this.tokens.slice(i, this.closer(i)).some((x) => this.text.slice(x.start, x.end).startsWith(".."))
        is = range ? is : is.name === "std.Vec" ? is.args[0] || none : is.name === "std.Map" ? is.args[1] || none : none
        i = this.closer(i) + 1
        continue
      }
      if (op === "." && this.tokens[i + 1]) {
        const name = this.word(i + 1), next = this.word(i + 2)
        if (i + 2 <= last && (next === "(" || next === "{" || next === "<")) {
          const f = name === "clone" || name === "to_owned" ? null : this.index.method(is, name)
          let k = i + 2
          if (next === "<") while (k < last && this.word(k) !== "(") k++
          if (name !== "clone" && name !== "to_owned") is = f ? this.call(f, is, k, this.given_types(i + 2, k)) : none
          failing = !!f && f.fails
          i = this.closer(k) + 1
          continue
        }
        failing = false
        if (is.name === "(" && /^\d+$/.test(name)) is = is.args[+name] || none
        else is = this.members(is).find((m) => m.name === name)?.of || none
        i += 2
        continue
      }
      if (["==", "!=", "<", ">", "<=", ">=", "&&", "||", "is", "in"].includes(op)) return { name: "bool", args: [] }
      if (op === "..") return { name: "range", args: [{ name: is.name || "i64", args: [] }] }
      if (op === "..=") return { name: "range", args: [{ name: is.name || "i64", args: [] }] }
      return is
    }
    return is
  }
  /** `a.b`, a namespace, a type, or a constant's value. */
  under(path, name) {
    const at = path ? `${path}.${name}` : name, def = this.index.all.get(at) || this.index.all.get(this.index.full({ name: at, args: [] }, this.space).name)
    const constant = def && /\bconst\b[^:]*:\s*([^=]+)/.exec(def.sig)
    if (constant) return this.index.full(parse(constant[1]), def.name.slice(0, def.name.lastIndexOf(".")))
    const type = this.index.all.get(this.index.full({ name: path, args: [] }, this.space).name)
    if (type && /\benum\b/.test(type.sig) && type.members.some((m) => m.name === name)) return { name: type.name, args: [] }
    return { path: at }
  }
  callee(path) {
    return this.index.fn(path) || this.index.fn(`${this.space}.${path}`) || this.index.fn(this.index.full({ name: path.slice(0, Math.max(path.lastIndexOf("."), 0)), args: [] }, this.space).name + path.slice(path.lastIndexOf("."))) ||
      this.index.fn("vein." + path) || this.here(path)
  }
  /** A function of this file that hasn't been compiled yet. */
  here(path) {
    const at = new RegExp(`^(?:pub |priv )?fn ${path.replace(/\./g, "\\.")}\\b[^\\n]*`, "m").exec(this.text), s = at && signatureOf(at[0].replace(/\s*\{[^{}]*$/, ""))
    return s && { ...s, name: path, params: s.params.map((p) => ({ ...p, of: this.index.full(parse(p.type), this.space, s.generics) })), of: this.index.full(parse(s.result), this.space, s.generics) }
  }
  /** The arguments between brackets: `[[first, last]]`. */
  args(open) {
    const end = this.closer(open), out = []
    let from = open + 1
    for (let i = open + 1; i < end; i++) {
      if (this.word(i) === "," ) { out.push([from, i - 1]); from = i + 1 }
      else if (this.tokens[i].kind === "open") i = this.closer(i)
    }
    if (from < end) out.push([from, end - 1])
    return out
  }
  /** The types in `f<A, B>`, whose `<` is token `from`. */
  given_types(from, to) {
    if (this.word(from) !== "<" || !this.tokens[to - 1]) return []
    return split(this.text.slice(this.tokens[from].end, this.tokens[to - 1].start)).map((t) => this.index.full(parse(t), this.space))
  }
  call(f, self, open, types = []) {
    if (!f) return none
    // `Todo(..)`, a variant or a type.
    const found = {}, given = this.word(open) === "(" ? this.args(open) : []
    types.forEach((t, i) => { if (f.generics[i]) found[f.generics[i]] = t })
    if (self) bind(f.params[0].of, self, f.generics, found)
    if (f.generics.length) f.params.slice(self ? 1 : 0).forEach((p, i) => { if (given[i] && !/->|=>/.test(p.type)) bind(p.of, this.value(...given[i]), f.generics, found) })
    // `T -> U`: the type of what the closure gives.
    if (f.generics.length) f.params.slice(self ? 1 : 0).forEach((p, i) => {
      const gives = /->\s*(\w+)$/.exec(p.type), at = given[i]
      if (gives && at && f.generics.includes(gives[1]) && !found[gives[1]]) {
        let arrow = at[0]
        while (arrow <= at[1] && this.word(arrow) !== "=>") arrow++
        const is = this.value(arrow + 1, this.word(at[0]) === "{" ? this.closer(at[0]) - 1 : at[1])
        if (is.name) found[gives[1]] = is
      }
    })
    return fill(f.of, found)
  }
  element(open) {
    const end = this.closer(open)
    if (open + 1 >= end) return none
    // `[p.name for p in all]`: the name comes after its use.
    for (let i = open + 1; i < end; i++) if (this.word(i) === "for" && this.tokens[i + 1]) {
      const name = this.word(i + 1), was = this.also
      this.also = { ...was, [name]: this.each(this.value(i + 3, end - 1)) }
      const is = this.value(open + 1, i - 1)
      this.also = was
      return is
    }
    return this.value(...(this.args(open)[0] || [0, -1]))
  }
  /** The value of a block: its last statement, when that is a plain one. */
  tail(open, end) {
    let i = open + 1
    for (let k = open + 1; k < end; k++) {
      if (this.tokens[k].kind === "open") k = this.closer(k)
      if (this.tokens[k + 1] && k + 1 < end && this.text.slice(this.tokens[k].end, this.tokens[k + 1].start).includes("\n") && this.word(k + 1) !== ".") i = k + 1
    }
    return i < end ? this.value(i, end - 1) : none
  }
  /** What a loop over a value gives. */
  each(t) { return t.name === "std.Vec" || t.name === "range" || t.name === "std.Set" ? t.args[0] || none : none }

  /** Whether token `i` is inside what `open` opens, seen from `from`. */
  covers(open, from) { const end = this.closer(open); return open < from && end >= from }

  /** `[p.| for p in all]`: the loop that comes after the place itself. */
  later() {
    const at = [...this.open].reverse().find((o) => o.kind !== "(" && !(o.kind === "{" && !o.markup)), next = /^[^\n]*?\bfor (?:mut |move )?(\([^)]*\)|\w+) in ([^\n]+)/.exec(this.text.slice(this.offset, this.offset + 400))
    if (!at || at.kind !== "[" || !next) return
    const line = `${this.text.slice(0, at.token.end)} ${next[2]}`, there = new Reader(this.index, line, line.length, this.markup, this.structs)
    const closes = there.tokens.findIndex((t) => t.kind === "close" && t.of.token.at === at.token.at), item = there.each(there.value(at.token.at + 1, (closes < 0 ? there.tokens.length : closes) - 1))
    this.also = {}
    ;(next[1].match(/\w+/g) || []).forEach((n, i) => { this.also[n] = next[1].startsWith("(") ? item.args[i] || none : item })
  }

  /** The type of the local `name`, seen from token `from`; null when there is none. */
  local(name, from) {
    if (this.also && this.also[name]) return this.also[name]
    for (const found of this.locals(from)) if (found.name === name) return found.of()
    return null
  }
  /** The names in scope at token `from`, the nearest first: `[{ name, of }]`. */
  *locals(from) {
    // Blocks that ended before `from` keep their names to themselves.
    for (let i = from - 1; i >= 0; i--) {
      const t = this.tokens[i], w = this.word(i)
      if (t.kind === "close" && t.of && t.of.token) { const o = this.opener(i); if (o >= 0 && t.of.kind !== "tag") { yield* this.heads(o, from, true); i = o } continue }
      if (t.kind === "open") yield* this.heads(i, from, false)
      if (w === "let") yield* this.bound(i, from)
      // A function's own parameters are the last names it can see.
      if (w === "fn" && t.kind === "word") return
    }
  }
  /** Names that a bracket at `open` brings along; `over` when it closed before `from`. */
  *heads(open, from, over) {
    const w = this.word(open)
    if (w === "(" && over) {
      // The parameters of the function around: `fn name<T>(a: T, ..)`.
      let k = open - 1
      if (this.word(k) === ">") for (let depth = 0; k >= 0; k--) { if (this.word(k) === ">") depth++; else if (this.word(k) === "<" && !--depth) { k--; break } }
      while (k > 0 && (this.word(k) === "." || (this.tokens[k].kind === "word" && this.word(k) !== "fn"))) k--
      if (this.word(k) === "fn" || this.word(k) === "layer") yield* this.params(open)
      return
    }
    if (over) return
    // `{ x => ..`, `(e => ..`, `{ (a, b) => ..`: a closure around `from`.
    for (const [a] of w === "(" ? this.args(open) : [[open + 1]]) {
      let k = a, names = []
      while (["mut", "move"].includes(this.word(k))) k++
      if (this.word(k) === "(") { const end = this.closer(k); for (let j = k + 1; j < end; j++) if (this.tokens[j].kind === "word" && !["mut", "move"].includes(this.word(j)) && [",", "(", "mut", "move"].includes(this.word(j - 1))) names.push(j); k = end + 1 }
      else if (this.tokens[k]?.kind === "word") { names = [k]; k++; while (this.word(k) === "," && this.tokens[k + 1]?.kind === "word") { names.push(k + 1); k += 2 } }
      if (this.word(k) === "->") while (k < from && this.word(k) !== "=>") k++
      if (this.word(k) !== "=>" || k >= from) continue
      for (const [n, j] of names.entries()) yield { name: this.word(j), of: () => this.word(j + 1) === ":" ? this.annotated(j + 2) : this.given(open, a, n) }
    }
    if (w !== "{") return
    // The line that leads to this block: `for x in xs {`, `if a is .Some(b) {`, `match a {`.
    for (let k = open - 1; k >= 0; k--) {
      const t = this.tokens[k], x = this.word(k)
      if (t.kind === "close" && t.of?.token) { k = this.opener(k); continue }
      if (t.kind === "open" || x === ";" || x === "let" || x === "fn") break
      if (x === "for") {
        let at = k + 1
        const names = []
        for (; at < open && this.word(at) !== "in"; at++) if (this.tokens[at].kind === "word") names.push(this.word(at))
        const item = () => this.each(this.value(at + 1, open - 1))
        for (const [n, name] of names.entries()) yield { name, of: () => names.length > 1 ? item().args[n] || none : item() }
        break
      }
      if (x === "is") yield* this.variant(k + 1, () => this.value(this.start(k - 1), k - 1))
      if (x === "if" || x === "while") break
    }
    // `.Some(x) =>` in a match: the arm nearest to `from`.
    for (let k = from - 1; k > open; k--) {
      if (this.tokens[k].kind === "close" && this.tokens[k].of?.token) { const o = this.opener(k); if (this.word(k + 1) !== "=>") k = o; else if (this.word(o - 2) === ".") { yield* this.variant(o - 2, () => this.matched(open)); break } }
    }
  }
  matched(open) { for (let k = open - 1; k >= 0; k--) { if (this.word(k) === "match") return this.value(k + 1, open - 1); if (this.tokens[k].kind === "close" && this.tokens[k].of?.token) k = this.opener(k) } return none }
  /** `.Some(x)` at token `i`. */
  *variant(i, of) {
    if (this.word(i) !== "." || this.word(i + 2) !== "(") return
    const which = this.word(i + 1), names = this.args(i + 2).map(([a]) => this.word(a) === "mut" || this.word(a) === "move" ? this.word(a + 1) : this.word(a))
    for (const [n, name] of names.entries()) if (/^[a-z_]\w*$/.test(name)) yield { name, of: () => {
      const t = of()
      if (which === "Some" || which === "Ok") return t.args[0] || none
      if (which === "Err") return t.args[1] || none
      const m = this.index.all.get(t.name)?.members.find((x) => x.name === which)
      return m && m.ty ? this.index.full(parse(split(m.ty.slice(1, -1))[n]?.replace(/^\w+:\s*/, "")), t.name) : none
    } }
  }
  *params(open) {
    for (const [a] of this.args(open)) {
      let k = a
      while (["mut", "move", "view"].includes(this.word(k))) k++
      if (this.tokens[k]?.kind === "word" && this.word(k + 1) === ":") yield { name: this.word(k), of: () => this.annotated(k + 2) }
    }
  }
  /** The type written from token `i` on. */
  annotated(i) {
    const from = this.tokens[i]?.start
    if (from === undefined) return none
    let depth = 0, k = i
    for (; k < this.tokens.length; k++) {
      const w = this.word(k)
      if (w === "<" || this.tokens[k].kind === "open") { if (w === "{") break; depth++ }
      else if (w === ">" || this.tokens[k].kind === "close") { if (--depth < 0) break }
      else if (!depth && [",", "=", "=>"].includes(w)) break
    }
    return this.index.full(parse(this.text.slice(from, this.tokens[k - 1].end)), this.space)
  }
  /** `let a = ..`, `let (a, b) = ..`, `let .Some(a) = ..`, `let a: T`. */
  *bound(i, from) {
    let k = i + 1
    if (this.word(k) === "mut") k++
    let eq = k
    while (eq < from && this.word(eq) !== "=") eq = this.tokens[eq].kind === "open" ? this.closer(eq) + 1 : eq + 1
    if (eq >= from) { if (this.word(k + 1) === ":" && this.tokens[k].kind === "word") yield { name: this.word(k), of: () => this.annotated(k + 2) }; return }
    // Its own value doesn't see it.
    const value = () => this.value(eq + 1, Math.max(this.ends(eq + 1, from), eq + 1))
    if (this.ends(eq + 1, from) >= from - 1 && !this.text.slice(this.tokens[eq].end, this.tokens[from]?.start ?? this.text.length).includes("\n")) return
    if (this.word(k) === ".") { yield* this.variant(k, value); return }
    if (this.word(k) === "(" || this.word(k) === "[") {
      for (const [n, [a]] of this.args(k).entries()) yield { name: this.word(a), of: () => { const t = value(); return t.name === "vein.State" ? (n ? none : t.args[0] || none) : t.args[n] || none } }
    } else yield { name: this.word(k), of: () => this.word(k + 1) === ":" ? this.annotated(k + 2) : value() }
  }
  /** The last token of the statement that starts at `i`. */
  ends(i, from) {
    for (let k = i; k < from; k++) {
      if (this.tokens[k].kind === "open" || this.tokens[k].kind === "tag") { k = this.closer(k); if (k >= from) return from - 1 }
      const next = this.tokens[k + 1]
      if (this.word(k + 1) === ";") return k
      if (next && this.text.slice(this.tokens[k].end, next.start).includes("\n") && this.word(k + 1) !== "." && !["=", "??", "&&", "||", "+"].includes(this.word(k))) return k
    }
    return from - 1
  }
  /** The type of a closure's `n`th name, from the function that takes the closure as the argument at `a`. */
  given(open, a, n) {
    const before = this.tokens[open - 1]
    if (before && before.kind === "equals") return { name: "vein.Event", args: [] }
    let call = open, at = this.word(open) === "(" ? this.args(open).findIndex(([x]) => x === a) : 0
    if (this.word(open) === "{") {
      if (this.word(open - 1) === "(" || this.word(open - 1) === ",") {
        for (call = open - 1; call >= 0 && this.word(call) !== "("; call--) if (this.tokens[call].kind === "close") call = this.opener(call)
        at = this.args(call).findIndex(([x]) => x === open)
      } else if (this.word(open - 1) === ")") { call = this.opener(open - 1); at = this.args(call).length }
    }
    const last = this.word(call) === "(" || call === open ? call - 1 : call
    if (last < 0 || this.tokens[last].kind !== "word") return none
    const from = this.start(last)
    let f, self = null
    if (from < last) {
      const on = this.raw(from, last - 2)
      if (on.path) f = this.callee(`${on.path}.${this.word(last)}`)
      else { self = on; f = this.index.method(on, this.word(last)) }
    } else {
      f = this.callee(this.word(last))
      // `set_n(n => n + 1)`
      if (!f && /^set_/.test(this.word(last))) return this.local(this.word(last).slice(4), last) || none
    }
    const p = f && f.params[at + (self ? 1 : 0)]
    if (!p) return none
    const takes = /^\|(.*?)\|/.exec(p.type) || /^\((.*?)\)\s*->/.exec(p.type) || /^(.*?)\s*->/.exec(p.type), found = {}
    if (!takes) return none
    if (self) bind(f.params[0].of, self, f.generics, found)
    else if (this.word(call) === "(" && f.generics.length) this.args(call).forEach((x, i) => { if (i < at && f.params[i]) bind(f.params[i].of, this.value(...x), f.generics, found) })
    return fill(this.index.full(parse(split(takes[1])[n]), f.name, f.generics), found)
  }

  /** What stands before the dot at the end: a type or `{ path }`, and the name that has been started. */
  before() {
    let i = this.tokens.length - 1
    if (this.tokens[i]?.kind === "word" && this.tokens[i].end === this.offset) i--
    if (this.word(i) !== "." || i < 1) return null
    const from = this.start(i - 1)
    return from > i - 1 ? null : this.raw(from, i - 1)
  }

  /** `[{ label, detail, doc, kind, insert }]` for what may come after the dot, or null when it isn't known. */
  after() {
    const on = this.before(), out = new Map()
    if (!on || (!on.path && !on.name)) return null
    const add = (label, detail, doc, kind, insert) => { if (!out.has(label)) out.set(label, { label, detail, doc, kind, insert: insert || label }) }
    if (!on.path) {
      if (on.name === "(") on.args.forEach((a, i) => add(String(i), print(a), "", "property"))
      const own = on.name.startsWith(this.space + ".")
      for (const m of this.members(on)) if (own || !m.priv) add(m.name, print(m.of), m.doc, "property")
      for (const home of this.index.homes(on)) for (const name of this.index.below.get(home) || []) {
        const def = this.index.all.get(`${home}.${name}`), f = def && /^pub /.test(def.sig) || own ? this.index.fn(`${home}.${name}`) : null
        if (f && f.params[0] && this.index.takes(f, on)) add(name, short(f, true), def.doc, "function", called(name, f.params.slice(1)))
      }
      if (on.name === "str") add("to_owned", "() -> str", "A `str` of its own.", "function", "to_owned()")
      if (on.name !== "html.Html") add("clone", "() -> " + print(on), "A copy of the value.", "function", "clone()")
      return [...out.values()]
    }
    const home = this.index.below.has(on.path) || this.index.all.has(on.path) ? on.path : this.index.full({ name: on.path, args: [] }, this.space).name, own = home === this.space || home.startsWith(this.space + ".")
    const type = this.index.all.get(home)
    if (type && /\benum\b/.test(type.sig)) for (const m of type.members) add(m.name, m.ty || type.name, m.doc, "constant", m.ty && m.ty.startsWith("(") ? `${m.name}(\${1})` : m.name)
    for (const name of this.index.below.get(home) || []) {
      const def = this.index.all.get(`${home}.${name}`)
      if (def && !own && !/^pub /.test(def.sig)) continue
      const f = def && this.index.fn(def.name)
      if (f) { add(name, short(f), def.doc, "function", called(name, f.params)) }
      else if (!def || !/^(?:pub |priv )?(?:impl|test)\b/.test(def.sig)) add(name, def ? def.sig.replace(/\s*=.*$/, "") : "namespace", def ? def.doc : "", !def ? "type" : /\bconst\b/.test(def.sig) ? "constant" : "type")
    }
    return out.size ? [...out.values()] : null
  }

  /** Names that can start a value here. */
  names() {
    const out = new Map(), add = (label, detail, doc, kind, insert) => { if (label && !out.has(label)) out.set(label, { label, detail, doc, kind, insert: insert || label }) }
    const from = this.tokens.length - 1
    for (const l of this.locals(from)) if (l.name !== "_" && /^[a-z_]\w*$/i.test(l.name)) { this.steps = 0; const t = l.of(); add(l.name, t && !t.path && t.name ? print(t) : "", "", "property") }
    for (const name of this.index.below.get(this.space) || []) {
      const def = this.index.all.get(`${this.space}.${name}`), f = def && this.index.fn(def.name)
      if (def && !/^(?:pub |priv )?(?:layer|impl|test)\b/.test(def.sig)) add(name, f ? short(f) : def.sig, def.doc, f ? "function" : /\bconst\b/.test(def.sig) ? "constant" : "type", f ? called(name, f.params) : name)
    }
    for (const home of this.index.below.keys()) if (!home.includes(".")) add(home, "namespace", "", "type")
    for (const w of "let if else match for in return fail provide try catch true false break continue".split(" ")) add(w, "", "", "keyword")
    return [...out.values()]
  }
}
const short = (f, method) => `(${f.params.slice(method ? 1 : 0).map((p) => `${p.name}: ${p.type}`).join(", ")})` + (f.result === "()" ? "" : ` -> ${f.result}`)
const called = (name, params) => `${name}(${params.filter((p) => !p.optional).map((p, i) => `\${${i + 1}:${p.name}}`).join(", ")})`

module.exports = { Index, Reader, print }
