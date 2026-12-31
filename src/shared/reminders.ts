import { local, makeDay, shift, type State, type Entry } from "./model.ts";

export function overdue(b: Entry, minute: number) {
  return (
    !b.done && b.area !== "Worship" && b.start + b.durationMinutes <= minute
  );
}
export function scheduledAlerts(data: State, now = new Date(), grace = 0) {
  const { date, minute } = local(data.settings.zone, now);
  const events: {
    key: string;
    title: string;
    body: string;
    date: string;
    index: number;
    type: "start" | "due";
  }[] = [];
  // Read the adjacent schedules for activities crossing midnight or a negative offset.
  for (const offset of [-1, 0, 1]) {
    const dayKey = shift(date, offset);
    const blocks = (data.days[dayKey] ?? makeDay(data.settings, dayKey)).blocks;
    const seen = new Map<string, number>();
    blocks.forEach((b, index) => {
      const identity = JSON.stringify([dayKey, b.start, b.title]);
      const ordinal = seen.get(identity) ?? 0;
      seen.set(identity, ordinal + 1);
      if (b.done) return;
      const elapsed = minute - offset * 1440 - b.start;
      const due = elapsed - b.durationMinutes;
      const type =
        elapsed >= 0 && elapsed <= grace && due < 0
          ? "start"
          : due >= 0 && due <= grace && b.area !== "Worship"
            ? "due"
            : null;
      if (!type) return;
      events.push({
        key: identity + ordinal + type,
        title: b.title,
        body:
          type === "start"
            ? "Starting now"
            : "Time’s up. Mark it done or check your plan.",
        date: dayKey,
        index,
        type,
      });
    });
  }
  return events;
}
