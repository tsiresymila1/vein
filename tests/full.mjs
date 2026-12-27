// Walks through an app from `vein create --full`: node tests/full.mjs http://localhost:3000 MAIL_PORT
// Start it with MAIL_KEY=x MAIL_API=http://localhost:MAIL_PORT/ and an empty database.
import http from "node:http";
import { chromium } from "playwright-core";

const [U, port] = process.argv.slice(2);
const mails = [];
const box = http.createServer((q, s) => { let d = ""; q.on("data", (x) => (d += x)).on("end", () => { mails.push(JSON.parse(d)); s.end("{}"); }); }).listen(+port);
const link = async (n) => { for (let i = 0; i < 50 && mails.length < n; i++) await new Promise((r) => setTimeout(r, 100)); return /http\S+(\/\w+\?token=\w+)/.exec(mails[n - 1].text)[1]; };
const b = await chromium.launch({ channel: "chrome" }), errs = [];
let failed = 0;
const ok = (n, v) => { console.log(v ? "PASS" : "FAIL", n); if (!v) failed = 1; };
const open = async () => { const p = await (await b.newContext()).newPage(); p.on("pageerror", (e) => errs.push(String(e))); p.setDefaultTimeout(8000); return p; };
const join = async (name) => { const p = await open(); await p.goto(U + "/join"); await p.fill("[name=name]", name); await p.fill("[name=email]", `${name}@example.com`); await p.fill("[name=password]", "correct horse"); await p.click("main button"); await p.waitForSelector("h1:text-is('Tasks')"); return p; };

const ada = await join("ada");
ok("a link is sent", mails[0]?.to[0] === "ada@example.com" && await ada.isVisible("text=We sent a link"));
await ada.goto(U + await link(1)); await ada.click("text=Confirm >> nth=-1"); await ada.waitForSelector("text=Thank you"); await ada.click("text=Go to the tasks"); await ada.waitForSelector(".row");
ok("the address is confirmed", !await ada.isVisible("text=We sent a link"));
const bob = await join("bob"); await bob.waitForTimeout(500);
await ada.fill("[name=text]", "Buy <tea>"); await ada.click("text=Add"); await bob.waitForSelector("text=Buy <tea>"); ok("others see a task at once", true);
await bob.click(".tasks input"); await ada.waitForSelector(".done"); ok("and that it is done", true);
await ada.click("text=Only what is open"); await ada.waitForSelector("text=Nothing here."); ok("filter in the browser", true);

const eve = await open(); await eve.goto(U + "/account"); ok("strangers are sent to sign in", await eve.isVisible("text=Sign in first"));
await eve.goto(U + "/forgot"); await eve.fill("[name=email]", "nobody@example.com"); await eve.click("text=Send me a link"); await eve.waitForSelector("text=a link is on its way"); await eve.waitForTimeout(500);
ok("no mail for an unknown address, and no hint", mails.length === 2);
await eve.goto(U + "/forgot"); await eve.fill("[name=email]", "ada@example.com"); await eve.click("text=Send me a link");
const reset = await link(3); await eve.goto(U + reset); await eve.fill("[name=password]", "battery staple"); await eve.click("text=Save and sign in"); await eve.waitForSelector("h1:text-is('Tasks')"); ok("a new password by e-mail", true);
await ada.goto(U + "/account"); ok("it ends the other sessions", await ada.isVisible("text=Sign in first"));
await ada.goto(U + reset); await ada.fill("[name=password]", "third password"); await ada.click("text=Save and sign in"); await ada.waitForSelector("text=no longer works"); ok("the link works once", true);
console.log("errors", errs); box.close(); await b.close(); process.exit(failed || errs.length ? 1 : 0);
