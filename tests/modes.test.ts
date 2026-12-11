import { describe, expect, it } from 'vitest';
import { effectiveMode, planDay, type TaskRec } from '../src/lib/core/modes';
import { parisDate, parisDateOfStamp } from '../src/lib/core/dates';
import { freshStore } from './helpers';

describe('energy modes', () => {
  it('adaptive uses the person\'s own answer and never guesses', () => {
    expect(effectiveMode('adaptive', null)).toBe('normal');
    expect(effectiveMode('adaptive', 'recovery')).toBe('recovery');
    expect(effectiveMode('adaptive', 'high')).toBe('high');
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

  // Stored times are UTC; "today" is the Paris date. Cutting the first ten characters off the timestamp compared the wrong two days
  // for an hour or two after midnight in Paris.
  it('counts a task ticked just after midnight in Paris as done today (winter, UTC+1)', async () => {
    const { store } = await freshStore();
    store.create('task', { title: 'ticked at 00:30 Paris', tier: 'normal', done_at: '2026-12-11T23:30:00.000Z' }); // 12 December, 00:30 in Paris
    store.create('task', { title: 'ticked at 23:30 Paris the evening before', tier: 'normal', done_at: '2026-12-11T22:30:00.000Z' }); // still 11 December in Paris
    const tasks = store.list('task') as unknown as TaskRec[];
    expect(planDay(tasks, 'normal', '2026-12-12').visible.map((t) => t.data.title)).toEqual(['ticked at 00:30 Paris']);
    expect(planDay(tasks, 'normal', '2026-12-11').visible.map((t) => t.data.title)).toEqual(['ticked at 23:30 Paris the evening before']);
  });

  it('does the same in summer (UTC+2) and does not stumble over an unreadable time', async () => {
    const { store } = await freshStore();
    store.create('task', { title: 'ticked at 00:30 Paris', tier: 'normal', done_at: '2026-07-14T22:30:00.000Z' }); // 15 July, 00:30 in Paris
    store.create('task', { title: 'odd time', tier: 'normal', done_at: 'not a time' });
    const tasks = store.list('task') as unknown as TaskRec[];
    expect(planDay(tasks, 'normal', '2026-07-15').visible.map((t) => t.data.title)).toEqual(['ticked at 00:30 Paris']);
  });
});

describe('Paris dates', () => {
  it('turns a UTC instant into the Paris calendar date, in winter and in summer', () => {
    expect(parisDate(new Date('2026-12-11T23:30:00Z'))).toBe('2026-12-12');
    expect(parisDate(new Date('2026-12-11T22:59:00Z'))).toBe('2026-12-11');
    expect(parisDate(new Date('2026-07-14T22:00:00Z'))).toBe('2026-07-15');
    expect(parisDate(new Date('2026-07-14T21:59:00Z'))).toBe('2026-07-14');
  });
  it('returns an empty date for a missing or unreadable stamp', () => {
    expect(parisDateOfStamp(null)).toBe('');
    expect(parisDateOfStamp('')).toBe('');
    expect(parisDateOfStamp('nonsense')).toBe('');
    expect(parisDateOfStamp('2026-12-11T23:30:00.000Z')).toBe('2026-12-12');
  });
});
