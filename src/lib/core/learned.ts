// Learned minutes: what a size really means for her.
//
// Every step finished with the focus timer (for at least a minute) keeps the minutes it took. For each size, once there are
// at least four such timings, her usual time (the middle one, so one forgotten timer does not drag it) replaces the starting
// guess. Nothing here judges: there is no score, no "slower than planned", and a timing can be removed at any time.

import { SIZES } from './schemas';
import { SIZE_MIN, type Size, type Step } from './breakdown';

export const MIN_TIMINGS = 4;

export interface Timing {
  taskId: string;
  taskTitle: string;
  /** Index of the step, or null when the whole task was timed. */
  step: number | null;
  text: string;
  size: Size | null;
  took: number;
}

type TaskLike = { id: string; data: { title?: unknown; took?: unknown; steps?: unknown } };

const isMinutes = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 600;

/** Every saved timing: finished steps, and whole tasks that were timed. */
export function timingsOf(tasks: readonly TaskLike[]): Timing[] {
  const out: Timing[] = [];
  for (const t of tasks) {
    const title = String(t.data.title ?? '');
    const steps = Array.isArray(t.data.steps) ? (t.data.steps as Step[]) : [];
    steps.forEach((s, i) => {
      if (s && s.done && isMinutes(s.took)) out.push({ taskId: t.id, taskTitle: title, step: i, text: String(s.text ?? ''), size: (SIZES as readonly string[]).includes(s.size as string) ? (s.size as Size) : null, took: s.took });
    });
    if (isMinutes(t.data.took)) out.push({ taskId: t.id, taskTitle: title, step: null, text: title, size: null, took: t.data.took });
  }
  return out;
}

/** The middle value, rounded to a whole minute (the average of the two middle ones when there is an even number). */
export function median(nums: readonly number[]): number {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : Math.round((s[m - 1]! + s[m]!) / 2);
}

export interface SizeStat {
  size: Size;
  /** The starting guess. */
  guess: number;
  /** How many timings this size has. */
  n: number;
  /** Her usual time, or null until there are enough timings. */
  usual: number | null;
}

export function sizeStats(timings: readonly Timing[]): Record<Size, SizeStat> {
  const out = {} as Record<Size, SizeStat>;
  for (const z of SIZES) {
    const mine = timings.filter((t) => t.step != null && t.size === z).map((t) => t.took);
    out[z] = { size: z, guess: SIZE_MIN[z], n: mine.length, usual: mine.length >= MIN_TIMINGS ? median(mine) : null };
  }
  return out;
}

export interface SizeTimes {
  /** Minutes to use for each size: her usual time where there is one, else the starting guess. */
  minutes: Record<Size, number>;
  /** Which sizes use her own usual time. */
  learned: Record<Size, boolean>;
}

export function sizeTimes(timings: readonly Timing[]): SizeTimes {
  const stats = sizeStats(timings);
  const minutes = {} as Record<Size, number>, learned = {} as Record<Size, boolean>;
  for (const z of SIZES) { minutes[z] = stats[z].usual ?? stats[z].guess; learned[z] = stats[z].usual != null; }
  return { minutes, learned };
}

/** The same timings after one is forgotten: the records that must change and what to change them to. */
export function withoutTiming(task: { data: Record<string, unknown> }, step: number | null): Record<string, unknown> {
  if (step == null) return { took: null };
  const steps = (task.data.steps as Step[] | undefined) ?? [];
  return { steps: steps.map((s, i) => (i === step ? stripTook(s) : s)) };
}
export function stripTook(s: Step): Step { const { took: _t, ...rest } = s; return rest; }
/** Patches that forget every timing at once. */
export function forgetAllPatches(tasks: readonly TaskLike[]): { id: string; patch: Record<string, unknown> }[] {
  const out: { id: string; patch: Record<string, unknown> }[] = [];
  for (const t of tasks) {
    const steps = Array.isArray(t.data.steps) ? (t.data.steps as Step[]) : [];
    const patch: Record<string, unknown> = {};
    if (steps.some((s) => s && s.took != null)) patch.steps = steps.map(stripTook);
    if (t.data.took != null) patch.took = null;
    if (Object.keys(patch).length) out.push({ id: t.id, patch });
  }
  return out;
}
