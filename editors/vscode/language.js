// What to offer at a place in a .bloodx file. No VS Code in here, so `node --test` can run it.
"use strict"

const HOOKS = {
  use_state: ["let (${1:value}, set_${1:value}) = use_state(${2:0})", "A value the component keeps, and its setter."],
  use_effect: ["use_effect(() => $1, [$2])", "Runs in the browser after the first render, and again when a dependency changes."],
  use_ref: ["use_ref(${1:0})", "A value kept between renders that doesn't cause one."],
  use_context: ["use_context(\"${1:name}\", ${2:\"\"})", "The value of the nearest <vein.Context> with this name."],
  use_pending: ["use_pending()", "Whether a page or an action is on its way."],
  use_interval: ["use_interval(${1:1000}, () => $2)", "Runs every so many milliseconds while the component is on the page."],
  use_fetch: ["use_fetch(\"$1\")", "The text at a URL; None until it has arrived."],
  use_pathname: ["use_pathname()", "The page's path."],
  use_search_param: ["use_search_param(\"${1:name}\")", "?name=value of the page."],
}
const EVENTS = ["onClick", "onInput", "onChange", "onSubmit", "onKeyDown", "onKeyUp", "onFocus", "onBlur", "onMouseEnter", "onMouseLeave"]
const FOR_ALL = ["id", "class", "style", "title", "hidden", "key", "role", "tabindex", "aria-label"]
const ATTRIBUTES = {
  a: ["href", "target", "rel", "download"], img: ["src", "alt", "width", "height", "loading"], form: ["action", "method", "enctype"],
  input: ["name", "type", "value", "placeholder", "checked", "required", "disabled", "min", "max", "maxlength", "autocomplete"],
  button: ["type", "name", "value", "disabled"], textarea: ["name", "rows", "placeholder", "required", "maxlength"],
  select: ["name", "required", "disabled"], option: ["value", "selected"], label: ["for"], link: ["rel", "href"],
  script: ["src", "type", "defer"], meta: ["name", "content"], html: ["lang"], video: ["src", "controls", "poster"], iframe: ["src", "title"],
}
const TAGS = "a article aside button code div em footer form h1 h2 h3 header img input label li main nav ol option p pre section select small span strong table tbody td textarea th thead tr ul video".split(" ")
const FLAGS = new Set(["hidden", "checked", "required", "disabled", "download", "defer", "selected", "controls"])

/** The opening tag the cursor is in: its name and the attributes before the cursor, or null. */
function openTag(before) {
  // Walk forward from the last thousand characters, so a `>` in a string or in braces is skipped.
  const text = before.slice(-4000)
  for (let from = text.lastIndexOf("<"); from >= 0; from = from ? text.lastIndexOf("<", from - 1) : -1) {
    const name = /^<([A-Za-z][\w.-]*)(?=[\s/])/.exec(text.slice(from))
    if (!name) continue
    let depth = 0, quote = false, open = true, i = from + name[0].length
    for (; i < text.length; i++) {
      const c = text[i]
      if (quote) { if (c === "\\") i++; else if (c === '"') quote = false } else if (c === '"') quote = true
      else if (c === "{") depth++
      else if (c === "}") { if (--depth < 0) { open = false; break } }
      else if (c === ">" && depth === 0) { open = false; break }
    }
    if (open) return { name: name[1], inside: quote || depth > 0, used: [...text.slice(from).matchAll(/\s([\w-]+)(?==|\s)/g)].map((m) => m[1]) }
  }
  return null
}

const namespaceOf = (text) => (/^namespace\s+([\w.]+)/m.exec(text) || [])[1] || ""
const isClient = (text) => text.trimStart().startsWith('"use client"')

/** The component a tag names: in this file's namespace for a bare name. */
function componentOf(tag, text, symbols) {
  const full = tag.includes(".") ? tag : `${namespaceOf(text)}.${tag}`
  return symbols.components.find((c) => c.name === full)
}
const signature = (s) => `(${s.props.map((p) => `${p.name}: ${p.type}${p.required ? "" : "?"}`).join(", ")})`
// `string` is what a component in TypeScript says.
const attribute = (p, n) => p.type === "str" || p.type === "string" ? `${p.name}="$${n}"` : `${p.name}={$${n}}`

/** `[{ label, insert, detail, doc, kind }]`; `insert` is a snippet. */
function complete(text, offset, symbols) {
  const before = text.slice(0, offset), out = []
  const add = (label, insert, detail, doc, kind) => out.push({ label, insert, detail, doc, kind })

  // `action.todos.` and `to.blog.`
  const path = /(?:^|[^\w.])(action|to)\.([\w.]*)$/.exec(before)
  if (path) {
    const had = path[2].slice(0, path[2].lastIndexOf(".") + 1)
    // An action takes its form by itself; called from a component it takes named values.
    for (const s of path[1] === "to" ? symbols.links : symbols.actions) {
      if (!s.name.startsWith(had)) continue
      const call = path[1] === "to" ? `(${s.props.map((p, i) => `\${${i + 1}:${p.name}}`).join(", ")})` : ""
      add(s.name.slice(had.length), s.name.slice(had.length) + call, path[1] === "to" ? "link " + signature(s) : "action", s.doc, "function")
    }
    return out
  }

  // `<Card`, `<app.parts.`
  const tag = /<([\w.]*)$/.exec(before)
  if (tag) {
    const here = namespaceOf(text) + ".", typed = tag[1], had = typed.slice(0, typed.lastIndexOf(".") + 1)
    for (const c of symbols.components) {
      const name = c.name.startsWith(here) && !c.name.slice(here.length).includes(".") ? c.name.slice(here.length) : c.name
      if (!name.startsWith(had)) continue
      let n = 0
      const kids = c.props.some((p) => p.name === "children")
      const props = c.props.filter((p) => p.required && p.name !== "children").map((p) => " " + attribute(p, ++n)).join("")
      const start = name.slice(had.length)
      add(start, start + props + (kids ? `>$0</${name}>` : " />"), signature(c), c.doc, "component")
    }
    if (!had) for (const t of TAGS) add(t, ["img", "input"].includes(t) ? `${t} $0/>` : `${t}>$0</${t}>`, "element", "", "element")
    return out
  }

  const open = openTag(before)
  if (open && !open.inside) {
    if (!/\s[\w-]*$/.test(before)) return out
    const component = componentOf(open.name, text, symbols)
    if (component) {
      for (const p of component.props) if (p.name !== "children" && !open.used.includes(p.name)) add(p.name, attribute(p, 1), p.type + (p.required ? "" : ", optional"), "", "property")
      return out
    }
    if (/^[a-z][\w-]*$/.test(open.name)) {
      for (const a of [...(ATTRIBUTES[open.name] || []), ...FOR_ALL]) {
        if (!open.used.includes(a)) add(a, FLAGS.has(a) ? a : a === "key" || (a === "action" && open.name === "form") ? `${a}={$1}` : `${a}="$1"`, "attribute", "", "property")
      }
      if (isClient(text)) for (const e of EVENTS) if (!open.used.includes(e)) add(e, `${e}={${["onInput", "onChange", "onKeyDown", "onKeyUp"].includes(e) ? "e" : "()"} => $1}`, "event", "", "event")
    }
    return out
  }

  if (isClient(text) && /(?:^|[^\w."])[a-z]\w*$/.test(before)) for (const [name, [insert, doc]] of Object.entries(HOOKS)) add(name, insert, "hook", doc, "function")
  return out
}

/** What the word at `offset` names: `{ symbol, start, end }`, or null. */
function symbolAt(text, offset, symbols) {
  let start = offset, end = offset
  while (start > 0 && /[\w.]/.test(text[start - 1])) start--
  while (end < text.length && /[\w.]/.test(text[end])) end++
  const word = text.slice(start, end)
  if (!word) return null
  let symbol
  if (word.startsWith("action.")) symbol = symbols.actions.find((a) => a.name === word.slice(7))
  else if (text[start - 1] === "<" || text.slice(start - 2, start) === "</") symbol = componentOf(word, text, symbols)
  return symbol ? { symbol, start, end } : null
}

/** Reads `vein check`: `[{ file, line, column, message }]`, lines and columns from 1. */
function problems(output) {
  const out = []
  let message = ""
  for (const line of output.replace(/\x1b\[[0-9;]*m/g, "").split("\n")) {
    const place = /^\s*--> (.+?):(\d+)(?::(\d+))?$/.exec(line)
    if (place) {
      // Only the first place belongs to a message; later ones explain it.
      if (message) out.push({ file: place[1], line: +place[2], column: +(place[3] || 1), message })
      message = ""
      continue
    }
    const hint = /^\s+hint: (.*)$/.exec(line)
    if (hint && out.length) { out[out.length - 1].message += "\n" + hint[1]; continue }
    const refused = /^\[\w+\] rejected [\w-]+: (.*)$/.exec(line)
    if (refused) { message = refused[1].replace(/ (?:\([^()]*\) )?at \S+:\d+:\d+(?: \(expr \d+\))?$/, ""); continue }
    const own = /^([^\s:][^:]*\.bloodx?):(?:(\d+):)?(?:(\d+):)? (.+)$/.exec(line)
    if (own) out.push({ file: own[1], line: +(own[2] || 1), column: +(own[3] || 1), message: own[4] })
  }
  return out
}

/** What puts `vein` and Blood on a computer, with the person's consent. */
const INSTALL = "curl -fsSL https://veinjs.vercel.app/install.sh | sh"

module.exports = { INSTALL, complete, symbolAt, problems, signature, HOOKS, TAGS }
