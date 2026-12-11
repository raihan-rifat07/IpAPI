const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { chromium } = require("playwright");

const BASE = process.env.TRACKER_URL || "http://127.0.0.1:8787";
const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "docs", "demo");
const TMP = path.join(OUT, "raw");
const HERO = process.env.TRACKER_HERO || "103.4.145.10";

async function type(page, selector, text) {
  await page.click(selector);
  await page.keyboard.press("Control+A");
  for (const ch of text) {
    await page.keyboard.type(ch);
    await page.waitForTimeout(70);
  }
}

async function main() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(TMP, { recursive: true });
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, colorScheme: "dark", recordVideo: { dir: TMP, size: { width: 1280, height: 720 } } });
  await context.addInitScript(() => {
    try {
      localStorage.setItem("tracker", JSON.stringify({ state: { theme: "dark", lang: "en", strategy: "fallback", units: "km", history: [], watch: [] }, version: 0 }));
    } catch {}
  });
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(2600);
  await page.mouse.move(640, 360);
  await type(page, "input", HERO);
  await page.waitForTimeout(500);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(3500);
  await page.mouse.wheel(0, 420);
  await page.waitForTimeout(1200);
  const canvas = await page.$("canvas");
  if (canvas) {
    const box = await canvas.boundingBox();
    if (box) {
      await canvas.scrollIntoViewIfNeeded();
      const b = await canvas.boundingBox();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2 + 160, b.y + b.height / 2 + 30, { steps: 25 });
      await page.mouse.up();
      await page.waitForTimeout(1800);
    }
  }
  await page.mouse.wheel(0, 700);
  await page.waitForTimeout(1500);
  await page.mouse.wheel(0, -2000);
  await page.waitForTimeout(800);
  await page.keyboard.press("Control+k");
  await page.waitForTimeout(900);
  await page.keyboard.type("compare", { delay: 90 });
  await page.waitForTimeout(900);
  await page.keyboard.press("Escape");
  await page.goto(`${BASE}/compare/8.8.8.8`, { waitUntil: "networkidle" });
  await page.waitForTimeout(3000);
  await page.goto(`${BASE}/tools/cidr`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2200);
  await page.goto(`${BASE}/api`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2500);
  await page.goto(`${BASE}/ip/1.1.1.1`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2200);
  const toggle = await page.$('[aria-label*="heme" i]');
  if (toggle) {
    await toggle.click();
    await page.waitForTimeout(2200);
  }
  await page.close();
  await context.close();
  await browser.close();
  const raw = fs.readdirSync(TMP).find((f) => f.endsWith(".webm"));
  const src = path.join(TMP, raw);
  const mp4 = path.join(OUT, "tracker-demo.mp4");
  const gif = path.join(OUT, "tracker-demo.gif");
  execFileSync("ffmpeg", ["-y", "-i", src, "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", mp4], { stdio: "ignore" });
  execFileSync("ffmpeg", ["-y", "-i", src, "-vf", "fps=12,scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4", "-loop", "0", gif], { stdio: "ignore" });
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fs.statSync(mp4).size, fs.statSync(gif).size);
}

main();
