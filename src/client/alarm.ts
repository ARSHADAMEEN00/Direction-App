export const ALARM_DURATION_MS = 5000;
const PULSE_INTERVAL_MS = 1000;

type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext };

let audioCtx: AudioContext | null = null;
let silentPrimed = false;
let activeStop: (() => void) | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (audioCtx) return audioCtx;
  const Ctor =
    window.AudioContext || (window as WebkitWindow).webkitAudioContext;
  if (!Ctor) return null;
  try {
    audioCtx = new Ctor();
  } catch {
    return null;
  }
  return audioCtx;
}

/** Prime Web Audio inside a user gesture so scheduled task alarms can ring cleanly. */
export function unlockAlarmAudio(): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === "suspended") void ctx.resume().catch(() => {});
  if (!silentPrimed) {
    try {
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
      silentPrimed = true;
    } catch {}
  }
  return ctx.state === "running";
}

/** Listen for the first user interaction to unlock Web Audio for future task start alarms. */
export function installAudioUnlock(): () => void {
  if (typeof document === "undefined") return () => {};
  const unlock = () => {
    if (unlockAlarmAudio() && silentPrimed) cleanup();
  };
  const cleanup = () => {
    document.removeEventListener("pointerdown", unlock, true);
    document.removeEventListener("keydown", unlock, true);
  };
  document.addEventListener("pointerdown", unlock, {
    capture: true,
    passive: true,
  });
  document.addEventListener("keydown", unlock, {
    capture: true,
    passive: true,
  });
  return cleanup;
}

function playChime(
  ctx: AudioContext,
  track: (osc: OscillatorNode) => void,
  untrack: (osc: OscillatorNode) => void,
) {
  const start = ctx.currentTime;
  for (const [offset, freq, length] of [
    [0, 880, 0.16],
    [0.18, 1174.66, 0.28],
  ] as const) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, start + offset);
    gain.gain.setValueAtTime(0.0001, start + offset);
    gain.gain.exponentialRampToValueAtTime(0.2, start + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + length);
    osc.connect(gain);
    gain.connect(ctx.destination);
    track(osc);
    osc.onended = () => {
      untrack(osc);
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(start + offset);
    osc.stop(start + offset + length + 0.02);
  }
  try {
    navigator.vibrate?.([200, 100, 200]);
  } catch {}
}

export function stopAlarmSound() {
  activeStop?.();
}

export function isAlarmRinging() {
  return activeStop !== null;
}

/** Play a 5-second chime sequence and return a handle to stop it early. */
export function startAlarmSound(
  onStop?: () => void,
  onPlayable?: (audible: boolean) => void,
): { stop: () => void; audible: boolean } {
  stopAlarmSound();
  const ctx = getAudioContext();
  const nodes = new Set<OscillatorNode>();
  let stopped = false;
  let pulseTimer: number | undefined;
  let endTimer: number | undefined;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (pulseTimer !== undefined) window.clearInterval(pulseTimer);
    if (endTimer !== undefined) window.clearTimeout(endTimer);
    for (const osc of nodes) {
      try {
        osc.stop();
      } catch {}
      osc.disconnect();
    }
    nodes.clear();
    try {
      navigator.vibrate?.(0);
    } catch {}
    if (activeStop === stop) activeStop = null;
    onStop?.();
  };

  activeStop = stop;
  const track = (osc: OscillatorNode) => nodes.add(osc);
  const untrack = (osc: OscillatorNode) => nodes.delete(osc);

  const ringOnce = () => {
    if (stopped || !ctx) return;
    if (ctx.state === "running") {
      onPlayable?.(true);
      playChime(ctx, track, untrack);
      return;
    }
    onPlayable?.(false);
    void ctx
      .resume()
      .then(() => {
        if (!stopped && ctx.state === "running") {
          onPlayable?.(true);
          playChime(ctx, track, untrack);
        }
      })
      .catch(() => {});
  };

  ringOnce();
  pulseTimer = window.setInterval(ringOnce, PULSE_INTERVAL_MS);
  endTimer = window.setTimeout(stop, ALARM_DURATION_MS);

  return {
    stop,
    audible: !!ctx && ctx.state === "running",
  };
}
