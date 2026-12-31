import test from "node:test";
import assert from "node:assert/strict";
import { ameen, copySchedule } from "../src/shared/templates.ts";
test("Friday replaces Dhuhr and ends morning work at noon", () => {
  for (let day = 0; day < 7; day++) {
    const blocks = copySchedule(ameen).filter((b) => b.weekdays.includes(day));
    assert.equal(blocks.length, 18);
    assert.equal(blocks[6].time.prayer, day === 5 ? "jumuah" : "dhuhr");
    assert.equal(blocks[5].durationMinutes, day === 5 ? 180 : 210);
  }
});
test("copies keep relative prayer times and isolate edits and private fields", () => {
  const source = structuredClone(ameen);
  source.blocks[0].notes = "private";
  source.blocks[0].time.location = "private";
  const copy = copySchedule(source);
  assert.deepEqual(copy, ameen.blocks);
  assert.deepEqual(copy[0].time, { prayer: "fajr", offset: -30 });
  copy[0].time.offset = 0;
  copy[0].weekdays.pop();
  assert.equal(source.blocks[0].time.offset, -30);
  assert.equal(source.blocks[0].weekdays.length, 7);
});
