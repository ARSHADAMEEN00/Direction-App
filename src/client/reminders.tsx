import { useEffect, useState } from "react";
import { Bell, X, ChevronRight } from "lucide-react";
import { api, post } from "./sync";
import { overdue, scheduledAlerts } from "../shared/reminders";
import type { Day, State } from "../shared/model";

export function Due({
  day,
  minute,
  show,
}: {
  day: Day;
  minute: number;
  show: (i: number) => void;
}) {
  const items = day.blocks
    .map((b, i) => ({ b, i }))
    .filter(({ b }) => overdue(b, minute));
  if (!items.length) return null;
  return (
    <details className="card outstanding">
      <summary>
        <Bell size={18} />
        {items.length} {items.length === 1 ? "activity" : "activities"} still
        open <ChevronRight size={17} />
      </summary>
      {items.map(({ b, i }) => (
        <button key={i} onClick={() => show(i)}>
          {b.title}
          <span>
            Due {Math.floor((b.start + b.durationMinutes) / 60) % 12 || 12}:
            {String((b.start + b.durationMinutes) % 60).padStart(2, "0")}{" "}
            {b.start + b.durationMinutes >= 720 ? "pm" : "am"}
          </span>
        </button>
      ))}
    </details>
  );
}
export function LiveAlert({
  data,
  now,
  open,
}: {
  data: State;
  now: Date;
  open: (date: string, i: number) => void;
}) {
  const [hidden, hide] = useState<string[]>([]);
  const events = scheduledAlerts(data, now).filter(
    (e) => !hidden.includes(e.key),
  );
  if (!events.length) return null;
  const first = events[0];
  const dismiss = () => hide((previous) => [...previous.slice(-40), first.key]);
  return (
    <div role="alert" className="live-alert">
      <Bell size={20} />
      <button
        onClick={() => {
          dismiss();
          open(first.date, first.index);
        }}
      >
        <strong>{first.title}</strong>
        <br />
        {first.body}
        {events.length > 1 ? " +" + (events.length - 1) : ""}
      </button>
      <button aria-label="Dismiss alert" onClick={dismiss}>
        <X size={18} />
      </button>
    </div>
  );
}
export function ReminderSettings() {
  const [key, setKey] = useState(""),
    [enabled, setEnabled] = useState(false),
    [busy, setBusy] = useState(false),
    [message, say] = useState("");
  const supported =
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;
  useEffect(() => {
    if (!supported) return;
    let active = true;
    void (async () => {
      const res = await fetch(api + "/reminders");
      if (!res.ok) throw Error();
      const info = await res.json();
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (active) {
        setEnabled(
          !!sub && info.enabled && Notification.permission === "granted",
        );
        setKey(info.publicKey);
      }
    })().catch(() => say("Connect and reopen Settings to manage alerts."));
    return () => {
      active = false;
    };
  }, [supported]);
  async function change(action: "enable" | "disable" | "test") {
    setBusy(true);
    say("");
    try {
      if (
        action === "enable" &&
        (await Notification.requestPermission()) !== "granted"
      ) {
        say("Allow notifications for Direction in your device settings.");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (action === "enable") {
        const subscription =
          sub ??
          (await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: key,
          }));
        const r = await post("/reminders", { action, subscription });
        if (!r.ok) throw Error();
        setEnabled(true);
        say("Alerts enabled on this device.");
      } else {
        const r = await post("/reminders", { action });
        if (r.status === 429) {
          say("Wait 30 seconds before another test.");
          return;
        }
        if (!r.ok) throw Error();
        if (action === "disable") {
          await sub?.unsubscribe();
          setEnabled(false);
          say("Push alerts are off on this device.");
        } else say("Test sent. Check your notifications.");
      }
    } catch {
      say(
        "Couldn’t update alerts. Check your connection and notification permissions.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card notifications">
      <h2>
        <Bell size={21} /> Reminders
      </h2>
      <p>
        Get an alert when each activity starts and one follow-up if it’s still
        open at the end. Worship gets a start reminder only.
      </p>
      <p>
        On iPhone, add Direction to your Home Screen in Safari and open it
        there. Task names may appear on the lock screen.
      </p>
      {supported ? (
        <>
          <button
            disabled={busy || !key}
            onClick={() => change(enabled ? "disable" : "enable")}
          >
            {enabled ? "Disable notifications" : "Enable notifications"}
          </button>
          {enabled && (
            <button disabled={busy} onClick={() => change("test")}>
              Send test alert
            </button>
          )}
        </>
      ) : (
        <p>Push isn’t available here. In-app alerts are active.</p>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
