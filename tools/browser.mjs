import { chromium } from "playwright";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { serve } from "./server.mjs";
import assert from "node:assert/strict";

const baseline = process.argv.includes("--baseline");
const dir = ".cache/site/" + (baseline ? "before" : "after");
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch(
  existsSync("C:/Program Files/Google/Chrome/Application/chrome.exe")
    ? { channel: "chrome" }
    : {},
);
const { server, origin } = await serve();
const course = "/courses/deep-learning-aau/";
const lesson = course + "topics/03-neural-networks/activation-functions/";
const metrics = [];
try {
  const page = await browser.newPage();
  await page.route("**/*", (route) =>
    route.request().url().startsWith(origin) ? route.continue() : route.abort(),
  );
  for (const width of [1440, 1280, 768, 375, 430]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [name, url] of Object.entries({
      home: "/",
      research: "/research/",
      course,
      lesson,
      app: "/a-level/",
    })) {
      await page.goto(origin + url);
      await page.evaluate(() => document.fonts.ready);
      metrics.push({
        width,
        name,
        ...(await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - innerWidth,
          bytes: performance
            .getEntriesByType("resource")
            .concat(performance.getEntriesByType("navigation"))
            .reduce((n, r) => n + r.encodedBodySize, 0),
          y: document.querySelector("h1")?.getBoundingClientRect().top,
        }))),
      });
      await page.screenshot({ path: dir + "/" + name + width + ".png" });
    }
  }
  writeFileSync(dir + "/metrics.json", JSON.stringify(metrics, null, 2));
  console.table(metrics.filter((m) => m.width === 375 || m.width === 1440));
} finally {
  await browser.close();
  server.close();
}
