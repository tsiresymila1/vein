// Sockets, relayed answers and answers in parts, on the app of tests/open.sh:
// node tests/open.mjs http://localhost:3000 UPSTREAM_PORT. It has to be started with RELAY_NEAR=1.
import http from "node:http";
import net from "node:net";
import crypto from "node:crypto";

const [U, port] = process.argv.slice(2), W = U.replace("http", "ws");
let failed = 0;
const ok = (n, v) => { console.log(v ? "PASS" : "FAIL", n); if (!v) failed = 1; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/// A browser-like client, and what it has heard.
const join = (path) => new Promise((done) => { const s = new WebSocket(W + path), got = []; let code; s.onmessage = (e) => got.push(e.data); s.onopen = () => done({ s, got, code: () => code }); s.onclose = (e) => { code = e.code; done({ s, got, code: () => code, refused: true }); }; });

const ada = await join("/chat/live?key=1"), bo = await join("/chat/live?key=1");
await wait(100);
ok("a socket opens and is greeted", ada.got[0] === '{"from":"server","text":"welcome"}');
ada.s.send(JSON.stringify({ from: "ada", text: "hé <b>" })); await wait(150);
ok("everyone hears a message", bo.got.at(-1) === '{"from":"ada","text":"hé <b>"}' && ada.got.length === 2);
ok("strangers are refused", (await join("/chat/live")).refused === true);
bo.s.send('{"text":5}'); await wait(150);
ok("what doesn't fit ends it, and the others hear so", bo.code() === 1007 && ada.got.at(-1).includes("someone left"));
ada.s.send(JSON.stringify({ from: "ada", text: "bye" })); await wait(150);
ok("the server can end it", ada.code() === 1000);

const room = await join("/room/red%20one");
room.s.send("x".repeat(300_000)); await wait(300);
ok("a long message, and a part of the address", room.got[0]?.length === 300_009 && room.got[0].startsWith("red one: x"));
for (let i = 0; i < 200; i++) room.s.send(String(i));
await wait(400); ok("many at once keep their order", room.got.slice(1).join() === Array.from({ length: 200 }, (_, i) => "red one: " + i).join());
room.s.send("y".repeat(1_100_000)); await wait(300); ok("one that is too long ends it", room.code() === 1009);

/// Bytes of our own, to break the rules with.
const raw = (path, headers, frames = []) => new Promise((done) => {
  const s = net.connect(+new URL(U).port, "127.0.0.1"), all = [];
  s.on("data", (d) => all.push(d)).on("close", () => done(Buffer.concat(all))).on("error", () => {});
  s.write(`GET ${path} HTTP/1.1\r\nHost: ${new URL(U).host}\r\n${headers.join("\r\n")}\r\n\r\n`);
  setTimeout(() => { for (const f of frames) s.write(f); }, 100); setTimeout(() => s.destroy(), 600);
});
const up = ["Upgrade: websocket", "Connection: Upgrade", "Sec-WebSocket-Version: 13", "Sec-WebSocket-Key: " + crypto.randomBytes(16).toString("base64")];
const frame = (op, text, fin = true, mask = true) => { const b = Buffer.from(text), k = crypto.randomBytes(4); return Buffer.concat([Buffer.from([(fin ? 128 : 0) | op, (mask ? 128 : 0) | b.length]), ...(mask ? [k, b.map((x, i) => x ^ k[i % 4])] : [b])]); };
ok("a page of another site can't connect", (await raw("/room/a", [...up, "Origin: https://evil.example"])).toString().startsWith("HTTP/1.1 403"));
ok("an ordinary request is told what is missing", (await fetch(U + "/room/a")).status === 426);
const parts = await raw("/room/a", up, [frame(1, "one ", false), frame(9, "hi"), frame(0, "two")]);
ok("a message in parts, with a ping between", parts.includes(Buffer.from([0x8a, 2, 0x68, 0x69])) && parts.includes("a: one two"));
ok("without a mask it ends", (await raw("/room/a", up, [frame(1, "x", true, false)])).includes(Buffer.from([0x88, 2, 0x03, 0xea])));
ok("bytes that are no text too", (await raw("/room/a", up, [frame(1, Buffer.from([0xff, 0xfe]))])).includes(Buffer.from([0x88, 2])));
ok("and a second start", (await raw("/room/a", up, [frame(1, "a", false), frame(1, "b")])).includes(Buffer.from([0x88, 2, 0x03, 0xea])));

// Relayed: the other service answers slowly, word by word.
let asked, gone = false;
const slow = http.createServer((q, s) => { let d = ""; q.on("data", (x) => (d += x)).on("end", async () => {
  asked = { key: q.headers.authorization, type: q.headers["content-type"], body: d };
  s.on("close", () => { if (!s.writableEnded) gone = true; });
  s.writeHead(200, { "content-type": "text/event-stream", "set-cookie": "theirs=1" });
  for (const w of ["data: one\n\n", "data: two\n\n", "data: three\n\n"]) { s.write(w); await wait(300); if (s.destroyed) return; }
  s.end();
}); }).listen(+port);
const start = Date.now(), res = await fetch(U + "/ai?port=" + port, { method: "POST", body: '{"q":"hi"}' }), times = []; let text = "";
let others = 0; const other = setInterval(async () => { await fetch(U + "/list"); others++; }, 50);
for await (const c of res.body) { times.push(Date.now() - start); text += Buffer.from(c); }
clearInterval(other);
ok("words arrive as they are said", text === "data: one\n\ndata: two\n\ndata: three\n\n" && times.at(-1) - times[0] > 400);
ok("others are served meanwhile", others > 5);
ok("the key stays here, and their cookie there", asked.key === "Bearer secret" && asked.type === "application/json" && asked.body === '{"q":"hi"}' && !res.headers.get("set-cookie") && res.headers.get("x-mine") === "1" && res.headers.get("content-type") === "text/event-stream" && !res.headers.get("x-vein-relay"));
const stop = new AbortController(), cut = await fetch(U + "/ai?port=" + port, { method: "POST", body: "{}", signal: stop.signal }); await cut.body.getReader().read(); stop.abort(); await wait(700);
ok("someone who leaves ends the other request", gone);
slow.closeAllConnections(); slow.close(); await wait(50);
ok("a service that is down is 502", (await fetch(U + "/ai?port=" + port, { method: "POST", body: "{}" })).status === 502);

const list = await fetch(U + "/list");
ok("an answer in parts", (await list.text()) === "id\n1\n2\n3\n4\n5\n" && list.headers.get("content-type") === "text/csv" && !list.headers.get("x-vein-more"));

// The same inside a block of routes of the package `api`, behind a middleware.
const read = async (path) => { const r = await fetch(U + path); return [r.status, r.headers.get("content-type"), await r.text(), r.headers.get("x-vein-more")]; };
ok("a stream among routes", String(await read("/mixed/numbers?name=ana")) === "200,text/plain,ana 1\nana 2\nana 3\n,");
ok("events", (await read("/mixed/events?name=a"))[2] === 'event: tick\ndata: {"name":"1"}\n\nevent: tick\ndata: {"name":"2"}\n\n');
ok("an empty stream, and one that is refused", (await read("/mixed/empty"))[0] === 200 && (await read("/mixed/numbers"))[0] === 401);
ok("only the head of one", (await fetch(U + "/mixed/numbers?name=a", { method: "HEAD" })).status === 200);
const cy = await join("/mixed/rooms/red?name=cy"), di = await join("/mixed/rooms/red?name=di"), el = await join("/mixed/rooms/blue?name=el");
await wait(150);
cy.s.send("hi 1 2"); await wait(150);
ok("a socket among routes", cy.got.join() === 'hello cy,"cy: hi 1 2"' && di.got.join() === 'hello di,"cy: hi 1 2"' && el.got.join() === "hello el");
ok("the middleware and the route refuse", (await join("/mixed/rooms/red")).refused === true && (await join("/mixed/rooms/red?name=eve")).refused === true);
ok("without an upgrade it says so", (await fetch(U + "/mixed/rooms/red?name=a")).status === 426);
di.s.send("bad"); await wait(150);
ok("a refused message ends it, and the others hear so", di.code() === 1008 && cy.got.at(-1) === '"di left"');
cy.s.send("bye"); await wait(150); ok("the route ends it", cy.code() === 1000);
process.exit(failed);
