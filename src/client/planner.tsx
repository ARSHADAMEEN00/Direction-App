import { useEffect, useRef, useState } from "react";
import { areas, overlaps, type Day, type Entry } from "../shared/model";
import {
  BookOpen,
  BriefcaseBusiness,
  Coffee,
  Heart,
  GraduationCap,
  MoonStar,
  Footprints,
  Sunrise,
  Check,
  Clock3,
  X,
  CloudMoon,
  CalendarPlus,
  CheckCircle2,
} from "lucide-react";
export function SymbolFor({ b }: { b: Entry }) {
  const Glyph = /quran/i.test(b.title)
    ? BookOpen
    : /breakfast/i.test(b.title)
      ? Coffee
      : /fajr/i.test(b.title)
        ? Sunrise
        : {
            Worship: MoonStar,
            Health: Footprints,
            Work: BriefcaseBusiness,
            Learning: GraduationCap,
            Family: Heart,
            Rest: CloudMoon,
          }[b.area];
  return (
    <i className={"symbol " + b.area}>
      <Glyph size={20} />
    </i>
  );
}
export const lengthText = (n: number) =>
  n < 60
    ? n + " min"
    : Math.floor(n / 60) + "h" + (n % 60 ? " " + (n % 60) + "m" : "");
export const stamp = (n: number) =>
  new Date(((n + 1440) % 1440) * 60000).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  });
export function Focus({
  day,
  minute,
  current,
  toggle,
  open,
}: {
  day: Day;
  minute: number;
  current: number;
  toggle: (i: number) => void;
  open: (i: number) => void;
}) {
  const next = day.blocks.findIndex((b) => b.start > minute);
  const index = current < 0 ? next : current;
  const active = day.blocks[index];
  if (!active)
    return (
      <button
        className="card row"
        onClick={() => document.querySelector("#reflection")?.scrollIntoView()}
      >
        <MoonStar /> Time for a reflection
      </button>
    );
  const remaining =
    current < 0
      ? active.start - minute
      : active.start + active.durationMinutes - minute;
  return (
    <section className="focus card">
      <div className="row spread">
        <small>
          <span className="dot" />
          {current < 0 ? "Coming up" : "Now"}
        </small>
        <span className="remain">
          <Clock3 size={14} />
          {current < 0 ? "In " : ""}
          {lengthText(remaining)}
          {current >= 0 ? " left" : ""}
        </span>
      </div>
      <div className="row focus-body">
        <button onClick={() => open(index)} className="row">
          <SymbolFor b={active} />
          <div>
            <h2>{active.title}</h2>
            <p>
              {stamp(active.start)} –{" "}
              {stamp(active.start + active.durationMinutes)}
            </p>
          </div>
        </button>
        <button
          className="check"
          aria-label={
            active.done ? "Undo current activity" : "Finish current activity"
          }
          aria-pressed={active.done}
          onClick={() => toggle(index)}
        >
          <span>{active.done && <Check size={20} />}</span>
        </button>
      </div>
      {current >= 0 && (
        <div className="track">
          <div
            style={{
              width: 100 - (remaining / active.durationMinutes) * 100 + "%",
            }}
          />
        </div>
      )}
      {current >= 0 && next >= 0 && (
        <button className="upnext" onClick={() => open(next)}>
          <span>Next</span>
          {day.blocks[next].title}
          <time>{stamp(day.blocks[next].start)}</time>
        </button>
      )}
    </section>
  );
}
export function AddBlock({
  day,
  date,
  minute,
  close,
  submit,
}: {
  day: Day;
  date: string;
  minute: number;
  close: () => void;
  submit: (blocks: Entry[]) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(""),
    [area, setArea] = useState<Entry["area"]>("Work"),
    [duration, setDuration] = useState("30"),
    [start, setStart] = useState(
      new Date(Math.min(1439, Math.ceil(minute / 5) * 5) * 60000)
        .toISOString()
        .slice(11, 16),
    );
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const entry: Entry = {
    title: title.trim(),
    area,
    time: { fixed: start },
    start: Number(start.slice(0, 2)) * 60 + Number(start.slice(3)),
    durationMinutes: +duration,
    weekdays: [new Date(date + "T12:00").getDay()],
    done: false,
    extra: true,
  };
  const conflict = overlaps(day.blocks, entry);
  return (
    <dialog
      ref={ref}
      onClose={close}
      aria-label="Add to today"
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (entry.title)
            submit([...day.blocks, entry].sort((a, b) => a.start - b.start));
        }}
      >
        <div className="row spread">
          <button type="button" aria-label="Cancel" onClick={close}>
            <X />
          </button>
          <h2>Add to today</h2>
          <button
            aria-label="Save activity"
            type="submit"
            disabled={!entry.title}
          >
            <CheckCircle2 />
          </button>
        </div>
        <label>
          Activity
          <input
            required
            autoFocus
            maxLength={120}
            placeholder="What’s the plan?"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label>
            Start
            <input
              type="time"
              required
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </label>
          <label>
            Minutes
            <input
              type="number"
              required
              min={1}
              max={1440}
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
            />
          </label>
        </div>
        <label>
          Life area
          <select
            value={area}
            onChange={(e) => setArea(e.target.value as Entry["area"])}
          >
            {areas.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </label>
        {conflict && (
          <p className="notice">
            Overlaps another activity. Both will stay on your timeline.
          </p>
        )}
        <button className="primary w-full" disabled={!entry.title}>
          <CalendarPlus size={20} /> Add activity
        </button>
      </form>
    </dialog>
  );
}
