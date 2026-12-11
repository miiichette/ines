import type { LocalRec } from './types';
import type { TaskData } from './schemas';
import { parisDateOfStamp } from './dates';

export type Mode = 'recovery' | 'normal' | 'high' | 'adaptive';
export type EffectiveMode = 'recovery' | 'normal' | 'high';
/** What the person chose after the Adaptive check-in ("how much energy do I have right now?"). */
export type AdaptDecision = EffectiveMode | null;

/** The mode actually used to filter the day. Adaptive never guesses: until you answer the check-in it behaves like Normal. */
export function effectiveMode(mode: Mode, adapt: AdaptDecision): EffectiveMode {
  if (mode === 'adaptive') return adapt ?? 'normal';
  return mode;
}

const RANK: Record<EffectiveMode, number> = { recovery: 0, normal: 1, high: 2 };

export type TaskRec = LocalRec & { data: TaskData };

export interface Day {
  visible: TaskRec[];
  /** Open tasks resting out of view today. They are untouched and reappear when the mode changes. */
  resting: number;
}

/**
 * Choose which tasks to SHOW. This is a pure view filter: it never edits, postpones or deletes anything.
 * Done and parked tasks are not "resting" (the person already decided about them).
 */
export function planDay(tasks: TaskRec[], mode: EffectiveMode, todayIso: string): Day {
  const open = tasks.filter((t) => !t.data.done_at && !(t.data.parked_until && t.data.parked_until > todayIso));
  const doneToday = tasks.filter((t) => t.data.done_at && parisDateOfStamp(t.data.done_at) === todayIso);
  const shown = open.filter((t) => RANK[(t.data.tier ?? 'normal') as EffectiveMode] <= RANK[mode]);
  return { visible: [...shown, ...doneToday], resting: open.length - shown.length };
}
