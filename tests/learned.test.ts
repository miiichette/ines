import { describe, expect, it } from 'vitest';
import { MIN_TIMINGS, forgetAllPatches, median, sizeStats, sizeTimes, timingsOf, withoutTiming } from '../src/lib/core/learned';

const task = (id: string, title: string, steps: any[], extra: Record<string, unknown> = {}) => ({ id, data: { title, steps, ...extra } });
const done = (text: string, size: string | null, took: number | null, extra: Record<string, unknown> = {}) => ({ text, done: true, size, ...(took != null ? { took } : {}), ...extra });

describe('which timings count', () => {
  it('collects finished steps that have a saved time, and whole tasks that were timed', () => {
    const t = timingsOf([
      task('a', 'Desk', [done('Sand', 'medium', 40), done('Varnish', 'short', 20), { text: 'Open', done: false, size: 'short', took: 9 }, done('No time', 'medium', null)], { took: 90 }),
      task('b', 'Post', [])
    ]);
    expect(t.map((x) => [x.taskId, x.step, x.size, x.took])).toEqual([['a', 0, 'medium', 40], ['a', 1, 'short', 20], ['a', null, null, 90]]);
  });
  it('ignores damaged values instead of trusting them', () => {
    expect(timingsOf([task('a', 'x', [done('s', 'medium', 0), done('s', 'medium', -3), done('s', 'medium', 1.5), done('s', 'medium', 601), { text: 's', done: true, size: 'medium', took: '12' }, null as any])])).toEqual([]);
    expect(timingsOf([{ id: 'a', data: { title: 'x', steps: 'nope', took: 'nope' } }])).toEqual([]);
  });
  it('keeps a step with an unknown size as a timing with no size', () => {
    expect(timingsOf([task('a', 'x', [done('s', 'huge', 5)])])[0]!.size).toBeNull();
  });
});

describe('her usual time for a size', () => {
  it('is the middle value, rounded, so one forgotten timer does not drag it', () => {
    expect(median([30, 36, 40])).toBe(36);
    expect(median([30, 36, 40, 50])).toBe(38);
    expect(median([30, 31, 40, 41])).toBe(36); // 35.5 rounds up
    expect(median([30, 36, 40, 50, 600])).toBe(40); // the 600 changes almost nothing
    expect(median([7])).toBe(7);
    expect(median([])).toBe(0);
  });
  it(`stays the starting guess until there are ${MIN_TIMINGS} timings, then uses her own`, () => {
    const mk = (n: number) => timingsOf([task('a', 'x', Array.from({ length: n }, (_, i) => done(`s${i}`, 'medium', 30 + i)))]);
    expect(sizeStats(mk(3)).medium).toEqual({ size: 'medium', guess: 45, n: 3, usual: null });
    expect(sizeTimes(mk(3)).minutes.medium).toBe(45);
    expect(sizeTimes(mk(3)).learned.medium).toBe(false);
    expect(sizeStats(mk(4)).medium.usual).toBe(32); // 30, 31, 32, 33 -> 31.5 -> 32
    expect(sizeTimes(mk(4))).toMatchObject({ minutes: { medium: 32, quick: 10, short: 25, long: 90 }, learned: { medium: true, quick: false } });
  });
  it('counts each size on its own, and never counts a whole-task timing', () => {
    const t = timingsOf([task('a', 'x', [done('a', 'quick', 5), done('b', 'quick', 6), done('c', 'quick', 7), done('d', 'quick', 8), done('e', 'long', 120)], { took: 500 })]);
    const s = sizeStats(t);
    expect(s.quick.usual).toBe(7); // 6.5 rounds up
    expect(s.long).toMatchObject({ n: 1, usual: null });
    expect(s.medium.n).toBe(0);
  });
  it('ignores steps with no size when learning', () => {
    expect(Object.values(sizeStats(timingsOf([task('a', 'x', [done('a', null, 5), done('b', null, 5), done('c', null, 5), done('d', null, 5)])]))).every((x) => x.n === 0)).toBe(true);
  });
});

describe('forgetting timings', () => {
  const a = task('a', 'Desk', [done('Sand', 'medium', 40), { text: 'Plain', done: false }], { took: 90, notes: 'keep me' });
  it('forgets one step timing and leaves everything else of the step alone', () => {
    const p = withoutTiming(a as any, 0);
    expect(p).toEqual({ steps: [{ text: 'Sand', done: true, size: 'medium' }, { text: 'Plain', done: false }] });
  });
  it('forgets a whole-task timing with null', () => {
    expect(withoutTiming(a as any, null)).toEqual({ took: null });
  });
  it('lists only the records that have timings when forgetting all', () => {
    const patches = forgetAllPatches([a, task('b', 'Post', [{ text: 'x', done: false }])]);
    expect(patches).toHaveLength(1);
    expect(patches[0]).toEqual({ id: 'a', patch: { steps: [{ text: 'Sand', done: true, size: 'medium' }, { text: 'Plain', done: false }], took: null } });
    expect(forgetAllPatches([])).toEqual([]);
  });
});
