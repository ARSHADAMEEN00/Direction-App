import { useEffect, useRef, useState } from "react";
import { Bell, X, ChevronRight, Volume2, VolumeX } from "lucide-react";
import { api, post } from "./sync";
import { overdue, scheduledAlerts } from "../shared/reminders";
import type { Day, State } from "../shared/model";
import { startAlarmSound, stopAlarmSound, unlockAlarmAudio } from "./alarm";

const RANG_KEY = "direction.rang";

function loadRang(): Set<string> {
  try {
    const items = JSON.parse(sessionStorage.getItem(RANG_KEY) || "[]");
    return new Set(Array.isArray(items) ? items : []);
  } catch {
    return new Set();
  }
}

function saveRang(keys: Set<string>) {
  try {
    sessionStorage.setItem(RANG_KEY, JSON.stringify([...keys].slice(-40)));
  } catch {}
}

export function pushSupported() {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export async function fetchReminderStatus(): Promise<{
  publicKey: string;
  enabled: boolean;
}> {
  const res = await fetch(api + "/reminders");
  if (!res.ok) throw Error();
  return res.json();
}

/** Register or re-sync this device's Web Push subscription once permission is granted. */
export async function syncPushSubscription(publicKey?: string) {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  const key = publicKey || (await fetchReminderStatus()).publicKey;
  if (!key) return false;
  const reg = await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    }));
  const r = await post("/reminders", { action: "enable", subscription: sub });
  if (!r.ok) throw Error();
  return true;
}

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
  paused = false,
}: {
  data: State;
  now: Date;
  open: (date: string, i: number) => void;
  paused?: boolean;
}) {
  const [hidden, hide] = useState<string[]>([]);
  const [ringing, setRinging] = useState<{
    key: string;
    date: string;
    index: number;
  } | null>(null);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const rangRef = useRef<Set<string> | null>(null);
  if (!rangRef.current) rangRef.current = loadRang();

  const events = paused
    ? []
    : scheduledAlerts(data, now).filter((e) => !hidden.includes(e.key));
  const startEvent = events.find((e) => e.type === "start");
  const alarmEnabled = data.settings.alarm !== false;

  useEffect(() => () => stopAlarmSound(), []);

  useEffect(() => {
    if (!ringing) return;
    if (data.days[ringing.date]?.blocks[ringing.index]?.done) {
      stopAlarmSound();
      setRinging(null);
      setAudioBlocked(false);
    }
  }, [data, ringing]);

  function beginAlarm(target: { key: string; date: string; index: number }) {
    setRinging(target);
    const { audible } = startAlarmSound(
      () => {
        setRinging((cur) => (cur?.key === target.key ? null : cur));
        setAudioBlocked(false);
      },
      (playable) => setAudioBlocked(!playable),
    );
    setAudioBlocked(!audible);
  }

  useEffect(() => {
    if (!alarmEnabled || paused) {
      if (ringing) {
        stopAlarmSound();
        setRinging(null);
        setAudioBlocked(false);
      }
      return;
    }
    if (!startEvent || rangRef.current!.has(startEvent.key)) return;
    rangRef.current!.add(startEvent.key);
    saveRang(rangRef.current!);
    beginAlarm({
      key: startEvent.key,
      date: startEvent.date,
      index: startEvent.index,
    });
  }, [startEvent?.key, alarmEnabled, paused]);

  if (!events.length) return null;
  const first =
    (ringing && events.find((e) => e.key === ringing.key)) ||
    startEvent ||
    events[0];
  const isActiveAlarm = ringing?.key === first.key;

  const stopAlarm = () => {
    stopAlarmSound();
    setRinging(null);
    setAudioBlocked(false);
  };

  const dismiss = () => {
    if (isActiveAlarm) stopAlarm();
    hide((previous) => [...previous.slice(-40), first.key]);
  };

  return (
    <div
      role="alert"
      className="live-alert"
      data-ringing={isActiveAlarm ? "true" : undefined}
    >
      <Bell size={20} />
      <button
        className="alert-body"
        onClick={() => {
          dismiss();
          open(first.date, first.index);
        }}
      >
        <strong>{first.title}</strong>
        <br />
        {isActiveAlarm
          ? audioBlocked
            ? "Starting now · Tap Sound for 5s alarm"
            : "Starting now · 5s alarm ringing"
          : first.body}
        {events.length > 1 ? " +" + (events.length - 1) : ""}
      </button>
      {isActiveAlarm && audioBlocked && (
        <button
          className="alert-action"
          aria-label="Play alarm sound"
          onClick={() => {
            unlockAlarmAudio();
            beginAlarm({
              key: first.key,
              date: first.date,
              index: first.index,
            });
          }}
        >
          <Volume2 size={17} />
          Sound
        </button>
      )}
      {isActiveAlarm && (
        <button
          className="alert-action"
          aria-label="Stop alarm"
          onClick={stopAlarm}
        >
          <VolumeX size={17} />
          Stop
        </button>
      )}
      <button
        className="alert-dismiss"
        aria-label="Dismiss alert"
        onClick={dismiss}
      >
        <X size={18} />
      </button>
    </div>
  );
}

export function ReminderSettings({
  alarmEnabled,
  onToggleAlarm,
}: {
  alarmEnabled: boolean;
  onToggleAlarm: () => void;
}) {
  const [key, setKey] = useState(""),
    [enabled, setEnabled] = useState(false),
    [busy, setBusy] = useState(false),
    [testingAlarm, setTestingAlarm] = useState(false),
    [message, say] = useState("");
  const testingRef = useRef(false);
  const supported = pushSupported();

  useEffect(() => {
    return () => {
      if (testingRef.current) stopAlarmSound();
    };
  }, []);

  useEffect(() => {
    if (!supported) return;
    let active = true;
    void (async () => {
      const info = await fetchReminderStatus();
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
      if (action === "enable") {
        await syncPushSubscription(key);
        setEnabled(true);
        say("Alerts enabled on this device.");
      } else {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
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

  function testStartAlarm() {
    unlockAlarmAudio();
    if (testingAlarm) {
      testingRef.current = false;
      stopAlarmSound();
      setTestingAlarm(false);
      say("Alarm stopped.");
      return;
    }
    testingRef.current = true;
    setTestingAlarm(true);
    say("Playing 5-second task start alarm…");
    startAlarmSound(() => {
      testingRef.current = false;
      setTestingAlarm(false);
      say("");
    });
  }

  return (
    <section className="card notifications">
      <h2>
        <Bell size={21} /> Reminders
      </h2>
      <p>
        Get an alert and 5-second alarm when each activity starts while the app
        is open, plus one follow-up if it’s still open at the end.
      </p>
      <button
        type="button"
        aria-pressed={alarmEnabled}
        onClick={() => {
          unlockAlarmAudio();
          onToggleAlarm();
        }}
      >
        <span>Task start alarm · 5 sec</span>
        <span className="alarm-state">{alarmEnabled ? "On" : "Off"}</span>
      </button>
      <button type="button" onClick={testStartAlarm}>
        {testingAlarm ? "Stop 5-second alarm" : "Test 5-second alarm"}
      </button>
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
