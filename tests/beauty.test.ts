import { describe, expect, it } from 'vitest';
import {
  DAY_SHORT, addMonthsIso, dueDate, dueState, dueText, energyOrder, euros, inRoutines, moveStep, nextDone, notInRoutine, parsePrice, replaceSoon, routineDays, routineNow, routinesFor,
  similarOwned, stepsDone, wishTotal, type ProductLike, type RoutineLike
} from '../src/lib/core/beauty';
import { validate } from '../src/lib/core/schemas';
import { freshStore } from './helpers';

const TODAY = '2026-12-13'; // a Sunday
const P = (id: string, data: ProductLike) => ({ id, data });
const R = (id: string, data: RoutineLike) => ({ id, data });

describe('when to replace', () => {
  it('adds months and stays on the last day of a shorter month', () => {
    expect(addMonthsIso('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonthsIso('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonthsIso('2026-12-15', 3)).toBe('2027-03-15');
    expect(addMonthsIso('2026-12-31', 12)).toBe('2027-12-31');
    expect(addMonthsIso('2026-03-31', 6)).toBe('2026-09-30');
  });
  it('uses the printed date, the opening date plus the jar months, or the earlier of the two', () => {
    expect(dueDate({ name: 'a', expires: '2027-05-01' })).toBe('2027-05-01');
    expect(dueDate({ name: 'a', opened: '2026-10-01', pao: 12 })).toBe('2027-10-01');
    expect(dueDate({ name: 'a', opened: '2026-10-01', pao: 12, expires: '2027-05-01' })).toBe('2027-05-01');
    expect(dueDate({ name: 'a', opened: '2026-10-01', pao: 6, expires: '2027-05-01' })).toBe('2027-04-01');
    expect(dueDate({ name: 'a', opened: '2026-10-01' })).toBeNull(); // opened with no months: nothing is invented
    expect(dueDate({ name: 'a', pao: 12 })).toBeNull(); // months with no opening date
    expect(dueDate({ name: 'a' })).toBeNull();
  });
  it('says past, soon or later, and only for things she owns', () => {
    expect(dueState({ name: 'a', expires: '2026-12-01' }, TODAY)).toMatchObject({ state: 'past', days: -12 });
    expect(dueState({ name: 'a', expires: '2026-12-13' }, TODAY)).toMatchObject({ state: 'soon', days: 0 });
    expect(dueState({ name: 'a', expires: '2027-01-12' }, TODAY)).toMatchObject({ state: 'soon', days: 30 });
    expect(dueState({ name: 'a', expires: '2027-01-13' }, TODAY)).toMatchObject({ state: 'later', days: 31 });
    expect(dueState({ name: 'a', expires: '2026-12-01', status: 'wish' }, TODAY)).toBeNull();
    expect(dueState({ name: 'a', expires: '2026-12-01', status: 'finished' }, TODAY)).toBeNull();
    expect(dueState({ name: 'a' }, TODAY)).toBeNull();
  });
  it('words it plainly', () => {
    expect(dueText(dueState({ name: 'a', expires: '2026-12-01' }, TODAY))).toBe('Replace by 01/12/2026 (passed)');
    expect(dueText(dueState({ name: 'a', expires: '2026-12-12' }, TODAY))).toBe('Replace by yesterday');
    expect(dueText(dueState({ name: 'a', expires: '2026-12-13' }, TODAY))).toBe('Replace by today');
    expect(dueText(dueState({ name: 'a', expires: '2026-12-14' }, TODAY))).toBe('Replace in 1 day');
    expect(dueText(dueState({ name: 'a', expires: '2026-12-20' }, TODAY))).toBe('Replace in 7 days');
    expect(dueText(dueState({ name: 'a', expires: '2028-01-05' }, TODAY))).toBe('Replace by 05/01/2028');
    expect(dueText(null)).toBe('');
  });
  it('lists what is past or close, soonest first, and nothing else', () => {
    const list = replaceSoon([P('1', { name: 'Late', expires: '2026-12-01' }), P('2', { name: 'Far', expires: '2028-01-01' }), P('3', { name: 'Soon', expires: '2026-12-20' }), P('4', { name: 'None' }), P('5', { name: 'Wish', expires: '2026-12-14', status: 'wish' })], TODAY);
    expect(list.map((x) => x.rec.id)).toEqual(['1', '3']);
  });
});

describe('routines for a day and an energy level', () => {
  const morningAny = R('m1', { name: 'Morning', area: 'face', when: 'morning', energy: 'any' });
  const morningLow = R('m2', { name: 'Morning, short', area: 'face', when: 'morning', energy: 'low' });
  const morningHigh = R('m3', { name: 'Morning, long', area: 'face', when: 'morning', energy: 'high' });
  const eveningAny = R('e1', { name: 'Evening', area: 'face', when: 'evening' });
  const hairSat = R('h1', { name: 'Hair wash', area: 'hair', when: 'anytime', days: [5] });
  const all = [morningAny, morningLow, morningHigh, eveningAny, hairSat];

  it('puts a good day, a usual day and a hard day on different versions of the same routine', () => {
    expect(routinesFor(all, 0, 'normal').shown.map((r) => r.id)).toEqual(['m1', 'e1']);
    expect(routinesFor(all, 0, 'recovery').shown.map((r) => r.id)).toEqual(['m2', 'e1']);
    expect(routinesFor(all, 0, 'high').shown.map((r) => r.id)).toEqual(['m3', 'e1']);
  });
  it('keeps the others in `other` and never loses one', () => {
    const r = routinesFor(all, 0, 'recovery');
    expect(r.other.map((x) => x.id).sort()).toEqual(['h1', 'm1', 'm3']);
    expect([...r.shown, ...r.other].length).toBe(all.length);
  });
  it('honours the weekdays (Monday is 0) and shows an every-day routine every day', () => {
    expect(routinesFor(all, 5, 'normal').shown.map((r) => r.id)).toEqual(['m1', 'e1', 'h1']);
    expect(routinesFor(all, 4, 'normal').shown.map((r) => r.id)).not.toContain('h1');
  });
  it('falls back sensibly: a hard day with no short version uses the usual one; a group with only a long version is not hidden on a usual day', () => {
    expect(routinesFor([morningAny], 0, 'recovery').shown).toHaveLength(1);
    expect(routinesFor([morningHigh], 0, 'normal').shown).toHaveLength(1);
    expect(routinesFor([morningHigh], 0, 'recovery').shown).toHaveLength(0); // it is for good days, and it stays in `other`
    expect(routinesFor([morningHigh], 0, 'recovery').other).toHaveLength(1);
  });
  it('shows two routines of the same level together', () => {
    const second = R('m9', { name: 'Eyes', area: 'face', when: 'morning', energy: 'any' });
    expect(routinesFor([morningAny, second], 0, 'normal').shown).toHaveLength(2);
  });
  it('orders the levels', () => {
    expect(energyOrder('recovery')).toEqual(['low', 'any']);
    expect(energyOrder('high')[0]).toBe('high');
    expect(energyOrder('normal')[0]).toBe('any');
  });
  it('says which days and when', () => {
    expect(routineDays({ name: 'a' })).toBe('Every day');
    expect(routineDays({ name: 'a', days: [0, 1, 2, 3, 4, 5, 6] })).toBe('Every day');
    expect(routineDays({ name: 'a', days: [5, 1] })).toBe('Tue Sat');
    expect(DAY_SHORT[0]).toBe('Mon');
    expect(routineNow({ name: 'a', when: 'morning' }, 9)).toBe(true);
    expect(routineNow({ name: 'a', when: 'morning' }, 15)).toBe(false);
    expect(routineNow({ name: 'a', when: 'evening' }, 15)).toBe(false);
    expect(routineNow({ name: 'a', when: 'evening' }, 19)).toBe(true);
    expect(routineNow({ name: 'a' }, 3)).toBe(true);
  });
});

describe('ticking steps', () => {
  it('adds and takes away a tick, drops ticks for steps that are gone, and ignores a step that does not exist', () => {
    expect(nextDone([], 1, 3)).toEqual([1]);
    expect(nextDone([1], 1, 3)).toEqual([]);
    expect(nextDone([2, 0], 1, 3)).toEqual([0, 1, 2]);
    expect(nextDone([0, 4], 1, 3)).toEqual([0, 1]);
    expect(nextDone([0], 7, 3)).toEqual([0]);
  });
  it('finds the ticks for one routine on one day', () => {
    const logs = [{ id: 'l', data: { routine: 'r1', day: TODAY, done: [0, 2] } }];
    expect(stepsDone('r1', TODAY, logs)).toEqual([0, 2]);
    expect(stepsDone('r1', '2026-12-12', logs)).toEqual([]);
    expect(stepsDone('r2', TODAY, logs)).toEqual([]);
  });
  it('moves a step up or down and stops at the ends', () => {
    expect(moveStep(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveStep(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moveStep(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
    expect(moveStep(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
  });
});

describe('the shelf and the wishlist', () => {
  const routines = [R('r1', { name: 'Morning', steps: [{ text: 'Cleanse', product: 'p1' }, { text: 'Water' }] })];
  const products = [P('p1', { name: 'Gel cleanser', type: 'Cleanser' }), P('p2', { name: 'Serum', type: 'serum' }), P('p3', { name: 'Perfume', category: 'perfume' }), P('p4', { name: 'Old', status: 'finished' }), P('p5', { name: 'Wish', status: 'wish' })];
  it('says which routines use a product, and which owned products no routine uses (perfumes, wishes and finished ones are left out)', () => {
    expect(inRoutines('p1', routines).map((r) => r.id)).toEqual(['r1']);
    expect(inRoutines('p2', routines)).toEqual([]);
    expect(notInRoutine(products, routines).map((p) => p.id)).toEqual(['p2']);
  });
  it('notices a wish for something she already owns, matching a plural and ignoring case and accents', () => {
    expect(similarOwned({ name: 'New', type: 'Cleansers' }, products).map((p) => p.id)).toEqual(['p1']);
    expect(similarOwned({ name: 'New', type: 'SÉRUM' }, products).map((p) => p.id)).toEqual(['p2']);
    expect(similarOwned({ name: 'New', type: 'toner' }, products)).toEqual([]);
    expect(similarOwned({ name: 'New' }, products)).toEqual([]); // no type, no guess
  });
  it('adds up only the wishes that have a price, and says how many do', () => {
    const w = [P('1', { name: 'a', status: 'wish', price: 12.5 }), P('2', { name: 'b', status: 'wish', price: 7.2 }), P('3', { name: 'c', status: 'wish' }), P('4', { name: 'd', price: 99 })];
    expect(wishTotal(w)).toEqual({ total: 19.7, priced: 2, count: 3 });
    expect(wishTotal([])).toEqual({ total: 0, priced: 0, count: 0 });
  });
  it('reads a price the way she writes it, and refuses what is not one', () => {
    expect(parsePrice('12,50')).toBe(12.5);
    expect(parsePrice('12.5 €')).toBe(12.5);
    expect(parsePrice('8')).toBe(8);
    expect(parsePrice('')).toBeNull();
    expect(parsePrice('abc')).toBeUndefined();
    expect(parsePrice('-3')).toBeUndefined();
    expect(parsePrice('12,345')).toBeUndefined();
    expect(euros(12.5).replace(/\s/g, ' ')).toBe('12,50 €');
  });
});

describe('the records', () => {
  it('validates products, routines, routine days and looks, and refuses nonsense', () => {
    expect(validate('product', { name: 'Serum' }).category).toBe('face');
    expect(validate('product', { name: 'Serum' }).status).toBe('owned');
    expect(() => validate('product', { name: ' ' })).toThrow();
    expect(() => validate('product', { name: 'x', opened: '12/03/2026' })).toThrow();
    expect(() => validate('product', { name: 'x', price: -1 })).toThrow();
    expect(() => validate('product', { name: 'x', category: 'food' })).toThrow();
    expect(() => validate('product', { name: 'x', photo: 'https://example.com/a.jpg' })).toThrow();
    expect(validate('product', { name: 'x', extra: 1 }).extra).toBe(1);
    expect(validate('routine', { name: 'Morning' })).toMatchObject({ area: 'face', when: 'anytime', energy: 'any', days: [], steps: [] });
    expect(() => validate('routine', { name: 'x', days: [7] })).toThrow();
    expect(() => validate('routine', { name: 'x', steps: [{ text: ' ' }] })).toThrow();
    expect(validate('routinelog', { routine: 'r', day: TODAY, done: [0, 1] }).done).toEqual([0, 1]);
    expect(() => validate('routinelog', { routine: 'r', day: 'today' })).toThrow();
    expect(validate('look', { title: 'Autumn coat' }).kind).toBe('style');
    expect(() => validate('look', { title: '' })).toThrow();
  });
  it('takes a routine and its ticks to the recycle bin together, and brings them back together', async () => {
    const { store } = await freshStore();
    const a = store.create('routine', { name: 'Morning' });
    const b = store.create('routine', { name: 'Evening' });
    const la = store.create('routinelog', { routine: a.id, day: TODAY, done: [0] });
    const lb = store.create('routinelog', { routine: b.id, day: TODAY, done: [1] });
    store.remove(a.id);
    expect(store.list('routine').map((r) => r.id)).toEqual([b.id]);
    expect(store.list('routinelog').map((r) => r.id)).toEqual([lb.id]);
    expect(store.get(la.id)!.deleted_at).toBe(store.get(a.id)!.deleted_at);
    store.restore(a.id);
    expect(store.list('routinelog')).toHaveLength(2);
  });
});
