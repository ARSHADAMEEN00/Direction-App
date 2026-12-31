import { ReminderSettings } from "./reminders";
import React, { useState } from "react";
import { Segmented, SegmentedButton } from "konsta/react";
import { SlidersHorizontal, SunMoon } from "lucide-react";
import {
  areas,
  archive,
  restore,
  schema,
  makeDay,
  methods,
  prayers,
  type State,
} from "../shared/model";
import {
  buildTemplate,
  example,
  copySchedule,
  interestOptions,
  roleOptions,
  type Block,
  type Prayer,
} from "../shared/templates";
import { save, accountEmail } from "./sync";
import { applyTheme } from "./theme";
export function SettingsPanel({
  data,
  date,
  logout,
}: {
  data: State;
  date: string;
  logout: () => Promise<void>;
}) {
  const [s, set] = useState(data.settings),
    [msg, say] = useState("");

  React.useEffect(() => {
    if (msg) {
      const t = setTimeout(() => say(""), 3800);
      return () => clearTimeout(t);
    }
  }, [msg]);
  const patch = (i: number, p: Partial<Block>) =>
    set({
      ...s,
      blocks: s.blocks.map((b, j) => (i === j ? { ...b, ...p } : b)),
    });
  return (
    <>
      <div className="row spread">
        <h1>Settings</h1>
        <button
          className="text-action"
          onClick={() => document.getElementById("save-settings")?.click()}
        >
          Save
        </button>
      </div>
      <section className="card appearance">
        <h2>
          <SunMoon size={21} /> Appearance
        </h2>
        <p>Choose Light, Dark, or follow your device settings.</p>
        <Segmented strong rounded className="mode theme-picker">
          {(
            [
              ["light", "Light"],
              ["dark", "Dark"],
              ["system", "System"],
            ] as const
          ).map(([mode, label]) => (
            <SegmentedButton
              key={mode}
              active={(s.theme ?? "system") === mode}
              aria-pressed={(s.theme ?? "system") === mode}
              onClick={() => {
                applyTheme(mode);
                set((prev) => ({ ...prev, theme: mode }));
                save({
                  ...data,
                  settings: { ...data.settings, theme: mode },
                });
                say(label + " theme active");
              }}
            >
              {label}
            </SegmentedButton>
          ))}
        </Segmented>
      </section>
      <ReminderSettings
        alarmEnabled={s.alarm !== false}
        onToggleAlarm={() => {
          const next = s.alarm === false;
          set((prev) => ({ ...prev, alarm: next }));
          save({
            ...data,
            settings: { ...data.settings, alarm: next },
          });
          say(
            next
              ? "5-second task start alarm on"
              : "5-second task start alarm off",
          );
        }}
      />
      <section className="card profile-settings">
        <h2>
          <SlidersHorizontal size={21} /> Profile &amp; template
        </h2>
        <p>
          Choose whether to include prayer times, your routine, and interests to
          generate a starter timetable.
        </p>
        <button
          type="button"
          className="profile-toggle"
          aria-pressed={s.worshipper !== false}
          onClick={() => {
            const nextWorshipper = s.worshipper === false;
            const nextInterests = nextWorshipper
              ? s.interests
              : s.interests.filter((x) => x !== "Quran");
            set((prev) => ({
              ...prev,
              worshipper: nextWorshipper,
              interests: nextInterests,
            }));
            save({
              ...data,
              settings: {
                ...data.settings,
                worshipper: nextWorshipper,
                interests: nextInterests,
              },
            });
            say(
              nextWorshipper ? "Prayer times enabled" : "Prayer times hidden",
            );
          }}
        >
          <span>Include prayer times</span>
          <span className="alarm-state">
            {s.worshipper !== false ? "On" : "Off"}
          </span>
        </button>
        <div className="question-group">
          <span className="question-label">Routine</span>
          <div className="choice-grid">
            {roleOptions.map((item) => (
              <button
                key={item.value}
                type="button"
                className="choice-pill"
                aria-pressed={(s.role ?? "working") === item.value}
                onClick={() => {
                  set((prev) => ({ ...prev, role: item.value }));
                  save({
                    ...data,
                    settings: { ...data.settings, role: item.value },
                  });
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <div className="question-group">
          <span className="question-label">Interests</span>
          <div className="choice-chips">
            {interestOptions
              .filter((item) => s.worshipper !== false || !item.worshipOnly)
              .map((item) => {
                const selected = (s.interests ?? []).includes(item.value);
                return (
                  <button
                    key={item.value}
                    type="button"
                    className="choice-pill"
                    aria-pressed={selected}
                    onClick={() => {
                      const nextInterests = selected
                        ? (s.interests ?? []).filter((x) => x !== item.value)
                        : [...(s.interests ?? []), item.value];
                      set((prev) => ({ ...prev, interests: nextInterests }));
                      save({
                        ...data,
                        settings: {
                          ...data.settings,
                          interests: nextInterests,
                        },
                      });
                    }}
                  >
                    {item.label}
                  </button>
                );
              })}
          </div>
        </div>
        <button
          type="button"
          className="profile-action"
          onClick={() => {
            if (
              s.blocks.length &&
              !confirm(
                "Replace your timetable with a template from your profile and interests?",
              )
            )
              return;
            const blocks = buildTemplate({
              worshipper: s.worshipper !== false,
              role: s.role ?? "working",
              interests: s.interests ?? [],
            });
            set((prev) => ({ ...prev, blocks }));
            save({
              ...data,
              settings: { ...data.settings, blocks },
            });
            say("Template updated from profile");
          }}
        >
          Create template from profile
        </button>
      </section>
      {s.worshipper !== false && (
        <section className="card">
          <h2>Prayer times</h2>
          <p>
            {s.lat === 11.2588 && s.lng === 75.7804
              ? "Default location · Kozhikode, Kerala"
              : "Using your coordinates"}
          </p>
          <button
            onClick={() =>
              navigator.geolocation.getCurrentPosition(
                (pos) =>
                  set({
                    ...s,
                    lat: +pos.coords.latitude.toFixed(5),
                    lng: +pos.coords.longitude.toFixed(5),
                  }),
                () => say("Enter coordinates manually."),
              )
            }
          >
            Use current location ↗
          </button>
          <div className="grid grid-cols-2 gap-3">
            {(["lat", "lng"] as const).map((k) => (
              <label key={k}>
                {k === "lat" ? "Latitude" : "Longitude"}
                <input
                  type="number"
                  step="any"
                  defaultValue={s[k]}
                  key={s[k]}
                  onBlur={(e) => set({ ...s, [k]: +e.target.value })}
                />
              </label>
            ))}
          </div>
          <label>
            Timezone
            <input
              value={s.zone}
              onChange={(e) => set({ ...s, zone: e.target.value })}
            />
          </label>
          <label>
            Method
            <select
              value={s.method}
              onChange={(e) =>
                set({ ...s, method: e.target.value as typeof s.method })
              }
            >
              {methods.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <label>
            Asr
            <select
              value={+s.hanafi}
              onChange={(e) => set({ ...s, hanafi: !!+e.target.value })}
            >
              <option value={0}>Shafi</option>
              <option value={1}>Hanafi</option>
            </select>
          </label>
          <label>
            Jumu’ah
            <input
              type="time"
              value={s.friday}
              onChange={(e) => set({ ...s, friday: e.target.value })}
            />
          </label>
          <details>
            <summary>Mosque adjustments · minutes</summary>
            {prayers.map((p) => (
              <label key={p}>
                {p}
                <input
                  type="number"
                  value={s.adjust[p]}
                  onChange={(e) =>
                    set({ ...s, adjust: { ...s.adjust, [p]: +e.target.value } })
                  }
                />
              </label>
            ))}
          </details>
        </section>
      )}
      <p>
        {data.days[date]
          ? "Today has saved entries. Changes start tomorrow."
          : "Changes apply today."}
      </p>
      <button
        id="save-settings"
        className="primary w-full"
        onClick={() => {
          try {
            const next = schema.parse({
              ...data,
              settings: { ...s, confirmed: true },
            });
            makeDay(next.settings, date);
            save(next);
            say("Settings saved");
          } catch {
            say("Check timezone, coordinates and timetable fields.");
          }
        }}
      >
        Save settings
      </button>
      {msg && (
        <button className="toast" role="status" onClick={() => say("")}>
          {msg}
        </button>
      )}
      <details className="card schedule">
        <summary>My timetable</summary>
        <button
          onClick={() =>
            confirm(
              "Replace your timetable draft with the Example template?",
            ) && set({ ...s, blocks: copySchedule(example) })
          }
        >
          Use Example template
        </button>
        <button
          onClick={() =>
            confirm("Clear all events from your timetable draft?") &&
            set({ ...s, blocks: [] })
          }
        >
          Clear timetable (empty)
        </button>
        {s.blocks.map((b, i) => (
          <details key={i}>
            <summary>
              {b.title} · {"fixed" in b.time ? b.time.fixed : b.time.prayer}
            </summary>
            <label>
              Activity
              <input
                value={b.title}
                onChange={(e) => patch(i, { title: e.target.value })}
              />
            </label>
            <label>
              Area
              <select
                value={b.area}
                onChange={(e) =>
                  patch(i, { area: e.target.value as Block["area"] })
                }
              >
                {areas.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
            <label>
              Timing
              <select
                value={"fixed" in b.time ? "fixed" : b.time.prayer}
                onChange={(e) =>
                  patch(i, {
                    time:
                      e.target.value === "fixed"
                        ? { fixed: "09:00" }
                        : { prayer: e.target.value as Prayer, offset: 0 },
                  })
                }
              >
                {["fixed", ...prayers, "jumuah"].map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            {"fixed" in b.time ? (
              <label>
                Start
                <input
                  type="time"
                  value={b.time.fixed}
                  onChange={(e) =>
                    patch(i, { time: { fixed: e.target.value } })
                  }
                />
              </label>
            ) : (
              <label>
                Offset (minutes)
                <input
                  type="number"
                  value={b.time.offset}
                  onChange={(e) =>
                    patch(i, {
                      time: {
                        ...b.time,
                        offset: +e.target.value,
                      } as Block["time"],
                    })
                  }
                />
              </label>
            )}
            <label>
              Duration (minutes)
              <input
                type="number"
                value={b.durationMinutes}
                onChange={(e) => patch(i, { durationMinutes: +e.target.value })}
              />
            </label>
            <div className="flex flex-wrap chips">
              {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d, n) => (
                <button
                  key={d}
                  aria-pressed={b.weekdays.includes(n)}
                  onClick={() =>
                    patch(i, {
                      weekdays: b.weekdays.includes(n)
                        ? b.weekdays.filter((x) => x !== n)
                        : [...b.weekdays, n],
                    })
                  }
                >
                  {d}
                </button>
              ))}
            </div>
            <button
              onClick={() =>
                confirm("Remove this block from the draft?") &&
                set({ ...s, blocks: s.blocks.filter((_, j) => j !== i) })
              }
            >
              Remove block
            </button>
          </details>
        ))}
        <button
          onClick={() =>
            set({
              ...s,
              blocks: [
                ...s.blocks,
                {
                  title: "New activity",
                  area: "Rest",
                  time: { fixed: "10:00" },
                  durationMinutes: 30,
                  weekdays: [0, 1, 2, 3, 4, 5, 6],
                },
              ],
            })
          }
        >
          + Add block
        </button>
      </details>
      <section className="card">
        <h2>Personal data</h2>
        <p>Signed in as {accountEmail()}</p>
        <button
          onClick={() => {
            const a = document.createElement("a");
            a.download = "daywise-" + date + ".json";
            a.href = URL.createObjectURL(
              new Blob([archive(data)], { type: "application/json" }),
            );
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 10000);
          }}
        >
          Export JSON ↓
        </button>
        <label>
          Restore JSON
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              try {
                const file = e.target.files?.[0];
                if (!file) return;
                const next = restore(await file.text());
                makeDay(next.settings, date);
                if (confirm("Replace all personal records with this export?")) {
                  applyTheme(next.settings.theme ?? "system");
                  save(next);
                  set(next.settings);
                  say("Imported");
                }
              } catch {
                say("Invalid backup. Nothing changed.");
              }
            }}
          />
        </label>
        <button
          onClick={() =>
            logout().catch(() =>
              say("Connect and wait for changes to sync before signing out."),
            )
          }
        >
          Sign out
        </button>
      </section>
    </>
  );
}
