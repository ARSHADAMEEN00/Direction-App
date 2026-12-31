import { chromium } from "playwright";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { connect } from "../src/server/db.ts";
import assert from "node:assert/strict";
const code = randomBytes(24).toString("hex");
const origin = "http://localhost:3217";
process.env.MONGODB_DB = "direction_smoke_" + randomBytes(6).toString("hex");
let server;
async function boot() {
  server = spawn(process.execPath, ["src/server/index.ts"], {
    env: { ...process.env, APP_ORIGIN: origin, PORT: "3217" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise((ok, fail) => {
    server.stdout.once("data", ok);
    server.once("exit", () => fail(Error("Server stopped")));
  });
}
async function stop() {
  if (server && server.exitCode === null) {
    server.kill();
    await new Promise((ok) => server.once("exit", ok));
  }
}
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
try {
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 },
    isMobile: true,
    hasTouch: true,
  });
  page.setDefaultTimeout(9000);
  page.on("pageerror", (e) => console.error(e.name, e.message));
  page.on("response", (r) => {
    if (!r.ok()) console.log(r.status(), r.url());
  });
  await boot();
  const icon = await browser.newPage({ viewport: { width: 180, height: 180 } });
  await icon.goto(origin + "/icon.svg");
  await icon.screenshot({
    path: "/tmp/direction-apple.png",
    omitBackground: true,
  });
  await icon.close();
  await page.goto(origin);
  const click = (txt) => page.getByText(txt, { exact: true }).first().click();
  await page.getByText("Welcome back").waitFor();
  assert((await page.title()).includes("Daywise"));
  for (const asset of [
    "/manifest.webmanifest",
    "/robots.txt",
    "/sitemap.xml",
    "/logo.svg",
    "/icon-192.png",
    "/icon-512.png",
    "/og-image.png",
  ]) {
    assert.equal((await page.request.get(origin + asset)).status(), 200);
  }
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "/tmp/direction-login.png" });
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.screenshot({ path: "/tmp/direction-wide.png" });
  await page.setViewportSize({ width: 360, height: 800 });
  await click("New to Daywise? Sign up");
  const field = page.locator("[name=password]");
  assert.equal(await field.getAttribute("minlength"), "4");
  assert.equal(await field.getAttribute("maxlength"), "6");
  // Valid lengths reach authentication.
  for (const length of [3, 4, 5, 6, 7]) {
    const response = await page.request.post(origin + "/api/v1/login", {
      headers: { Origin: origin },
      data: { email: "test@example.invalid", password: "x".repeat(length) },
    });
    assert.equal(response.status(), length < 4 || length > 6 ? 400 : 401);
  }
  assert.equal(await page.locator("[name=code]").count(), 0);
  const credentials = async () => {
    await page.locator("[name=email]").fill("test@example.invalid");
    await page.locator("[name=password]").fill(code.slice(0, 6));
  };
  await credentials();
  await click("Create account");
  await page.getByRole("heading", { name: "Enable notifications" }).waitFor();
  await click("Not now");
  await page.getByRole("heading", { name: "Welcome to Daywise" }).waitFor();
  await click("Use Example");
  await page.getByRole("heading", { name: "Use your location" }).waitFor();
  await click("Not now");
  await page.getByText("Today", { exact: true }).first().waitFor();
  await page.screenshot({ path: "/tmp/direction-today.png" });
  assert(await page.evaluate(() => document.body.scrollWidth <= 360));
  await page.setViewportSize({ width: 393, height: 852 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.screenshot({ path: "/tmp/direction-dark.png" });
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByLabel("Add to today", { exact: true }).click();
  await page.getByPlaceholder("What’s the plan?").fill("Read an essay");
  await page.getByLabel("Start", { exact: true }).fill("10:00");
  await page.screenshot({ path: "/tmp/direction-add.png" });
  await click("Add activity");
  await page.getByLabel("Complete Read an essay").waitFor();
  await page.getByText("Reflection", { exact: true }).click();
  await page.getByLabel("Complete Walk").waitFor({ state: "hidden" });
  await click("Timeline");
  await click("Write one intention for today");
  await page.locator("textarea").first().fill("Focus");
  await page.getByText("Night reflection").click();
  await page.locator("textarea").first().fill("Family time");
  await page
    .getByLabel("What will I change tomorrow?")
    .fill("Read before breakfast");
  const saved = () => page.getByText("Saved", { exact: true }).waitFor();
  await saved();
  await click("Review");
  await page.screenshot({ path: "/tmp/direction-review.png" });
  await page.getByText("Family time", { exact: false }).first().waitFor();
  await page.locator("nav").getByText("Direction").click();
  await page.locator("textarea").first().fill("Make time");
  await click("Save direction");
  await saved();
  await page.locator("nav").getByText("Today").click();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.context().setOffline(true);
  await page.reload();
  const walk = page.getByLabel("Complete Walk", { exact: true });
  await walk.click();
  await click("Energised");
  await page.context().setOffline(false);
  await saved();
  await stop();

  await boot();
  await page.reload();
  await walk.waitFor();
  assert.equal(await walk.getAttribute("aria-pressed"), "true");
  await click("Settings");
  await page.getByRole("heading", { name: "Profile & template" }).waitFor();
  const prayerToggle = page.getByRole("button", {
    name: /Include prayer times/i,
  });
  assert.equal(await prayerToggle.getAttribute("aria-pressed"), "true");
  await prayerToggle.click();
  assert.equal(await prayerToggle.getAttribute("aria-pressed"), "false");
  assert.equal(
    await page.getByRole("heading", { name: "Prayer times" }).count(),
    0,
  );
  await prayerToggle.click();
  assert.equal(await prayerToggle.getAttribute("aria-pressed"), "true");
  await page.getByRole("heading", { name: "Prayer times" }).waitFor();
  await page.getByRole("heading", { name: "Appearance" }).waitFor();
  await page.emulateMedia({ colorScheme: "dark" });
  await click("Light");
  assert.equal(
    await page.evaluate(() => document.documentElement.dataset.theme),
    "light",
  );
  assert.equal(
    await page.evaluate(() =>
      document.documentElement.classList.contains("dark"),
    ),
    false,
  );
  await click("System");
  assert.equal(
    await page.evaluate(() => document.documentElement.dataset.theme),
    "dark",
  );
  await page.emulateMedia({ colorScheme: "light" });
  await page.getByRole("heading", { name: "Reminders" }).waitFor();
  const alarmToggle = page.getByRole("button", { name: /Task start alarm/i });
  assert.equal(await alarmToggle.getAttribute("aria-pressed"), "true");
  await alarmToggle.click();
  assert.equal(await alarmToggle.getAttribute("aria-pressed"), "false");
  await alarmToggle.click();
  assert.equal(await alarmToggle.getAttribute("aria-pressed"), "true");
  await click("Test 5-second alarm");
  await click("Stop 5-second alarm");
  const config = await (
    await page.request.get(origin + "/api/v1/reminders")
  ).json();
  assert.equal(config.enabled, false);
  assert(config.publicKey.length > 80 && !config.privateKey);
  const invalid = await page.request.post(origin + "/api/v1/reminders", {
    headers: { Origin: origin },
    data: {
      action: "enable",
      subscription: { endpoint: "https://invalid.example/test", keys: {} },
    },
  });
  assert.equal(invalid.status(), 400);
  await page.screenshot({ path: "/tmp/direction-settings.png" });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    click("Export JSON ↓"),
  ]);
  const path = await download.path();
  const fs = await import("node:fs");
  const contents = JSON.parse(fs.readFileSync(path, "utf8"));
  assert.equal(contents.history[0].text, "Make time");
  assert(!JSON.stringify(contents).includes(code));
  await page.locator("nav").getByText("Direction").click();
  await page.locator("textarea").fill("Different statement");
  await click("Save direction");
  await saved();
  await click("Settings");
  await page.screenshot({ path: "/tmp/direction-settings.png" });
  page.once("dialog", (dialog) => dialog.accept());
  await page.locator("input[type=file]").setInputFiles({
    name: "restore.json",
    mimeType: "application/json",
    buffer: fs.readFileSync(path),
  });
  await page.getByText("Imported").waitFor();
  await saved();
  await page.reload();
  await page.getByText("Make time", { exact: true }).waitFor();
  await click("Settings");
  await page.screenshot({ path: "/tmp/direction-settings.png" });
  await click("Sign out");
  await page.getByText("Welcome back").waitFor();
  await credentials();
  await click("Sign in");
  await page.getByRole("heading", { name: "Enable notifications" }).waitFor();
  await click("Not now");
  await page.getByRole("heading", { name: "Use your location" }).waitFor();
  await page.context().grantPermissions(["geolocation"], { origin });
  await page
    .context()
    .setGeolocation({ latitude: 11.2588, longitude: 75.7804 });
  await click("Allow location");
  await walk.waitFor();
  await saved();
  const second = await browser.newPage();
  await second
    .context()
    .grantPermissions(["notifications", "geolocation"], { origin });
  await second.goto(origin);
  await second.locator("[name=email]").fill("test@example.invalid");
  await second.locator("[name=password]").fill(code.slice(0, 6));
  await second.getByText("Sign in", { exact: true }).click();
  second.setDefaultTimeout(8000);
  await second.getByText("Make time", { exact: true }).waitFor();
  assert.equal(
    await second.getByRole("heading", { name: "Enable notifications" }).count(),
    0,
  );
  assert.equal(
    await second.getByRole("heading", { name: "Use your location" }).count(),
    0,
  );
  const state = async (p) =>
    await (await p.request.get(origin + "/api/v1/state")).json();
  const first = await state(page);
  assert.equal(first.user_id, (await state(second)).user_id);
  await second.getByText("Settings", { exact: true }).click();
  await second.getByText("Sign out", { exact: true }).click();
  await second.getByText("Welcome back").waitFor();
  assert.equal((await state(page)).user_id, first.user_id);
  await second.getByText("New to Daywise? Sign up").click();
  await second.locator("[name=email]").fill("TEST@example.invalid");
  await second.locator("[name=password]").fill("1234");
  await second.getByText("Create account", { exact: true }).click();
  await second
    .getByText("An account already uses this email.", { exact: false })
    .waitFor();
  await second.locator("[name=email]").fill("other@example.invalid");
  await second.getByText("Create account", { exact: true }).click();
  await second.getByRole("heading", { name: "Welcome to Daywise" }).waitFor();
  await second.screenshot({ path: "/tmp/direction-onboarding.png" });
  await second.getByText("No, skip prayers", { exact: true }).click();
  await second.getByText("Student", { exact: true }).click();
  await second.getByText("Create empty", { exact: true }).click();
  assert.equal(
    await second.getByRole("heading", { name: "Use your location" }).count(),
    0,
  );
  assert.equal(
    await second.getByText("Set prayer location", { exact: false }).count(),
    0,
  );
  await second.getByText("No events scheduled", { exact: true }).waitFor();
  await second.getByText("Saved", { exact: true }).waitFor();
  const other = await state(second);
  assert.notEqual(first.user_id, other.user_id);
  assert.equal(other.data.settings.worshipper, false);
  assert.equal(other.data.settings.role, "student");
  assert.deepEqual(other.data.settings.blocks, []);
  assert.deepEqual(other.data.days, {});
  assert.equal(other.data.history.length, 0);
  const stale = await second.request.put(origin + "/api/v1/state", {
    headers: { Origin: origin, "X-Direction-Account": first.user_id },
    data: { data: first.data, rev: 0 },
  });
  assert.equal(stale.status(), 401);
  assert.equal((await state(second)).rev, other.rev);
  await second.getByText("Add event", { exact: true }).click();
  await second.getByPlaceholder("What’s the plan?").fill("Daily focus");
  await second.getByLabel("Start", { exact: true }).fill("08:00");
  await second.getByRole("button", { name: /Repeat in my timetable/i }).click();
  await second.getByText("Add activity", { exact: true }).click();
  await second.getByLabel("Complete Daily focus", { exact: true }).waitFor();
  const swipeRow = second.locator(".swipe-content").first();
  const box = await swipeRow.boundingBox();
  await second.mouse.move(box.x + box.width - 24, box.y + box.height / 2);
  await second.mouse.down();
  await second.mouse.move(box.x + box.width - 140, box.y + box.height / 2, {
    steps: 8,
  });
  await second.mouse.up();
  await second.getByLabel("Remove Daily focus", { exact: true }).click();
  await second.getByText("Remove for today only", { exact: true }).click();
  await second.getByText("No events scheduled", { exact: true }).waitFor();
  await second.getByText("Saved", { exact: true }).waitFor();
  assert.equal((await state(second)).data.settings.blocks.length, 1);
  await second.getByText("Add event", { exact: true }).click();
  await second.getByPlaceholder("What’s the plan?").fill("Evening review");
  await second.getByLabel("Start", { exact: true }).fill("18:00");
  await second.getByRole("button", { name: /Repeat in my timetable/i }).click();
  await second.getByText("Add activity", { exact: true }).click();
  const swipeRow2 = second.locator(".swipe-content").first();
  const box2 = await swipeRow2.boundingBox();
  await second.mouse.move(box2.x + box2.width - 24, box2.y + box2.height / 2);
  await second.mouse.down();
  await second.mouse.move(box2.x + box2.width - 140, box2.y + box2.height / 2, {
    steps: 8,
  });
  await second.mouse.up();
  await second.getByLabel("Remove Evening review", { exact: true }).click();
  await second.getByText("Remove completely", { exact: true }).click();
  await second.getByText("No events scheduled", { exact: true }).waitFor();
  await second.getByText("Saved", { exact: true }).waitFor();
  assert.equal((await state(second)).data.settings.blocks.length, 1);
  await second.getByText("Write one intention for today").click();
  await second.locator("textarea").first().fill("Second account");
  await second.getByText("Saved", { exact: true }).waitFor();
  if (new Date().getSeconds() >= 55) await second.waitForTimeout(5500);
  const nowHHMM = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
  await second.getByLabel("Add to today", { exact: true }).click();
  await second.getByPlaceholder("What’s the plan?").fill("Alarm check");
  await second.getByLabel("Start", { exact: true }).fill(nowHHMM);
  await second.getByText("Add activity", { exact: true }).click();
  await second.locator('.live-alert[data-ringing="true"]').waitFor();
  await second.getByLabel("Stop alarm", { exact: true }).click();
  assert.equal(
    await second.locator('.live-alert[data-ringing="true"]').count(),
    0,
  );
  await second.getByText("Saved", { exact: true }).waitFor();
  await second.getByText("Settings", { exact: true }).click();
  second.once("dialog", (dialog) => dialog.accept());
  await second
    .getByText("Create template from profile", { exact: true })
    .click();
  await second.getByText("Template updated from profile").waitFor();
  await second.getByText("Saved", { exact: true }).waitFor();
  const generated = (await state(second)).data.settings.blocks;
  assert(generated.length >= 3);
  assert.equal(
    generated.some((b) => b.area === "Worship"),
    false,
  );
  assert.deepEqual((await state(page)).data, first.data);
  await page.clock.setFixedTime(new Date(Date.now() + 86400000));
  await page.reload();
  await page.getByText("Use as today’s intention").click();
  assert.equal(
    await page.locator("textarea").first().inputValue(),
    "Read before breakfast",
  );
  assert.equal(await page.getByLabel("Complete Read an essay").count(), 0);
  await saved();
  await page.reload();
  await page.getByText("Read before breakfast", { exact: true }).waitFor();
  console.log("Browser smoke passed");
} finally {
  await browser.close();
  await stop();
  const { db, client } = await connect();
  try {
    if (/^direction_smoke_[a-f0-9]{12}$/.test(db.databaseName))
      await db.dropDatabase();
  } finally {
    await client.close();
  }
}
