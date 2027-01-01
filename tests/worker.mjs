// Runs the Workers that tests/worker.sh built, without Cloudflare: node tests/worker.mjs FOLDER
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { pathToFileURL } from "node:url";

const root = process.argv[2] ?? process.env.APP;
const dir = path.join(root, "edge/web/.vein/worker");

async function load(dir) {
  // Node.js has another way to import WebAssembly than Workers.
  const line = 'import app from "./server.wasm";';
  const script = fs.readFileSync(path.join(dir, "index.js"), "utf8");
  assert.ok(script.includes(line));
  const local = path.join(dir, "node.mjs");
  fs.writeFileSync(local, script.replace(line, 'import fs from "node:fs";\nconst app = new WebAssembly.Module(fs.readFileSync(new URL("./server.wasm", import.meta.url)));'));
  const made = await import(pathToFileURL(local));
  fs.rmSync(local);
  return made;
}

const worker = (await load(dir)).default;
const env = { GREETING: "hi $you \"é\"", ASSETS: {} };
const ask = (to, init) => worker.fetch(new Request(`https://edge.test${to}`, init), env);
const form = (origin) => ({ method: "POST", headers: { origin, "content-type": "application/x-www-form-urlencoded" }, body: "n=4" });

/** Other services: what they were asked, and what they say. */
const asked = [];
const others = {};
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  asked.push(`${init.method} ${u.pathname}`);
  await new Promise((r) => setTimeout(r, 5));
  if (u.pathname === "/down") throw new TypeError("connection refused");
  const body = init.body ? new TextDecoder().decode(init.body) : "";
  return (others[u.pathname] ?? (() => new Response(u.pathname.slice(1))))(body, init);
};

test("pages", async () => {
  const res = await ask("/");
  assert.equal(res.status, 200);
  const page = await res.text();
  assert.match(page, /It works/);
  assert.match(page, /style\.css\?v=[0-9a-f]{12}/);
  assert.equal((await ask("/nope")).status, 404);
  const head = await ask("/", { method: "HEAD" });
  assert.equal(await head.text(), "");
  assert.equal((await ask("/", { headers: { "if-none-match": res.headers.get("etag") } })).status, 304);
});

test("actions, and only from this site", async () => {
  const to = "/_vein/action/app.counter.step";
  const res = await ask(to, form("https://edge.test"));
  assert.ok(res.status < 400, String(res.status));
  assert.equal((await ask(to, form("https://evil.test"))).status, 403);
  const part = form("https://edge.test");
  part.headers["x-vein"] = "1";
  assert.match(await (await ask(to, part)).text(), /Count: 5/);
});

test("settings, cookies, address, random bytes and the log", async () => {
  const said = [];
  const log = console.log;
  console.log = (l) => said.push(l);
  const init = { headers: { "cf-connecting-ip": "203.0.113.9", "x-forwarded-for": "6.6.6.6", cookie: "user=ana" } };
  const one = await ask("/who", init), two = await ask("/who", init);
  console.log = log;
  assert.deepEqual(one.headers.getSetCookie(), ["a=1", "b=2"]);
  const [a, b] = [await one.text(), await two.text()];
  assert.match(a, /^hi \$you "é" ana 203\.0\.113\.9 [0-9a-f]{32}$/);
  assert.notEqual(a, b);
  assert.ok(said.includes("who asks?"));
});

test("bodies of bytes, and too large ones", async () => {
  const bytes = crypto.getRandomValues(new Uint8Array(60_000));
  assert.deepEqual(new Uint8Array(await (await ask("/who", { method: "POST", body: bytes })).arrayBuffer()), bytes);
  assert.equal((await ask("/who", { method: "POST", body: new Uint8Array(3_000_000) })).status, 413);
});

test("a page that waits is sent whole", async () => {
  const page = await (await ask("/waits")).text();
  assert.match(page, /Ready\./);
});

/** Another service that answers when `go` is called, and what it is asked. */
const slow = (path, say) => { let go; const ready = new Promise((r) => (go = r)); others[path] = async () => { await ready; return new Response(say); }; return go; };
/** What has come so far, up to `until`. */
const upTo = async (reader, until) => { let got = ""; for (;;) { const { done, value } = await reader.read(); if (done) return got; got += new TextDecoder().decode(value); if (until && got.includes(until)) return got; } };

test("a page arrives in parts while the app waits for others", async () => {
  const [one, two] = [slow("/slow-one", "ONE"), slow("/slow-two", "TWO")];
  asked.length = 0;
  const res = await ask("/parts");
  assert.equal(res.status, 200);
  // The same headers as a page that is sent whole.
  assert.deepEqual([...res.headers], [...(await ask("/waits")).headers]);
  const reader = res.body.getReader();
  const shell = await upTo(reader, "vein-shell");
  assert.match(shell, /Straight away, é.*Loading the first.*Loading the second/s);
  assert.doesNotMatch(shell, /ONE/);
  // Less than that, Cloudflare keeps to itself.
  assert.ok(Buffer.byteLength(shell + (await upTo(reader, " "))) >= 1024);
  one();
  const next = await upTo(reader, "ONE");
  assert.doesNotMatch(next, /TWO|Straight/);
  two();
  const rest = await upTo(reader);
  assert.match(rest, /TWO.*<\/html>$/s);
  assert.equal((shell + next + rest).split("<h1>").length, 2);
  assert.deepEqual(asked, ["GET /slow-one", "GET /slow-two"]);
});

test("a visitor who leaves in the middle troubles nobody", async () => {
  const [one, two] = [slow("/slow-one", "ONE"), slow("/slow-two", "TWO")];
  const res = await ask("/parts");
  const reader = res.body.getReader();
  await upTo(reader, "vein-shell");
  await reader.cancel();
  one(); two();
  await new Promise((r) => setTimeout(r, 60));
  assert.equal((await ask("/")).status, 200);
});

test("so does a long answer", async () => {
  const [one, two] = [slow("/line-1", "1"), slow("/line-2", "2")];
  const res = await ask("/lines");
  assert.equal(res.headers.get("content-type"), "text/csv");
  const reader = res.body.getReader();
  assert.equal(await upTo(reader, "\n"), "first\n");
  one();
  assert.equal(await upTo(reader, "\n"), "1\n");
  two();
  assert.equal(await upTo(reader), "2\n");
});

test("client components", async () => {
  const page = await (await ask("/button")).text();
  assert.match(page, /Pressed 3/);
  assert.match(page, /client\.wasm\?v=[0-9a-f]{12}/);
  assert.ok(fs.existsSync(path.join(dir, "assets/_vein/client.wasm")));
});

test("memory doesn't grow without end", async () => {
  for (let i = 0; i < 300; i++) assert.equal((await ask("/counter")).status, 200);
});

test("other services", async () => {
  others["/one"] = () => new Response("é1", { headers: { "x-kind": "first", "content-encoding": "none" } });
  others["/two"] = (body, init) => new Response(`${new Headers(init.headers).get("content-type")} ${body}`, { status: 201 });
  asked.length = 0;
  const said = (await (await ask("/others")).text()).split(" | ");
  assert.equal(said[0], "200 first é1");
  assert.equal(said[1], '201  application/json "200 first é1"');
  assert.match(said[2], /Insecure/);
  assert.match(said[3], /connection refused/);
  // Each once, however often the request ran, and nothing without TLS.
  assert.deepEqual(asked, ["GET /one", "POST /two", "GET /down"]);
});

test("an answer that is passed on", async () => {
  others["/relay"] = () => new Response("words", { headers: { "content-type": "text/event-stream" } });
  const res = await ask("/passed");
  assert.equal(`${res.status} ${res.headers.get("content-type")} ${await res.text()}`, "200 text/event-stream words");
});

// ── With a database ─────────────────────────────────────────────────────────────────────────

/** What a Durable Object gives, on SQLite of Node.js, with the same refusals. */
function storage() {
  const db = new DatabaseSync(":memory:");
  return {
    async setAlarm(at) { this.at = at; },
    sql: {
      exec(sql, ...values) {
        if (/^\s*(begin|commit|rollback|savepoint|release)\b/i.test(sql)) throw new Error("not authorized");
        if (!values.length && /;\s*\S/.test(sql)) { db.exec(sql); return { columnNames: [], raw: () => [] }; }
        const s = db.prepare(sql);
        const columnNames = s.columns().map((c) => c.name);
        // It hands over every number as one with a fraction, which Node.js does too.
        if (!columnNames.length) { s.run(...values); return { columnNames, raw: () => [] }; }
        s.setReturnArrays(true);
        return { columnNames, raw: () => s.all(...values) };
      },
    },
    transactionSync(f) {
      db.exec("BEGIN");
      try { const out = f(); db.exec("COMMIT"); return out; } catch (e) { db.exec("ROLLBACK"); throw e; }
    },
  };
}

const data = await load(path.join(root, "data/web/.vein/worker"));
const settings = { VEIN_SECRET: "test-only-test-only-test-only-0123", SITE_URL: "https://edge.test" };
const kept = storage();
/** Requests to one object wait while `blockConcurrencyWhile` runs. */
let closed = Promise.resolve();
const alone = (f) => (closed = f());
/** Sockets outlive the object, with what was noted on them. */
const sockets = [];
class Side {
  constructor() { this.got = []; }
  send(text) { if (this.closed) throw new Error("closed"); this.other.got.push(text); }
  close(code = 1005) { if (this.closed) return; this.closed = this.other.closed = code; }
  serializeAttachment(x) { this.note = structuredClone(x); }
  deserializeAttachment() { return structuredClone(this.note); }
}
globalThis.WebSocketPair = class { constructor() { const [a, b] = [new Side(), new Side()]; a.other = b; b.other = a; this[0] = a; this[1] = b; } };
/** Node.js has no answer that opens a socket. */
const Plain = Response;
globalThis.Response = class extends Plain {
  constructor(body, init = {}) {
    super(body, init.status === 101 ? { ...init, status: 200 } : init);
    if (init.status === 101) Object.defineProperties(this, { status: { value: 101 }, webSocket: { value: init.webSocket } });
  }
};
const fresh = () => new data.App({
  storage: kept,
  blockConcurrencyWhile: alone,
  acceptWebSocket: (ws, tags) => { ws.tags = tags; sockets.push(ws); },
  getWebSockets: (tag) => sockets.filter((ws) => !ws.closed && (!tag || ws.tags.includes(tag))),
}, settings);
let object = fresh();
const query = (to, init) => data.default.fetch(new Request(`https://edge.test${to}`, init), { ...settings, VEIN: { getByName: () => ({ fetch: async (r) => { await closed; return object.fetch(r); } }) } });
const said = async (to, init) => { const r = await query(to, init); return `${r.status} ${await r.text()}`; };
const post = (body) => ({ method: "POST", body });

test("rows are kept, also when the object starts again", async () => {
  assert.equal(await said("/notes"), "200 ");
  assert.equal(await said("/notes", post("one")), "201 1");
  assert.equal(await said("/notes", post("one")), "409 taken");
  assert.equal(await said("/notes", post("it's ? \"two\"")), "201 2");
  object = fresh();
  assert.equal(await said("/notes"), '200 1:one:2.0:false\n2:it\'s ? "two":2.0:false');
});

test("values keep their kind", async () => {
  assert.equal(await said("/kinds"), "200 3.0 4 2 true 5.0 true 4.0 true true 2");
});

test("transactions are taken back, alone and inside others", async () => {
  assert.equal(await said("/undo", post("")), "200 4,5,6 5");
  const rows = (await said("/notes")).split("\n").map((l) => l.split(":")[1].split(" ")[0]);
  assert.deepEqual(rows, ["one", "it's", "before", "kept", "also"]);
  assert.equal(await said("/notes", { method: "DELETE" }), "200 5");
});

test("limits hold, per address, through restarts, undone transactions and crashes", async () => {
  const from = (ip, to = "/limited") => query(to, { method: "POST", headers: { "cf-connecting-ip": ip, "x-forwarded-for": String(Math.random()) } }).then((r) => r.status);
  const error = console.error;
  console.error = () => {};
  const got = [await from("203.0.113.1"), await from("203.0.113.1", "/limited?trap=0")];
  console.error = error;
  object = fresh();
  got.push(await from("203.0.113.1"), await from("203.0.113.1"));
  assert.deepEqual(got, [200, 500, 200, 429]);
  assert.equal(await from("203.0.113.2"), 200);
});

test("rows and other services: everything once, also with others at the same time", async () => {
  others["/one"] = () => new Response("1");
  asked.length = 0;
  const all = await Promise.all(["ana", "bob", "cy"].map((n) => said("/ask", post(n))));
  // Inside its transaction, nobody sees another's row.
  assert.deepEqual(all, Array(3).fill("200 1 inside 1 end"));
  const rows = (await said("/notes")).replace("200 ", "").split("\n").map((l) => l.split(":")[1]).filter((t) => t !== "never").sort();
  assert.deepEqual(rows, ["ana", "bob", "cy"].flatMap((n) => [`${n} first`, `${n} inside`, `${n} last`]).sort());
  assert.deepEqual(asked.sort(), ["GET /end", "GET /inside", "GET /one", "GET /undone"].flatMap((a) => [a, a, a]));
});

/** What an open answer has said so far, without the heartbeat. */
async function listen(to) {
  const res = await query(to);
  const heard = { type: res.headers.get("content-type"), text: "", stop: null };
  const reader = res.body.getReader();
  heard.stop = () => reader.cancel();
  (async () => { for (;;) { const { done, value } = await reader.read(); if (done) return; heard.text += new TextDecoder().decode(value).replaceAll(":\n\n", ""); } })();
  return heard;
}
const soon = () => new Promise((r) => setTimeout(r, 20));

test("jobs run when it is time, and tell those who listen", async () => {
  await said("/notes", { method: "DELETE" });
  const live = await listen("/_vein/live?on=notes"), other = await listen("/_vein/live?on=other"), feed = await listen("/feed");
  assert.match(live.type, /^text\/event-stream/);
  const rows = () => [...kept.sql.exec("SELECT name, every, last FROM vein_jobs ORDER BY name").raw()];
  assert.deepEqual(rows().map((r) => r.slice(0, 2)), [["broken", 7200], ["note", 3600]]);
  assert.ok(Math.abs(kept.at - Date.now() - 3_600_000) < 60_000);
  await object.alarm();
  assert.equal(await said("/notes"), "200 ");
  kept.sql.exec("UPDATE vein_jobs SET last = 0");
  const log = console.log;
  console.log = () => {};
  await object.alarm();
  console.log = log;
  assert.match(await said("/notes"), /job 0/);
  // Also the one that failed waits for its next time.
  assert.ok(rows().every((r) => Date.now() - r[2] < 60_000));
  await soon();
  assert.equal(live.text, "event: change\ndata: notes\n\n");
  assert.equal(other.text, "");
  assert.equal(feed.text, 'data: "job 0"\n\n');
  await Promise.all([live.stop(), other.stop(), feed.stop()]);
  assert.equal(object.streams.size, 0);
});

test("sockets, also after the object has slept", async () => {
  const join = async (user, origin = "https://edge.test") => query("/room", { headers: { upgrade: "websocket", "sec-websocket-version": "13", "sec-websocket-key": "dGhlIHNhbXBsZSBub25jZQ==", origin, ...(user ? { cookie: `user=${user}` } : {}) } });
  assert.equal((await join("")).status, 401);
  assert.equal((await join("eve", "https://evil.test")).status, 403);
  const [ana, bob] = [(await join("ana")).webSocket, (await join("bob")).webSocket];
  assert.deepEqual(ana.got, ["welcome"]);
  object = fresh();
  await Promise.all([object.webSocketMessage(ana.other, "one"), object.webSocketMessage(ana.other, "two")]);
  assert.deepEqual(bob.got, ["welcome", '"one"', '"two"']);
  assert.match(await said("/notes"), /ana: one:[^\n]*\n[^\n]*ana: two/);
  await object.webSocketMessage(bob.other, "leave");
  await object.webSocketMessage(ana.other, "three");
  assert.equal(bob.got.length, 3);
  await object.webSocketMessage(bob.other, "bye");
  assert.equal(bob.closed, 1000);
  await object.webSocketClose(bob.other);
  await object.webSocketClose(bob.other);
  assert.deepEqual(ana.got.slice(-1), ['"bob left"']);
  assert.equal(ana.got.filter((t) => t.includes("left")).length, 1);
  await said("/notes", { method: "DELETE" });
});

test("a mail is sent once, and its link works", async () => {
  Object.assign(settings, { MAIL_KEY: "key", MAIL_API: "https://mail.test/emails" });
  const mails = [];
  others["/emails"] = (body) => { mails.push(JSON.parse(body)); return new Response("{}"); };
  object = fresh();
  const sent = (to, body, cookie = "") => query(to, { method: "POST", headers: { cookie, origin: "https://edge.test", "content-type": "application/x-www-form-urlencoded" }, body });
  assert.equal((await sent("/_vein/action/app.join.join", "name=bea&email=bea%40example.com&password=correct+horse")).status, 303);
  assert.deepEqual(mails.map((m) => m.to), [["bea@example.com"]]);
  const token = /token=(\w+)/.exec(mails[0].text)[1];
  const page = await (await query(`/verify?token=${token}`)).text();
  assert.match(page, /Confirm/);
  assert.match(await (await sent("/_vein/action/app.verify.confirm", `token=${token}`)).text(), /Thank you/);
  delete settings.MAIL_KEY;
});

test("accounts", async () => {
  const log = console.log;
  console.log = () => {};
  const res = await query("/_vein/action/app.join.join", { method: "POST", headers: { origin: "https://edge.test", "content-type": "application/x-www-form-urlencoded" }, body: "name=ada&email=ada%40example.com&password=correct+horse" });
  console.log = log;
  assert.equal(res.status, 303);
  const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  assert.equal((await query("/account", { headers: { cookie } })).status, 200);
  assert.equal((await query("/account")).status, 401);
});
