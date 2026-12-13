import { describe, expect, it } from 'vitest';
import {
  choreEvery, choreNext, choreState, choreText, choresDue, dominantColours, euros, hexOf, inkOn, inspoKind, isHex, itemStatus, linkedTasks, parseCm,
  parsePrice, projectKind, projectSpend, projectStatus, roomSpend, sizeText, spendText
} from '../src/lib/core/home';
import { validate } from '../src/lib/core/schemas';
import { freshStore } from './helpers';

const TODAY = '2026-12-13';

describe('sizes', () => {
  it('reads centimetres typed by hand and refuses what is not a size', () => {
    expect(parseCm('120')).toBe(120);
    expect(parseCm(' 120 cm ')).toBe(120);
    expect(parseCm('120,5')).toBe(121);
    expect(parseCm('')).toBeNull();
    expect(parseCm('abc')).toBeUndefined();
    expect(parseCm('0')).toBeUndefined();
    expect(parseCm('-4')).toBeUndefined();
    expect(parseCm('20000')).toBeUndefined();
  });
  it('writes only the sizes she gave', () => {
    expect(sizeText({ width: 120, depth: 60, height: 75 })).toBe('Width 120 cm · Depth 60 cm · Height 75 cm');
    expect(sizeText({ width: 120, height: 75 })).toBe('Width 120 cm · Height 75 cm');
    expect(sizeText({ width: 300, length: 400, height: 250 }, 'Length')).toBe('Width 300 cm · Length 400 cm · Height 250 cm');
    expect(sizeText({})).toBe('');
  });
});

describe('what a room and a project cost', () => {
  const items = [
    { id: 'a', data: { space: 's1', status: 'have', price: 100 } },
    { id: 'b', data: { space: 's1', status: 'want', price: 40.5, project: 'p1' } },
    { id: 'c', data: { space: 's1', status: 'want' } },
    { id: 'd', data: { space: 's1', status: 'gone', price: 999 } },
    { id: 'e', data: { space: 's2', status: 'have', price: 7 } },
    { id: 'f', data: { space: 's1', status: 'have', project: 'p1', price: 20 } }
  ];
  it('adds up only prices she wrote, leaves out what is gone, and counts wishes without a price', () => {
    expect(roomSpend('s1', 500, items)).toEqual({ spent: 120, planned: 40.5, unpriced: 1, left: 339.5 });
    expect(roomSpend('s2', null, items)).toEqual({ spent: 7, planned: 0, unpriced: 0, left: null });
    expect(roomSpend('nope', 100, items)).toEqual({ spent: 0, planned: 0, unpriced: 0, left: 100 });
  });
  it('says over when the budget is passed, and has no total without a budget', () => {
    expect(roomSpend('s1', 100, items).left).toBe(-60.5);
    expect(spendText(roomSpend('s1', 100, items), 100)).toBe(`Budget ${euros(100)}, spent ${euros(120)}, planned ${euros(40.5)}, ${euros(60.5)} over`);
    expect(spendText(roomSpend('s1', 500, items), 500)).toContain('left');
    expect(spendText(roomSpend('s2', null, items), null)).toBe(`spent ${euros(7)}`);
    expect(spendText(roomSpend('nope', null, items), null)).toBe('');
  });
  it('counts a project by the things made for it', () => {
    expect(projectSpend('p1', 100, items)).toEqual({ spent: 20, planned: 40.5, unpriced: 0, left: 39.5 });
  });
  it('avoids rounding noise', () => {
    const it2 = [{ data: { space: 's', status: 'have', price: 0.1 } }, { data: { space: 's', status: 'have', price: 0.2 } }];
    expect(roomSpend('s', null, it2).spent).toBe(0.3);
  });
  it('reads prices written the French way', () => {
    expect(parsePrice('12,50')).toBe(12.5);
    expect(parsePrice('abc')).toBeUndefined();
  });
});

describe('chores', () => {
  it('has no next day until it has been done once', () => {
    expect(choreNext({ every: 1, unit: 'weeks' })).toBeNull();
    expect(choreState({ every: 1, unit: 'weeks' }, TODAY).state).toBe('new');
    expect(choreText(choreState({}, TODAY))).toBe('Not done yet');
  });
  it('adds days, weeks and months to the last day it was done', () => {
    expect(choreNext({ last: '2026-12-01', every: 10, unit: 'days' })).toBe('2026-12-11');
    expect(choreNext({ last: '2026-12-01', every: 2, unit: 'weeks' })).toBe('2026-12-15');
    expect(choreNext({ last: '2026-11-30', every: 3, unit: 'months' })).toBe('2027-02-28');
    expect(choreNext({ last: '2026-12-01', unit: 'weeks' })).toBe('2026-12-08'); // every defaults to 1
  });
  it('is due on the day and after, and later before', () => {
    expect(choreState({ last: '2026-12-06', every: 1, unit: 'weeks' }, TODAY)).toMatchObject({ state: 'due', days: 0 });
    expect(choreState({ last: '2026-12-01', every: 1, unit: 'weeks' }, TODAY)).toMatchObject({ state: 'due', days: -5 });
    expect(choreState({ last: '2026-12-12', every: 1, unit: 'weeks' }, TODAY)).toMatchObject({ state: 'later', days: 6 });
  });
  it('says it without scolding', () => {
    const t = (last: string, every = 1, unit = 'weeks') => choreText(choreState({ last, every, unit }, TODAY));
    expect(t('2026-12-01')).toBe('Due 08/12/2026 (passed)');
    expect(t('2026-12-06')).toBe('Due today');
    expect(t('2026-12-07')).toBe('Due tomorrow');
    expect(t('2026-12-12')).toBe('Due in 6 days');
    expect(t('2026-12-12', 3, 'months')).toBe('Due 12/03/2027');
  });
  it('names how often', () => {
    expect(choreEvery({ every: 1, unit: 'weeks' })).toBe('Every week');
    expect(choreEvery({ every: 2, unit: 'months' })).toBe('Every 2 months');
    expect(choreEvery({ every: 10, unit: 'days' })).toBe('Every 10 days');
    expect(choreEvery({})).toBe('Every week');
  });
  it('lists what can be done now, the longest waiting first, and never what is later', () => {
    const c = (id: string, last: string | null, every = 1, unit = 'weeks') => ({ id, data: { last, every, unit } });
    const due = choresDue([c('later', '2026-12-12'), c('new', null), c('old', '2026-11-01'), c('today', '2026-12-06')], TODAY);
    expect(due.map((x) => x.id)).toEqual(['new', 'old', 'today']);
  });
});

describe('colours', () => {
  const px = (rgb: [number, number, number], n: number) => Array.from({ length: n }).flatMap(() => [...rgb, 255]);
  it('finds the main colours of a picture, the biggest first', () => {
    const got = dominantColours([...px([200, 40, 40], 60), ...px([30, 60, 200], 30), ...px([250, 250, 240], 10)], 3);
    expect(got).toEqual(['#c82828', '#1e3cc8', '#fafaf0']);
  });
  it('skips colours that are too close to one already chosen, and see-through pixels', () => {
    const got = dominantColours([...px([200, 40, 40], 50), ...px([205, 45, 38], 40), ...px([0, 0, 0], 99).map((v, i) => (i % 4 === 3 ? 0 : v))], 5);
    expect(got).toHaveLength(1);
  });
  it('returns nothing for an empty or fully see-through picture, and never more than asked', () => {
    expect(dominantColours([], 5)).toEqual([]);
    expect(dominantColours(px([1, 2, 3], 4).map((v, i) => (i % 4 === 3 ? 0 : v)), 5)).toEqual([]);
    expect(dominantColours([...px([255, 0, 0], 5), ...px([0, 255, 0], 4), ...px([0, 0, 255], 3)], 2)).toHaveLength(2);
  });
  it('writes and checks hex colours and picks readable writing', () => {
    expect(hexOf(255, 0, 128)).toBe('#ff0080');
    expect(hexOf(300, -4, 0.4)).toBe('#ff0000');
    expect(isHex('#a1B2c3')).toBe(true);
    expect(isHex('a1b2c3')).toBe(false);
    expect(isHex('#abc')).toBe(false);
    expect(inkOn('#ffffff')).toBe('#000000');
    expect(inkOn('#10202a')).toBe('#ffffff');
    expect(inkOn('nope')).toBe('#000000');
  });
});

describe('kinds and statuses fall back safely', () => {
  it('uses a plain default for something unknown', () => {
    expect(itemStatus({ status: 'want' })).toBe('want');
    expect(itemStatus({ status: 'x' })).toBe('have');
    expect(projectKind({ kind: 'upcycle' })).toBe('upcycle');
    expect(projectKind({})).toBe('decorate');
    expect(projectStatus({ status: 'doing' })).toBe('doing');
    expect(projectStatus({ status: '?' })).toBe('idea');
    expect(inspoKind({ kind: 'plants' })).toBe('plants');
    expect(inspoKind({})).toBe('other');
  });
});

describe('tasks linked to a project', () => {
  const tasks: Record<string, { id: string; deleted_at?: string | null }> = { t1: { id: 't1' }, t2: { id: 't2', deleted_at: 'x' }, t3: { id: 't3' } };
  it('lists them in the order they were made, once each, and leaves out deleted ones', () => {
    const links = [
      { created_at: '2', data: { from: 'p', to: 't3', rel: 'home-task' } },
      { created_at: '1', data: { from: 'p', to: 't1', rel: 'home-task' } },
      { created_at: '3', data: { from: 'p', to: 't1', rel: 'home-task' } },
      { created_at: '4', data: { from: 'p', to: 't2', rel: 'home-task' } },
      { created_at: '5', data: { from: 'other', to: 't3', rel: 'home-task' } },
      { created_at: '6', data: { from: 'p', to: 't3', rel: 'seed-step' } }
    ];
    expect(linkedTasks('p', links, (id) => tasks[id]).map((t) => t.id)).toEqual(['t1', 't3']);
  });
});

describe('the Home schemas', () => {
  it('accepts a room and fills in defaults', () => {
    const r = validate('space', { name: 'Bedroom', width: 300, length: 400, height: 250, budget: 500, colours: [{ name: 'Sage', hex: '#9caf88' }, { name: 'Ivory' }] }) as { colours: unknown[] };
    expect(r.colours).toHaveLength(2);
    expect(() => validate('space', { name: '  ' })).toThrow();
    expect(() => validate('space', { name: 'a', width: 0 })).toThrow();
    expect(() => validate('space', { name: 'a', colours: [{ name: 'x', hex: 'red' }] })).toThrow();
  });
  it('accepts things, projects, images and chores, and refuses a picture that is only a web address', () => {
    expect(validate('homeitem', { name: 'Lamp' })).toMatchObject({ status: 'have' });
    expect(() => validate('homeitem', { name: 'Lamp', price: -1 })).toThrow();
    expect(validate('homeproject', { title: 'Paint the door' })).toMatchObject({ kind: 'decorate', status: 'idea' });
    expect(() => validate('homeproject', { title: 'x', status: 'finished' })).toThrow();
    expect(() => validate('inspo', { photo: 'https://example.com/a.jpg' })).toThrow();
    expect(() => validate('inspo', {})).toThrow();
    expect(validate('inspo', { photo: 'data:image/jpeg;base64,AAAA' })).toMatchObject({ kind: 'other' });
    expect(validate('chore', { title: 'Wipe the shelves' })).toMatchObject({ every: 1, unit: 'weeks' });
    expect(() => validate('chore', { title: 'x', every: 0 })).toThrow();
    expect(() => validate('chore', { title: 'x', unit: 'years' })).toThrow();
  });
});

describe('deleting a room', () => {
  it('takes its things, projects, images and chores with it, and brings them back together', async () => {
    const { store: s } = await freshStore();
    const room = s.create('space', { name: 'Bedroom' });
    const lamp = s.create('homeitem', { name: 'Lamp', space: room.id });
    const proj = s.create('homeproject', { title: 'Paint', space: room.id });
    const pic = s.create('inspo', { photo: 'data:image/jpeg;base64,AAAA', space: room.id });
    const chore = s.create('chore', { title: 'Dust', space: room.id });
    const other = s.create('homeitem', { name: 'Kettle', space: null });
    s.remove(room.id);
    for (const r of [lamp, proj, pic, chore]) expect(s.get(r.id)!.deleted_at).toBeTruthy();
    expect(s.get(other.id)!.deleted_at).toBeFalsy();
    s.restore(room.id);
    for (const r of [lamp, proj, pic, chore]) expect(s.get(r.id)!.deleted_at).toBeFalsy();
  });
  it('does not bring back a thing she deleted on its own before', async () => {
    const { store: s } = await freshStore();
    const room = s.create('space', { name: 'Hall' });
    const old = s.create('homeitem', { name: 'Old rug', space: room.id });
    s.remove(old.id);
    s.remove(room.id);
    s.restore(room.id);
    expect(s.get(old.id)!.deleted_at).toBeTruthy();
  });
});
