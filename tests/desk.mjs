// Walks through the example help desk, on an empty database: node tests/desk.mjs http://localhost:3000 LOG HOOK_PORT [SHOTS]
// LOG is a file with what the server prints. Start it with SITE_URL and HOOKS_NEAR=1.
import { chromium } from "playwright-core";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
const [U, LOG, port, D] = process.argv.slice(2);
let failed = 0;
const errs = [],
  told = [];
let down = true;
const ok = (n, v) => {
  console.log(v ? "PASS" : "FAIL", n);
  if (!v) failed = 1;
};
// A program of the company. It is down at first.
http
  .createServer((q, s) => {
    let d = "";
    q.on("data", (x) => (d += x)).on("end", () => {
      told.push({ headers: q.headers, body: d, down });
      s.writeHead(down ? 503 : 200).end();
    });
  })
  .listen(+port);
const b = await chromium.launch({ channel: "chrome" });
const open = async (o = {}) => {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 860 }, ...o })).newPage();
  p.on("pageerror", (e) => errs.push(String(e)));
  p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  p.setDefaultTimeout(9000);
  return p;
};
const shot = async (p, n) => {
  if (D) {
    await p.waitForTimeout(250);
    await p.screenshot({ path: `${D}/${n}.png` });
  }
};
const until = async (f) => {
  for (let i = 0; i < 150; i++) {
    const v = f();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 100));
  }
};
const log = () => fs.readFileSync(LOG, "utf8");
const join = async (p, name) => {
  await p.goto(U + "/join");
  await p.fill("[name=name]", name);
  await p.fill("[name=email]", `${name.toLowerCase()}@example.com`);
  await p.fill("[name=password]", "correct horse");
  await p.click("button:text-is('Join')");
  await p.waitForURL(U + "/");
};

const ada = await open(),
  ben = await open(),
  eve = await open();
await ada.goto(U);
await shot(ada, "1front");
await join(ada, "Ada");
await ada.fill("[name=name]", "Acme Bells");
await ada.fill("[name=slug]", "acme");
await ada.click("text=Open it");
await ada.waitForURL("**/d/acme");
ok("an empty inbox says what to do", await ada.isVisible('a[href="/ask/acme"]'));

// Settings: a hook, and a key.
await ada.click("nav >> text=Settings");
await ada.fill("[name=url]", `http://localhost:${port}/hook`);
await ada.click("button:text-is('Add')");
const secret = await ada.textContent("code:has-text('whsec_')");
await ada.fill("form:has-text('What it is for') [name=name]", "Reports");
await ada.check("[name=write]");
await ada.click("text=Make a key");
const key = await ada.textContent("code:has-text('vk_')");
ok("a secret and a key", secret.startsWith("whsec_") && key.startsWith("vk_"));
await shot(ada, "6settings");

// Team: Ben is asked in by e-mail.
await ada.click("nav >> text=Team");
await ada.fill("[name=email]", "ben@example.com");
await ada.click("text=Send an invitation");
await ada.waitForSelector("text=Sent to ben@example.com");
await join(ben, "Ben");
await ben.goto(await until(() => /http:\S+invited\?token=\w+/.exec(log())?.[0]));
await ben.click("button:text-is('Join')");
await ben.waitForURL("**/d/acme");
ok("Ben is in", true);

// A customer asks, and both see it at once.
await ada.click("nav >> text=Inbox");
await ada.waitForSelector('a[href="/ask/acme"]');
await eve.goto(U + "/ask/acme");
await eve.fill("[name=name]", "Eve Stone");
await eve.fill("[name=email]", "eve@example.com");
await eve.fill("[name=subject]", "The bell rings by itself");
await eve.fill("[name=text]", "Every night at three.\nWhat can I do?");
await eve.click("button:text-is('Send')");
await eve.waitForURL("**/case/**");
await ada.waitForSelector("text=The bell rings by itself");
await ben.waitForSelector("text=The bell rings by itself");
ok("a question reaches every inbox at once", true);
await ben.click("text=The bell rings by itself");
await ben.waitForSelector(".talk");
await ben.fill("[name=text]", "Is this the 2019 model?");
await ben.click("text=Note, only for us");
await ben.waitForSelector(".inside");
await ada.click("text=The bell rings by itself");
await ada.waitForSelector("text=Is this the 2019 model?");
await ada.selectOption("[name=person]", { label: "Ben" });
await ada.click("text=Mark as urgent");
await ada.waitForSelector("text=Not urgent after all");
await ada.fill("[name=text]", "Hello Eve,\nplease change the battery. That helps nearly always.");
await ada.click("button:text-is('Send')");
await eve.waitForSelector("text=please change the battery");
ok("the customer sees the answer without a reload", true);
ok("but not the note", !(await eve.content()).includes("2019 model"));
await eve.fill("[name=text]", "It is quiet now. Thank you!");
await eve.click("button:text-is('Send')");
await ben.waitForSelector("text=It is quiet now");
ok("and we see the reply", true);
await shot(ada, "3ticket");
await shot(eve, "4case");
ok("a mail went out", await until(() => log().includes("please change the battery")));
await eve.goto(U + "/ask/acme");
await eve.fill("[name=name]", "Max Fehr");
await eve.fill("[name=email]", "max@example.com");
await eve.fill("[name=subject]", "An invoice for March");
await eve.fill("[name=text]", "Could you send it again?");
await eve.click("button:text-is('Send')");
await eve.waitForURL("**/case/**");
await ada.goto(U + "/d/acme");
await shot(ada, "2inbox");
ok("the urgent one is first", (await ada.textContent(".tickets li")).includes("The bell rings"));
await ada.goto(U + "/d/acme/reports");
await shot(ada, "5reports");

// The program was down. What happened meanwhile comes once it is back, signed.
ok("it was told", await until(() => told.length > 0));
await ada.goto(U + "/d/acme/settings");
ok("we see that it is down", await ada.isVisible("text=503, will try again"));
down = false;
const good = (await until(() => told.find((t) => !t.down && t.body.includes("Max Fehr")))) ?? told.at(-1);
const [, t, v1] = /t=(\d+),v1=(\w+)/.exec(good.headers["webhook-signature"]);
ok("signed with the secret", crypto.createHmac("sha256", secret).update(`${t}.${good.body}`).digest("hex") === v1 && good.headers["webhook-id"].startsWith("msg_"));
ok("the note is told to nobody", !told.some((x) => x.body.includes("2019 model")));

// The API.
const api = (path, init = {}) => fetch(U + "/api/v1/acme" + path, { ...init, headers: { authorization: "Bearer " + key, "content-type": "application/json" } });
const list = await (await api("/tickets?limit=1")).json();
ok("the API gives a list in pieces", list.items.length === 1 && list.items[0].urgent && (await (await api("/tickets?limit=1&after=" + list.next)).json()).items[0].number === 2);
ok("and answers", (await (await api("/tickets/2/answers", { method: "POST", body: JSON.stringify({ text: "Here it is." }) })).json()).ticket.state === "waiting");
ok("its page", (await (await fetch(U + "/api/v1/docs")).text()).includes("/api/v1/{org}/tickets/{number}"));

// Another company.
const zoe = await open();
await join(zoe, "Zoe");
await zoe.fill("[name=name]", "Zinc");
await zoe.fill("[name=slug]", "zinc");
await zoe.click("text=Open it");
await zoe.waitForURL("**/d/zinc");
ok("strangers see nothing", (await zoe.goto(U + "/d/acme/tickets/1")).status() === 404);
const m = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, storageState: await ada.context().storageState() });
for (const u of ["/d/acme", "/d/acme/tickets/1", "/d/acme/team", "/d/acme/settings", "/d/acme/reports", "/ask/acme"]) {
  await m.goto(U + u);
  await m.waitForTimeout(150);
  ok("fits a phone " + u, await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await shot(m, "m" + u.replaceAll("/", "_"));
}
ok(
  "no errors " + errs.join(" | "),
  errs.every((e) => e.includes("404")),
);
await b.close();
process.exit(failed);
