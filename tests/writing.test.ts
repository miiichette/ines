import { describe, expect, it } from 'vitest';
import { eventsIn, guessKind, inPlay, laterArcs, nextOrder, orderThreads, plantedOf, safeUrl, swapOrder, threadTrack, threadsInChapter, weekStart, withDeltas, wordsInWeek, wordsOn, latestLog } from '../src/lib/core/writing';
import { validate } from '../src/lib/core/schemas';

const log = (project: string, date: string, total: number, created = date) =>
  ({ id: `${project}${date}${total}${created}`, type: 'wordlog', data: { project, date, total }, schema: 1, rev: 1, created_at: created, updated_at: created, deleted_at: null }) as never;

describe('links are safe', () => {
  it('accepts http(s) and adds https when missing', () => {
    expect(safeUrl('https://docs.google.com/document/d/abc/edit')).toBe('https://docs.google.com/document/d/abc/edit');
    expect(safeUrl('docs.google.com/document/d/abc')).toBe('https://docs.google.com/document/d/abc');
  });
  it('refuses scripts, data, files and junk', () => {
    for (const bad of ['javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', 'ftp://x.org/a', 'nodots', '', '   ', 'http://']) expect(safeUrl(bad), bad).toBeNull();
  });
  it('guesses kind from the address only', () => {
    expect(guessKind('https://docs.google.com/document/d/1')).toBe('doc');
    expect(guessKind('https://drive.google.com/drive/folders/1')).toBe('folder');
    expect(guessKind('https://example.org/x')).toBe('web');
  });
});

describe('word counts', () => {
  it('the first count is a starting point, not a day of writing', () => {
    const c = withDeltas([log('a', '2026-12-10', 52000), log('a', '2026-12-11', 52800), log('a', '2026-12-12', 52500)], 'a');
    expect(c.map((x) => x.delta)).toEqual([null, 800, -300]);
  });
  it('sums a day, per project, and ignores the starting point', () => {
    const logs = [log('a', '2026-12-10', 1000), log('a', '2026-12-11', 1400, 'x1'), log('a', '2026-12-11', 1500, 'x2'), log('b', '2026-12-11', 50)];
    expect(wordsOn(logs, 'a', '2026-12-11')).toBe(500);
    expect(wordsOn(logs, 'a', '2026-12-10')).toBe(0);
    expect(wordsOn(logs, 'a', '2026-12-09')).toBe(0);
    expect(wordsOn(logs, 'b', '2026-12-11')).toBe(0); // b's only count is its starting point
  });
  it('back-dating and deleting entries keeps every change correct', () => {
    const base = [log('a', '2026-12-08', 1000), log('a', '2026-12-11', 1500)];
    expect(wordsOn(base, 'a', '2026-12-11')).toBe(500);
    const withMiddle = [...base, log('a', '2026-12-10', 1200)]; // entered later, dated earlier
    expect(wordsOn(withMiddle, 'a', '2026-12-10')).toBe(200);
    expect(wordsOn(withMiddle, 'a', '2026-12-11')).toBe(300);
    expect(wordsOn(base, 'a', '2026-12-11')).toBe(500); // as if the middle one were deleted
  });
  it('weeks start on Monday', () => {
    expect(weekStart('2026-12-11')).toBe('2026-12-07'); // Friday
    expect(weekStart('2026-12-07')).toBe('2026-12-07'); // Monday
    expect(weekStart('2026-12-13')).toBe('2026-12-07'); // Sunday
    expect(weekStart('2027-01-01')).toBe('2026-12-28'); // across a year boundary
    expect(weekStart('2026-03-29')).toBe('2026-03-23'); // DST change day in Europe
  });
  it('sums only this week', () => {
    const logs = [log('a', '2026-12-05', 600), log('a', '2026-12-06', 900), log('a', '2026-12-08', 1200), log('a', '2026-12-11', 1500)];
    expect(wordsInWeek(logs, 'a', '2026-12-11')).toBe(600); // the Sunday 6th change (+300) is last week
  });
  it('finds the latest count, using entry time to break ties on the same date', () => {
    const logs = [log('a', '2026-12-11', 1400, '2026-12-11T08:00'), log('a', '2026-12-11', 1500, '2026-12-11T20:00'), log('a', '2026-12-09', 1000)];
    expect(latestLog(logs, 'a')!.data.total).toBe(1500);
    expect(latestLog(logs, 'zzz')).toBeNull();
  });
});

describe('chapter order', () => {
  it('appends at the end', () => { expect(nextOrder([])).toBe(1); expect(nextOrder([1, 2, 7])).toBe(8); });
  it('swaps neighbours, and stops at the ends', () => {
    const l = [{ id: 'a', order: 1 }, { id: 'b', order: 2 }, { id: 'c', order: 3 }];
    expect(swapOrder(l, 'b', -1)).toEqual([{ id: 'b', order: 1 }, { id: 'a', order: 2 }]);
    expect(swapOrder(l, 'a', -1)).toBeNull();
    expect(swapOrder(l, 'c', 1)).toBeNull();
  });
  it('separates equal orders instead of getting stuck', () => {
    const l = [{ id: 'a', order: 1 }, { id: 'b', order: 1 }];
    expect(swapOrder(l, 'b', -1)).toEqual([{ id: 'b', order: 0.5 }]);
  });
});

describe('writing records validate', () => {
  it('a project needs a title and keeps unknown fields', () => {
    expect(() => validate('project', { title: '  ' })).toThrow();
    expect(validate('project', { title: 'X', future: 1 })).toMatchObject({ title: 'X', kind: 'original', status: 'drafting', future: 1 });
  });
  it('a chapter needs a project and an order', () => {
    expect(() => validate('chapter', { title: 'One' })).toThrow();
    expect(validate('chapter', { project: 'p', title: 'One', order: 1 })).toMatchObject({ status: 'idea' });
  });
  it('a wordlog needs an ISO date', () => {
    expect(() => validate('wordlog', { project: 'p', date: '11/12/2026', total: 5 })).toThrow();
    expect(validate('wordlog', { project: 'p', date: '2026-12-11', total: 5 })).toBeTruthy();
  });
  it('a shelf item may be name-only', () => {
    expect(validate('shelf', { title: 'Draft in Pages', kind: 'pages' })).toMatchObject({ kind: 'pages' });
  });
});

describe('threads', () => {
  const chs = ['c0', 'c1', 'c2', 'c3', 'c4'];
  it('needs only a title to be valid, and keeps unknown fields', () => {
    expect(validate('thread', { project: 'p', title: 'A red thread' })).toMatchObject({ kind: 'foreshadow', status: 'open', characters: [] });
    expect(() => validate('thread', { project: 'p', title: '   ' })).toThrow();
    expect(() => validate('thread', { project: 'p', title: 'x', kind: 'nonsense' })).toThrow();
    expect(validate('thread', { project: 'p', title: 'x', later: 1 })).toMatchObject({ later: 1 });
  });
  it('draws where a thread is planted, where it pays off, and what runs in between', () => {
    const kinds = (t: object) => threadTrack(chs, t).map((d) => d.kind);
    expect(kinds({ planted: 'c1', payoff: 'c3', status: 'paid' })).toEqual(['plain', 'planted', 'span', 'payoff', 'plain']);
    expect(kinds({ planted: 'c1', payoff: 'c3', status: 'open' })).toEqual(['plain', 'planted', 'trail', 'trail', 'trail']); // not paid yet: still unresolved to the end
    expect(kinds({ planted: 'c1', status: 'dropped' })).toEqual(['plain', 'planted', 'plain', 'plain', 'plain']); // set aside: no trail
    expect(kinds({ status: 'open' })).toEqual(['plain', 'plain', 'plain', 'plain', 'plain']);
    expect(kinds({ planted: 'gone', payoff: 'c2', status: 'paid' })).toEqual(['plain', 'plain', 'payoff', 'plain', 'plain']); // a removed chapter just does not show
    expect(kinds({ planted: 'c3', payoff: 'c1', status: 'paid' })).toEqual(['plain', 'payoff', 'plain', 'planted', 'plain']); // paid before planted: shown, no span
  });
  it('can be planted in several chapters', () => {
    const kinds = (t: object) => threadTrack(chs, t).map((d) => d.kind);
    expect(kinds({ plants: ['c0', 'c2'], payoff: 'c4', status: 'paid' })).toEqual(['planted', 'span', 'planted', 'span', 'payoff']);
    expect(kinds({ plants: ['c0', 'c2'], status: 'open' })).toEqual(['planted', 'span', 'planted', 'trail', 'trail']); // span between plants, trail after the last
    expect(kinds({ plants: ['c1', 'gone', 'c3'], status: 'dropped' })).toEqual(['plain', 'planted', 'span', 'planted', 'plain']);
    expect(plantedOf({ plants: ['c1', 'c1', 'c2'] })).toEqual(['c1', 'c2']); // no doubles
    expect(plantedOf({ planted: 'c1' })).toEqual(['c1']); // a thread made before several chapters were possible
    expect(plantedOf({ planted: 'c1', plants: [] })).toEqual([]); // an empty list wins: it was cleared on purpose
    expect(plantedOf({})).toEqual([]);
  });
  it('counts what is in play in each chapter', () => {
    const tracks = [
      threadTrack(chs, { plants: ['c0'], payoff: 'c2', status: 'paid' }), // c0 planted, c1 span, c2 pays off
      threadTrack(chs, { plants: ['c1'], status: 'open' }) // c1 planted, then trail to the end
    ];
    expect(inPlay(tracks, chs.length)).toEqual([1, 2, 1, 1, 1]);
  });
  it('lists what a chapter plants and pays off, ignoring threads that were set aside', () => {
    const ts = [
      { id: 'a', planted: 'c1', payoff: 'c3', status: 'paid' },
      { id: 'b', plants: ['c0', 'c1'], payoff: null, status: 'open' },
      { id: 'c', planted: 'c0', payoff: 'c3', status: 'dropped' },
      { id: 'd', planted: 'c0', payoff: 'c3', status: 'open' }
    ];
    expect(threadsInChapter(ts, 'c1').plants.map((t) => t.id)).toEqual(['a', 'b']);
    expect(threadsInChapter(ts, 'c0').plants.map((t) => t.id)).toEqual(['b', 'c', 'd']); // a thread planted in several chapters shows in each
    expect(threadsInChapter(ts, 'c3').pays.map((t) => t.id)).toEqual(['a']);
    expect(threadsInChapter(ts, 'c2')).toEqual({ plants: [], pays: [] });
  });
  it('orders by where they are planted, unplanted last and newest first', () => {
    const mk = (id: string, planted: string | null, created_at: string, plants?: string[]) => ({ id, planted, plants, created_at });
    const out = orderThreads([mk('x', null, '2026-01-01'), mk('y', 'c3', '2026-01-02'), mk('z', 'c1', '2026-01-03'), mk('w', null, '2026-02-01'), mk('v', 'gone', '2026-01-05')], chs);
    expect(out.map((t) => t.id)).toEqual(['z', 'y', 'w', 'v', 'x']); // w (Feb), v (5 Jan, chapter removed), x (1 Jan)
    expect(orderThreads([mk('p', null, '2026-01-01', ['c3', 'c0']), mk('q', 'c1', '2026-01-02')], chs).map((t) => t.id)).toEqual(['p', 'q']); // ordered by the earliest chapter it is planted in
  });
});

describe('timeline', () => {
  it('validates arcs and events, with only text and side required', () => {
    expect(validate('storyarc', { project: 'p', name: ' Intro ', order: 0 })).toMatchObject({ name: 'Intro' });
    expect(() => validate('storyarc', { project: 'p', name: '', order: 0 })).toThrow();
    expect(validate('storyevent', { project: 'p', side: 'canon', text: 'A thing happens', order: 0 })).toMatchObject({ aware: [] });
    expect(() => validate('storyevent', { project: 'p', side: 'sideways', text: 'x', order: 0 })).toThrow();
    expect(() => validate('storyevent', { project: 'p', side: 'mine', text: '  ', order: 0 })).toThrow();
    expect(validate('storyevent', { project: 'p', side: 'mine', text: 'x', order: 1, extra: 5 })).toMatchObject({ extra: 5 });
    expect(validate('project', { title: 'T', story_at: 'a1' })).toMatchObject({ story_at: 'a1' });
  });
  const ev = (id: string, arc: string | null, side: string, order: number, aware: string[] = [], created_at = '2026-01-01') => ({ id, arc, side, order, aware, created_at });
  const arcs = ['a1', 'a2', 'a3'];
  const evs = [ev('e1', 'a1', 'canon', 1, ['x']), ev('e2', 'a1', 'canon', 0, ['x', 'y']), ev('e3', 'a1', 'mine', 0), ev('e4', 'a2', 'mine', 0, ['y']), ev('e5', null, 'mine', 0), ev('e6', 'gone', 'canon', 0), ev('e7', 'a1', 'canon', 1, [], '2026-01-02')];
  it('lists one arc and side in order, ties by creation time', () => {
    expect(eventsIn(evs, 'a1', 'canon', arcs).map((e) => e.id)).toEqual(['e2', 'e1', 'e7']);
    expect(eventsIn(evs, 'a1', 'mine', arcs).map((e) => e.id)).toEqual(['e3']);
    expect(eventsIn(evs, 'a3', 'canon', arcs)).toEqual([]);
  });
  it('shows events with no arc, or whose arc was removed, as not placed', () => {
    expect(eventsIn(evs, null, 'mine', arcs).map((e) => e.id)).toEqual(['e5']);
    expect(eventsIn(evs, null, 'canon', arcs).map((e) => e.id)).toEqual(['e6']);
  });
  it('filters to what one character is aware of', () => {
    expect(eventsIn(evs, 'a1', 'canon', arcs, 'y').map((e) => e.id)).toEqual(['e2']);
    expect(eventsIn(evs, 'a1', 'canon', arcs, 'x').map((e) => e.id)).toEqual(['e2', 'e1']);
    expect(eventsIn(evs, 'a1', 'canon', arcs, 'nobody')).toEqual([]);
  });
  it('knows which arcs are later than the one reached', () => {
    expect([...laterArcs(arcs, 'a1')]).toEqual(['a2', 'a3']);
    expect([...laterArcs(arcs, 'a3')]).toEqual([]);
    expect([...laterArcs(arcs, null)]).toEqual([]);
    expect([...laterArcs(arcs, 'removed')]).toEqual([]); // an arc that is gone dims nothing
  });
});

