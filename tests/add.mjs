// Walks through an app from `vein create` and `vein add auth api studio`, as tests/add.sh leaves it:
// node tests/add.mjs http://localhost:3000 MAIL_PORT. Start it with VEIN_DEV=1, MAIL_KEY=x and
// MAIL_API=http://localhost:MAIL_PORT/, and an empty database.
import http from "node:http";
import crypto from "node:crypto";
import { chromium } from "playwright-core";

const [U, port] = process.argv.slice(2);
const mails = [];
const box = http.createServer((q, s) => { let d = ""; q.on("data", (x) => (d += x)).on("end", () => { mails.push(JSON.parse(d)); s.end("{}"); }); }).listen(+port);
const b = await chromium.launch({ channel: "chrome" }), ctx = await b.newContext(), p = await ctx.newPage(), errs = [];
let failed = 0;
const ok = (n, v) => { console.log(v ? "PASS" : "FAIL", n); if (!v) failed = 1; };
p.on("pageerror", (e) => errs.push(String(e)));
p.setDefaultTimeout(8000);
const cdp = await ctx.newCDPSession(p);
await cdp.send("WebAuthn.enable");
await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
/// RFC 6238, `later` steps from now.
const totp = (text, later = 0) => {
  const bits = [...text].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g).map((x) => parseInt(x, 2))), n = Buffer.alloc(8);
  n.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + later));
  const h = crypto.createHmac("sha1", key).update(n).digest(), at = h[19] & 15;
  return String((h.readUInt32BE(at) & 0x7fffffff) % 1e6).padStart(6, "0");
};
const signIn = async () => { await p.goto(U + "/login"); await p.fill("[name=email]", "ada@example.com"); await p.fill("[name=password]", "correct horse"); await p.click("main button >> nth=0"); };

// Accounts.
await p.goto(U + "/account"); ok("strangers are asked to sign in", await p.isVisible("text=Sign in first"));
await p.goto(U + "/join"); await p.fill("[name=name]", "Ada"); await p.fill("[name=email]", "ada@example.com"); await p.fill("[name=password]", "correct horse"); await p.click("main button"); await p.waitForURL(U + "/");
ok("an account, and a link by e-mail", mails[0]?.to[0] === "ada@example.com");
await p.goto(U + "/account"); ok("this browser is known", await p.isVisible("text=Chrome on"));
await p.click("text=Turn it on"); await p.waitForSelector(".qr svg");
const secret = await p.textContent("form code");
await p.fill("[name=code]", totp(secret)); await p.click("text=Turn it on"); await p.waitForSelector("text=Keep these");
const spare = await p.textContent("[role=status] li code");
await p.goto(U + "/account"); ok("a second step is on", await p.isVisible("text=8 spare codes"));
await p.click("text=Add a passkey"); await p.waitForSelector("text=Remove"); ok("a passkey is added", true);
await p.click("text=Sign out >> nth=0"); await p.waitForURL(U + "/");
await signIn(); await p.waitForURL(U + "/code");
await p.fill("[name=code]", "000000"); await p.click("text=Continue"); await p.waitForSelector("text=This code is wrong"); ok("a wrong code is refused", true);
await p.fill("[name=code]", totp(secret, 1)); await p.check("[name=trust]"); await p.click("text=Continue"); await p.waitForURL(U + "/"); ok("the code from the app signs in", true);
await p.goto(U + "/account"); await p.click("text=Sign out >> nth=0"); await p.waitForURL(U + "/");
await signIn(); await p.waitForURL(U + "/"); ok("a trusted browser isn't asked again", true);
await ctx.clearCookies(); await signIn(); await p.waitForURL(U + "/code");
await p.click("text=Send me a code"); await p.waitForSelector("text=on its way");
await p.fill("[name=code]", /\d{6}/.exec(mails.at(-1).subject)[0]); await p.click("text=Continue"); await p.waitForURL(U + "/"); ok("a code by e-mail does too", true);
await ctx.clearCookies(); await signIn(); await p.waitForURL(U + "/code"); await p.fill("[name=code]", spare); await p.click("text=Continue"); await p.waitForURL(U + "/"); ok("and a spare one", true);
await ctx.clearCookies(); await p.goto(U + "/login"); await p.click("text=Sign in with a passkey"); await p.waitForURL(U + "/"); ok("a passkey needs no code", true);
await p.goto(U + "/account"); await p.fill("[name=password]", "wrong"); await p.click("text=Turn it off"); await p.waitForSelector("text=This isn't your password"); ok("turning it off needs the password", true);

// The studio.
await p.goto(U + "/studio"); await p.click("nav >> text=notes"); await p.click("text=Add a row");
await p.fill("[name=text]", "Milk & <eggs>"); await p.click("text=Save"); await p.waitForSelector("td:text-is('Milk & <eggs>')"); ok("the studio adds a row", true);
await p.click("text=Edit"); await p.fill("[name=text]", "Tea"); await p.selectOption("[name=done]", "true"); await p.click("text=Save"); await p.waitForSelector("td:text-is('Tea')"); ok("and changes it", !(await p.isVisible("text=Milk")));
await p.click("text=Edit"); await p.fill("[name=text]", ""); await p.click("text=Save"); await p.waitForSelector("text=breaks a condition"); ok("the database's rules hold", true);
await p.goto(U + "/studio/notes?word=te"); const some = await p.isVisible("text=1 rows"); await p.goto(U + "/studio/notes?word=zz"); ok("search", some && await p.isVisible("text=0 rows"));
await p.goto(U + "/studio/notes"); await p.click("text=Edit"); await p.click("text=Delete this row"); await p.waitForSelector("text=0 rows"); ok("and deletes it", true);
ok("other sites can't", (await fetch(U + "/studio/notes/row", { method: "POST", headers: { origin: "https://evil.example", "content-type": "application/x-www-form-urlencoded" }, body: "text=x&-do=save" })).status === 403);
await p.goto(U + "/studio/auth_passkeys"); await p.click("table a >> text=1"); ok("a reference leads to its row", await p.isVisible("h1:text-is('auth_users 1')"));
ok("a message in the address stays text", await (async () => { await p.goto(U + "/login?problem=%3Cimg%20src=x%3E"); return !(await p.$("img")); })());

// The API.
ok("the API answers and describes itself", (await (await fetch(U + "/api/hello?name=Ada")).json()).text === "Hello Ada!" && Object.keys((await (await fetch(U + "/api/openapi.json")).json()).paths)[0] === "/api/hello");
console.log("errors", errs); box.close(); await b.close(); process.exit(failed || errs.length ? 1 : 0);
