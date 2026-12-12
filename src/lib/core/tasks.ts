import type { Store } from './store';
import type { LocalRec } from './types';
import { nextTaskCopy, type TaskData } from './planner';

/**
 * Tick or untick a task. Ticking a repeating task also creates its next copy, hidden from Today until its day, in one step:
 * a single Undo takes back both. Returns the date of the next copy, if one was made.
 */
export function toggleTask(store: Store, rec: LocalRec, todayIso: string, nowIso = new Date().toISOString(), extra: Record<string, unknown> = {}): { next: string | null } {
  if (rec.data.done_at) {
    store.update(rec.id, { done_at: null }, 'Reopen task');
    return { next: null };
  }
  const copy = nextTaskCopy(rec.data as unknown as TaskData, todayIso);
  if (!copy) {
    store.update(rec.id, { done_at: nowIso, ...extra }, 'Complete task');
    return { next: null };
  }
  store.transaction('Complete task', { update: [{ id: rec.id, patch: { done_at: nowIso, ...extra } }], create: [{ type: 'task', data: copy as unknown as Record<string, unknown> }] });
  return { next: (copy.plan_day ?? copy.due) as string };
}
