import { useEffect, useRef, useState } from "react";
import { Bell, MapPin, SlidersHorizontal } from "lucide-react";
import { local, schema, type State } from "../shared/model";
import {
  buildTemplate,
  copySchedule,
  example,
  interestOptions,
  roleOptions,
  type Interest,
  type Role,
} from "../shared/templates";
import { post, save } from "./sync";
import { unlockAlarmAudio } from "./alarm";
import {
  fetchReminderStatus,
  pushSupported,
  syncPushSubscription,
} from "./reminders";

const AFTER_LOGIN_KEY = "direction.afterLogin";
const AFTER_SIGNUP_KEY = "direction.afterSignup";

export type PermissionStep = "notifications" | "onboarding" | "location";

export function markPostLoginPrompts(isSignup = false) {
  try {
    sessionStorage.setItem(AFTER_LOGIN_KEY, "1");
    if (isSignup) sessionStorage.setItem(AFTER_SIGNUP_KEY, "1");
    else sessionStorage.removeItem(AFTER_SIGNUP_KEY);
  } catch {}
}

function sameUtcOffset(zoneA: string, zoneB: string, at = new Date()) {
  const a = local(zoneA, at);
  const b = local(zoneB, at);
  return a.date === b.date && a.minute === b.minute;
}

function isValidZone(zone: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

async function needsLocationPrompt(data: State): Promise<boolean> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator))
    return false;
  if ("permissions" in navigator && navigator.permissions?.query) {
    try {
      const status = await navigator.permissions.query({
        name: "geolocation" as PermissionName,
      });
      if (status.state === "granted" || status.state === "denied") return false;
      if (status.state === "prompt") return true;
    } catch {}
  }
  return !data.settings.confirmed;
}

/** Determine which post-login permission popups and onboarding questions should open. */
export async function resolvePostLoginPrompts(
  data: State,
): Promise<PermissionStep[]> {
  let pendingLogin = false;
  let pendingSignup = false;
  try {
    pendingLogin = sessionStorage.getItem(AFTER_LOGIN_KEY) === "1";
    pendingSignup = sessionStorage.getItem(AFTER_SIGNUP_KEY) === "1";
    if (pendingLogin) sessionStorage.removeItem(AFTER_LOGIN_KEY);
    if (pendingSignup) sessionStorage.removeItem(AFTER_SIGNUP_KEY);
  } catch {}
  if (!pendingLogin && !pendingSignup) return [];

  const steps: PermissionStep[] = [];
  if (
    pendingLogin &&
    typeof window !== "undefined" &&
    "Notification" in window
  ) {
    if (Notification.permission === "default") {
      steps.push("notifications");
    } else if (Notification.permission === "granted" && pushSupported()) {
      // Re-link an existing device subscription to the fresh login session silently.
      void (async () => {
        try {
          const reg = await navigator.serviceWorker.ready;
          const existing = await reg.pushManager.getSubscription();
          if (existing) {
            await post("/reminders", {
              action: "enable",
              subscription: existing,
            });
          }
        } catch {}
      })();
    }
  }

  if (pendingSignup) {
    steps.push("onboarding");
  }

  if (
    pendingLogin &&
    (pendingSignup || data.settings.worshipper !== false) &&
    (await needsLocationPrompt(data))
  ) {
    steps.push("location");
  }

  return steps;
}

export function PermissionPrompts({
  step,
  data,
  onNext,
}: {
  step: PermissionStep;
  data: State;
  onNext: (options?: { skipLocation?: boolean }) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const latestDataRef = useRef(data);
  latestDataRef.current = data;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [publicKey, setPublicKey] = useState("");
  const [worshipper, setWorshipper] = useState(
    data.settings.worshipper !== false,
  );
  const [role, setRole] = useState<Role>(data.settings.role ?? "working");
  const [interests, setInterests] = useState<Interest[]>(
    data.settings.interests ?? ["Health", "Work", "Learning", "Family", "Rest"],
  );

  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
    return () => {
      if (ref.current?.open) ref.current.close();
    };
  }, []);

  useEffect(() => {
    setBusy(false);
    setError("");
  }, [step]);

  useEffect(() => {
    if (step !== "notifications" || !pushSupported()) return;
    let active = true;
    void fetchReminderStatus()
      .then((info) => {
        if (active) setPublicKey(info.publicKey);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [step]);

  async function acceptNotifications() {
    if (busy) return;
    unlockAlarmAudio();
    setBusy(true);
    setError("");
    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        await Promise.race([
          syncPushSubscription(publicKey).catch(() => false),
          new Promise((resolve) => setTimeout(resolve, 2500)),
        ]);
      }
      onNext();
    } catch {
      onNext();
    }
  }

  function acceptLocation() {
    if (busy) return;
    unlockAlarmAudio();
    setBusy(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const latest = latestDataRef.current;
        const lat = +pos.coords.latitude.toFixed(5);
        const lng = +pos.coords.longitude.toFixed(5);
        let zone = latest.settings.zone;
        if (!latest.settings.confirmed) {
          try {
            const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
            if (
              detected &&
              isValidZone(detected) &&
              !sameUtcOffset(detected, zone)
            ) {
              zone = detected;
            }
          } catch {}
        }
        try {
          const next = schema.parse({
            ...latest,
            settings: {
              ...latest.settings,
              lat,
              lng,
              zone,
              confirmed: true,
            },
          });
          save(next);
        } catch {}
        onNext();
      },
      (err) => {
        setBusy(false);
        setError(
          err.code === 1
            ? "Location access was blocked. You can allow it in browser settings or set coordinates in Settings."
            : "Couldn’t detect your location right now. You can set coordinates in Settings.",
        );
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }

  function finishOnboarding(mode: "custom" | "example" | "empty") {
    unlockAlarmAudio();
    const latest = latestDataRef.current;
    const cleanInterests = worshipper
      ? interests
      : interests.filter((i) => i !== "Quran");
    const blocks =
      mode === "empty"
        ? []
        : mode === "example"
          ? copySchedule(example)
          : buildTemplate({ worshipper, role, interests: cleanInterests });
    try {
      const next = schema.parse({
        ...latest,
        settings: {
          ...latest.settings,
          worshipper,
          role,
          interests: cleanInterests,
          blocks,
        },
      });
      save(next);
    } catch {}
    onNext({ skipLocation: !worshipper });
  }

  if (step === "onboarding") {
    return (
      <dialog
        ref={ref}
        className="permission-dialog onboarding-dialog"
        aria-labelledby="permission-popup-title"
        onCancel={(e) => {
          e.preventDefault();
          finishOnboarding("custom");
        }}
      >
        <div className="permission-sheet onboarding-sheet">
          <span className="permission-icon" aria-hidden>
            <SlidersHorizontal size={26} />
          </span>
          <h2 id="permission-popup-title">Welcome to Daywise</h2>
          <p>
            Answer a few quick questions to personalize your template. You can
            change these anytime in Settings.
          </p>

          <div className="question-group">
            <span className="question-label">
              Are you a worshipper? (Include prayer times)
            </span>
            <div className="choice-row">
              <button
                type="button"
                className="choice-pill"
                aria-pressed={worshipper}
                onClick={() => setWorshipper(true)}
              >
                Yes, include prayers
              </button>
              <button
                type="button"
                className="choice-pill"
                aria-pressed={!worshipper}
                onClick={() => {
                  setWorshipper(false);
                  setInterests((prev) => prev.filter((x) => x !== "Quran"));
                }}
              >
                No, skip prayers
              </button>
            </div>
          </div>

          <div className="question-group">
            <span className="question-label">What fits your day best?</span>
            <div className="choice-grid">
              {roleOptions.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  className="choice-pill"
                  aria-pressed={role === item.value}
                  onClick={() => setRole(item.value)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="question-group">
            <span className="question-label">
              What do you want to balance &amp; track?
            </span>
            <div className="choice-chips">
              {interestOptions
                .filter((item) => worshipper || !item.worshipOnly)
                .map((item) => {
                  const selected = interests.includes(item.value);
                  return (
                    <button
                      key={item.value}
                      type="button"
                      className="choice-pill"
                      aria-pressed={selected}
                      onClick={() =>
                        setInterests((prev) =>
                          selected
                            ? prev.filter((x) => x !== item.value)
                            : [...prev, item.value],
                        )
                      }
                    >
                      {item.label}
                    </button>
                  );
                })}
            </div>
          </div>

          <button
            type="button"
            className="primary w-full"
            onClick={() => finishOnboarding("custom")}
          >
            Create my template
          </button>
          <div className="onboarding-secondary">
            <button
              type="button"
              className="switch"
              onClick={() => finishOnboarding("example")}
            >
              Use Example
            </button>
            <button
              type="button"
              className="switch"
              onClick={() => finishOnboarding("empty")}
            >
              Create empty
            </button>
          </div>
        </div>
      </dialog>
    );
  }

  const isNotifications = step === "notifications";

  return (
    <dialog
      ref={ref}
      className="permission-dialog"
      aria-labelledby="permission-popup-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onNext();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) onNext();
      }}
    >
      <div className="permission-sheet">
        <span className="permission-icon" aria-hidden>
          {isNotifications ? <Bell size={28} /> : <MapPin size={28} />}
        </span>
        <h2 id="permission-popup-title">
          {isNotifications ? "Enable notifications" : "Use your location"}
        </h2>
        <p>
          {isNotifications
            ? "Get reminders when each scheduled task starts and a follow-up if it’s still open."
            : "Calculate accurate prayer times for where you are. You can change this anytime in Settings."}
        </p>
        {error && (
          <p role="alert" className="permission-error">
            {error}
          </p>
        )}
        <button
          type="button"
          className="primary w-full"
          disabled={busy}
          onClick={isNotifications ? acceptNotifications : acceptLocation}
        >
          {busy
            ? isNotifications
              ? "Enabling…"
              : "Detecting…"
            : isNotifications
              ? "Allow notifications"
              : "Allow location"}
        </button>
        <button
          type="button"
          className="switch w-full"
          disabled={busy}
          onClick={() => onNext()}
        >
          Not now
        </button>
      </div>
    </dialog>
  );
}
