// Walks through the demo blog in a browser: node tests/demo.mjs http://localhost:3000
// The server needs ADMIN_EMAIL=admin@example.com and ADMIN_PASSWORD=admin-password.
import { chromium } from "playwright-core";

const U = process.argv[2];
const b = await chromium.launch({ channel: "chrome" });
let failed = 0;
const errs = [];
const ok = (n, v) => { console.log(v ? "PASS" : "FAIL", n); if (!v) failed = 1; };
const open = async () => {
  const p = await (await b.newContext()).newPage();
  p.on("pageerror", (e) => errs.push(String(e)));
  p.setDefaultTimeout(8000);
  return p;
};
const step = async (n, f) => { try { await f(); } catch (e) { ok(n + ": " + String(e).split("\n")[0], false); } };
const join = async (p, name, email, password) => {
  await p.goto(U + "/join");
  await p.fill("#name", name); await p.fill("#email", email); await p.fill("#password", password);
  await p.click("main button");
};

const tag = Date.now().toString(36), mail = `bob-${tag}@example.com`, post = `/posts/a-day-${tag}`;
const bob = await open(), admin = await open(), guest = await open();

await step("join", async () => {
  await join(bob, "Bob <b>", mail, "hunter2 hunter2");
  await bob.waitForURL("**/write");
  ok("join signs in", (await bob.textContent("header")).includes("Bob <b>") && await bob.isVisible("text=You can write drafts"));
  const p = await open();
  await join(p, "X", mail, "whatever it is");
  await p.waitForSelector("text=already an account");
  ok("same address refused, form kept", (await p.inputValue("#email")) === mail && p.url().endsWith("/join"));
});

// A page whose head has more tags than the last one must not load the stylesheet again.
await step("no flash", async () => {
  const p = await open();
  await p.goto(U + "/"); await p.waitForTimeout(300);
  await p.evaluate(() => { window.sheet = document.querySelector("link[rel=stylesheet]"); });
  await p.click(".posts a"); await p.waitForSelector("article");
  ok("the stylesheet stays from page to page", await p.evaluate(() => window.sheet?.isConnected && !!window.sheet.sheet));
});

await step("draft", async () => {
  await bob.click("text=New post"); await bob.waitForSelector(".editor"); await bob.waitForTimeout(500);
  await bob.fill("#title", `A Day ${tag}`);
  await bob.fill("#body", "# Hi\n\nSome **bold** text <script>window.pwned=1</script>");
  await bob.waitForSelector(".preview strong:text('bold')");
  ok("preview runs in the browser, scripts don't", await bob.evaluate(() => window.pwned === undefined));
  await bob.click("button:text('Save')"); await bob.waitForSelector("button:text('Saved')");
  await bob.waitForTimeout(400); await bob.reload(); await bob.waitForTimeout(400);
  ok("saved", (await bob.inputValue("#title")) === `A Day ${tag}` && (await bob.inputValue("#body")).includes("**bold**"));
  ok("no publish button for a plain user", !(await bob.isVisible("button:text-is('Publish')")));
});
const edit = bob.url(), id = edit.split("/").pop();

await step("permissions", async () => {
  ok("drafts are hidden", (await guest.goto(U + post)).status() === 404);
  ok("the editor asks to sign in", (await guest.goto(edit)).status() === 401);
  const send = async (p, a, form) => (await p.request.post(U + "/_vein/action/app.write.id." + a, { form, headers: { Origin: U }, maxRedirects: 0 })).status();
  ok("publishing needs the role", (await send(bob, "publish", { id, on: "1" })) === 403);
  ok("a guest can't save", (await send(guest, "save", { id, title: "x", body: "x" })) === 401);
  ok("nor can the owner of another post", (await send(bob, "delete", { id: "1" })) === 403);
});

await step("admin", async () => {
  await admin.goto(U + "/login");
  await admin.fill("#email", "admin@example.com"); await admin.fill("#password", "wrong password"); await admin.click("main button");
  await admin.waitForSelector("text=don't match"); ok("wrong password", true);
  await admin.fill("#password", "admin-password"); await admin.click("main button"); await admin.waitForURL("**/write");
  await admin.click("text=Admin"); await admin.waitForSelector("h1:text('Admin')");
  const role = `tr:has-text('${mail}') select`;
  await admin.selectOption(role, "author"); await admin.waitForTimeout(600); await admin.reload();
  ok("role set by the picker", (await admin.inputValue(role)) === "author");
});

await step("publish", async () => {
  await bob.reload(); await bob.click("button:text-is('Publish')"); await bob.waitForSelector("button:text-is('Unpublish')");
  await guest.goto(U); ok("on the front page", await guest.isVisible(`text=A Day ${tag}`));
  await guest.goto(U + "/?q=DAY+" + tag); ok("search ignores case", (await guest.$$(".posts li")).length === 1);
  await guest.goto(U + "/?q=%25"); ok("% is not a wildcard", await guest.isVisible("text=No title matches"));
});

await step("comments", async () => {
  const eve = await open();
  await join(eve, "Eve", `eve-${tag}@example.com`, "password for eve"); await eve.waitForURL("**/write");
  await eve.goto(U + post); await eve.fill("#comment", `Nice ${tag}`); await eve.click("text=Send");
  await eve.waitForSelector("text=once someone approves");
  await guest.goto(U + post); ok("a comment waits", !(await guest.content()).includes(`Nice ${tag}`));
  await admin.reload(); await admin.click(`.comment:has-text('Nice ${tag}') >> text=Approve`);
  await admin.waitForSelector(`text=Nice ${tag}`, { state: "detached" });
  await guest.reload(); ok("and shows once approved", await guest.isVisible(`text=Nice ${tag}`));
  const og = await guest.request.get(U + post + "/opengraph-image.png");
  ok("preview picture", og.status() === 200 && (await og.body()).length > 5000);
});

await step("account", async () => {
  await bob.goto(U + "/account"); await bob.fill("#old", "hunter2 hunter2"); await bob.fill("#new", "a better password");
  await bob.click("button:text('Change password')"); await bob.waitForSelector("text=Other devices"); ok("password changed", true);
  await bob.click("button:text('Sign out')"); await bob.waitForURL(U + "/"); ok("signed out", await bob.isVisible("text=Join"));
});

await step("delete", async () => {
  await admin.goto(edit); await admin.click("summary"); await admin.click("text=for good"); await admin.waitForURL("**/write");
  ok("deleted with its comments", (await guest.goto(U + post)).status() === 404);
});

console.log("errors:", errs);
await b.close();
process.exit(failed);
