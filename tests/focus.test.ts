import { describe, expect, it } from 'vitest';
import {
  ADD_MINUTES, DEFAULT_MINUTES, MIN, STALE_MS, addTime, clockText, firstOpenStep, isRunning, isTimeUp, leftMs, leftWords,
  newRun, pause, play, plannedFor, restore, serialize, spentMs, tookMinutes
} from '../src/lib/core/focus';
import { validate } from '../src/lib/core/schemas';
import { nextTaskCopy } from '../src/lib/core/planner';
import { mergeSteps } from '../src/lib/core/breakdown';

const T0 = 1_800_000_000_000;

describe('what to focus on and how long to plan', () => {
  const steps = [
    { text: 'Measure', done: true },
    { text: 'Wait for the paint to dry', done: false, kind: 'wait' as const },
    { text: 'Sand the top', done: false, size: 'medium' as const },
    { text: 'Buy varnish', done: false, kind: 'buy' as const }
  ];
  it('offers the first step that is not done and is real work, never a "wait" step', () => {
    expect(firstOpenStep(steps)).toBe(2);
    expect(firstOpenStep(steps, 2)).toBe(3);
    expect(firstOpenStep(steps, 3)).toBeNull();
    expect(firstOpenStep([{ text: 'a', done: true }])).toBeNull();
    expect(firstOpenStep(undefined)).toBeNull();
    expect(firstOpenStep([])).toBeNull();
  });
  it('uses the step size, then her estimate for the task, then a starting guess that says so', () => {
    expect(plannedFor({ steps, minutes: 120 }, 2)).toMatchObject({ minutes: 45, guessed: true });
    expect(plannedFor({ minutes: 90 }, null)).toMatchObject({ minutes: 90, guessed: false });
    expect(plannedFor({ minutes: 90, steps: [{ text: 'x', done: false }] }, 0)).toMatchObject({ minutes: 90, guessed: false });
    expect(plannedFor({ steps: [{ text: 'x', done: false }] }, 0)).toEqual({ minutes: DEFAULT_MINUTES, guessed: true, learned: false, label: 'No length set' });
    expect(plannedFor({}, null).minutes).toBe(DEFAULT_MINUTES);
  });
  it('lets learned minutes replace the starting guess for a size, and says so', () => {
    const t = plannedFor({ steps }, 2, { quick: 10, short: 25, medium: 38, long: 90 }, { medium: true });
    expect(t).toMatchObject({ minutes: 38, guessed: false, learned: true });
    expect(plannedFor({ steps }, 2, { quick: 10, short: 25, medium: 38, long: 90 }, { short: true })).toMatchObject({ minutes: 38, guessed: true, learned: false });
  });
});

describe('the countdown', () => {
  it('starts paused and does not count until it is played', () => {
    const r = newRun('t1', 0, 25, T0);
    expect(r.since).toBeNull();
    expect(leftMs(r, T0 + 10 * MIN)).toBe(25 * MIN);
    expect(spentMs(r, T0 + 10 * MIN)).toBe(0);
    expect(isRunning(r, T0 + 10 * MIN)).toBe(false);
  });
  it('counts down by the clock, and pausing keeps what was spent', () => {
    let r = play(newRun('t1', 0, 25, T0), T0);
    expect(leftMs(r, T0 + 5 * MIN)).toBe(20 * MIN);
    r = pause(r, T0 + 5 * MIN);
    expect(spentMs(r, T0 + 60 * MIN)).toBe(5 * MIN); // an hour of pause counts for nothing
    r = play(r, T0 + 60 * MIN);
    expect(leftMs(r, T0 + 70 * MIN)).toBe(10 * MIN);
  });
  it('is not slowed down by a sleeping phone: it is worked out from the clock, not from ticks', () => {
    const r = play(newRun('t1', null, 25, T0), T0);
    expect(leftMs(r, T0 + 24 * MIN + 30_000)).toBe(30_000);
  });
  it('stops by itself at exactly the planned time, and never counts overtime', () => {
    const r = play(newRun('t1', 0, 25, T0), T0);
    expect(isTimeUp(r, T0 + 25 * MIN)).toBe(true);
    expect(spentMs(r, T0 + 3 * 60 * MIN)).toBe(25 * MIN); // she walked away for three hours
    expect(tookMinutes(r, T0 + 3 * 60 * MIN)).toBe(25);
    expect(isRunning(r, T0 + 30 * MIN)).toBe(false);
  });
  it('"Add 10 min" at time\'s up carries on by itself; while running or paused it only adds', () => {
    const up = play(newRun('t1', 0, 25, T0), T0);
    const more = addTime(up, ADD_MINUTES, T0 + 26 * MIN);
    expect(isTimeUp(more, T0 + 26 * MIN)).toBe(false);
    expect(leftMs(more, T0 + 26 * MIN)).toBe(10 * MIN);
    expect(leftMs(more, T0 + 31 * MIN)).toBe(5 * MIN);
    const running = addTime(play(newRun('t1', 0, 25, T0), T0), 10, T0 + 5 * MIN);
    expect(leftMs(running, T0 + 5 * MIN)).toBe(30 * MIN);
    const paused = addTime(newRun('t1', 0, 25, T0), 10, T0);
    expect(paused.since).toBeNull();
    expect(leftMs(paused, T0 + 99 * MIN)).toBe(35 * MIN);
  });
  it('playing a finished run does nothing until time is added', () => {
    const up = play(newRun('t1', 0, 1, T0), T0);
    expect(play(up, T0 + 5 * MIN).since).toBeNull();
  });
  it('never plans more than ten hours', () => {
    let r = newRun('t1', 0, 9 * 60, T0);
    for (let i = 0; i < 20; i++) r = addTime(r, 10, T0);
    expect(r.totalMs).toBe(600 * MIN);
    expect(newRun('t1', 0, 99999, T0).totalMs).toBe(600 * MIN);
    expect(newRun('t1', 0, 0, T0).totalMs).toBe(MIN);
  });
});

describe('the real time that gets saved', () => {
  it('saves minutes only after at least one minute of counting', () => {
    expect(tookMinutes(newRun('t', 0, 25, T0), T0 + 99 * MIN)).toBeNull(); // never started
    expect(tookMinutes(pause(play(newRun('t', 0, 25, T0), T0), T0 + 59_000), T0 + 59_000)).toBeNull(); // a mis-tap
    expect(tookMinutes(pause(play(newRun('t', 0, 25, T0), T0), T0 + 60_000), T0 + 60_000)).toBe(1);
  });
  it('rounds to the nearest minute', () => {
    const r = pause(play(newRun('t', 0, 60, T0), T0), T0 + 12 * MIN + 31_000);
    expect(tookMinutes(r, T0 + 99 * MIN)).toBe(13);
    const s = pause(play(newRun('t', 0, 60, T0), T0), T0 + 12 * MIN + 29_000);
    expect(tookMinutes(s, T0 + 99 * MIN)).toBe(12);
  });
  it('counts time before and after a pause, not the pause', () => {
    let r = play(newRun('t', 0, 60, T0), T0);
    r = pause(r, T0 + 10 * MIN);
    r = play(r, T0 + 40 * MIN);
    r = pause(r, T0 + 45 * MIN);
    expect(tookMinutes(r, T0 + 99 * MIN)).toBe(15);
  });
});

describe('showing the time', () => {
  it('writes minutes and seconds, hours from an hour, never negative', () => {
    expect(clockText(25 * MIN)).toBe('25:00');
    expect(clockText(24 * MIN + 5000)).toBe('24:05');
    expect(clockText(59_001)).toBe('1:00');
    expect(clockText(0)).toBe('0:00');
    expect(clockText(-5000)).toBe('0:00');
    expect(clockText(65 * MIN)).toBe('1:05:00');
  });
  it('has spoken forms', () => {
    expect(leftWords(25 * MIN)).toBe('25 min left');
    expect(leftWords(40_000)).toBe('40 s left');
    expect(leftWords(0)).toBe('time is up');
  });
});

describe('keeping a run across a reload', () => {
  const running = play(newRun('abc', 2, 25, T0), T0);
  it('holds only ids and times, no text', () => {
    expect(Object.keys(JSON.parse(serialize(running))).sort()).toEqual(['since', 'spentMs', 'step', 'taskId', 'totalMs', 'touched']);
  });
  it('comes back paused, counting only up to its last sign of life', () => {
    const beat = { ...running, touched: T0 + 4 * MIN }; // last written 4 minutes in; the page was closed after
    const back = restore(serialize(beat), T0 + 90 * MIN)!;
    expect(back).not.toBeNull();
    expect(back.since).toBeNull();
    expect(spentMs(back, T0 + 90 * MIN)).toBe(4 * MIN);
  });
  it('keeps a paused run as it was', () => {
    const p = pause(running, T0 + 3 * MIN);
    const back = restore(serialize(p), T0 + 10 * MIN)!;
    expect(spentMs(back, T0 + 10 * MIN)).toBe(3 * MIN);
    expect(back.step).toBe(2);
  });
  it('drops a stale, empty or damaged run instead of guessing', () => {
    expect(restore(null, T0)).toBeNull();
    expect(restore('', T0)).toBeNull();
    expect(restore('not json', T0)).toBeNull();
    expect(restore('{}', T0)).toBeNull();
    expect(restore(serialize(running), T0 + STALE_MS + 1)).toBeNull();
    expect(restore(JSON.stringify({ ...running, totalMs: 'x' }), T0)).toBeNull();
    expect(restore(JSON.stringify({ ...running, step: 1.5 }), T0)).toBeNull();
    expect(restore(JSON.stringify({ ...running, step: -1 }), T0)).toBeNull();
    expect(restore(JSON.stringify({ ...running, taskId: '' }), T0)).toBeNull();
    expect(restore(JSON.stringify({ ...running, touched: T0 + 99 * MIN }), T0)).toBeNull(); // from the future
    expect(restore(JSON.stringify({ ...running, totalMs: 5 }), T0)).toBeNull();
  });
  it('accepts a whole-task run (step null)', () => {
    expect(restore(serialize(newRun('abc', null, 10, T0)), T0)?.step).toBeNull();
  });
});

describe('the saved time on records', () => {
  it('is optional on a step and on a task, a whole number of minutes from 1 to 600', () => {
    expect(validate('task', { title: 'x', steps: [{ text: 's', done: true, took: 12 }], took: 40 })).toMatchObject({ took: 40 });
    expect(() => validate('task', { title: 'x', took: 0 })).toThrow();
    expect(() => validate('task', { title: 'x', took: 601 })).toThrow();
    expect(() => validate('task', { title: 'x', steps: [{ text: 's', done: true, took: 1.5 }] })).toThrow();
  });
  it('does not travel to the next copy of a repeating task, nor to steps copied from elsewhere', () => {
    const next = nextTaskCopy({ title: 'Water', plan_day: '2026-12-10', repeat: { freq: 'daily', interval: 1 }, took: 9, steps: [{ text: 'a', done: true, took: 5 }] } as any, '2026-12-10')!;
    expect(next.took).toBeUndefined();
    expect(next.steps![0]).toEqual({ text: 'a', done: false });
    const merged = mergeSteps([], [{ text: 'b', done: true, took: 7 }]);
    expect(merged.steps[0]).toEqual({ text: 'b', done: false });
  });
});
