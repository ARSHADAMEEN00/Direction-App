import test from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  makeDay,
  archive,
  restore,
  overlaps,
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
