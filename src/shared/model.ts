import { z } from "zod";
import { CalculationMethod, PrayerTimes, Coordinates, Madhab } from "adhan";
import { example, copySchedule, type Block } from "./templates.ts";
export const areas = [
  "Worship",
  "Health",
  "Work",
  "Learning",
  "Family",
  "Rest",
] as const;
export const prayers = ["fajr", "dhuhr", "asr", "maghrib", "isha"] as const;
export const themes = ["system", "light", "dark"] as const;
export type Theme = (typeof themes)[number];
export const roles = ["working", "student", "freelancer", "home"] as const;
export const interestIds = [
  "Health",
  "Work",
  "Learning",
  "Family",
  "Rest",
  "Quran",
] as const;
export const methods = [
  "Karachi",
  "MuslimWorldLeague",
  "Egyptian",
  "UmmAlQura",
  "NorthAmerica",
  "Singapore",
  "Dubai",
] as const;
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const date = z.iso.date(),
  short = z.string().trim().min(1).max(120),
  note = z.string().max(3000);
const block = z.object({
  title: short,
  area: z.enum(areas),
  time: z.union([
    z.object({ fixed: clock }),
    z.object({
      prayer: z.enum([...prayers, "jumuah"]),
      offset: z.int().min(-720).max(720),
    }),
  ]),
  durationMinutes: z.int().min(1).max(1440),
  weekdays: z.array(z.int().min(0).max(6)).max(7),
});
const settings = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  zone: short.refine((v) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: v });
      return true;
    } catch {
      return false;
    }
  }),
  method: z.enum(methods),
  hanafi: z.boolean(),
  adjust: z.record(z.enum(prayers), z.int().min(-180).max(180)),
  friday: clock,
  confirmed: z.boolean(),
  alarm: z.boolean().default(true),
  theme: z.enum(themes).default("system"),
  worshipper: z.boolean().default(true),
  role: z.enum(roles).default("working"),
  interests: z
    .array(z.enum(interestIds))
    .max(6)
    .default(["Health", "Work", "Learning", "Family", "Rest"]),
  blocks: z.array(block).max(80),
});
const entry = block.extend({
  extra: z.boolean().optional(),
  start: z.int().min(-1440).max(2880),
  done: z.boolean(),
  started: z.int().nonnegative().optional(),
  energy: z.enum(["Drained", "Neutral", "Energised"]).optional(),
  minutes: z.int().min(0).max(1440).optional(),
  km: z.number().min(0).max(1000).optional(),
  detail: note.optional(),
  activity: z.enum(["Walk", "Run", "Cycling", "Strength", "Other"]).optional(),
});
const day = z.object({
  blocks: z.array(entry).max(80),
  intention: note,
  answers: z.tuple([note, note, note]),
});
export const schema = z.object({
  format: z.literal(1),
  settings,
  days: z.record(date, day),
  history: z.array(z.object({ date, text: note })),
  reviews: z.record(date, note),
});
export type State = z.infer<typeof schema>;
export type Settings = State["settings"];
export type Day = z.infer<typeof day>;
export type Entry = z.infer<typeof entry>;
export const initial = (): State => ({
  format: 1,
  settings: {
    zone: "Asia/Kolkata",
    lat: 11.2588,
    lng: 75.7804,
    confirmed: false,
    alarm: true,
    theme: "system",
    worshipper: true,
    role: "working",
    interests: ["Health", "Work", "Learning", "Family", "Rest"],
    method: "Karachi",
    hanafi: false,
    adjust: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
    friday: "12:30",
    blocks: copySchedule(example),
  },
  days: {},
  history: [],
  reviews: {},
});
export function local(zone: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const p = Object.fromEntries(parts.map((t) => [t.type, t.value]));
  return {
    date: [p.year, p.month, p.day].join("-"),
    minute: +p.hour * 60 + +p.minute,
  };
}
export function shift(date: string, n: number) {
  return new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
}
const mins = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
export function makeDay(s: Settings, date: string): Day {
  const params = CalculationMethod[s.method]();
  params.madhab = s.hanafi ? Madhab.Hanafi : Madhab.Shafi;
  params.adjustments = { ...params.adjustments, ...s.adjust };
  const d = new Date(date + "T12:00:00");
  const times = new PrayerTimes(new Coordinates(s.lat, s.lng), d, params);
  function start({ time }: Block) {
    if ("fixed" in time) return mins(time.fixed);
    if (time.prayer === "jumuah") return mins(s.friday) + time.offset;
    const at = local(s.zone, times[time.prayer]);
    return (
      at.minute +
      time.offset +
      ((Date.parse(at.date) - Date.parse(date)) / 86400000) * 1440
    );
  }
  return {
    intention: "",
    answers: ["", "", ""],
    blocks: s.blocks
      .filter((b) => b.weekdays.includes(d.getDay()))
      .map((b) => ({ ...b, start: start(b), done: false }))
      .sort((a, b) => a.start - b.start),
  };
}
export function matchesTemplateBlock(b: Block, entry: Entry, weekday: number) {
  return (
    !entry.extra &&
    b.title === entry.title &&
    b.area === entry.area &&
    b.durationMinutes === entry.durationMinutes &&
    JSON.stringify(b.time) === JSON.stringify(entry.time) &&
    b.weekdays.includes(weekday)
  );
}
export function removeEntry(
  data: State,
  date: string,
  index: number,
  scope: "today" | "all",
): State {
  const day = data.days[date] ?? makeDay(data.settings, date);
  const entry = day.blocks[index];
  if (!entry) return data;
  const nextDays = {
    ...data.days,
    [date]: { ...day, blocks: day.blocks.filter((_, j) => j !== index) },
  };
  if (scope === "today") return { ...data, days: nextDays };
  const weekday = new Date(date + "T12:00").getDay();
  return {
    ...data,
    settings: {
      ...data.settings,
      blocks: data.settings.blocks.filter(
        (b) => !matchesTemplateBlock(b, entry, weekday),
      ),
    },
    days: nextDays,
  };
}
export function overlaps(blocks: Entry[], b: Entry) {
  return blocks.some(
    (a) =>
      a !== b &&
      a.start < b.start + b.durationMinutes &&
      b.start < a.start + a.durationMinutes,
  );
}
export function archive(data: State) {
  return JSON.stringify(schema.parse(data), null, 2);
}
export function restore(input: string) {
  return schema.parse(JSON.parse(input));
}
