import test from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  makeDay,
  overlaps,
  local,
  archive,
  restore,
} from "../src/shared/model.ts";
test("calendar midnight in Kolkata", () => {
  assert.equal(
    local("Asia/Kolkata", new Date("2027-01-01T18:29Z")).date,
    "2027-01-01",
  );
  assert.deepEqual(local("Asia/Kolkata", new Date("2027-01-01T18:30Z")), {
    date: "2027-01-02",
    minute: 0,
  });
});
test("Karachi prayers, offsets, Friday and overlaps", () => {
  const s = initial().settings,
    day = makeDay(s, "2027-01-01");
  assert.equal(day.blocks.length, 18);
  assert(day.blocks.some((b) => b.title.includes("Jumu")));
  assert(!day.blocks.some((b) => b.title.includes("Dhuhr")));
  const [t, f] = day.blocks;
  assert.equal(f.start - t.start, 30);
  s.adjust.fajr = 40;
  const moved = makeDay(s, "2027-01-01");
  const fajr = moved.blocks.find((b) => b.title.startsWith("Fajr"));
  assert.equal(fajr.start, f.start + 40);
  assert(overlaps(moved.blocks, fajr));
  assert.equal(moved.blocks.length, 18);
});
test("round trip and reject invalid imports", () => {
  const data = initial();
  assert.equal(data.settings.alarm, true);
  assert.equal(data.settings.theme, "system");
  data.days["2027-01-01"] = makeDay(data.settings, "2027-01-01");
  data.days["2027-01-01"].blocks[0].done = true;
  assert.deepEqual(restore(archive(data)), data);
  data.settings.alarm = false;
  data.settings.theme = "light";
  assert.equal(restore(archive(data)).settings.alarm, false);
  assert.equal(restore(archive(data)).settings.theme, "light");
  const legacy = JSON.parse(archive(data));
  delete legacy.settings.alarm;
  delete legacy.settings.theme;
  assert.equal(restore(JSON.stringify(legacy)).settings.alarm, true);
  assert.equal(restore(JSON.stringify(legacy)).settings.theme, "system");
  legacy.settings.blocks = [];
  assert.deepEqual(restore(JSON.stringify(legacy)).settings.blocks, []);
  assert.deepEqual(makeDay(legacy.settings, "2027-01-01").blocks, []);
  assert.throws(() => restore('{"format":2}'));
});
