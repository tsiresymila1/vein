// Walks through the example shop, on an empty database: node tests/shop.mjs http://localhost:3000 LOG
// LOG is a file with what the server prints. Start it with ADMIN_EMAIL=ada@example.com and SITE_URL.
import { chromium } from "playwright-core";
import fs from "node:fs";

const [U, LOG] = process.argv.slice(2),
  b = await chromium.launch({ channel: "chrome" }),
  c = await b.newContext({ viewport: { width: 1280, height: 900 } }),
  p = await c.newPage(),
  errs = [];

const watch = (p) => {
  p.on("pageerror", (e) => errs.push(String(e)));
  p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  p.setDefaultTimeout(8000);
};
watch(p);

let failed = 0;
const ok = (n, v) => {
  console.log(v ? "PASS" : "FAIL", n);
  if (!v) failed = 1;
};

await p.goto(U + "/?month=4");
await p.waitForTimeout(300);
ok("the month is marked", (await p.locator(".year a[aria-current=true]").textContent()) === "Apr");

await p.click("text=Herbs");
await p.waitForURL("**kind=herb**");
ok("filter", (await p.locator(".card").count()) === 2);

await p.fill(".search input", "OCIMUM");
await p.click("text=Search");
await p.waitForSelector("h1:has-text('OCIMUM')");
ok("search", (await p.locator(".card").count()) === 1);

await p.goto(U + "/seeds/tomato-noire");
await p.fill("[name=amount]", "3");
await p.click("text=Add to cart");
await p.waitForURL("**/cart");

await p.goto(U + "/seeds/bean-purple");
ok("few left", await p.isVisible("text=Only 7 left"));
await p.fill("[name=amount]", "2");
await p.click("text=Add to cart");
await p.waitForURL("**/cart");
await p.waitForSelector("text=Purple bean");
await p.waitForTimeout(200);
ok("cart total", await p.isVisible("text=18.50 €"));

await p.fill("[name=name]", "Ada Lovelace");
await p.fill("[name=email]", "ada@example.com");
await p.fill("[name=address]", "1 Garden Lane\n12345 Town\nFrance");
await p.click("button:text-is('Order')");
await p.waitForURL("**/order/**");
await p.waitForSelector("text=Almost there");
ok("the cart is empty", (await p.locator(".cart b").textContent()) === "0");

const order = p.url();
await p.click("button:text('Pay')");
await p.waitForURL("**/pay/**");
await p.click("main button");
await p.waitForSelector("text=Thank you, Ada");
ok("paid", true);

ok("a mail is sent", fs.readFileSync(LOG, "utf8").includes("Your seeds are on their way soon"));

const a = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
watch(a);

await a.goto(U + "/join");
await a.fill("[name=name]", "Ada");
await a.fill("[name=email]", "ada@example.com");
await a.fill("[name=password]", "correct horse");
await a.click("main button");
await a.waitForURL(U + "/");

ok("not staff before the address is confirmed", (await a.goto(U + "/admin")).status() === 403);

await a.goto([...fs.readFileSync(LOG, "utf8").matchAll(/http:\S+verify\?token=\w+/g)].at(-1)[0]);
await a.click("main button");
await a.waitForSelector("text=Thank you");

ok("staff afterwards", (await a.goto(U + "/admin")).status() === 200);
await a.waitForTimeout(300);

await a.click(".tabs >> text=Orders");
await a.waitForSelector(".orders li");
await a.click("button:text('Shipped')");
await p.waitForSelector("text=Your seeds are on their way");
ok("the customer sees it without a reload", true);

await a.goto(U + "/admin/seeds");
await a.waitForTimeout(200);
const row = a.locator("li:has-text('Chives')");
await row.locator("[name=more]").fill("20");
await row.locator("button").click();
await a.waitForSelector("text=Saved. 20 packets");
ok("stock is added", true);

const csv = await a.request.get(U + "/admin/orders.csv");
ok("CSV", (await csv.text()).includes(',shipped,"Ada Lovelace","ada@example.com",18.50'));

await a.goto(U + "/api/v1/docs");

const m = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
watch(m);

for (const [n, u] of [
  ["m1", "/?month=4"],
  ["m2", "/seeds/tomato-noire"],
]) {
  await m.goto(U + u);
  await m.waitForTimeout(200);
  ok("fits a phone " + u, await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}
await m.click("text=Add to cart");
await m.waitForURL("**/cart");
await m.waitForTimeout(200);
ok("fits a phone /cart", await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

ok("no errors " + errs.join(" | "), errs.filter((e) => !e.includes("403")).length === 0);
await b.close();
process.exit(failed);
