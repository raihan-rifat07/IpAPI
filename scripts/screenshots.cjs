const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const BASE = process.env.TRACKER_URL || "http://127.0.0.1:8787";
const ROOT = path.resolve(__dirname, "..");
const SHOTS = path.join(ROOT, "docs", "screenshots");
const PUBLIC = path.join(ROOT, "apps", "web", "public");
const HERO = process.env.TRACKER_HERO || "103.4.145.10";
const OTHER = process.env.TRACKER_OTHER || "195.201.201.201";

const ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox"];

async function open(browser, { width = 1600, height = 1000, scale = 1, theme = "dark", mobile = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, colorScheme: theme, isMobile: mobile, hasTouch: mobile });
  await context.addInitScript((value) => {
    try {
      localStorage.setItem("tracker", JSON.stringify({ state: { theme: value, lang: "en", strategy: "fallback", units: "km", history: [], watch: [] }, version: 0 }));
    } catch {}
  }, theme);
  return context.newPage();
}

async function shot(browser, name, route, options = {}, act) {
  const page = await open(browser, options);
  await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(options.wait ?? 3500);
  if (act) await act(page);
  const file = path.join(options.out ?? SHOTS, name);
  await page.screenshot({ path: file, fullPage: options.full === true });
  await page.context().close();
  console.log("wrote", path.relative(ROOT, file));
}

async function icon(browser, size, name) {
  const svg = fs.readFileSync(path.join(PUBLIC, "favicon.svg"), "utf8");
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0;background:transparent">${svg.replace("<svg ", `<svg width="${size}" height="${size}" `)}</body>`);
  await page.screenshot({ path: path.join(PUBLIC, name), omitBackground: true });
  await page.close();
  console.log("wrote", name);
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch({ args: ARGS });
  await icon(browser, 192, "icon-192.png");
  await icon(browser, 512, "icon-512.png");
  await shot(browser, "og.png", "/og", { width: 1200, height: 630, out: PUBLIC, wait: 4000 });
  await shot(browser, "explorer-dark.png", `/ip/${HERO}`, { width: 1600, height: 1000 });
  await shot(browser, "explorer-light.png", `/ip/${HERO}`, { width: 1600, height: 1000, theme: "light" });
  await shot(browser, "explorer-full.png", `/ip/${HERO}`, { width: 1440, height: 900, full: true });
  await shot(browser, "compare.png", `/compare/${OTHER}`, { width: 1600, height: 1000 });
  await shot(browser, "tools.png", "/tools/cidr?q=10.20.0.0/21", { width: 1600, height: 1000, wait: 1500 });
  await shot(browser, "api.png", "/api", { width: 1600, height: 1000, wait: 1500 });
  await shot(browser, "palette.png", `/ip/${HERO}`, { width: 1600, height: 1000 }, async (page) => {
    await page.keyboard.press("Control+k");
    await page.keyboard.type("195.201");
    await page.waitForTimeout(600);
  });
  await shot(browser, "batch.png", "/batch", { width: 1600, height: 1000, wait: 1500 }, async (page) => {
    await page.getByRole("button", { name: "Run" }).click();
    await page.waitForTimeout(3500);
  });
  await shot(browser, "mobile.png", `/ip/${HERO}`, { width: 390, height: 844, scale: 2, mobile: true });
  await browser.close();
})();
