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
  data.days["2027-01-01"] = makeDay(data.settings, "2027-01-01");
  data.days["2027-01-01"].blocks[0].done = true;
  assert.deepEqual(restore(archive(data)), data);
  assert.throws(() => restore('{"format":2}'));
});
