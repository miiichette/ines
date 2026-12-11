import { describe, expect, it } from 'vitest';
import { guessKind, nextOrder, safeUrl, swapOrder, weekStart, withDeltas, wordsInWeek, wordsOn, latestLog } from '../src/lib/core/writing';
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
