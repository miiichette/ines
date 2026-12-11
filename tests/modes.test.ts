import { describe, expect, it } from 'vitest';
import { effectiveMode, planDay, type TaskRec } from '../src/lib/core/modes';
import { freshStore } from './helpers';

describe('energy modes', () => {
  it('adaptive only switches to recovery when the person accepts', () => {
    expect(effectiveMode('adaptive', null)).toBe('normal');
    expect(effectiveMode('adaptive', 'declined')).toBe('normal');
    expect(effectiveMode('adaptive', 'accepted')).toBe('recovery');
    expect(effectiveMode('high', null)).toBe('high');
  });

  it('filters the view but never changes the records', async () => {
    const { store } = await freshStore();
    store.create('task', { title: 'appointment form', tier: 'recovery' });
    store.create('task', { title: 'write', tier: 'normal' });
    store.create('task', { title: 'paperwork sort', tier: 'high' });
    const before = JSON.stringify(store.list('task'));
    const tasks = store.list('task') as unknown as TaskRec[];
    expect(planDay(tasks, 'recovery', '2026-12-11').visible.map((t) => t.data.title)).toEqual(['appointment form']);
    expect(planDay(tasks, 'recovery', '2026-12-11').resting).toBe(2);
    expect(planDay(tasks, 'normal', '2026-12-11').visible).toHaveLength(2);
    expect(planDay(tasks, 'high', '2026-12-11').visible).toHaveLength(3);
    expect(JSON.stringify(store.list('task'))).toBe(before);
    expect(store.dirty().every((r) => r.rev === 0)).toBe(true);
  });

  it('hides parked tasks until their date and shows what was done today', async () => {
    const { store } = await freshStore();
    store.create('task', { title: 'parked', tier: 'recovery', parked_until: '2026-12-12' });
    store.create('task', { title: 'done today', tier: 'normal', done_at: '2026-12-11T09:00:00.000Z' });
    store.create('task', { title: 'done long ago', tier: 'normal', done_at: '2026-11-01T09:00:00.000Z' });
    const tasks = store.list('task') as unknown as TaskRec[];
    const day = planDay(tasks, 'recovery', '2026-12-11');
    expect(day.visible.map((t) => t.data.title)).toEqual(['done today']);
    expect(day.resting).toBe(0);
  });
});
