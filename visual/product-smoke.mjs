import fsp from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";

const ROOT = process.cwd();
const OUTPUT = path.join(ROOT, "visual", "product-output");
const BASE_URL = process.env.PRODUCT_URL || "http://127.0.0.1:4173/";

await fsp.mkdir(OUTPUT, { recursive: true });

const browser = await chromium.launch({ headless: true, args: ["--hide-scrollbars"] });
const failures = [];

function near(actual, expected, tolerance = 1) {
  return Math.abs(actual - expected) <= tolerance;
}

function assertMetric(name, actual, expected, tolerance = 1) {
  if (!near(actual, expected, tolerance)) {
    failures.push(`${name}: expected ${expected}±${tolerance}, got ${actual}`);
  }
}

async function measureDesktopStyle(page) {
  return page.evaluate(() => {
    const rect = (selector) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    };
    const style = (selector) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const s = getComputedStyle(el);
      return { fontFamily: s.fontFamily, fontSize: s.fontSize, lineHeight: s.lineHeight };
    };
    const [large, small] = [...document.querySelectorAll("[data-tv-kinds] [data-tv-channel-card]")].map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    });
    return {
      header: rect("[data-tv-header]"),
      logo: rect("[data-tv-logo]"),
      logoStyle: style("[data-tv-logo]"),
      cinema: rect("[data-tv-cinema]"),
      firstKind: rect('[data-tv-kinds] [role="tab"]'),
      large,
      small,
      footer: rect("[data-tv-footer]"),
    };
  });
}

function validateDesktopStyle(metrics) {
  const { header, logo, cinema, firstKind, large, small } = metrics;
  if (!header || !logo || !cinema || !firstKind || !large || !small) {
    failures.push("desktop: missing required visual calibration elements");
    return;
  }

  assertMetric("desktop header height", header.height, 64, 0.5);
  assertMetric("desktop logo left", logo.x, 28, 1);
  assertMetric("desktop sky starts at the very top", cinema.y, 0, 0.5);
  assertMetric("desktop kinds left", firstKind.x, 28, 1);
  assertMetric("desktop large channel left", large.x, 28, 1);
  assertMetric("desktop large channel width", large.width, 573.5, 1);
  assertMetric("desktop small channel width", small.width, 276.75, 1);
  assertMetric("desktop channel gap", small.x - (large.x + large.width), 20, 0.75);

  const logoFamily = metrics.logoStyle?.fontFamily || "";
  if (!/Allura|Sacramento/i.test(logoFamily)) {
    failures.push(`desktop logo font stack regressed: ${logoFamily || "missing"}`);
  }
}

async function capture(name, viewport) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    locale: "en-US",
    timezoneId: "UTC",
    colorScheme: "dark",
    reducedMotion: "reduce",
  });

  // UI smoke owns rendering/navigation while Product CI owns provider playback.
  await context.addInitScript(() => {
    class HlsMock {
      static isSupported() { return true; }
      static Events = { ERROR: "error" };
      on() {}
      loadSource() {}
      attachMedia() {}
      destroy() {}
    }
    window.Hls = HlsMock;
    window.mpegts = {
      isSupported: () => false,
      getFeatureList: () => ({ mseH265Playback: false }),
    };
  });

  const page = await context.newPage();
  const consoleErrors = [];
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    // Decorative editorial images/fonts have deterministic fallbacks and should
    // not turn an otherwise healthy product render red in CI.
    if (/Failed to load resource|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION/i.test(text)) return;
    consoleErrors.push(text);
  });
  page.on("pageerror", (error) => consoleErrors.push(error.message));

  await page.goto(BASE_URL, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.locator('[data-tv-home-row="movies"]').waitFor({ timeout: 30_000 });
  const kinds = await page.locator('[data-tv-kinds] [role="tab"]').allTextContents();
  if (kinds.length !== 6) failures.push(`${name}: expected 6 kinds of channel, got ${kinds.join(", ")}`);
  const seen = new Set();
  for (const kind of ["Arabic", "Movies"]) {
    await page.getByRole("tab", { name: kind, exact: true }).click();
    const row = page.locator(`[data-tv-home-row="${kind.toLowerCase()}"]`);
    await row.waitFor({ timeout: 30_000 });
    const links = await row.locator('a[href^="/watch/"]').evaluateAll((cards) => cards.map((card) => card.getAttribute("href")));
    if (links.length !== 5) failures.push(`${name}: expected 5 ${kind} channels, got ${links.length}`);
    if (links.some((link) => seen.has(link))) failures.push(`${name}: a channel is under two kinds`);
    links.forEach((link) => seen.add(link));
  }
  const homeWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  if (homeWidth > viewport.width) failures.push(`${name}: the home page is ${homeWidth}px wide`);
  await page.evaluate(() => document.fonts?.ready);

  const liveCount = await page.locator('[data-tv-kinds] a[href^="/watch/"]').count();

  const styleMetrics = name === "desktop" ? await measureDesktopStyle(page) : null;
  if (styleMetrics) validateDesktopStyle(styleMetrics);

  await page.screenshot({ path: path.join(OUTPUT, `${name}-home.png`), fullPage: true });

  // The TV guide comes from outside, so only the page itself is required here.
  await page.goto(new URL("/now", BASE_URL).toString(), { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "What's on now" }).waitFor({ timeout: 30_000 });
  await page.locator('a[href^="/watch/"]').first().waitFor({ timeout: 60_000 });
  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  if (pageWidth > viewport.width) failures.push(`${name}: what's on now is ${pageWidth}px wide`);
  await page.screenshot({ path: path.join(OUTPUT, `${name}-now.png`), fullPage: true });

  await page.goto(new URL("/now/movies", BASE_URL).toString(), { waitUntil: "domcontentloaded" });
  await page.locator('[aria-current="page"]', { hasText: "Movies" }).waitFor({ timeout: 30_000 });
  await page.locator('a[href^="/watch/"]').first().waitFor({ timeout: 30_000 });
  const moviesCount = await page.locator('a[href^="/watch/"]').count();
  if (moviesCount < 5) failures.push(`${name}: movies resolved only ${moviesCount} channels`);
  await page.screenshot({ path: path.join(OUTPUT, `${name}-movies.png`), fullPage: true });

  await page.goto(new URL("/watch/hbo", BASE_URL).toString(), { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "HBO", exact: true }).waitFor({ timeout: 30_000 });
  await page.getByRole("button", { name: /favorites/i }).waitFor({ timeout: 30_000 });
  const videoCount = await page.locator("video").count();
  if (videoCount !== 1) failures.push(`${name}: expected exactly one video player, got ${videoCount}`);
  await page.screenshot({ path: path.join(OUTPUT, `${name}-watch.png`), fullPage: true });

  if (consoleErrors.length) {
    failures.push(`${name}: console/page errors: ${consoleErrors.slice(0, 8).join(" | ")}`);
  }

  await context.close();
  return { name, viewport, liveCount, moviesCount, videoCount, styleMetrics, consoleErrors };
}

try {
  const results = [];
  results.push(await capture("desktop", { width: 1223, height: 1000 }));
  results.push(await capture("mobile", { width: 390, height: 844 }));
  const report = { generatedAt: new Date().toISOString(), url: BASE_URL, results, failures };
  await fsp.writeFile(path.join(OUTPUT, "report.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
  if (failures.length) process.exitCode = 1;
} finally {
  await browser.close();
}
