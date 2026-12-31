export type Area =
  "Worship" | "Health" | "Work" | "Learning" | "Family" | "Rest";
export type Role = "working" | "student" | "freelancer" | "home";
export type Interest =
  "Health" | "Work" | "Learning" | "Family" | "Rest" | "Quran";
export const roleOptions: readonly { value: Role; label: string }[] = [
  { value: "working", label: "Work / Tech" },
  { value: "student", label: "Student" },
  { value: "freelancer", label: "Flexible" },
  { value: "home", label: "Home" },
];
export const interestOptions: readonly {
  value: Interest;
  label: string;
  worshipOnly?: boolean;
}[] = [
  { value: "Health", label: "Fitness & Health" },
  { value: "Work", label: "Deep Work" },
  { value: "Learning", label: "Learning" },
  { value: "Family", label: "Family" },
  { value: "Rest", label: "Rest & Sleep" },
  { value: "Quran", label: "Quran", worshipOnly: true },
];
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
const nonFriday = all.filter((d) => d !== 5);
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
    block("Office · deep work", "Work", "09:00", 210, nonFriday),
    block("Office · deep work", "Work", "09:00", 180, [5]),
    block("Dhuhr and lunch", "Worship", prayer("dhuhr"), 60, nonFriday),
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

/** Generate a personalized schedule from the user's worship, role, and interest settings. */
export function buildTemplate({
  worshipper,
  role,
  interests,
}: {
  worshipper: boolean;
  role: Role;
  interests: Interest[];
}): Block[] {
  const has = (i: Interest) => interests.includes(i);
  const blocks: Block[] = [];

  if (worshipper) {
    blocks.push(block("Fajr", "Worship", prayer("fajr"), 30));
  }
  if (has("Health")) {
    blocks.push(block("Morning workout", "Health", "06:00", 45));
  }
  blocks.push(block("Get ready & breakfast", "Health", "07:30", 60));

  if (role === "working") {
    if (worshipper) {
      blocks.push(block("Work · deep focus", "Work", "09:00", 210, nonFriday));
      blocks.push(block("Work · deep focus", "Work", "09:00", 180, [5]));
    } else {
      blocks.push(block("Work · deep focus", "Work", "09:00", 210));
    }
  } else if (role === "student") {
    if (worshipper) {
      blocks.push(
        block("Study · core focus", "Learning", "09:00", 180, nonFriday),
      );
      blocks.push(block("Study · core focus", "Learning", "09:00", 165, [5]));
    } else {
      blocks.push(block("Study · core focus", "Learning", "09:00", 180));
    }
  } else if (role === "freelancer") {
    blocks.push(block("Deep creative work", "Work", "09:30", 165));
  } else {
    blocks.push(block("Home & daily errands", "Family", "09:30", 150));
  }

  if (worshipper) {
    blocks.push(
      block("Dhuhr and lunch", "Worship", prayer("dhuhr"), 60, nonFriday),
    );
    blocks.push(
      block("Jumu’ah and lunch", "Worship", prayer("jumuah"), 60, [5]),
    );
  } else {
    blocks.push(block("Lunch & recharge", "Rest", "12:30", 60));
  }

  if (has("Learning")) {
    blocks.push(
      block(
        role === "student"
          ? "Practice & skill building"
          : "Learn something new",
        "Learning",
        "13:30",
        50,
      ),
    );
  }

  if (role === "working" || role === "freelancer") {
    blocks.push(block("Work · team & wrap-up", "Work", "14:30", 90));
    if (has("Work")) {
      blocks.push(block("Plan tomorrow & finish", "Work", "16:15", 45));
    }
  } else if (role === "student") {
    blocks.push(block("Projects & coursework", "Learning", "14:30", 90));
  } else if (has("Work")) {
    blocks.push(block("Personal projects", "Work", "15:00", 60));
  }

  if (worshipper) {
    blocks.push(block("Asr", "Worship", prayer("asr"), 15));
  }

  if (has("Family")) {
    blocks.push(block("Time with family", "Family", "17:15", 60));
  }

  if (worshipper) {
    blocks.push(block("Maghrib", "Worship", prayer("maghrib"), 20));
    if (has("Quran")) {
      blocks.push(block("Read Quran", "Worship", prayer("maghrib", 20), 40));
    }
    blocks.push(block("Isha", "Worship", prayer("isha"), 30));
  }

  if (has("Family")) {
    blocks.push(block("Dinner & unwind", "Family", "20:00", 60));
  }

  if (has("Rest")) {
    blocks.push(block("Slow down and reflect", "Rest", "21:15", 45));
    blocks.push(block("Sleep", "Rest", "22:00", 420));
  }

  return blocks;
}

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
