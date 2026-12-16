import { chromium } from "playwright";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { serve } from "./server.mjs";
import assert from "node:assert/strict";
import { entries } from "./site.mjs";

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
  const errors = [];
  page.on("pageerror", (err) => errors.push(page.url() + " " + err.message));
  page.on("response", (res) => {
    if (res.url().startsWith(origin) && res.status() >= 400)
      errors.push(res.url());
  });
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
      if (name === "app") await page.locator("h1").first().waitFor();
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
  if (!baseline) {
    for (const m of metrics)
      assert.equal(m.overflow, 0, m.name + " at " + m.width);
    await page.setViewportSize({ width: 375, height: 840 });
    // Exercise math layout without depending on external CDN availability.
    await page.route(/\/katex@[^/]+\/dist\//, (route) => {
      const asset = new URL(route.request().url()).pathname
        .split("/dist/")[1]
        .replace("contrib/", "");
      return route.fulfill({ path: "a-level/assets/vendor/" + asset });
    });
    for (const entry of entries) {
      if (entry.deck) continue; // Reveal decks require their own online smoke test.
      await page.goto(origin + entry.url);
      await page.evaluate(() => document.fonts.ready);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
        0,
        entry.url,
      );
      if (entry.url === lesson) {
        assert((await page.locator(".katex").count()) > 0);
        assert(await page.locator("#activation-controls").isVisible());
        await page.selectOption("#activation-kind", "tanh");
        await page.locator("#activation-input").fill("0");
        assert.match(
          await page.innerText("#activation-readout"),
          /slope = 1\.0000/,
        );
        await page.locator(".mobile-list summary").click();
        assert.match(
          await page.innerText(".mobile-list [aria-current=page]"),
          /3\.3/,
        );
      }
    }
    await page.goto(origin + course);
    assert(
      !(await page.evaluate(() =>
        performance
          .getEntriesByType("resource")
          .some((r) => r.name.includes("search-index")),
      )),
    );
    await page.locator(".search-open").click();
    await page.fill("#search-query", "SOFTma");
    const first = page.locator("#course-search li a").first();
    await first.waitFor();
    assert.match(
      await first.getAttribute("href"),
      /multiclass-classification-and-softmax/,
    );
    await page.keyboard.press("ArrowDown");
    assert(await first.evaluate((el) => el === document.activeElement));
    await page.keyboard.press("Escape");
    assert(!(await page.isVisible("#course-search")));
    await page.locator(".search-open").click();
    await page.fill("#search-query", "no-such-lesson-zz");
    assert.match(
      await page.innerText("#course-search [role=status]"),
      /No results/,
    );
    await page.fill("#search-query", "adagrad");
    await page.keyboard.press("Enter");
    await page.waitForURL("**/adaptive-optimization/#adagrad");
    assert.deepEqual(errors, []);
    const plain = await browser.newPage({
      javaScriptEnabled: false,
      viewport: { width: 375, height: 840 },
    });
    await plain.route("**/*", (route) =>
      route.request().url().startsWith(origin)
        ? route.continue()
        : route.abort(),
    );
    await plain.goto(origin + lesson);
    await plain.locator("summary").first().click();
    assert(await plain.locator(".mobile-list a").first().isVisible());
    console.log(
      "Mobile layouts, math, interactive activation chart, search and JS-free navigation passed.",
    );
  }
} finally {
  await browser.close();
  server.close();
}
