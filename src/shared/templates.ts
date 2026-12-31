export type Area =
  "Worship" | "Health" | "Work" | "Learning" | "Family" | "Rest";
export type Prayer = "fajr" | "dhuhr" | "jumuah" | "asr" | "maghrib" | "isha";
export type Time = { fixed: string } | { prayer: Prayer; offset: number };
export type Block = {
  title: string;
  area: Area;
  time: Time;
  durationMinutes: number;
  weekdays: number[];
};
export type Template = { title: string; version: number; blocks: Block[] };
const all = [0, 1, 2, 3, 4, 5, 6];
function block(
  title: string,
  area: Area,
  time: string | Time,
  durationMinutes: number,
  weekdays = all,
): Block {
  return {
    title,
    area,
    time: typeof time === "string" ? { fixed: time } : time,
    durationMinutes,
    weekdays: [...weekdays],
  };
}
function prayer(prayer: Prayer, offset = 0): Time {
  return { prayer, offset };
}

export const example: Template = {
  title: "Example",
  version: 1,
  blocks: [
    block("Tahajjud", "Worship", prayer("fajr", -30), 30),
    block("Fajr at mosque", "Worship", prayer("fajr"), 30),
    block("Walk", "Health", "06:00", 60),
    block("Bath and get ready", "Health", "07:00", 45),
    block("Breakfast and commute", "Health", "07:45", 75),
    block(
      "Office · deep work",
      "Work",
      "09:00",
      210,
      all.filter((d) => d !== 5),
    ),
    block("Office · deep work", "Work", "09:00", 180, [5]),
    block(
      "Dhuhr and lunch",
      "Worship",
      prayer("dhuhr"),
      60,
      all.filter((d) => d !== 5),
    ),
    block("Jumu’ah and lunch", "Worship", prayer("jumuah"), 60, [5]),
    block("Learn something new", "Learning", "13:30", 60),
    block("Office · team and clients", "Work", "14:30", 75),
    block("Asr", "Worship", prayer("asr"), 15),
    block("Office · finish and plan", "Work", "16:00", 60),
    block("Time with wife", "Family", "17:00", 75),
    block("Maghrib", "Worship", prayer("maghrib"), 20),
    block("Read Quran", "Worship", prayer("maghrib", 20), 55),
    block("Isha", "Worship", prayer("isha"), 30),
    block("Dinner and family", "Family", "20:00", 75),
    block("Slow down and reflect", "Rest", "21:15", 45),
    block("Sleep", "Rest", "22:00", 420),
  ],
};

export const ameen = example;

// Copy schedule fields only. Never carry over the author's account or activity data.
export function copySchedule(template: Template): Block[] {
  return template.blocks.map(
    ({ title, area, time, durationMinutes, weekdays }) =>
      block(
        title,
        area,
        "fixed" in time ? time.fixed : prayer(time.prayer, time.offset),
        durationMinutes,
        weekdays,
      ),
  );
}
