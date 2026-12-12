// The Planner's day logic: what is happening now, what is next, how full a day is, and suggestions for where tasks could go.
// Pure functions. No clock (the minute of the day is passed in), no network, and nothing here edits a record:
// a suggestion only becomes real when the owner accepts it.

import type { PItem } from './planner';
import { toMin } from './planner';

export type Mode = 'recovery' | 'normal' | 'high';

/** About how much focused work is comfortable in a day, in minutes. Starting guesses, shown as guesses, never as a limit. */
export const CAPACITY: Record<Mode, number> = { recovery: 30, normal: 150, high: 240 };
export const ASSUMED_MINUTES = 30;
export const DAY_START = 8 * 60;
export const DAY_END = 21 * 60;
/** Room left between two things, in minutes. */
export const BUFFER = 5;

export const minutesOf = (m: number | null | undefined): number => (m && m > 0 ? m : ASSUMED_MINUTES);

/** "1 h 30", "25 min", "2 h". */
export function duration(min: number): string {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`;
}

/** The name a screen reader hears for an item, the same in every view: "Dentist, 09:30–10:15", "Task: Sort the post, all day". */
export function spoken(i: PItem): string {
  const name = i.kind === 'task' ? `Task: ${i.title}` : i.kind === 'due' ? `Deadline: ${i.title}` : i.title;
  const when = i.allDay || i.start == null ? 'all day' : `${hm(i.start)}${i.end != null ? '–' + hm(i.end) : ''}`;
  return `${name}, ${when}`;
}

export const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

const isTimed = (i: PItem) => !i.allDay && i.start !== null && i.end !== null;
const isTask = (i: PItem) => i.kind === 'task';

/** The minute someone has to leave to arrive on time, or null when no travel time was typed. */
export const leaveBy = (i: PItem): number | null => (i.kind === 'event' && isTimed(i) && i.travel ? i.start! - i.travel : null);

export interface Until { item: PItem; minutes: number; leave: number | null; minutesToLeave: number | null }
/** The next timed appointment still ahead, with how long until it and until it is time to leave. */
export function untilNext(items: PItem[], nowMin: number): Until | null {
  const next = items.filter((i) => i.kind === 'event' && isTimed(i) && i.start! > nowMin).sort((a, b) => a.start! - b.start!)[0];
  if (!next) return null;
  const leave = leaveBy(next);
  return { item: next, minutes: next.start! - nowMin, leave, minutesToLeave: leave === null ? null : leave - nowMin };
}

export interface Lanes { now: PItem | null; next: PItem[]; later: PItem[]; sometime: PItem[]; /** Today only: timed things already over or done. They are folded away, never dropped. */ earlier: PItem[] }
/**
 * Splits a day's things into Now (one task that is due about now), Next (the following two things), Later (the rest)
 * and "sometime" (planned for the day without a time). Pass `nowMin = null` for any day that is not today:
 * then nothing is "now", and everything timed is simply listed in order.
 */
export function lanes(items: PItem[], nowMin: number | null): Lanes {
  const real = items.filter((i) => i.kind === 'event' || i.kind === 'task');
  const sometime = real.filter((i) => isTask(i) && !i.done && !isTimed(i));
  const timedAll = real.filter(isTimed).sort((a, b) => a.start! - b.start!);
  if (nowMin === null) return { now: null, next: timedAll, later: [], sometime, earlier: [] };
  const ahead = timedAll.filter((i) => !i.done && i.end! > nowMin - 5);
  const earlier = timedAll.filter((i) => !ahead.includes(i));
  const first = ahead.find(isTask);
  const now = first && first.start! <= nowMin + 20 ? first : null;
  const rest = ahead.filter((i) => i !== now);
  return { now, next: rest.slice(0, 2), later: rest.slice(2), sometime, earlier };
}

/** Minutes of tasks planned in a list of things (open tasks only). */
export const plannedMinutes = (items: PItem[]): number => items.filter((i) => isTask(i) && !i.done).reduce((a, i) => a + minutesOf(i.minutes), 0);

export interface Capacity { cap: number; used: number; over: boolean; share: number }
export function capacity(items: PItem[], mode: Mode): Capacity {
  const cap = CAPACITY[mode], used = plannedMinutes(items);
  return { cap, used, over: used > cap, share: Math.min(1, used / cap) };
}

// ---------------------------------------------------------------- the time strip
export interface Seg { kind: 'appt' | 'travel' | 'task'; start: number; end: number; title: string; id: string; done?: boolean }
/** The blocks to draw for a day: appointments, the trip before them, and tasks as long as their estimate. */
export function segments(items: PItem[]): Seg[] {
  const out: Seg[] = [];
  for (const i of items) {
    if (!isTimed(i) || (i.kind !== 'event' && i.kind !== 'task')) continue;
    if (i.kind === 'event') {
      const lb = leaveBy(i);
      if (lb !== null) out.push({ kind: 'travel', start: lb, end: i.start!, title: i.title, id: i.id });
      out.push({ kind: 'appt', start: i.start!, end: Math.max(i.end!, i.start! + 15), title: i.title, id: i.id });
    } else out.push({ kind: 'task', start: i.start!, end: Math.max(i.end!, i.start! + 10), title: i.title, id: i.id, done: i.done });
  }
  return out.sort((a, b) => a.start - b.start);
}

// ---------------------------------------------------------------- how full: week and month
/** 0 (free) to 4 (full): a rough picture from the time already planned. It is a guess, not a measure of anyone. */
export function loadLevel(items: PItem[]): 0 | 1 | 2 | 3 | 4 {
  let total = 0;
  for (const i of items) {
    if (i.kind === 'event' && isTimed(i)) total += Math.max(15, i.end! - i.start!);
    else if (i.kind === 'event') total += 30;
    else if (isTask(i) && !i.done) total += minutesOf(i.minutes);
  }
  return total <= 0 ? 0 : total < 60 ? 1 : total < 120 ? 2 : total < 200 ? 3 : 4;
}
export const LOAD_WORD = ['Free', 'Light', 'Light', 'Medium', 'Full'] as const;

export interface Marks { dots: number; appointment: boolean; study: boolean }
/** What a day shows on the month page: up to three dots for how many things, a ring for an appointment, a square for a date from the Study. */
export function monthMarks(items: PItem[]): Marks {
  const things = items.filter((i) => (i.kind === 'task' && !i.done) || i.kind === 'due').length;
  return { dots: Math.min(3, things), appointment: items.some((i) => i.kind === 'event'), study: items.some((i) => i.kind === 'chip') };
}

// ---------------------------------------------------------------- "Plan my day": suggestions only
export interface Busy { start: number; end: number }
/** Blocks that must stay free: timed things, and the trip before an appointment. */
export function busyBlocks(items: PItem[]): Busy[] {
  const out: Busy[] = [];
  for (const i of items) {
    if (!isTimed(i) || (i.kind !== 'event' && i.kind !== 'task') || i.done) continue;
    out.push({ start: i.start!, end: i.end! });
    const lb = leaveBy(i);
    if (lb !== null) out.push({ start: lb, end: i.start! });
  }
  return out;
}

/** The first start at or after `from` (in 5-minute steps) where `minutes` fit with a buffer around everything else, or null. */
export function findSlot(busy: Busy[], minutes: number, from: number, buffer = BUFFER, dayStart = DAY_START, dayEnd = DAY_END): number | null {
  const first = Math.max(dayStart, Math.ceil(from / 5) * 5);
  for (let s = first; s + minutes <= dayEnd; s += 5) {
    if (!busy.some((b) => s < b.end + buffer && s + minutes + buffer > b.start)) return s;
  }
  return null;
}

export interface PoolTask { id: string; minutes: number; energy?: string | null }
export interface Proposal { id: string; start: number; minutes: number }
const ENERGY_RANK: Record<string, number> = { low: 0, medium: 1, high: 2 };

export interface ProposeOpts {
  busy: Busy[]; pool: PoolTask[]; /** The minute of the day it is now when planning today, else null. */ nowMin: number | null;
  capacity: number; /** Minutes already planned for the day. */ used: number; skip?: ReadonlySet<string>; buffer?: number;
}
/**
 * Suggests where some unscheduled tasks could go. Gentlest first (low energy before high), never past the day's comfortable
 * amount, never in the past, never on top of anything, and with a gap left between things. Returns suggestions only.
 */
export function proposeDay(o: ProposeOpts): Proposal[] {
  const buffer = o.buffer ?? BUFFER;
  const busy = [...o.busy];
  let used = o.used;
  const out: Proposal[] = [];
  const pool = o.pool.map((t, n) => ({ t, n })).sort((a, b) => (ENERGY_RANK[a.t.energy ?? 'medium'] ?? 1) - (ENERGY_RANK[b.t.energy ?? 'medium'] ?? 1) || a.n - b.n).map((x) => x.t);
  for (const t of pool) {
    if (o.skip?.has(t.id)) continue;
    if (used + t.minutes > o.capacity) continue;
    const s = findSlot(busy, t.minutes, o.nowMin ?? 0, buffer);
    if (s === null) continue;
    busy.push({ start: s, end: s + t.minutes });
    used += t.minutes;
    out.push({ id: t.id, start: s, minutes: t.minutes });
  }
  return out.sort((a, b) => a.start - b.start);
}

/** Another place for one suggestion: the next gap after where it was, around everything else (including the other suggestions). */
export function anotherTime(busy: Busy[], others: Proposal[], one: Proposal, buffer = BUFFER): number | null {
  const all = [...busy, ...others.filter((p) => p.id !== one.id).map((p) => ({ start: p.start, end: p.start + p.minutes }))];
  return findSlot(all, one.minutes, one.start + 5, buffer);
}

export { toMin };
