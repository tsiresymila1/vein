"use strict"
const test = require("node:test"), assert = require("node:assert")
const { format, scan } = require("../format")

const ugly = `namespace   app.x
pub fn page(a:i64,b :  Vec<str>)->html.Html{
let x=a+1
      let y = b.iter( ).map({ t=>t.trim()   })
  .filter({ t => !t.is_empty() })
  let s = "a  ,b"   // two  spaces


    <main class="a"   id="b">
    <button
    onClick={()=>{
    set(-1)
    }}
    >Go   <b>now</b> friend
    and more
    </button>
    <br/>
    {/* note */}
    {match x{
    1=><p>one</p>
    _ =>
    <p>other {x}</p>
    }}
    <style>
      a { color: red }
    </style>
    </main>
}`
const good = `namespace app.x
pub fn page(a: i64, b: Vec<str>) -> html.Html {
    let x = a + 1
    let y = b.iter().map({ t => t.trim() })
        .filter({ t => !t.is_empty() })
    let s = "a  ,b"   // two  spaces

    <main class="a" id="b">
        <button
            onClick={() => {
                set(-1)
            }}
        >Go   <b>now</b> friend
            and more
        </button>
        <br />
        {/* note */}
        {match x {
            1 => <p>one</p>
            _ =>
                <p>other {x}</p>
        }}
        <style>
            a { color: red }
        </style>
    </main>
}
`
test("a file is laid out", () => {
  assert.equal(format(ugly, true), good)
  assert.equal(format(good, true), good)
})
test("a file that can't be read stays as it is", () => {
  for (const s of ["fn a( {", "fn a() { <p>x</b> }", "fn a() { \"x }"]) assert.equal(format(s, true), null)
})
test("where a place is", () => {
  const where = (s) => scan(s, true).where
  assert.equal(where("fn a() { <p>Hel"), "text")
  assert.equal(where("fn a() { <p>{x."), "code")
  assert.equal(where("fn a() { <p cla"), "tag")
  assert.equal(where("fn a() { \"x"), "string")
  assert.equal(where("fn a() { a < b"), "code")
})
