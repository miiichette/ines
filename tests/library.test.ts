import { describe, expect, it } from 'vitest';
import {
  applyQuery, bump, byline, canTick, coverColours, currently, filterCounts, groupByKind, hueOf, ideaText, kindLabel, kindsInUse, linkOf, listIdsOf, memberIds,
  normKind, progressLabels, setProgress, parseCount, parseList, progressFraction, progressText, sortMedia, statusLabel, statusPatch, yearSummary, yearsWithFinished,
  DEFAULT_QUERY, type MediaRec
} from '../src/lib/core/library';
import { validate } from '../src/lib/core/schemas';
import { ratio } from '../src/lib/theme/contrast';
import { COVER_MAX_H, COVER_MAX_W, fitSize, isCover } from '../src/lib/core/image';

let n = 0;
const m = (data: Record<string, unknown>, extra: Partial<MediaRec> = {}): MediaRec =>
  ({ id: `m${++n}`, created_at: `2026-01-${String(10 + n).padStart(2, '0')}T10:00:00Z`, data: { title: 'T', ...data } as any, ...extra }) as MediaRec;

describe('the media schemas', () => {
  it('fills defaults and keeps what she typed', () => {
    const d = validate('media', { title: '  A title  ', kind: 'light novel' }) as any;
    expect(d.title).toBe('A title');
    expect(d.status).toBe('want');
    expect(d.kind).toBe('light novel');
  });
  it('refuses an empty title and a rating outside 1 to 5', () => {
    expect(() => validate('media', { title: '   ' })).toThrow();
    expect(() => validate('media', { title: 'x', rating: 6 })).toThrow();
    expect(() => validate('media', { title: 'x', rating: 0 })).toThrow();
    expect(validate('media', { title: 'x', rating: null })).toBeTruthy();
  });
  it('refuses a bad date and a negative count', () => {
    expect(() => validate('media', { title: 'x', finished: '12/03/2026' })).toThrow();
    expect(() => validate('media', { title: 'x', current: -1 })).toThrow();
  });
  it('keeps unknown fields', () => {
    expect((validate('media', { title: 'x', future: 1 }) as any).future).toBe(1);
  });
  it('validates quotes and lists', () => {
    expect(() => validate('quote', { media: 'a', text: '  ' })).toThrow();
    expect((validate('quote', { media: 'a', text: 'Hello' }) as any).text).toBe('Hello');
    expect(() => validate('medialist', { name: '' })).toThrow();
    expect((validate('medialist', { name: 'Comfort' }) as any).name).toBe('Comfort');
  });
});

describe('kinds and words', () => {
  it('treats custom categories as one word whatever the case', () => {
    expect(normKind('  Light   Novel ')).toBe('light novel');
    expect(normKind('')).toBe('book');
    expect(kindLabel('light novel')).toBe('Light novel');
    expect(kindLabel('anime')).toBe('Anime');
  });
  it('says Reading for books, Watching for screens and a neutral word for her own kinds', () => {
    expect(statusLabel('book', 'doing')).toBe('Reading');
    expect(statusLabel('anime', 'doing')).toBe('Watching');
    expect(statusLabel('podcast', 'doing')).toBe('In progress');
    expect(statusLabel('film', 'want')).toBe('Wishlist');
  });
  it('lists the five built-in kinds first, then her own in the order she used them', () => {
    const items = [m({ kind: 'podcast' }), m({ kind: 'comic' }), m({ kind: 'podcast' })];
    expect(kindsInUse(items)).toEqual(['book', 'manga', 'anime', 'tv', 'film', 'podcast', 'comic']);
  });
});

describe('progress', () => {
  it('writes progress in the unit of the kind', () => {
    expect(progressText(m({ kind: 'anime', current: 5, total: 12, season: 2 }))).toBe('S2 · ep 5 / 12');
    expect(progressText(m({ kind: 'book', current: 120, total: 320 }))).toBe('p. 120 / 320');
    expect(progressText(m({ kind: 'manga', current: 15 }))).toBe('ch. 15');
    expect(progressText(m({ kind: 'film' }))).toBe('');
  });
  it('gives a fraction only when both numbers are known', () => {
    expect(progressFraction(m({ current: 5, total: 10 }))).toBe(0.5);
    expect(progressFraction(m({ current: 5 }))).toBeNull();
    expect(progressFraction(m({ current: 50, total: 10 }))).toBe(1);
  });
  it('one more starts a wishlist item and sets the start date once', () => {
    const r = bump(m({ kind: 'anime', status: 'want', current: 0, total: 12 }), '2026-12-13');
    expect(r.patch).toMatchObject({ current: 1, status: 'doing', started: '2026-12-13' });
    expect(r.finished).toBe(false);
    const again = bump(m({ kind: 'anime', status: 'doing', started: '2026-11-01', current: 3, total: 12 }), '2026-12-13');
    expect(again.patch.started).toBeUndefined();
    expect(again.patch.current).toBe(4);
  });
  it('reaching the total finishes it, and an existing finish date is kept', () => {
    const r = bump(m({ kind: 'anime', status: 'doing', started: '2026-11-01', current: 11, total: 12 }), '2026-12-13');
    expect(r.finished).toBe(true);
    expect(r.patch).toMatchObject({ current: 12, status: 'done', finished: '2026-12-13' });
    const kept = bump(m({ kind: 'anime', status: 'doing', finished: '2026-10-10', current: 11, total: 12 }), '2026-12-13');
    expect(kept.patch.finished).toBeUndefined();
  });
  it('never passes the total and never goes below zero', () => {
    expect(bump(m({ current: 12, total: 12, status: 'done' }), '2026-12-13').patch.current).toBe(12);
    expect(bump(m({ current: 0 }), '2026-12-13', -1).patch.current).toBe(0);
  });
  it('with no total it just counts up', () => {
    const r = bump(m({ kind: 'manga', status: 'doing', started: '2026-11-01', current: 30 }), '2026-12-13');
    expect(r.patch.current).toBe(31);
    expect(r.finished).toBe(false);
  });
});

describe('status changes', () => {
  it('fills dates only when empty and erases nothing', () => {
    expect(statusPatch(m({}), 'doing', '2026-12-13')).toEqual({ status: 'doing', started: '2026-12-13' });
    expect(statusPatch(m({ started: '2026-01-01' }), 'doing', '2026-12-13')).toEqual({ status: 'doing' });
    expect(statusPatch(m({ started: '2026-01-01' }), 'done', '2026-12-13')).toEqual({ status: 'done', finished: '2026-12-13' });
    expect(statusPatch(m({ finished: '2026-05-05' }), 'done', '2026-12-13')).toEqual({ status: 'done', started: '2026-05-05' });
    expect(statusPatch(m({ finished: '2026-05-05', started: '2026-05-01' }), 'paused', '2026-12-13')).toEqual({ status: 'paused' });
  });
});

describe('filter, search and sort', () => {
  const items = [
    m({ title: 'Éclair', status: 'done', rating: 4, creator: 'Zed', year: 2001, finished: '2026-03-01', favourite: true }),
    m({ title: 'apple', status: 'doing', creator: 'Amy', year: 2020 }),
    m({ title: 'Zebra', status: 'want', rating: 5, again: true, tags: ['cosy'], kind: 'anime' }),
    m({ title: 'Mango', status: 'dropped', kind: 'film', characters: ['Ada'] }),
    m({ title: 'Gone', status: 'done' }, { deleted_at: '2026-02-01T00:00:00Z' })
  ];
  it('filters by status, flags and kind, and never shows the deleted', () => {
    expect(applyQuery(items, { ...DEFAULT_QUERY, filter: 'doing' }).map((x) => x.data.title)).toEqual(['apple']);
    expect(applyQuery(items, { ...DEFAULT_QUERY, filter: 'again' }).map((x) => x.data.title)).toEqual(['Zebra']);
    expect(applyQuery(items, { ...DEFAULT_QUERY, filter: 'favourite' }).map((x) => x.data.title)).toEqual(['Éclair']);
    expect(applyQuery(items, { ...DEFAULT_QUERY, kind: 'anime' }).map((x) => x.data.title)).toEqual(['Zebra']);
    expect(applyQuery(items, DEFAULT_QUERY)).toHaveLength(4);
  });
  it('searches title, creator, tags and characters, ignoring case and accents', () => {
    expect(applyQuery(items, { ...DEFAULT_QUERY, q: 'eclair' }).map((x) => x.data.title)).toEqual(['Éclair']);
    expect(applyQuery(items, { ...DEFAULT_QUERY, q: 'AMY' }).map((x) => x.data.title)).toEqual(['apple']);
    expect(applyQuery(items, { ...DEFAULT_QUERY, q: 'cosy' }).map((x) => x.data.title)).toEqual(['Zebra']);
    expect(applyQuery(items, { ...DEFAULT_QUERY, q: 'ada' }).map((x) => x.data.title)).toEqual(['Mango']);
    expect(applyQuery(items, { ...DEFAULT_QUERY, q: 'nothing like this' })).toEqual([]);
  });
  it('sorts by title ignoring accents and case', () => {
    expect(sortMedia(items.slice(0, 4), 'title').map((x) => x.data.title)).toEqual(['apple', 'Éclair', 'Mango', 'Zebra']);
  });
  it('sorts by rating with unrated last, and by year newest first', () => {
    expect(sortMedia(items.slice(0, 4), 'rating').map((x) => x.data.title)).toEqual(['Zebra', 'Éclair', 'apple', 'Mango']);
    expect(sortMedia(items.slice(0, 4), 'year').map((x) => x.data.title)).toEqual(['apple', 'Éclair', 'Mango', 'Zebra']);
  });
  it('sorts by date finished and by creator with missing ones last', () => {
    expect(sortMedia(items.slice(0, 4), 'finished')[0]!.data.title).toBe('Éclair');
    expect(sortMedia(items.slice(0, 4), 'creator').map((x) => x.data.title).slice(0, 2)).toEqual(['apple', 'Éclair']);
  });
  it('recent puts the newest first', () => {
    expect(sortMedia(items.slice(0, 4), 'recent')[0]!.data.title).toBe('Mango');
  });
  it('counts what each filter would show', () => {
    const c = filterCounts(items, { kind: '', q: '' });
    expect(c.all).toBe(4);
    expect(c.done).toBe(1);
    expect(c.doing).toBe(1);
    expect(c.again).toBe(1);
    expect(filterCounts(items, { kind: 'film', q: '' }).all).toBe(1);
  });
});

describe('text helpers', () => {
  it('parses a list without empties or repeats', () => {
    expect(parseList(' cosy, Dark ,, cosy;  slow burn\nDARK ')).toEqual(['cosy', 'Dark', 'slow burn']);
    expect(parseList('a,b,c', 2)).toEqual(['a', 'b']);
  });
  it('parses whole numbers only', () => {
    expect(parseCount('12')).toBe(12);
    expect(parseCount(' 7 ')).toBe(7);
    expect(parseCount('')).toBeNull();
    expect(parseCount('1.5')).toBeNull();
    expect(parseCount('-3')).toBeNull();
    expect(parseCount('99999999', 1000)).toBe(1000);
  });
  it('writes a byline and an idea note from what she typed', () => {
    expect(byline(m({ creator: ' Jane ', year: 1999 }))).toBe('Jane · 1999');
    expect(byline(m({}))).toBe('');
    expect(ideaText(m({ title: 'Book', creator: 'Jane' }))).toBe('Inspired by Book, Jane\n');
    expect(ideaText(m({ title: 'Book' }))).toBe('Inspired by Book\n');
  });
});

describe('generated covers', () => {
  const hex = (h: number, s: number, l: number) => {
    const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
    const f = (k: number) => { const kk = (k + h / 30) % 12; const v = l / 100 - a * Math.max(-1, Math.min(kk - 3, 9 - kk, 1)); return Math.round(255 * v).toString(16).padStart(2, '0'); };
    return `#${f(0)}${f(8)}${f(4)}`;
  };
  it('gives the same colour for the same title and different ones for different titles', () => {
    expect(hueOf('Dune')).toBe(hueOf('dune'));
    expect(new Set(['A', 'B', 'C', 'Dune', 'Ring', 'Emma'].map(hueOf)).size).toBeGreaterThan(3);
  });
  it('always has readable ink on the cover', () => {
    for (const t of ['A', 'Dune', 'Ring', 'Emma', 'Zzz', 'Le Petit Prince', '日本語', 'x'.repeat(50)]) {
      const c = coverColours(t);
      const h = hueOf(t);
      expect(ratio(c.ink, hex(h, 32, 24))).toBeGreaterThan(7);
    }
  });
});

describe('collections', () => {
  const links = [
    { id: 'l1', data: { from: 'a', to: 'L1', rel: 'in-list' } },
    { id: 'l2', data: { from: 'b', to: 'L1', rel: 'in-list' } },
    { id: 'l3', data: { from: 'a', to: 'L2', rel: 'in-list' } },
    { id: 'l4', data: { from: 'c', to: 'L1', rel: 'in-list' }, deleted_at: '2026-01-01' },
    { id: 'l5', data: { from: 'a', to: 'L1', rel: 'seed-step' } }
  ];
  it('finds members and lists, ignoring removed links and other kinds of link', () => {
    expect(memberIds('L1', links as any)).toEqual(['a', 'b']);
    expect(listIdsOf('a', links as any)).toEqual(['L1', 'L2']);
    expect(linkOf('a', 'L1', links as any)?.id).toBe('l1');
    expect(linkOf('c', 'L1', links as any)).toBeUndefined();
  });
});

describe('the year in review', () => {
  const items = [
    m({ title: 'A', kind: 'book', status: 'done', finished: '2026-02-01', favourite: true }),
    m({ title: 'B', kind: 'anime', status: 'done', finished: '2026-09-09' }),
    m({ title: 'C', kind: 'anime', status: 'done', finished: '2026-05-05' }),
    m({ title: 'D', kind: 'film', status: 'done', finished: '2025-12-31' }),
    m({ title: 'E', kind: 'book', status: 'doing', finished: '2026-01-01' }),
    m({ title: 'F', kind: 'book', status: 'done', finished: '2026-03-03' }, { deleted_at: '2026-04-01T00:00:00Z' }),
    m({ title: 'G', kind: 'book', status: 'done' })
  ];
  it('lists the years something was finished, newest first', () => {
    expect(yearsWithFinished(items)).toEqual([2026, 2025]);
  });
  it('counts only finished, undeleted things with a finish date in that year', () => {
    const s = yearSummary(items, 2026);
    expect(s.total).toBe(3);
    expect(s.finished.map((x) => x.data.title)).toEqual(['B', 'C', 'A']);
    expect(s.byKind).toEqual([{ kind: 'book', count: 1 }, { kind: 'anime', count: 2 }]);
    expect(s.favourites.map((x) => x.data.title)).toEqual(['A']);
    expect(yearSummary(items, 2024).total).toBe(0);
  });
});

describe('currently', () => {
  it('lists only what is in progress, the most recently touched first', () => {
    const a = m({ title: 'a', status: 'doing' }, { updated_at: '2026-06-01T00:00:00Z' });
    const b = m({ title: 'b', status: 'doing' }, { updated_at: '2026-07-01T00:00:00Z' });
    const c = m({ title: 'c', status: 'done' });
    const d = m({ title: 'd', status: 'doing' }, { deleted_at: '2026-01-01' });
    expect(currently([a, b, c, d]).map((x) => x.data.title)).toEqual(['b', 'a']);
  });
});

describe('covers', () => {
  const tiny = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  it('shrinks to fit the box, keeps the proportions and never enlarges', () => {
    expect(fitSize(3000, 2000)).toEqual({ w: COVER_MAX_W, h: 240 });
    expect(fitSize(1000, 3000)).toEqual({ w: 180, h: COVER_MAX_H });
    expect(fitSize(100, 150)).toEqual({ w: 100, h: 150 });
    expect(fitSize(0, 10)).toEqual({ w: 0, h: 0 });
    expect(fitSize(1, 5000).h).toBeLessThanOrEqual(COVER_MAX_H);
  });
  it('accepts only a picture stored in the record', () => {
    expect(isCover(tiny)).toBe(true);
    for (const bad of ['https://example.org/a.jpg', 'http://x/y.png', 'javascript:alert(1)', 'data:text/html;base64,PGI+', 'data:image/svg+xml;base64,PHN2Zz4=', '', 'data:image/png;base64,', 'data:image/png;base64,abc def', null, 12]) expect(isCover(bad as any), String(bad)).toBe(false);
  });
  it('the schema refuses anything else, so a web address or a script can never become a cover', () => {
    expect((validate('media', { title: 'x', cover: tiny }) as any).cover).toBe(tiny);
    expect(validate('media', { title: 'x', cover: null })).toBeTruthy();
    expect(() => validate('media', { title: 'x', cover: 'https://example.org/a.jpg' })).toThrow();
    expect(() => validate('media', { title: 'x', cover: 'javascript:alert(1)' })).toThrow();
    expect(() => validate('media', { title: 'x', cover: 'data:image/svg+xml;base64,PHN2Zz4=' })).toThrow();
  });
});


describe('counting, by what is counted (0.6.2)', () => {
  it('episodes, chapters and volumes are ticked one at a time; pages and nothing are not', () => {
    expect(canTick('episodes')).toBe(true);
    expect(canTick('chapters')).toBe(true);
    expect(canTick('volumes')).toBe(true);
    expect(canTick('tracks')).toBe(true);
    expect(canTick('pages')).toBe(false);
    expect(canTick('Page')).toBe(false);
    expect(canTick('')).toBe(false);
    expect(canTick('   ')).toBe(false);
  });
  it('the boxes are named after the unit, and say Now and Of when nothing is counted', () => {
    expect(progressLabels('pages')).toEqual({ now: 'On page', total: 'Pages in all' });
    expect(progressLabels('chapters')).toEqual({ now: 'On chapter', total: 'Chapters in all' });
    expect(progressLabels('episodes')).toEqual({ now: 'On episode', total: 'Episodes in all' });
    expect(progressLabels('')).toEqual({ now: 'Now', total: 'Of' });
  });
  it('setting the page starts the book, never goes past the end, and finishing it dates it once', () => {
    const b = m({ kind: 'book', status: 'want', total: 300 });
    const first = setProgress(b, '2026-12-13', 120);
    expect(first.patch).toMatchObject({ current: 120, status: 'doing', started: '2026-12-13' });
    expect(first.finished).toBe(false);
    const doing = m({ kind: 'book', status: 'doing', current: 120, total: 300, started: '2026-12-01' });
    expect(setProgress(doing, '2026-12-13', 80).patch).toMatchObject({ current: 80 });
    const end = setProgress(doing, '2026-12-13', 999);
    expect(end.patch).toMatchObject({ current: 300, status: 'done', finished: '2026-12-13' });
    expect(end.finished).toBe(true);
    expect(setProgress(doing, '2026-12-13', -5).patch).toMatchObject({ current: 0 });
    expect(setProgress(doing, '2026-12-13', 12.9).patch).toMatchObject({ current: 12 });
  });
  it('progress text has no stray space when the unit is empty', () => {
    expect(progressText(m({ kind: 'film', unit: '', current: 3, total: 10 }))).toBe('3 / 10');
    expect(progressText(m({ kind: 'film', unit: '', current: 3 }))).toBe('3');
  });
});

describe('one shelf for each kind (0.6.2)', () => {
  it('groups by kind, built-in kinds first, her own after in the order she started them, keeping the order inside a shelf', () => {
    const items = [
      m({ title: 'a', kind: 'film' }), m({ title: 'b', kind: 'podcast' }), m({ title: 'c', kind: 'book' }),
      m({ title: 'd', kind: 'film' }), m({ title: 'e', kind: 'zine' }), m({ title: 'f', kind: 'book' })
    ];
    const g = groupByKind(items);
    expect(g.map((x) => x.kind)).toEqual(['book', 'film', 'podcast', 'zine']);
    expect(g[0]!.items.map((x) => x.data.title)).toEqual(['c', 'f']);
    expect(g[1]!.items.map((x) => x.data.title)).toEqual(['a', 'd']);
  });
  it('an empty library has no shelves, and a kind with nothing in it has none either', () => {
    expect(groupByKind([])).toEqual([]);
    expect(groupByKind([m({ kind: 'anime' })]).map((x) => x.kind)).toEqual(['anime']);
  });
  it('a missing kind is a book', () => {
    expect(groupByKind([m({ title: 'x' })]).map((x) => x.kind)).toEqual(['book']);
  });
});
