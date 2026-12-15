import { describe, expect, it } from 'vitest';
import { LONG_OPEN, checks, sortOut, toggleOff, type ChapterIn, type EventIn, type SceneIn, type ThreadIn } from '../src/lib/core/checks';
import { validate } from '../src/lib/core/schemas';

const ch = (n: number, status = 'drafted'): ChapterIn[] => Array.from({ length: n }, (_, i) => ({ id: `c${i + 1}`, title: `Chapter ${i + 1}`, status, order: i + 1 }));
const th = (o: Partial<ThreadIn> & { id: string }): ThreadIn => ({ title: 'A key', status: 'open', ...o });
const run = (chapters: ChapterIn[], threads: ThreadIn[] = [], scenes: SceneIn[] = [], events: EventIn[] = []) =>
  checks('p', chapters, threads, scenes, events, [{ id: 'a', name: 'Ada' }, { id: 'b', name: 'Bo' }]);

describe('to check: threads', () => {
  it('says nothing about a quiet story', () => {
    expect(run(ch(5), [th({ id: 't', plants: ['c1'] }), th({ id: 'u', status: 'paid', plants: ['c1'], payoff: 'c3' })])).toEqual([]);
  });
  it('flags a payoff chosen on a thread still open', () => {
    const f = run(ch(5), [th({ id: 't', plants: ['c1'], payoff: 'c4' })]);
    expect(f).toHaveLength(1);
    expect(f[0]!.key).toBe('open-with-payoff:t');
    expect(f[0]!.text).toContain('chapter 4');
    expect(f[0]!.to).toBe('writing/p/thread/t');
  });
  it('flags paid with no chapter, and a payoff before the first planting', () => {
    expect(run(ch(5), [th({ id: 't', status: 'paid', plants: ['c2'] })])[0]!.key).toBe('payoff-missing:t');
    expect(run(ch(5), [th({ id: 't', status: 'paid', plants: ['c3'], payoff: 'c2' })])[0]!.key).toBe('payoff-early:t');
    expect(run(ch(5), [th({ id: 't', status: 'paid', plants: ['c3'], payoff: 'c3' })])).toEqual([]);
  });
  it('flags a long-open thread only past the limit, counting chapters that are not just ideas', () => {
    const t = [th({ id: 't', plants: ['c1'] })];
    expect(run(ch(LONG_OPEN), t)).toEqual([]);
    expect(run(ch(LONG_OPEN + 1), t)[0]!.key).toBe('long-open:t');
    const ideas = [...ch(3), ...ch(20).slice(3).map((c) => ({ ...c, status: 'idea' }))];
    expect(run(ideas, t)).toEqual([]);
  });
  it('does not flag a thread that is only planted, or one that was set aside', () => {
    expect(run(ch(4), [th({ id: 't', plants: ['c1'] })])).toEqual([]);
    expect(run(ch(30), [th({ id: 't', status: 'dropped', plants: ['c1'] })])).toEqual([]);
  });
  it('reads threads made before several plants were possible, and ignores chapters no longer in the book', () => {
    expect(run(ch(12), [th({ id: 't', planted: 'c1' })])[0]!.key).toBe('long-open:t');
    expect(run(ch(12), [th({ id: 't', plants: ['gone'] })])).toEqual([]);
    expect(run(ch(5), [th({ id: 't', status: 'paid', plants: ['c1'], payoff: 'gone' })])[0]!.key).toBe('payoff-missing:t');
  });
});

describe('to check: continuity', () => {
  const ev = (o: Partial<EventIn> & { id: string }): EventIn => ({ text: 'The letter arrives', side: 'mine', ...o });
  const sc = (o: Partial<SceneIn> & { id: string }): SceneIn => ({ title: 'Scene', chapter: 'c1', order: 1, who: [], events: [], ...o });
  it('shows nothing for scenes that touch no event', () => {
    expect(run(ch(3), [], [sc({ id: 's', who: ['a'] })], [ev({ id: 'e', aware: ['b'] })])).toEqual([]);
  });
  it('flags a scene that comes before the chapter that shows the event, but not the same chapter or later', () => {
    const e = [ev({ id: 'e', chapter: 'c3' })];
    expect(run(ch(4), [], [sc({ id: 's', chapter: 'c2', events: ['e'] })], e)[0]!.key).toBe('early:s:e');
    expect(run(ch(4), [], [sc({ id: 's', chapter: 'c3', events: ['e'] })], e)).toEqual([]);
    expect(run(ch(4), [], [sc({ id: 's', chapter: 'c4', events: ['e'] })], e)).toEqual([]);
  });
  it('never compares against a canon event or an event with no chapter', () => {
    expect(run(ch(4), [], [sc({ id: 's', chapter: 'c1', events: ['e'] })], [ev({ id: 'e', side: 'canon', chapter: 'c3' })])).toEqual([]);
    expect(run(ch(4), [], [sc({ id: 's', chapter: 'c1', events: ['e'] })], [ev({ id: 'e' })])).toEqual([]);
  });
  it('flags a character in the scene who is not aware, only when somebody is marked aware', () => {
    const s = [sc({ id: 's', who: ['a', 'b'], events: ['e'] })];
    const f = run(ch(2), [], s, [ev({ id: 'e', aware: ['b'] })]);
    expect(f).toHaveLength(1);
    expect(f[0]!.text).toContain('Ada is not marked aware');
    expect(run(ch(2), [], s, [ev({ id: 'e', aware: [] })])).toEqual([]);
    expect(run(ch(2), [], s, [ev({ id: 'e', aware: ['a', 'b'] })])).toEqual([]);
  });
  it('skips a scene whose chapter or event is gone, and a character who was deleted', () => {
    expect(run(ch(2), [], [sc({ id: 's', chapter: 'gone', events: ['e'], who: ['a'] })], [ev({ id: 'e', aware: ['b'] })])).toEqual([]);
    expect(run(ch(2), [], [sc({ id: 's', events: ['missing'], who: ['a'] })], [ev({ id: 'e', aware: ['b'] })])).toEqual([]);
    expect(run(ch(2), [], [sc({ id: 's', events: ['e'], who: ['x'] })], [ev({ id: 'e', aware: ['b'] })])).toEqual([]);
  });
  it('words every line as something to look at, never as a verdict', () => {
    const all = run(ch(12), [th({ id: 't', plants: ['c1'] }), th({ id: 'u', status: 'paid' })], [sc({ id: 's', chapter: 'c1', who: ['a'], events: ['e'] })], [ev({ id: 'e', chapter: 'c5', aware: ['b'] })]);
    expect(all.length).toBeGreaterThanOrEqual(4);
    for (const f of all) expect(f.text).not.toMatch(/wrong|error|mistake|must|should|fail/i);
  });
  it('keys change when the people involved change, so a new problem is not hidden by an old "Fine as is"', () => {
    const e = [ev({ id: 'e', aware: ['b'] })];
    const a = run(ch(2), [], [sc({ id: 's', who: ['a'], events: ['e'] })], e)[0]!.key;
    const b = checks('p', ch(2), [], [sc({ id: 's', who: ['a', 'b', 'c'], events: ['e'] })], e, [{ id: 'a', name: 'Ada' }, { id: 'b', name: 'Bo' }, { id: 'c', name: 'Cy' }])[0]!.key;
    expect(a).not.toBe(b);
  });
});

describe('to check: setting a line aside', () => {
  const flags = run(ch(12), [th({ id: 't', plants: ['c1'] }), th({ id: 'u', status: 'paid' })]);
  it('splits shown from set aside, and ignores keys that match nothing', () => {
    const r = sortOut(flags, ['long-open:t', 'stale:key']);
    expect(r.shown.map((f) => f.key)).toEqual(['payoff-missing:u']);
    expect(r.aside.map((f) => f.key)).toEqual(['long-open:t']);
    expect(sortOut(flags, undefined).aside).toEqual([]);
  });
  it('toggles without duplicates, and never exceeds what the record accepts', () => {
    expect(toggleOff(['a'], 'b', true)).toEqual(['a', 'b']);
    expect(toggleOff(['a', 'b'], 'b', true)).toEqual(['a', 'b']);
    expect(toggleOff(['a', 'b'], 'a', false)).toEqual(['b']);
    expect(toggleOff(undefined, 'a', false)).toEqual([]);
    const big = Array.from({ length: 450 }, (_, i) => `k${i}`);
    expect(toggleOff(big, 'new', true).length).toBe(400);
    expect(toggleOff(big, 'new', true).at(-1)).toBe('new');
  });
  it('is accepted by the project record, and old projects without the list still validate', () => {
    expect(validate('project', { title: 'T', checks_off: ['x'] }).checks_off).toEqual(['x']);
    expect(validate('project', { title: 'T' }).checks_off).toEqual([]);
  });
  it('scenes keep the events they touch, and old scenes get an empty list', () => {
    expect(validate('scene', { project: 'p', chapter: 'c', title: 'S', order: 1, events: ['e1'] }).events).toEqual(['e1']);
    expect(validate('scene', { project: 'p', chapter: 'c', title: 'S', order: 1 }).events).toEqual([]);
  });
});
