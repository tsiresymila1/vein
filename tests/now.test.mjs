// What the browser works out by itself while `vein dev` compiles: NOW_JS in vein/now.blood.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const file = readFileSync(new URL("../vein/now.blood", import.meta.url), "utf8")
const now = (0, eval)(file.slice(file.indexOf('NOW_JS: str = r#"') + 17, file.lastIndexOf('"#')))
const seen = new Map(Object.entries({ id: "7", "t.done": "false", name: 'Tom & "A"', price: "2.5", "todos.len()": "3", big: "9007199254740993", neg: "-7", zero: "0", ten: "10", a: "7", b: "007" }))

test("the same answers as Blood", () => {
  for (const [source, want] of [
    ["id * 4", "28"], ["\nid * (2 + 1) - 1 ", "20"], ["id / 2", "3"], ["neg / 2", "-3"], ["id % 4", "3"], ["price * 3.0", "7.5"], ["id * 1_000", "7000"],
    ['if id > 3 && !t.done { "many" } else { "few" }', "many"],
    ["if id < 3 { 1 } else if todos.len() == 3 { 2 } else { 3 }", "2"],
    ['if name == "Tom" || t.done { "a" } else { "b" }', "b"],
    ['if a == b { "same" } else { "different" }', "different"], ["neg - 1", "-8"],
    ['"<$id> $$5 ${id + 1} \\"x\\""', '<7> $5 8 "x"'], ['"$name"', 'Tom & "A"'],
  ]) assert.equal(now(source, seen), want, source)
})

test("no answer rather than a wrong one", () => {
  // How Blood writes 5.0, mixed types, a number too large for JavaScript, a comparison, an unknown name,
  // below zero, and two names that could be texts.
  for (const source of ["price * 2.0", "id * price", "big + 1", "id == 7", "other + 1", "id * 3 oops", "id / 0", '"open', "rate(id)", "zero - 1", 'if id < ten { "a" } else { "b" }'])
    assert.throws(() => now(source, seen), undefined, source)
})

test("functions, constants and flags", () => {
  const defs = [{ name: "weight", params: ["id"], source: "id * RATE" }, { name: "RATE", params: [], source: "3" }, { name: "size", params: ["n", "on"], source: 'if on && weight(n) > 20 { "big $n" } else { "small" }' }]
  assert.equal(now("weight(id + 1)", seen, defs), "24")
  assert.equal(now('"${weight(id)} at $RATE"', seen, defs), "21 at 3")
  assert.equal(now('"no. $big"', seen, defs), "no. 9007199254740993")
  assert.equal(now("size(id,!t.done)", seen, defs), "big 7")
  assert.equal(now("id > 3 && !t.done", seen, defs, "flag"), true)
  assert.equal(now("t.done", seen, defs, "flag"), false)
  assert.equal(now("f(id)", seen, [{ name: "f", params: ["n"], source: 'let m = n * 2\n    let text = "$m kg"\n    if m > 9 { text } else { "light" }' }]), "14 kg")
  assert.equal(now("r.0 + 1", new Map([["r.0", "4"]])), "5")
  for (const source of ["weight()", "weight(id", "weight(id, 2)", "t.done"]) assert.throws(() => now(source, seen, defs), undefined, source)
  assert.throws(() => now("id", seen, defs, "flag"))
})
