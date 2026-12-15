import { describe, expect, it } from 'vitest';
import { appearances, castOf, chapterWords, parseWords, scenesIn } from '../src/lib/core/scenes';
import { validate } from '../src/lib/core/schemas';
import { freshStore } from './helpers';

const S = (id: string, chapter: string, order: number, who: string[] = [], words: number | null = null, created = '2026-01-01T00:00:00Z') => ({ id, created_at: created, data: { chapter, order, who, words } });

describe('scenes in a chapter', () => {
  it('come back in the order she put them in, and only for that chapter', () => {
    const rows = [S('b', 'c1', 2), S('a', 'c1', 1), S('z', 'c2', 1)];
    expect(scenesIn(rows, 'c1').map((r) => r.id)).toEqual(['a', 'b']);
    expect(scenesIn(rows, 'c2').map((r) => r.id)).toEqual(['z']);
    expect(scenesIn(rows, 'none')).toEqual([]);
  });
  it('break a tie by when they were made', () => {
    const rows = [S('late', 'c1', 1, [], null, '2026-02-01T00:00:00Z'), S('early', 'c1', 1, [], null, '2026-01-01T00:00:00Z')];
    expect(scenesIn(rows, 'c1').map((r) => r.id)).toEqual(['early', 'late']);
  });
});

describe('the words in a chapter', () => {
  it('use the typed number when there are no scenes', () => {
    expect(chapterWords(1200, [])).toEqual({ value: 1200, from: 'chapter', counted: 0, of: 0 });
    expect(chapterWords(0, [])).toEqual({ value: 0, from: 'chapter', counted: 0, of: 0 });
  });
  it('know nothing when nothing was typed', () => {
    expect(chapterWords(null, [])).toEqual({ value: null, from: 'none', counted: 0, of: 0 });
    expect(chapterWords(undefined, [{ words: null }, {}])).toEqual({ value: null, from: 'none', counted: 0, of: 2 });
  });
  it('add up the scenes that have a count', () => {
    expect(chapterWords(null, [{ words: 820 }, { words: 1100 }, { words: 420 }])).toEqual({ value: 2340, from: 'scenes', counted: 3, of: 3 });
  });
  it('say how many scenes were counted, and count a scene without a number as nothing', () => {
    expect(chapterWords(null, [{ words: 500 }, { words: null }, {}])).toEqual({ value: 500, from: 'scenes', counted: 1, of: 3 });
  });
  it('let the scenes win over a number typed on the chapter, without touching that number', () => {
    const typed = 9000;
    expect(chapterWords(typed, [{ words: 100 }]).value).toBe(100);
    expect(typed).toBe(9000);
  });
  it('count a scene typed as zero', () => {
    expect(chapterWords(5000, [{ words: 0 }])).toEqual({ value: 0, from: 'scenes', counted: 1, of: 1 });
  });
});

describe('who is in a chapter', () => {
  it('counts scenes per person, most first, ties in the order they first appear', () => {
    const rows = [S('1', 'c', 1, ['m', 'j']), S('2', 'c', 2, ['m', 'j', 'e']), S('3', 'c', 3, ['m'])];
    expect(castOf(rows)).toEqual([{ id: 'm', n: 3 }, { id: 'j', n: 2 }, { id: 'e', n: 1 }]);
  });
  it('counts a person once per scene even if listed twice', () => {
    expect(castOf([S('1', 'c', 1, ['m', 'm'])])).toEqual([{ id: 'm', n: 1 }]);
  });
  it('is empty with no scenes or nobody ticked', () => {
    expect(castOf([])).toEqual([]);
    expect(castOf([S('1', 'c', 1, [])])).toEqual([]);
  });
});

describe('where a character appears', () => {
  const book = ['c1', 'c2', 'c3', 'c5'];
  const rows = [S('1', 'c1', 1, ['m']), S('2', 'c1', 2, ['m']), S('3', 'c3', 1, ['m', 'j']), S('4', 'c5', 1, ['j']), S('5', 'c9', 1, ['m'])];
  it('lists chapters in book order with the number of scenes', () => {
    expect(appearances(rows, book, 'm')).toEqual({ scenes: 3, chapters: [{ id: 'c1', n: 2 }, { id: 'c3', n: 1 }], first: 'c1', last: 'c3' });
  });
  it('leaves out scenes in chapters that are not in the book (for example in the recycle bin)', () => {
    expect(appearances(rows, book, 'm').chapters.some((c) => c.id === 'c9')).toBe(false);
  });
  it('is empty for someone who is in no scene', () => {
    expect(appearances(rows, book, 'nobody')).toEqual({ scenes: 0, chapters: [], first: null, last: null });
  });
  it('follows the book order, not the order the scenes were made', () => {
    const r = [S('a', 'c5', 1, ['j']), S('b', 'c1', 1, ['j'])];
    expect(appearances(r, book, 'j').chapters.map((c) => c.id)).toEqual(['c1', 'c5']);
  });
});

describe('the scene record', () => {
  const ok = { project: 'p', chapter: 'c', title: 'The ledger', order: 1 };
  it('needs a project, a chapter and a title', () => {
    expect(validate('scene', ok).title).toBe('The ledger');
    expect(() => validate('scene', { ...ok, title: '  ' })).toThrow();
    expect(() => validate('scene', { ...ok, chapter: undefined })).toThrow();
    expect(() => validate('scene', { ...ok, project: undefined })).toThrow();
  });
  it('fills in an empty cast and no ideas', () => {
    const r = validate('scene', ok);
    expect(r.who).toEqual([]);
    expect(r.ideas).toEqual([]);
  });
  it('refuses a negative or fractional word count, and accepts zero and empty', () => {
    expect(() => validate('scene', { ...ok, words: -1 })).toThrow();
    expect(() => validate('scene', { ...ok, words: 1.5 })).toThrow();
    expect(validate('scene', { ...ok, words: 0 }).words).toBe(0);
    expect(validate('scene', { ...ok, words: null }).words).toBeNull();
  });
  it('keeps fields it does not know, and an idea she kept', () => {
    const r = validate('scene', { ...ok, later: 'x', ideas: [{ text: 'Edda confesses', kept: true, more: 1 }] });
    expect(r.later).toBe('x');
    expect((r.ideas as { kept: boolean; more?: number }[])[0]).toMatchObject({ kept: true, more: 1 });
  });
});

describe('deleting a chapter', () => {
  it('takes its scenes to the recycle bin and brings them back with it, but not scenes removed earlier', async () => {
    const { store, clock } = await freshStore();
    const c = store.create('chapter', { project: 'p', title: 'Seven', status: 'idea', order: 1 });
    const other = store.create('chapter', { project: 'p', title: 'Eight', status: 'idea', order: 2 });
    const a = store.create('scene', { project: 'p', chapter: c.id, title: 'A', order: 1 });
    const gone = store.create('scene', { project: 'p', chapter: c.id, title: 'Removed first', order: 2 });
    const elsewhere = store.create('scene', { project: 'p', chapter: other.id, title: 'Not here', order: 1 });
    store.remove(gone.id);
    clock.t += 5000;
    store.remove(c.id);
    expect(store.list('scene').map((r) => r.id)).toEqual([elsewhere.id]);
    store.restore(c.id);
    expect(store.list('scene').map((r) => r.id).sort()).toEqual([a.id, elsewhere.id].sort());
  });
  it('undoes in one step', async () => {
    const { store } = await freshStore();
    const c = store.create('chapter', { project: 'p', title: 'Seven', status: 'idea', order: 1 });
    store.create('scene', { project: 'p', chapter: c.id, title: 'A', order: 1 });
    store.remove(c.id);
    store.undo();
    expect(store.list('chapter')).toHaveLength(1);
    expect(store.list('scene')).toHaveLength(1);
  });
});

describe('typing a word count', () => {
  it('reads whole numbers, with spaces or commas inside', () => {
    expect(parseWords('1100')).toBe(1100);
    expect(parseWords(' 1 100 ')).toBe(1100);
    expect(parseWords('2,340')).toBe(2340);
    expect(parseWords('0')).toBe(0);
  });
  it('means "no count" when empty', () => {
    expect(parseWords('')).toBeNull();
    expect(parseWords('   ')).toBeNull();
  });
  it('refuses what is not a whole number, rather than guessing', () => {
    for (const bad of ['abc', '-5', '1.5', '1.100', '12k', '1e3', '99999999999']) expect(parseWords(bad), bad).toBeUndefined();
  });
});
