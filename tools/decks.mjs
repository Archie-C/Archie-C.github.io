// Optional online check. Only the local site and the slide dependencies may load.
import { chromium } from "playwright";
import { serve } from "./server.mjs";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const { server, origin } = await serve();
const browser = await chromium.launch(
  existsSync("C:/Program Files/Google/Chrome/Application/chrome.exe")
    ? { channel: "chrome" }
    : {},
);
try {
  const page = await browser.newPage();
  await page.route("**/*", (r) => {
    const u = new URL(r.request().url());
    if (
      u.origin === origin ||
      u.protocol === "file:" ||
      [
        "cdn.jsdelivr.net",
        "fonts.googleapis.com",
        "fonts.gstatic.com",
      ].includes(u.hostname)
    )
      return r.continue();
    return r.abort();
  });
  const urls = [
    [origin + "/slides/presentation-02/", "question-1-predictions"],
    [
      origin +
        "/courses/deep-learning-aau/topics/01-regression/slides/regression-exercises.html",
      "question-one",
    ],
  ];
  if (process.argv[2])
    urls.push([pathToFileURL(process.argv[2]).href, "question-one"]);
  for (const [url, id] of urls) {
    await page.goto(url + "#/" + id);
    await page.waitForFunction(
      (id) => window.Reveal?.isReady() && Reveal.getCurrentSlide()?.id === id,
      id,
    );
    assert((await page.locator(".reveal section").count()) > 3);
    await page.keyboard.press("End");
    await page.waitForFunction((id) => Reveal.getCurrentSlide()?.id !== id, id);
    console.log("Slide deep link and keyboard navigation passed", url);
  }
} finally {
  await browser.close();
  server.close();
}
