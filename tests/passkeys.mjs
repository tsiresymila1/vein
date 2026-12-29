// Adds a passkey and signs in with it, in Chrome with an authenticator made of software, on the app
// that tests/guides.sh leaves: node tests/passkeys.mjs http://localhost:3000. The app needs a route
// /begin that signs someone up.
import { chromium } from "playwright-core";

const [U] = process.argv.slice(2);
const b = await chromium.launch({ channel: "chrome" }), ctx = await b.newContext(), p = await ctx.newPage(), errs = [];
let failed = 0;
const ok = (n, v) => { console.log(v ? "PASS" : "FAIL", n); if (!v) failed = 1; };
p.on("pageerror", (e) => errs.push(String(e)));
p.setDefaultTimeout(8000);
const cdp = await ctx.newCDPSession(p);
await cdp.send("WebAuthn.enable");
const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });

await p.goto(`${U}/begin?n=p${Date.now()}`);
await p.goto(U + "/keys");
ok("none at first", await p.isVisible("text=you have 0 passkeys"));
await p.click("text=Add a passkey"); await p.waitForSelector("text=you have 1 passkeys"); ok("one is added", true);
await p.click("text=Add a passkey"); await p.waitForSelector("[role=alert]"); ok("the same device isn't added twice", await p.isVisible("text=you have 1 passkeys"));
await ctx.clearCookies(); await p.goto(U + "/keys");
await p.click("text=Sign in with a passkey"); await p.waitForSelector("text=you have 1 passkeys"); ok("it signs in", true);
await ctx.clearCookies(); await p.goto(U + "/keys");
await cdp.send("WebAuthn.setUserVerified", { authenticatorId, isUserVerified: false });
await p.click("text=Sign in with a passkey"); await p.waitForSelector("[role=alert]"); ok("not without the finger", await p.isVisible("text=This passkey didn't work"));
await cdp.send("WebAuthn.setUserVerified", { authenticatorId, isUserVerified: true });
await p.click("text=Sign in with a passkey"); await p.waitForSelector("text=you have 1 passkeys"); ok("and again after that", true);
console.log("errors", errs); await b.close(); process.exit(failed || errs.length ? 1 : 0);
