// Same three pages in Next.js, Vessel and vein, measured on this machine.
//   npm i --prefix /tmp/bench-tools autocannon playwright-core
//   TOOLS=/tmp/bench-tools node bench/run.mjs WORK_DIR
// WORK_DIR is created; `vein` and `blood` must be on PATH. ONLY=vein runs one of them.
import { spawn, execFileSync } from "node:child_process"
import { createRequire } from "node:module"
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url)), work = resolve(process.argv[2] ?? "bench-work")
const need = createRequire(join(resolve(process.env.TOOLS ?? here), "x.js"))
const autocannon = need("autocannon"), { chromium } = need("playwright-core")
const ROUNDS = Number(process.env.ROUNDS ?? 3), SECONDS = Number(process.env.SECONDS ?? 8)
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1" }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
const sh = (cmd, cwd, extra = {}) => execFileSync("sh", ["-c", cmd], { cwd, env: { ...env, ...extra }, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1e9 }).toString()

const apps = {
  next: {
    dir: "next", setup: "npm ci --no-audit --no-fund", clean: "rm -rf .next", build: "npx next build",
    ship: "cp -R .next/static .next/standalone/.next/ && du -sk .next/standalone",
    start: ["node", [".next/standalone/server.js"]], dev: ["npx", ["next", "dev", "-p", "PORT"]],
    page: "app/page.tsx",
  },
  vessel: {
    dir: "vessel", setup: "npm ci --no-audit --no-fund", clean: "rm -rf .vessel", build: "npx vessel build",
    ship: "rm -rf ../vessel-ship && mkdir ../vessel-ship && cp package.json package-lock.json ../vessel-ship && cp -R .vessel ../vessel-ship/ && cd ../vessel-ship && npm ci --omit=dev --no-audit --no-fund >/dev/null && du -sk .",
    start: ["node", ["node_modules/.bin/vessel", "start", "--port", "PORT"]], dev: ["npx", ["vessel", "dev", "--port", "PORT"]],
    page: "app/page.tsx",
  },
  vein: {
    dir: "vein/web", setup: "cp -R \"$VEIN\" ../vein && cd .. && blood pkg lock && blood pkg fetch", clean: "rm -rf .vein gen ../.blood", build: "vein build",
    ship: "du -sk .vein", start: ["vein", ["start"]], dev: ["vein", ["dev"]], page: "app/page.bloodx",
  },
}

/// Memory of a process and everything it started, in MB. So servers start without npx, which would
/// stay and count for 100 MB.
const memory = (root) => {
  const rows = sh("ps -axo pid=,ppid=,rss=").trim().split("\n").map((l) => l.trim().split(/\s+/).map(Number))
  const mine = new Set([root])
  for (let grew = true; grew;) { grew = false; for (const [p, pp] of rows) if (mine.has(pp) && !mine.has(p)) { mine.add(p); grew = true } }
  return rows.filter(([p]) => mine.has(p)).reduce((s, r) => s + r[2], 0) / 1024
}
const run = async ([cmd, args], cwd, port) => {
  const child = spawn(cmd, args.map((a) => a.replace("PORT", port)), { cwd, env: { ...env, PORT: String(port) }, stdio: "ignore", detached: true })
  for (let i = 0; i < 600; i++) {
    try { if ((await fetch(`http://localhost:${port}/`)).ok) return child } catch {}
    await sleep(100)
  }
  throw new Error(`${cmd} ${args} did not start`)
}
const stop = async (child) => { try { process.kill(-child.pid, "SIGTERM") } catch {} await sleep(1500); try { process.kill(-child.pid, "SIGKILL") } catch {} }
const load = (url, duration) => autocannon({ url, connections: 32, duration })

const results = existsSync(join(work, "results.json")) ? JSON.parse(readFileSync(join(work, "results.json"))) : {}
mkdirSync(work, { recursive: true })
let port = 4100
const names = Object.keys(apps).filter((n) => !process.env.ONLY || process.env.ONLY === n)
for (const name of names) {
  const app = apps[name], cwd = join(work, app.dir), out = (results[name] = { rps: {}, p50: {}, p99: {}, kb: {} })
  rmSync(join(work, name), { recursive: true, force: true })
  cpSync(join(here, name), join(work, name), { recursive: true })
  sh(app.setup, cwd, { VEIN: join(here, "../vein") })

  const builds = []
  for (let i = 0; i < ROUNDS; i++) { sh(app.clean, cwd); const t = performance.now(); sh(app.build, cwd); builds.push(performance.now() - t) }
  out.build_s = median(builds) / 1000
  out.ship_mb = parseInt(sh(app.ship, cwd)) / 1024
  console.error(name, "built", out)
}

// One server at a time, taking turns, so heat and background work hit each alike.
const seen = {}
for (let round = 0; round < ROUNDS; round++) for (const name of names) {
  const app = apps[name], cwd = join(work, app.dir), s = (seen[name] ??= { idle: [], busy: [], after: [], rps: {}, p50: {}, p99: {} })
  const child = await run(app.start, cwd, ++port), at = `http://localhost:${port}`
  const rows = (await (await fetch(at + "/list?from=7")).text()).match(/<li>/g)?.length
  if (rows !== 100) throw new Error(`${name}: ${rows} rows`)
  s.idle.push(memory(child.pid))
  for (const path of ["/", "/list?from=7"]) {
    await load(at + path, 3)
    const r = await load(at + path, SECONDS)
    if (r.non2xx || r.errors) throw new Error(`${name} ${path}: ${r.non2xx} bad, ${r.errors} errors`)
    ;(s.rps[path] ??= []).push(r.requests.average); (s.p50[path] ??= []).push(r.latency.p50); (s.p99[path] ??= []).push(r.latency.p99)
  }
  s.busy.push(memory(child.pid))
  // Garbage collectors give memory back when they get to it.
  await sleep(20000)
  s.after.push(memory(child.pid))
  await stop(child)
  console.error(name, "round", round + 1, JSON.stringify(s.rps))
}
for (const name of names) {
  const s = seen[name], out = results[name]
  out.idle_mb = median(s.idle); out.busy_mb = median(s.busy); out.after_mb = median(s.after)
  for (const k of ["rps", "p50", "p99"]) for (const p in s[k]) out[k][p] = median(s[k][p])
}

// What a visitor downloads, and how long an edit takes to show.
const browser = await chromium.launch({ channel: "chrome" })
for (const name of names) {
  const app = apps[name], cwd = join(work, app.dir), out = results[name]
  let child = await run(app.start, cwd, ++port)
  for (const path of ["/", "/counter"]) {
    const page = await (await browser.newContext()).newPage(), cdp = await page.context().newCDPSession(page)
    let bytes = 0
    await cdp.send("Network.enable"); cdp.on("Network.loadingFinished", (e) => { bytes += e.encodedDataLength })
    await page.goto(`http://localhost:${port}${path}`, { waitUntil: "networkidle" })
    if (path === "/counter") { await page.click("main button"); await page.click("main button"); await page.getByText("Clicked 2 times").waitFor(); await sleep(500) }
    out.kb[path] = bytes / 1024
    await page.context().close()
  }
  await stop(child)

  child = await run(app.dev, cwd, ++port)
  const page = await browser.newPage(), ext = app.page.split(".").pop()
  // A changed heading, a changed value in the markup, a changed function of one line, and more rows.
  // `vein dev` shows the first three before it compiles, so the last is what a change in logic takes.
  const kinds = {
    text: ["", "page", "Hello", (i) => `Edit ${i}`, (i) => ["h1", `Edit ${i}`]],
    value: ["list", "list/page", /from \+ 1\}/, (i) => `from + ${i + 1}}`, (i) => ["h1", `List ${i + 1}`]],
    function: ["list", "list/page", /id \* 3/, (i) => `id * ${i + 3}`, (i) => ["li:nth-child(2) span", `${i + 3} kg`]],
    logic: ["list", "list/page", /(from \+ |length: )100/, (i) => `$1${100 + i}`, (i) => ["li:last-child a", `Item <${99 + i}>`]],
  }
  out.edit_ms = {}
  for (const [kind, [url, path, from, to, shown]] of Object.entries(kinds)) {
    const file = join(cwd, `app/${path}.${ext}`), first = readFileSync(file, "utf8"), edits = []
    await page.goto(`http://localhost:${port}/${url}`); await sleep(3000)
    for (let i = 1; i <= 7; i++) {
      const t = performance.now()
      writeFileSync(file, first.replace(from, to(i)))
      // Looks on every frame. Playwright's own waiting slows down to twice a second.
      await page.waitForFunction(([at, text]) => document.querySelector(at)?.textContent === text, shown(i), { polling: "raf", timeout: 60000 })
      edits.push(performance.now() - t)
      await sleep(4000)
    }
    writeFileSync(file, first); await sleep(4000)
    out.edit_ms[kind] = median(edits.slice(1)) // the first edit warms caches
  }
  await stop(child)
}
await browser.close()
writeFileSync(join(work, "results.json"), JSON.stringify(results, null, 2))
console.log(JSON.stringify(results, null, 2))
process.exit(0)
