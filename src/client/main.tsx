import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  local,
  makeDay,
  matchesTemplateBlock,
  overlaps,
  removeEntry,
  shift,
  type State,
  type Entry,
  type Day,
} from "../shared/model";
import { start, post, save, logout } from "./sync";
import { Due, LiveAlert } from "./reminders";
import { installAudioUnlock } from "./alarm";
import { applyTheme, readCachedTheme, watchSystemTheme } from "./theme";
import {
  markPostLoginPrompts,
  PermissionPrompts,
  resolvePostLoginPrompts,
  type PermissionStep,
} from "./permissions";
import { SettingsPanel } from "./settings";
import "./style.css";
applyTheme(readCachedTheme());
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
import { App as Cupertino, Segmented, SegmentedButton } from "konsta/react";
import {
  CalendarDays,
  ChartNoAxesColumn,
  Compass,
  Settings2,
  Check,
  Plus,
  ChevronLeft,
  ChevronRight,
  PenLine,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  MapPin,
  MoonStar,
  CloudCheck,
  CloudOff,
} from "lucide-react";
import {
  AddBlock,
  Focus,
  RemoveDialog,
  SwipeEvent,
  SymbolFor,
  lengthText,
} from "./planner";
function Icon({ n }: { n: number }) {
  const Glyph = [
    CalendarDays,
    ChartNoAxesColumn,
    Compass,
    Settings2,
    Check,
    Plus,
    ChevronLeft,
    ChevronRight,
    PenLine,
  ][n];
  return <Glyph size={22} strokeWidth={2.1} aria-hidden />;
}
const tabs = ["Today", "Review", "Direction", "Settings"];
const prompts = [
  "What felt meaningful?",
  "What did I learn?",
  "What will I change tomorrow?",
];
const ideas = [
  "Make tea and put both phones away",
  "Take a walk and share a favourite memory",
  "Cook a new dish together",
  "Pick a place to explore this weekend",
  "Watch the sunset together",
  "Look through old photos together",
  "Ask what made her smile today",
];
const topics = [
  "Cash flow · map the journey from invoice to payment",
  "Database indexes · compare two query plans",
  "Listening · practise summarising a client’s needs",
  "ERP · trace a stock discrepancy",
  "Planning · break one project into milestones",
  "Communication · simplify a proposal",
  "Leadership · write a clear handoff",
];
const fmt = (d: string, options: Intl.DateTimeFormatOptions) =>
  new Date(d + "T12:00").toLocaleDateString("en-GB", options);
const time = (m: number) => {
  m = (m + 1440) % 1440;
  return (
    (Math.floor(m / 60) % 12 || 12) +
    ":" +
    String(m % 60).padStart(2, "0") +
    (m >= 720 ? " pm" : " am")
  );
};
function Login() {
  const [visible, reveal] = useState(false),
    [signup, set] = useState(false),
    [pending, wait] = useState(false),
    [error, msg] = useState("");
  return (
    <main className="login">
      <section className="welcome">
        <header>
          <img src="/icon.svg" width="40" alt="" />
          Daywise
        </header>
        <h1>
          Balance your day.
          <br />
          Stay on track.
        </h1>
      </section>
      <div className="sheet">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (pending) return;
            wait(true);
            msg("");
            try {
              const r = await post(
                signup ? "/signup" : "/login",
                Object.fromEntries(new FormData(e.currentTarget)),
              );
              if (r.ok) {
                markPostLoginPrompts(signup);
                location.reload();
              } else
                msg(
                  r.status === 429
                    ? "Too many attempts. Try again in 10 minutes."
                    : r.status === 409
                      ? "An account already uses this email. Sign in instead."
                      : r.status === 401
                        ? "Incorrect email or password."
                        : r.status === 400
                          ? "Enter a valid email and a 4–6 character password."
                          : "Please try again shortly.",
                );
            } catch {
              msg("Check your internet connection and try again.");
            } finally {
              wait(false);
            }
          }}
        >
          <h2>{signup ? "Create your account" : "Welcome back"}</h2>
          <p className="subtitle">
            {signup
              ? "Start planning your first day."
              : "Sign in to continue your day."}
          </p>
          <label>
            Email address
            <div className="field">
              <Mail size={20} />
              <input
                type="email"
                name="email"
                required
                autoComplete="username"
                placeholder="you@example.com"
              />
            </div>
          </label>
          <label>
            Password
            <div className="field">
              <LockKeyhole size={20} />
              <input
                type={visible ? "text" : "password"}
                required
                name="password"
                minLength={4}
                maxLength={6}
                autoComplete={signup ? "new-password" : "current-password"}
                placeholder="4–6 characters"
              />
              <button
                type="button"
                aria-label={visible ? "Hide password" : "Show password"}
                onClick={() => reveal(!visible)}
              >
                {visible ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </label>
          <button disabled={pending} className="primary w-full">
            {pending ? "Please wait…" : signup ? "Create account" : "Sign in"}
            <ArrowRight size={20} />
          </button>
          <p role="alert">{error}</p>
          <button
            type="button"
            disabled={pending}
            className="switch w-full"
            onClick={() => {
              set(!signup);
              reveal(false);
              msg("");
            }}
          >
            {signup
              ? "Already have an account? Sign in"
              : "New to Daywise? Sign up"}
          </button>
        </form>
      </div>
    </main>
  );
}
function App() {
  const [adding, add] = useState(false),
    [view, changeView] = useState(0),
    [data, show] = useState<State | null>(),
    [status, label] = useState(""),
    [tab, go] = useState(0),
    [now, tick] = useState(new Date()),
    [selected, pick] = useState(""),
    [open, expand] = useState(-1),
    [energy, ask] = useState(-1),
    [intent, write] = useState(false),
    [swiped, setSwiped] = useState(-1),
    [removing, setRemoving] = useState<number | null>(null),
    [promptQueue, setPromptQueue] = useState<PermissionStep[]>([]);
  useEffect(() => {
    start((d) => show(d ?? null), label);
    const stopUnlock = installAudioUnlock();
    const refresh = () => tick(new Date());
    const t = setInterval(refresh, 5000);
    let minuteTimer = 0;
    const scheduleMinute = () => {
      const delay = 60000 - (Date.now() % 60000) + 40;
      minuteTimer = window.setTimeout(() => {
        refresh();
        scheduleMinute();
      }, delay);
    };
    scheduleMinute();
    const visit = (event: MessageEvent) => {
      if (event.data?.action === "open-today") {
        go(0);
        pick("");
        changeView(0);
        refresh();
        window.scrollTo(0, 0);
      }
    };
    navigator.serviceWorker?.addEventListener("message", visit);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stopUnlock();
      clearInterval(t);
      window.clearTimeout(minuteTimer);
      document.removeEventListener("visibilitychange", refresh);
      navigator.serviceWorker?.removeEventListener("message", visit);
    };
  }, []);
  const hasData = !!data;
  useEffect(() => {
    return watchSystemTheme(data?.settings.theme ?? readCachedTheme());
  }, [data?.settings.theme]);
  useEffect(() => {
    if (!hasData || !data) {
      setPromptQueue([]);
      return;
    }
    let active = true;
    void resolvePostLoginPrompts(data).then((steps) => {
      if (active && steps.length) setPromptQueue(steps);
    });
    return () => {
      active = false;
    };
  }, [hasData]);
  const today = data ? local(data.settings.zone, now) : null;
  useEffect(() => {
    pick("");
    expand(-1);
    ask(-1);
    setSwiped(-1);
    setRemoving(null);
    add(false);
    write(false);
    changeView(0);
  }, [today?.date]);
  if (data === undefined) return <main>Opening Daywise…</main>;
  if (!data || !today) return <Login />;
  const s = data.settings,
    date = selected || today.date,
    isToday = date === today.date;
  const day = data.days[date] ?? makeDay(s, date);
  function update(p: Partial<Day>) {
    save({ ...data!, days: { ...data!.days, [date]: { ...day, ...p } } });
  }
  function patch(i: number, p: Partial<Entry>) {
    update({
      blocks: day.blocks.map((b, j) => (i === j ? { ...b, ...p } : b)),
    });
  }
  const friday = new Date(date + "T12:00").getDay() === 5;
  const current = isToday
    ? day.blocks.findLastIndex(
        (b) =>
          b.start <= today.minute && today.minute < b.start + b.durationMinutes,
      )
    : -1;
  const dir = data.history.at(-1);
  const index = new Date(date + "T12:00").getDay();
  const route = (i: number) => {
    go(i);
    pick("");
    expand(-1);
    ask(-1);
    setSwiped(-1);
    setRemoving(null);
    changeView(0);
    write(false);
    window.scrollTo(0, 0);
  };
  const entries = Object.keys(data.days)
    .filter((d) => d <= date)
    .sort()
    .reverse()
    .flatMap((d) => data.days[d].blocks);
  const previous = data.days[shift(date, -1)]?.answers[2].trim();
  const last = entries.find((b) => /quran/i.test(b.title) && b.detail);
  function toggle(i: number) {
    const b = day.blocks[i];
    patch(i, { done: !b.done, energy: undefined });
    ask(!b.done && b.area !== "Worship" ? i : -1);
  }
  function jump(i: number) {
    changeView(0);
    expand(i);
    requestAnimationFrame(() =>
      document
        .getElementById("item-" + i)
        ?.scrollIntoView({ block: "center", behavior: "smooth" }),
    );
  }
  function select(d: string) {
    pick(d);
    expand(-1);
    ask(-1);
    setSwiped(-1);
    setRemoving(null);
    write(false);
    changeView(0);
  }
  const syncStatus = (
    <span className="sync" role="status">
      {status === "Saved" ? <CloudCheck size={17} /> : <CloudOff size={17} />}
      {status}
    </span>
  );
  return (
    <main className={tab === 0 ? "home" : "subpage"}>
      {promptQueue.length > 0 && (
        <PermissionPrompts
          step={promptQueue[0]}
          data={data}
          onNext={(options) =>
            setPromptQueue((q) => {
              const rest = q.slice(1);
              return options?.skipLocation
                ? rest.filter((item) => item !== "location")
                : rest;
            })
          }
        />
      )}
      {removing !== null && day.blocks[removing] && (
        <RemoveDialog
          title={day.blocks[removing].title}
          canRemoveAll={
            isToday &&
            data.settings.blocks.some((b) =>
              matchesTemplateBlock(
                b,
                day.blocks[removing],
                new Date(date + "T12:00").getDay(),
              ),
            )
          }
          onToday={() => {
            save(removeEntry(data, date, removing, "today"));
            setRemoving(null);
            setSwiped(-1);
            expand(-1);
            ask(-1);
          }}
          onAll={() => {
            save(removeEntry(data, date, removing, "all"));
            setRemoving(null);
            setSwiped(-1);
            expand(-1);
            ask(-1);
          }}
          onClose={() => setRemoving(null)}
        />
      )}
      <LiveAlert
        data={data}
        now={now}
        paused={promptQueue.length > 0}
        open={(d, i) => {
          route(0);
          select(d);
          jump(i);
        }}
      />
      {tab !== 0 && (
        <header>
          <img width="29" src="/icon.svg" alt="" />
          Daywise{syncStatus}
        </header>
      )}
      {tab === 0 && (
        <>
          <div className="hero">
            <header>
              <img width="29" src="/icon.svg" alt="" />
              Daywise{syncStatus}
            </header>
            <div className="row spread">
              <h1>{isToday ? "Today" : fmt(date, { weekday: "long" })}</h1>
              <button
                className="round"
                aria-label="Add to today"
                disabled={!isToday || day.blocks.length >= 80}
                onClick={() => add(true)}
              >
                <Plus size={24} />
              </button>
            </div>
            <div className="row date">
              <button
                aria-label="Previous day"
                onClick={() => select(shift(date, -1))}
              >
                <ChevronLeft size={18} />
              </button>
              <button aria-label="Return to today" onClick={() => select("")}>
                {fmt(date, { weekday: "short", day: "numeric", month: "long" })}
              </button>
              <button
                disabled={isToday}
                aria-label="Next day"
                onClick={() => select(shift(date, 1))}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
          {isToday && (
            <Focus
              day={day}
              minute={today.minute}
              current={current}
              toggle={toggle}
              open={jump}
              onAdd={() => add(true)}
            />
          )}
          {isToday && <Due day={day} minute={today.minute} show={jump} />}
          {energy === current && current !== -1 && (
            <div className="row chips card">
              {(["Drained", "Neutral", "Energised"] as const).map((v) => (
                <button
                  key={v}
                  onClick={() => {
                    patch(current, { energy: v });
                    ask(-1);
                  }}
                >
                  {v}
                </button>
              ))}
            </div>
          )}
          {adding && (
            <AddBlock
              date={date}
              day={day}
              minute={today.minute}
              canRepeat={isToday && data.settings.blocks.length < 80}
              close={() => add(false)}
              submit={(blocks, templateBlock) => {
                const nextDays = {
                  ...data.days,
                  [date]: { ...day, blocks },
                };
                save(
                  templateBlock
                    ? {
                        ...data,
                        settings: {
                          ...data.settings,
                          blocks: [...data.settings.blocks, templateBlock],
                        },
                        days: nextDays,
                      }
                    : { ...data, days: nextDays },
                );
                add(false);
                expand(-1);
                ask(-1);
                setSwiped(-1);
                changeView(0);
              }}
            />
          )}
          <div className="card journal">
            <button onClick={() => route(2)}>
              <Compass size={20} />
              <span>{dir?.text || "Set your direction"}</span>
              <ChevronRight size={18} />
            </button>
            {(isToday || data.days[date]) &&
              (intent ? (
                <textarea
                  autoFocus
                  maxLength={3000}
                  placeholder="One intention for today"
                  value={day.intention}
                  onBlur={() => write(false)}
                  onChange={(e) => update({ intention: e.target.value })}
                />
              ) : (
                <button className="intent" onClick={() => write(true)}>
                  <Icon n={8} />
                  {day.intention || "Write one intention for today"}
                </button>
              ))}
          </div>
          {isToday && previous && !day.intention && !intent && (
            <section className="card carry">
              <small>From last night</small>
              <p>{previous}</p>
              <button
                onClick={() => {
                  update({ intention: previous });
                  write(true);
                }}
              >
                Use as today’s intention <ArrowRight size={16} />
              </button>
            </section>
          )}
          {isToday && friday && (
            <button className="notice" onClick={() => route(1)}>
              Friday · Review your week →
            </button>
          )}
          {isToday && dir && shift(dir.date, 30) <= date && (
            <button className="notice" onClick={() => route(2)}>
              30 days · Revisit your direction →
            </button>
          )}
          {s.worshipper !== false && !s.confirmed && (
            <button className="notice" onClick={() => route(3)}>
              <MapPin size={17} />
              Kozhikode · Set prayer location <ChevronRight size={17} />
            </button>
          )}
          {!isToday && !data.days[date] ? (
            <p>No entries for this day.</p>
          ) : (
            <>
              <Segmented strong rounded className="mode">
                {["Timeline", "Reflection"].map((v, i) => (
                  <SegmentedButton
                    key={v}
                    active={view === i}
                    aria-pressed={view === i}
                    onClick={() => {
                      changeView(i);
                      if (i === 1)
                        requestAnimationFrame(() =>
                          document
                            .getElementById("reflection")
                            ?.scrollIntoView({ block: "center" }),
                        );
                    }}
                  >
                    {v}
                  </SegmentedButton>
                ))}
              </Segmented>
              {view === 0 && day.blocks.length === 0 && (
                <section className="card empty-day">
                  <h2>No events scheduled</h2>
                  <p>
                    Add an event for today, or set up your recurring timetable
                    in Settings.
                  </p>
                  <div className="empty-actions">
                    {isToday && (
                      <button className="primary" onClick={() => add(true)}>
                        <Plus size={19} /> Add event
                      </button>
                    )}
                    <button className="switch" onClick={() => route(3)}>
                      Open timetable in Settings
                    </button>
                  </div>
                </section>
              )}
              {view === 0 &&
                day.blocks.map((b, i) => {
                  const q = /quran/i.test(b.title),
                    work =
                      b.area === "Health" &&
                      /walk|workout|run|gym|cycl|exercise/i.test(b.title),
                    learn = b.area === "Learning",
                    family = /wife/i.test(b.title);
                  const canRate = b.area !== "Worship";
                  const h = b.start / 60;
                  const sky =
                    h < 5.25 || h >= 21
                      ? "night"
                      : h < 8
                        ? "dawn"
                        : h < 14
                          ? "day"
                          : h < 17
                            ? "mint"
                            : h < 18.6
                              ? "sunset"
                              : "plum";
                  return (
                    <SwipeEvent
                      key={date + i}
                      id={"item-" + i}
                      title={b.title}
                      current={current === i}
                      sky={sky}
                      swiped={swiped === i}
                      onSwipeChange={(isOpen) => setSwiped(isOpen ? i : -1)}
                      onRemove={() => setRemoving(i)}
                    >
                      <div className="row">
                        <button
                          className="blockinfo"
                          onClick={() => expand(open === i ? -1 : i)}
                          aria-expanded={open === i}
                        >
                          <span>
                            {time(b.start).split(" ")[0]}
                            <small>{time(b.start).split(" ")[1]}</small>
                          </span>
                          <SymbolFor b={b} />
                          <div>
                            <strong>{b.title}</strong>
                            {current === i && <b>Now</b>}
                            <p>
                              {b.area} · {b.minutes ?? b.durationMinutes} min{" "}
                              {b.energy && " · " + b.energy}
                            </p>
                            {overlaps(day.blocks, b) && <p>Timing overlap</p>}
                            {q && last && <p>Bookmark · {last.detail}</p>}
                            {(learn || family) && (
                              <p>{learn ? topics[index] : ideas[index]}</p>
                            )}
                          </div>
                        </button>
                        <button
                          aria-label={"Complete " + b.title}
                          aria-pressed={b.done}
                          className="check"
                          onClick={() => toggle(i)}
                        >
                          <span>{b.done && <Icon n={4} />}</span>
                        </button>
                      </div>
                      {((energy === i && i !== current) || open === i) &&
                        b.done &&
                        canRate && (
                          <div className="row chips">
                            {(["Drained", "Neutral", "Energised"] as const).map(
                              (v) => (
                                <button
                                  key={v}
                                  aria-pressed={b.energy === v}
                                  onClick={() => {
                                    patch(i, { energy: v });
                                    ask(-1);
                                  }}
                                >
                                  {v}
                                </button>
                              ),
                            )}
                          </div>
                        )}
                      {open === i && (
                        <div className="details">
                          {work && (
                            <>
                              <Timer b={b} patch={(p) => patch(i, p)} />
                              <label>
                                Workout
                                <select
                                  value={b.activity || "Walk"}
                                  onChange={(e) =>
                                    patch(i, {
                                      activity: e.target
                                        .value as Entry["activity"],
                                    })
                                  }
                                >
                                  {[
                                    "Walk",
                                    "Run",
                                    "Cycling",
                                    "Strength",
                                    "Other",
                                  ].map((a) => (
                                    <option key={a}>{a}</option>
                                  ))}
                                </select>
                              </label>
                              <label>
                                Distance (km)
                                <input
                                  type="number"
                                  min="0"
                                  max="1000"
                                  step=".01"
                                  defaultValue={b.km}
                                  onBlur={(e) =>
                                    e.target.validity.valid &&
                                    patch(i, { km: +e.target.value })
                                  }
                                />
                              </label>
                            </>
                          )}
                          <label>
                            Actual minutes
                            <input
                              type="number"
                              min="0"
                              max="1440"
                              value={b.minutes ?? ""}
                              onChange={(e) =>
                                e.target.validity.valid &&
                                patch(i, {
                                  minutes: e.target.value
                                    ? +e.target.value
                                    : undefined,
                                })
                              }
                            />
                          </label>
                          <label>
                            {q
                              ? "Quran bookmark · surah, ayah or page"
                              : learn
                                ? "What did you learn?"
                                : "Private notes"}
                            <input
                              maxLength={500}
                              value={b.detail || ""}
                              onChange={(e) =>
                                patch(i, { detail: e.target.value })
                              }
                            />
                          </label>
                          <button
                            type="button"
                            className="danger"
                            onClick={() => setRemoving(i)}
                          >
                            Remove event
                          </button>
                          <button onClick={() => expand(-1)}>Close</button>
                        </div>
                      )}
                    </SwipeEvent>
                  );
                })}
              <section id="reflection" className="card">
                <h2>
                  <MoonStar size={21} /> Night reflection
                </h2>
                {prompts.map((p, i) => (
                  <label key={p}>
                    {p}
                    <textarea
                      maxLength={3000}
                      value={day.answers[i]}
                      onChange={(e) => {
                        const answers = day.answers.slice() as Day["answers"];
                        answers[i] = e.target.value;
                        update({ answers });
                      }}
                    />
                  </label>
                ))}
              </section>
            </>
          )}
        </>
      )}
      {tab === 1 && (
        <Review data={data} date={today.date} direction={() => route(2)} />
      )}
      {tab === 2 && <Direction data={data} date={today.date} />}
      {tab === 3 && (
        <SettingsPanel data={data} date={today.date} logout={logout} />
      )}
      <nav>
        {tabs.map((t, i) => (
          <button
            key={t}
            aria-current={tab === i ? "page" : undefined}
            onClick={() => route(i)}
          >
            <Icon n={i} />
            {t}
          </button>
        ))}
      </nav>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(
  <Cupertino theme="ios" safeAreas={false}>
    <App />
  </Cupertino>,
);
function Review({
  data,
  date,
  direction,
}: {
  data: State;
  date: string;
  direction: () => void;
}) {
  const [week, set] = useState(0);
  const end = shift(date, -7 * week),
    startDate = shift(end, -6);
  const days = Object.entries(data.days)
    .filter(([d]) => d >= startDate && d <= end)
    .sort();
  const blocks = days.flatMap(([, d]) => d.blocks);
  const distance = blocks.reduce((n, b) => n + (b.km || 0), 0);
  const reading = blocks
    .filter((b) => /quran/i.test(b.title) && b.detail)
    .at(-1);
  const areasTotal = blocks.reduce<Record<string, number>>((a, b) => {
    a[b.area] = (a[b.area] || 0) + b.durationMinutes;
    return a;
  }, {});
  return (
    <>
      <h1>Weekly review</h1>
      <div className="row justify-between">
        <button onClick={() => set(week + 1)}>←</button>
        {fmt(startDate, { day: "numeric", month: "short" })} –{" "}
        {fmt(end, { day: "numeric", month: "short", year: "numeric" })}
        <button disabled={!week} onClick={() => set(week - 1)}>
          →
        </button>
      </div>
      {days.length < 7 && (
        <p className="notice">
          Only {days.length} of 7 days recorded. Too early to infer patterns.
        </p>
      )}
      <section className="card">
        <h2>Time by area</h2>
        <p>Time logged / time planned</p>
        {["Worship", "Health", "Work", "Learning", "Family", "Rest"].map(
          (a) => {
            const items = blocks.filter((b) => b.area === a);
            const actual = items.reduce((n, b) => n + (b.minutes ?? 0), 0);
            const planned = items.reduce((n, b) => n + b.durationMinutes, 0);
            return (
              <div className={"area " + a} key={a}>
                <div className="row spread">
                  <strong>{a}</strong>
                  <span>
                    {lengthText(actual)} / {lengthText(planned)}
                  </span>
                </div>
                <div className="duration">
                  <div
                    style={{
                      width:
                        (100 * planned) /
                          Math.max(1, ...Object.values(areasTotal)) +
                        "%",
                    }}
                  />
                  <div
                    style={{
                      width:
                        (100 * actual) /
                          Math.max(1, actual, ...Object.values(areasTotal)) +
                        "%",
                    }}
                  />
                </div>
              </div>
            );
          },
        )}
      </section>
      {(distance > 0 || reading) && (
        <section className="card">
          <h2>From your log</h2>
          {distance > 0 && <p>Workout distance · {+distance.toFixed(2)} km</p>}
          {reading && <p>Quran bookmark · {reading.detail}</p>}
        </section>
      )}
      {["Energised", "Drained"].map((e) => (
        <section className="card" key={e}>
          <h2>{e}</h2>
          {blocks
            .filter((b) => b.area !== "Worship" && b.energy === e)
            .map((b) => b.title)
            .filter((v, i, a) => a.indexOf(v) === i)
            .join(", ") || "No entries"}
        </section>
      ))}
      {days.map(([d, day]) => (
        <section key={d} className="card">
          <h2>{fmt(d, { weekday: "long", day: "numeric", month: "short" })}</h2>
          <p>{day.intention}</p>
          {day.answers.map(
            (a, i) =>
              a && (
                <p key={i}>
                  <strong>{prompts[i]}</strong>
                  <br />
                  {a}
                </p>
              ),
          )}
          {day.blocks.map((b, i) =>
            b.detail || b.km || b.minutes ? (
              <p key={i}>
                {b.activity || b.title} · {b.detail} {b.km ? b.km + " km" : ""}{" "}
                {b.minutes ? b.minutes + " min" : ""}
              </p>
            ) : null,
          )}
        </section>
      ))}
      {Object.entries(data.reviews)
        .filter(([d, v]) => d !== end && v && d >= startDate && d <= end)
        .map(([d, v]) => (
          <section className="card" key={d}>
            <strong>Review · {d}</strong>
            <p>{v}</p>
          </section>
        ))}
      <label>
        Weekly reflection
        <textarea
          maxLength={3000}
          value={data.reviews[end] || ""}
          onChange={(e) =>
            save({
              ...data,
              reviews: { ...data.reviews, [end]: e.target.value },
            })
          }
        />
      </label>
      <button className="primary" onClick={direction}>
        Keep or rewrite my direction →
      </button>
    </>
  );
}
function Direction({ data, date }: { data: State; date: string }) {
  const current = data.history.at(-1);
  const [text, set] = useState(current?.text || "");
  return (
    <>
      <h1>My direction</h1>
      {current && shift(current.date, 30) <= date && (
        <p className="notice">
          30 days have passed. Compare your statements below.
        </p>
      )}
      <label>
        What do you want your days to reflect?
        <textarea
          rows={5}
          maxLength={300}
          value={text}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <button
        className="primary"
        disabled={!text.trim()}
        onClick={() =>
          save({
            ...data,
            history: [...data.history, { date, text: text.trim() }],
          })
        }
      >
        {text === current?.text ? "Keep this direction" : "Save direction"}
      </button>
      {Object.values(data.days).some((d) => d.answers[0].trim()) && (
        <section className="card">
          <h2>What felt meaningful</h2>
          {Object.entries(data.days)
            .filter(([, d]) => d.answers[0].trim())
            .sort()
            .reverse()
            .slice(0, 3)
            .map(([key, d]) => (
              <p key={key}>
                <strong>{fmt(key, { day: "numeric", month: "short" })}</strong>{" "}
                · {d.answers[0]}
              </p>
            ))}
        </section>
      )}
      <h2>History</h2>
      {!current && (
        <p>Your first statement will appear here when you save it.</p>
      )}
      {data.history
        .slice()
        .reverse()
        .map((v, i) => (
          <section className="card" key={i}>
            <small>
              {i ? "" : "CURRENT · "}
              {v.date}
            </small>
            <p>{v.text}</p>
          </section>
        ))}
    </>
  );
}

function Timer({ b, patch }: { b: Entry; patch: (p: Partial<Entry>) => void }) {
  const [t, set] = useState(Date.now());
  useEffect(() => {
    const handle = setInterval(() => set(Date.now()), 1000);
    return () => clearInterval(handle);
  }, []);
  const elapsed = Math.max(0, Math.floor((t - (b.started ?? t)) / 1000));
  return (
    <button
      onClick={() =>
        b.started
          ? patch({
              minutes: Math.min(1440, Math.round(elapsed / 60)),
              started: undefined,
            })
          : patch({ started: Date.now() })
      }
    >
      {b.started
        ? "Stop timer · " +
          Math.floor(elapsed / 60) +
          ":" +
          String(elapsed % 60).padStart(2, "0")
        : "Start timer"}
    </button>
  );
}
