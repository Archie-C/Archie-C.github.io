import { chromium } from "playwright";
import { existsSync } from "node:fs";
import { serve } from "./server.mjs";
import assert from "node:assert/strict";
const browser = await chromium.launch(
  existsSync("C:/Program Files/Google/Chrome/Application/chrome.exe")
    ? { channel: "chrome" }
    : {},
);
const { server, origin } = await serve();
try {
  const page = await browser.newPage();
  const failures = [],
    actions = [];
  page.on("pageerror", (err) => failures.push(err.message));
  const data = {
    name: "Anonymous",
    config: { model_max_bytes: 131072, weights_max_bytes: 20971520 },
    submissions: [],
    leaderboard: [],
    arena: [],
  };
  await page.route("**/*", async (r) => {
    const url = new URL(r.request().url());
    if (url.origin === origin) return r.continue();
    if (!url.pathname.endsWith("/model-submissions")) return r.abort();
    const action = url.searchParams.get("action");
    actions.push(action);
    if (action === "name") data.name = r.request().postDataJSON().name;
    assert.equal(url.searchParams.get("exercise"), "twin-gates");
    if (action === "queue")
      data.submissions = [
        {
          id: "one",
          status: "completed",
          created_at: new Date().toISOString(),
          metrics: { elo: 1200 },
        },
      ];
    if (action === "publish") {
      data.submissions[0].selected = true;
      data.leaderboard = [
        {
          name: "Ada",
          score: 1200,
          is_current: true,
          metrics: { wins: 1, losses: 1, draws: 0 },
        },
      ];
      data.arena = [
        {
          key: "test",
          white: "Ada",
          black: "Greedy",
          moves: ["b2b3"],
          winner: 0,
          reason: "forfeit",
        },
      ];
    }
    await r.fulfill({
      json: action === "dashboard" ? data : { id: "one" },
      headers: {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Credentials": "true",
      },
    });
  });
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(
      origin +
        "/courses/deep-learning-aau/topics/06-neural-network-architectures/exercises/practical-exercise/",
    );
    await page.waitForSelector("#board .gate");
    assert.equal(await page.locator("#board div").count(), 36);
    assert.equal(await page.locator("#board .gate").count(), 4);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: "build/gates-" + width + ".png" });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    await page.click("#next");
    assert.match(await page.textContent("#caption"), /Black to move/);
    await page.locator("#seek").press("End");
    assert.match(await page.textContent("#caption"), /gate/);
  }
  await page.getByText(/Save a display name to submit/).waitFor();
  assert.equal(await page.inputValue("#nickname"), "");
  assert.ok(await page.isDisabled("#upload button"));
  for (const name of ["   ", " Anonymous ", "anONYmous"]) {
    await page.fill("#nickname", name);
    assert.ok(await page.isDisabled("#nameForm button"));
  }
  await page.fill("#nickname", "Ada");
  assert.ok(await page.isDisabled("#upload button"));
  assert.ok(!actions.includes("create"));
  await page.click("#nameForm button");
  await page.waitForSelector("#upload button:enabled");
  assert.equal(data.name, "Ada");
  await page.reload();
  await page.waitForSelector("#upload button:enabled");
  assert.equal(await page.inputValue("#nickname"), "Ada");
  for (const [id, name] of [
    ["source", "model.py"],
    ["weights", "weights.safetensors"],
  ]) {
    await page.setInputFiles("#" + id, {
      name,
      mimeType: "application/octet-stream",
      buffer: Buffer.from("test"),
    });
  }
  await page.click("#upload button");
  await page.click("#attempts button");
  await page.click("#matches button");
  assert.match(await page.textContent("#players"), /Ada/);
  assert.equal(actions.filter((a) => a === "upload").length, 2);
  data.incumbent = "one";
  data.submissions.unshift({
    ...data.submissions[0],
    id: "two",
    selected: false,
  });
  await page.reload();
  await page.getByText("Challenge previous model").waitFor();
  data.qualifiers = { two: "pending" };
  await page.reload();
  await page.getByText("Qualifier in progress").waitFor();
  assert.ok(await page.getByText("Qualifier in progress").isDisabled());
  data.qualifiers = { two: "failed" };
  data.arena[0] = {
    ...data.arena[0],
    qualifier: true,
    passed: false,
    white: "Challenger",
    black: "Incumbent",
  };
  await page.reload();
  await page.locator("#matches button").click();
  assert.match(await page.textContent("#matches"), /Did not qualify/);
  assert.ok(await page.locator("#attempts button").first().isDisabled());
  data.closed = true;
  data.leaderboard[0].metrics = { wins: 20, draws: 9, losses: 10 };
  await page.reload();
  await page.getByText(/Submissions closed/).waitFor();
  assert.ok(await page.locator("#upload button").isDisabled());
  assert.match(await page.textContent("#players"), /1200 \*/);
  data.leaderboard[0].metrics.draws++;
  await page.reload();
  await page.getByText(/Submissions closed/).waitFor();
  assert.doesNotMatch(await page.textContent("#players"), /1200 \*/);
  assert.deepEqual(failures, []);
  console.log(
    "Desktop, mobile, replay, upload and publication passed with simulated network responses.",
  );
} finally {
  await browser.close();
  server.close();
}
