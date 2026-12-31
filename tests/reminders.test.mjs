import test from "node:test";
import assert from "node:assert/strict";
import { scheduledAlerts, overdue } from "../src/shared/reminders.ts";
import { initial, makeDay } from "../src/shared/model.ts";
import { subscriptionSchema } from "../src/server/push.ts";
const date = "2027-01-01";
function at(min) {
  return new Date(Date.parse(date + "T00:00:00+05:30") + min * 60000);
}
test("Friday, prayer offsets, start and deadline in the user's timezone", () => {
  const d = initial(),
    day = makeDay(d.settings, date);
  const walk = day.blocks.find((b) => b.title === "Walk");
  assert.equal(
    scheduledAlerts(d, at(360)).find((e) => e.title === "Walk").type,
    "start",
  );
  assert(!overdue(walk, 419));
  assert(overdue(walk, 420));
  assert.equal(
    scheduledAlerts(d, at(420)).find((e) => e.title === "Walk").type,
    "due",
  );
  assert(scheduledAlerts(d, at(750)).some((e) => e.title.includes("Jumu")));
  const fajr = day.blocks.find((b) => b.title.startsWith("Fajr"));
  assert(
    scheduledAlerts(d, at(fajr.start - 30)).some((e) => e.title === "Tahajjud"),
  );
  assert(
    !scheduledAlerts(d, at(fajr.start)).some((e) => e.title === "Tahajjud"),
  );
  d.days[date] = day;
  walk.done = true;
  for (const m of [360, 420])
    assert(!scheduledAlerts(d, at(m)).some((e) => e.title === "Walk"));
});
test("back-to-back tasks emit both due and start events at the boundary", () => {
  const d = initial();
  const atBoundary = scheduledAlerts(d, at(420));
  assert.equal(atBoundary.find((e) => e.title === "Walk")?.type, "due");
  assert.equal(
    atBoundary.find((e) => e.title === "Bath and get ready")?.type,
    "start",
  );
});
test("stable duplicate prevention during retry grace, no late flood", () => {
  const d = initial(),
    find = (m) => scheduledAlerts(d, at(m), 1).find((e) => e.title === "Walk");
  assert.equal(find(360).key, find(361).key);
  assert(!find(362));
  assert.notEqual(find(360).key, find(420).key);
});
test("overnight activity fires once on its actual local end date", () => {
  const d = initial(),
    day = makeDay(d.settings, date);
  day.blocks = [
    {
      ...day.blocks.at(-1),
      title: "Late study",
      start: 1430,
      durationMinutes: 15,
      area: "Learning",
    },
  ];
  d.days[date] = day;
  assert.equal(
    scheduledAlerts(d, at(1445)).find((e) => e.title === "Late study").type,
    "due",
  );
});
test("only accepted push provider URLs are valid", () => {
  const p = { keys: { auth: "a".repeat(22), p256dh: "a".repeat(87) } };
  for (const endpoint of [
    "https://localhost/foo",
    "https://web.push.apple.com.example.org/x",
    "http://web.push.apple.com/x",
  ])
    assert(!subscriptionSchema.safeParse({ ...p, endpoint }).success);
  assert(
    subscriptionSchema.safeParse({
      ...p,
      endpoint: "https://web.push.apple.com/example",
    }).success,
  );
});
