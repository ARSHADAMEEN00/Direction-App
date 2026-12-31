import test from "node:test";
import assert from "node:assert/strict";
import {
  buildTemplate,
  example,
  copySchedule,
} from "../src/shared/templates.ts";
test("Example template replaces Dhuhr on Friday and ends morning work at noon", () => {
  assert.equal(example.title, "Example");
  for (let day = 0; day < 7; day++) {
    const blocks = copySchedule(example).filter((b) =>
      b.weekdays.includes(day),
    );
    assert.equal(blocks.length, 18);
    assert.equal(blocks[6].time.prayer, day === 5 ? "jumuah" : "dhuhr");
    assert.equal(blocks[5].durationMinutes, day === 5 ? 180 : 210);
  }
});
test("copies keep relative prayer times and isolate edits and private fields", () => {
  const source = structuredClone(example);
  source.blocks[0].notes = "private";
  source.blocks[0].time.location = "private";
  const copy = copySchedule(source);
  assert.deepEqual(copy, example.blocks);
  assert.deepEqual(copy[0].time, { prayer: "fajr", offset: -30 });
  copy[0].time.offset = 0;
  copy[0].weekdays.pop();
  assert.equal(source.blocks[0].time.offset, -30);
  assert.equal(source.blocks[0].weekdays.length, 7);
});
test("buildTemplate tailors schedule for worshippers and non-worshippers", () => {
  const secularWorker = buildTemplate({
    worshipper: false,
    role: "working",
    interests: ["Health", "Learning", "Rest"],
  });
  assert.equal(
    secularWorker.some((b) => b.area === "Worship"),
    false,
  );
  assert(secularWorker.some((b) => b.title === "Morning workout"));
  assert(secularWorker.some((b) => b.title === "Work · deep focus"));
  assert(secularWorker.some((b) => b.title === "Learn something new"));

  const devoutStudent = buildTemplate({
    worshipper: true,
    role: "student",
    interests: ["Learning", "Quran"],
  });
  assert(devoutStudent.some((b) => b.title === "Fajr"));
  assert(devoutStudent.some((b) => b.title === "Read Quran"));
  assert(devoutStudent.some((b) => b.title === "Study · core focus"));
});
