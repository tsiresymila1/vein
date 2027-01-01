// Films docs/video/index.html:  TOOLS=/tmp/tools node docs/video/render.mjs OUT.mp4 [SOUND.wav]
// or, to look at a few moments:  TOOLS=/tmp/tools node docs/video/render.mjs --at 2,5.5 FOLDER
// TOOLS is a folder with playwright-core, as for bench/run.mjs. It uses Chrome and ffmpeg.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { extname, join, normalize } from "node:path";
const { chromium } = createRequire(join(process.env.TOOLS, "x.js"))("playwright-core");
const FPS = 60, here = import.meta.dirname, TYPES = { ".html": "text/html", ".js": "text/javascript", ".woff2": "font/woff2" };

const server = createServer(async (req, res) => {
  const path = normalize(new URL(req.url, "http://x").pathname);
  for (const root of [here, join(here, "../web/public")]) try {
    const body = await readFile(join(root, path === "/" ? "index.html" : path));
    return res.writeHead(200, { "content-type": TYPES[extname(path === "/" ? ".html" : path)] ?? TYPES[path === "/" ? ".html" : ""] ?? "application/octet-stream" }).end(body);
  } catch {}
  res.writeHead(404).end();
}).listen(0, "127.0.0.1");
await once(server, "listening");
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on("pageerror", (e) => { console.error(e); process.exit(1); });
await page.goto(`http://127.0.0.1:${server.address().port}/`);
// By a timer: the page replaces requestAnimationFrame, which this would wait on otherwise.
await page.waitForFunction(() => window.ready, null, { polling: 100 });
const at = process.argv[2] === "--at" ? process.argv[3].split(",").map(Number) : null;
const frames = Math.round((await page.evaluate(() => window.LENGTH)) * FPS);
let film;
if (!at) {
  const [out, sound] = process.argv.slice(2);
  film = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", `${FPS}`, "-i", "-", ...(sound ? ["-i", sound, "-c:a", "aac", "-b:a", "192k", "-shortest"] : []),
    "-vf", "scale=out_color_matrix=bt709:out_range=tv:flags=bicubic+accurate_rnd+full_chroma_int,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart", out], { stdio: ["pipe", "inherit", "inherit"] });
  // Without ffmpeg there is nobody left to wait for.
  film.on("error", (e) => { console.error(e.message); process.exit(1); });
  film.on("exit", (code) => { if (code !== 0) { console.error(`ffmpeg stopped with ${code}`); process.exit(1); } });
  film.stdin.on("error", () => {});
}
for (let i = 0; i < frames; i++) {
  const t = i / FPS, still = at?.some((a) => Math.round(a * FPS) === i);
  await page.evaluate((t) => frame(t), t);
  if (at && !still) continue;
  const shot = await page.screenshot(still ? { path: join(process.argv[4], `${t.toFixed(2)}.png`) } : { type: "jpeg", quality: 97 });
  if (film && !film.stdin.write(shot)) await once(film.stdin, "drain");
  if (film && i % 300 === 0) console.log(`${i}/${frames}`);
}
if (film) { film.stdin.end(); await once(film, "close"); }
await browser.close();
server.close();
