// The focus countdown: one step (or one whole task) at a time.
//
// The clock is the wall clock, never a counter that a sleeping phone or a throttled background tab could slow down:
// a run remembers when it last started counting, and every reading is worked out from "now". Everything here is pure
// (the caller passes `now`, in milliseconds), so it can be tested without waiting.
//
// When the time is up the run stops counting by itself, at exactly the planned time. It never counts overtime, so a
// forgotten timer cannot teach Inès that a step took an afternoon. "Add 10 min" is the way to carry on.

import { SIZE_MIN, type Size, type Step } from './breakdown';

export const MIN = 60_000;
/** Used when neither the step nor the task has a length: a starting guess, and the screen says so. */
export const DEFAULT_MINUTES = 25;
export const ADD_MINUTES = 10;
/** A run shorter than this is not saved as "how long it really took": it was a mis-tap or a change of mind. */
export const MIN_SAVED_MS = MIN;
export const MAX_MINUTES = 600;
/** After this long without a sign of life, a stored run is dropped instead of being resumed. */
export const STALE_MS = 6 * 60 * MIN;

export interface Run {
  taskId: string;
  /** Index of the step in the task, or null when the whole task is the focus. */
  step: number | null;
  /** Planned time plus any time added, in ms. */
  totalMs: number;
  /** Time counted before the current stretch, in ms. */
  spentMs: number;
  /** When the current stretch began, or null when paused or not started yet. */
  since: number | null;
  /** The last moment anything was written down for this run. Used when the page was closed while it ran. */
  touched: number;
}

export interface Target {
  minutes: number;
  /** True while the number is only a starting guess (no length of her own, no usual time yet). */
  guessed: boolean;
  /** True when the number is her own usual time for that size. */
  learned: boolean;
  label: string;
}

/** Which step to offer first: the first one not done that is real work, not "waiting for someone". */
export function firstOpenStep(steps: readonly Step[] | undefined, after = -1): number | null {
  if (!steps) return null;
  for (let i = after + 1; i < steps.length; i++) {
    const s = steps[i]!;
    if (!s.done && s.kind !== 'wait') return i;
  }
  return null;
}

/** How long to plan for. A learned time can replace the starting guess later through `sizeMinutes`. */
export function plannedFor(
  task: { minutes?: number | null; steps?: readonly Step[] },
  step: number | null,
  sizeMinutes: Record<Size, number> = SIZE_MIN,
  learned: Partial<Record<Size, boolean>> = {}
): Target {
  const s = step != null ? task.steps?.[step] : undefined;
  if (s?.size) {
    const own = !!learned[s.size];
    return { minutes: sizeMinutes[s.size], guessed: !own, learned: own, label: `${s.size[0]!.toUpperCase()}${s.size.slice(1)} step` };
  }
  if (step == null && task.minutes) return { minutes: task.minutes, guessed: false, learned: false, label: 'Your estimate' };
  if (step != null && task.minutes && !task.steps?.some((x) => x.size)) return { minutes: Math.min(task.minutes, MAX_MINUTES), guessed: false, learned: false, label: 'Your estimate for the task' };
  return { minutes: DEFAULT_MINUTES, guessed: true, learned: false, label: 'No length set' };
}

export function newRun(taskId: string, step: number | null, minutes: number, now: number): Run {
  const m = Math.min(MAX_MINUTES, Math.max(1, Math.round(minutes)));
  return { taskId, step, totalMs: m * MIN, spentMs: 0, since: null, touched: now };
}

/** Bring a run up to date: time that has run out stops the count at the planned time. */
function settle(r: Run, now: number): Run {
  if (r.since == null) return r;
  const spent = r.spentMs + Math.max(0, now - r.since);
  if (spent >= r.totalMs) return { ...r, spentMs: r.totalMs, since: null, touched: now };
  return { ...r, spentMs: spent, since: now, touched: now };
}

export const spentMs = (r: Run, now: number) => Math.min(r.totalMs, r.spentMs + (r.since != null ? Math.max(0, now - r.since) : 0));
export const leftMs = (r: Run, now: number) => Math.max(0, r.totalMs - spentMs(r, now));
export const isTimeUp = (r: Run, now: number) => leftMs(r, now) <= 0;
export const isRunning = (r: Run, now: number) => r.since != null && !isTimeUp(r, now);

export function play(r: Run, now: number): Run {
  const s = settle(r, now);
  if (s.spentMs >= s.totalMs || s.since != null) return s;
  return { ...s, since: now, touched: now };
}
export function pause(r: Run, now: number): Run {
  const s = settle(r, now);
  return s.since == null ? { ...s, touched: now } : { ...s, since: null, touched: now };
}
/** Add time. At time's up the countdown carries on by itself; if it was paused it stays paused. */
export function addTime(r: Run, minutes: number, now: number): Run {
  const s = settle(r, now);
  const wasUp = s.spentMs >= s.totalMs;
  const total = Math.min(MAX_MINUTES * MIN, s.totalMs + minutes * MIN);
  const grown = { ...s, totalMs: total, touched: now };
  return wasUp && grown.spentMs < total ? { ...grown, since: now } : grown;
}

/** Minutes to save as "how long it really took", or null when too little time was counted to mean anything. */
export function tookMinutes(r: Run, now: number): number | null {
  const ms = spentMs(r, now);
  if (ms < MIN_SAVED_MS) return null;
  return Math.min(MAX_MINUTES, Math.max(1, Math.round(ms / MIN)));
}

/** "24:05", or "1:05:00" from an hour up. Never negative. */
export function clockText(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** Spoken form for the page title and screen readers: "24 min left", "40 s left", "time is up". */
export function leftWords(ms: number): string {
  if (ms <= 0) return 'time is up';
  const s = Math.ceil(ms / 1000);
  return s >= 90 ? `${Math.ceil(s / 60)} min left` : `${s} s left`;
}

// ---- keeping a run across a reload (this device only; holds no text, only the ids and times) ----

export const STORE_KEY = 'ines.focus';
export const serialize = (r: Run) => JSON.stringify(r);

const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : null);

/**
 * Read a stored run back. Anything odd gives null. A run that was counting when the page closed comes back paused,
 * with only the time up to its last sign of life counted: closing the page is not working.
 */
export function restore(raw: string | null, now: number): Run | null {
  if (!raw) return null;
  let v: any;
  try { v = JSON.parse(raw); } catch { return null; }
  if (!v || typeof v !== 'object' || typeof v.taskId !== 'string' || !v.taskId || v.taskId.length > 80) return null;
  const step = v.step === null ? null : num(v.step, 0, 49);
  if (v.step !== null && (step == null || !Number.isInteger(step))) return null;
  const totalMs = num(v.totalMs, MIN, MAX_MINUTES * MIN * 2);
  const spent = num(v.spentMs, 0, MAX_MINUTES * MIN * 2);
  const touched = num(v.touched, 0, Number.MAX_SAFE_INTEGER);
  const since = v.since === null ? null : num(v.since, 0, Number.MAX_SAFE_INTEGER);
  if (totalMs == null || spent == null || touched == null || (v.since !== null && since == null)) return null;
  if (now - touched > STALE_MS || touched > now + MIN) return null;
  let r: Run = { taskId: v.taskId, step, totalMs, spentMs: Math.min(spent, totalMs), since: null, touched };
  if (since != null) r = { ...r, spentMs: Math.min(totalMs, r.spentMs + Math.max(0, Math.min(touched, now) - since)) };
  return r;
}
