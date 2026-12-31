import { useEffect, useRef, useState, type ReactNode } from "react";
import { areas, overlaps, type Day, type Entry } from "../shared/model";
import type { Block } from "../shared/templates";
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
  Trash2,
} from "lucide-react";

const SWIPE_WIDTH = 88;
const weekdays = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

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
  onAdd,
}: {
  day: Day;
  minute: number;
  current: number;
  toggle: (i: number) => void;
  open: (i: number) => void;
  onAdd: () => void;
}) {
  if (!day.blocks.length)
    return (
      <button className="focus empty-focus card row" onClick={onAdd}>
        <CalendarPlus size={21} />
        <span>No events today · Tap to add your first event</span>
      </button>
    );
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
  canRepeat,
  close,
  submit,
}: {
  day: Day;
  date: string;
  minute: number;
  canRepeat: boolean;
  close: () => void;
  submit: (blocks: Entry[], templateBlock?: Block) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const todayWeekday = new Date(date + "T12:00").getDay();
  const [title, setTitle] = useState(""),
    [area, setArea] = useState<Entry["area"]>("Work"),
    [duration, setDuration] = useState("30"),
    [repeat, setRepeat] = useState(false),
    [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]),
    [start, setStart] = useState(
      new Date(Math.min(1439, Math.ceil(minute / 5) * 5) * 60000)
        .toISOString()
        .slice(11, 16),
    );
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const activeDays = days.length ? days : [todayWeekday];
  const entry: Entry = {
    title: title.trim(),
    area,
    time: { fixed: start },
    start: Number(start.slice(0, 2)) * 60 + Number(start.slice(3)),
    durationMinutes: +duration,
    weekdays: repeat ? activeDays : [todayWeekday],
    done: false,
    ...(repeat ? {} : { extra: true }),
  };
  const conflict =
    (!repeat || activeDays.includes(todayWeekday)) &&
    overlaps(day.blocks, entry);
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
          if (!entry.title) return;
          if (repeat && canRepeat) {
            const templateBlock: Block = {
              title: entry.title,
              area: entry.area,
              time: { fixed: start },
              durationMinutes: entry.durationMinutes,
              weekdays: activeDays,
            };
            const nextBlocks = activeDays.includes(todayWeekday)
              ? [...day.blocks, entry].sort((a, b) => a.start - b.start)
              : day.blocks;
            submit(nextBlocks, templateBlock);
            return;
          }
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
        {canRepeat && (
          <div className="repeat-box">
            <button
              type="button"
              className="repeat-toggle"
              aria-pressed={repeat}
              onClick={() => setRepeat(!repeat)}
            >
              <span>Repeat in my timetable</span>
              <span className="ios-switch" aria-hidden>
                <span />
              </span>
            </button>
            {repeat && (
              <div className="flex flex-wrap chips">
                {weekdays.map((d, n) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={days.includes(n)}
                    onClick={() =>
                      setDays((prev) =>
                        prev.includes(n)
                          ? prev.length > 1
                            ? prev.filter((x) => x !== n)
                            : prev
                          : [...prev, n],
                      )
                    }
                  >
                    {d}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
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

/** iOS-style swipeable container revealing a Remove button on right-to-left swipe. */
export function SwipeEvent({
  id,
  title,
  current,
  sky,
  swiped,
  onSwipeChange,
  onRemove,
  children,
}: {
  id: string;
  title: string;
  current: boolean;
  sky: string;
  swiped: boolean;
  onSwipeChange: (open: boolean) => void;
  onRemove: () => void;
  children: ReactNode;
}) {
  const [dx, setDx] = useState(swiped ? -SWIPE_WIDTH : 0);
  const [dragging, setDragging] = useState(false);
  const suppressClickRef = useRef(false);
  const dragRef = useRef<{
    id: number;
    startX: number;
    startY: number;
    base: number;
    locked: "x" | "y" | null;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    if (!dragging) setDx(swiped ? -SWIPE_WIDTH : 0);
  }, [swiped, dragging]);

  const activeActions = swiped || dx < 0;

  return (
    <div className="swipe-wrap">
      <div
        className="swipe-actions"
        data-active={activeActions ? "true" : undefined}
        aria-hidden={!activeActions}
      >
        <button
          type="button"
          className="swipe-remove"
          tabIndex={swiped ? 0 : -1}
          aria-label={"Remove " + title}
          onClick={() => {
            onSwipeChange(false);
            onRemove();
          }}
        >
          <Trash2 size={18} />
          <span>Remove</span>
        </button>
      </div>
      <article
        id={id}
        data-current={current}
        data-dragging={dragging ? "true" : undefined}
        className={sky + " swipe-content"}
        style={{ transform: dx ? `translateX(${dx}px)` : undefined }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          const target = e.target as HTMLElement | null;
          if (target?.closest("input, textarea, select, .details")) return;
          dragRef.current = {
            id: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            base: swiped ? -SWIPE_WIDTH : 0,
            locked: null,
            moved: false,
          };
        }}
        onPointerMove={(e) => {
          const drag = dragRef.current;
          if (!drag || drag.id !== e.pointerId) return;
          const deltaX = e.clientX - drag.startX;
          const deltaY = e.clientY - drag.startY;
          if (!drag.locked) {
            if (Math.abs(deltaX) < 8 && Math.abs(deltaY) < 8) return;
            if (Math.abs(deltaY) > Math.abs(deltaX)) {
              drag.locked = "y";
              return;
            }
            drag.locked = "x";
            drag.moved = true;
            setDragging(true);
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {}
          }
          if (drag.locked === "x") {
            setDx(Math.max(-108, Math.min(0, drag.base + deltaX)));
          }
        }}
        onPointerUp={(e) => {
          const drag = dragRef.current;
          if (!drag || drag.id !== e.pointerId) return;
          dragRef.current = null;
          if (drag.locked === "x") {
            suppressClickRef.current = drag.moved;
            setDragging(false);
            const nextOpen = dx < -40;
            setDx(nextOpen ? -SWIPE_WIDTH : 0);
            onSwipeChange(nextOpen);
          }
        }}
        onPointerCancel={(e) => {
          const drag = dragRef.current;
          if (!drag || drag.id !== e.pointerId) return;
          dragRef.current = null;
          setDragging(false);
          setDx(swiped ? -SWIPE_WIDTH : 0);
        }}
        onClickCapture={(e) => {
          if (suppressClickRef.current) {
            e.stopPropagation();
            e.preventDefault();
            suppressClickRef.current = false;
            return;
          }
          if (swiped) {
            e.stopPropagation();
            e.preventDefault();
            onSwipeChange(false);
          }
        }}
      >
        {children}
      </article>
    </div>
  );
}

/** iOS Action Sheet asking whether to remove an event for today only or completely. */
export function RemoveDialog({
  title,
  canRemoveAll,
  onToday,
  onAll,
  onClose,
}: {
  title: string;
  canRemoveAll: boolean;
  onToday: () => void;
  onAll: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
    return () => {
      if (ref.current?.open) ref.current.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className="action-sheet"
      aria-labelledby="remove-sheet-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="action-group">
        <div className="action-header">
          <strong id="remove-sheet-title">Remove “{title}”?</strong>
          <p>
            {canRemoveAll
              ? "Remove only for today, or remove completely from your personal timetable."
              : "Remove this event from today’s plan."}
          </p>
        </div>
        {canRemoveAll ? (
          <>
            <button type="button" onClick={onToday}>
              Remove for today only
            </button>
            <button type="button" className="destructive" onClick={onAll}>
              Remove completely
            </button>
          </>
        ) : (
          <button type="button" className="destructive" onClick={onToday}>
            Remove for today
          </button>
        )}
      </div>
      <button type="button" className="action-cancel" onClick={onClose}>
        Cancel
      </button>
    </dialog>
  );
}
