import test from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  makeDay,
  archive,
  restore,
  overlaps,
  removeEntry,
} from "../src/shared/model.ts";
test("a one-off activity survives restore without changing tomorrow or the template", () => {
  const data = initial();
  const day = makeDay(data.settings, "2027-01-04");
  const extra = {
    ...day.blocks[0],
    title: "Read an essay",
    area: "Learning",
    time: { fixed: "10:00" },
    start: 600,
    durationMinutes: 30,
    extra: true,
  };
  day.blocks.push(extra);
  data.days["2027-01-04"] = day;
  const copy = restore(archive(data));
  assert.deepEqual(copy.days["2027-01-04"].blocks.at(-1), extra);
  assert.ok(overlaps(day.blocks, extra));
  assert.equal(
    makeDay(copy.settings, "2027-01-05").blocks.some(
      (b) => b.title === extra.title,
    ),
    false,
  );
});
test("removing a template event for today only vs completely only affects this user state", () => {
  const data = initial();
  const otherUser = initial();
  const todayBlocks = makeDay(data.settings, "2027-01-04").blocks;
  const walkIdx = todayBlocks.findIndex((b) => b.title === "Walk");
  const todayOnly = removeEntry(data, "2027-01-04", walkIdx, "today");
  assert.equal(
    todayOnly.days["2027-01-04"].blocks.some((b) => b.title === "Walk"),
    false,
  );
  assert.equal(
    makeDay(todayOnly.settings, "2027-01-05").blocks.some(
      (b) => b.title === "Walk",
    ),
    true,
  );
  const completely = removeEntry(data, "2027-01-04", walkIdx, "all");
  assert.equal(
    completely.days["2027-01-04"].blocks.some((b) => b.title === "Walk"),
    false,
  );
  assert.equal(
    makeDay(completely.settings, "2027-01-05").blocks.some(
      (b) => b.title === "Walk",
    ),
    false,
  );
  assert.equal(
    otherUser.settings.blocks.some((b) => b.title === "Walk"),
    true,
  );
});
