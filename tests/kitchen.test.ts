import { describe, expect, it } from 'vitest';
import {
  agoText, aggregate, familyOf, formatIngredient, fromBase, keyOf, lastPlanned, mealsOn, mergeIntoList, minutesText, parseIngredient, parseIngredients, pantryMatch, pantrySet,
  pendingMeals, planGroceries, rotation, totalMinutes, weekDays, type GroceryLike, type MealLike, type RecipeLike
} from '../src/lib/core/kitchen';
import { validate } from '../src/lib/core/schemas';
import { freshStore } from './helpers';

const R = (id: string, data: RecipeLike) => ({ id, created_at: '2026-01-01T00:00:00Z', data });
const M = (id: string, data: MealLike) => ({ id, created_at: '2026-01-01T00:00:00Z', data });
const G = (id: string, data: GroceryLike) => ({ id, created_at: '2026-01-01T00:00:00Z', data });
const TODAY = '2026-12-13';

describe('reading an ingredient line', () => {
  it('reads quantity, unit and name', () => {
    expect(parseIngredient('200 g flour')).toEqual({ q: 200, u: 'g', n: 'flour' });
    expect(parseIngredient('200g flour')).toEqual({ q: 200, u: 'g', n: 'flour' });
    expect(parseIngredient('1.5 kg potatoes')).toEqual({ q: 1.5, u: 'kg', n: 'potatoes' });
    expect(parseIngredient('1,5 l lait')).toEqual({ q: 1.5, u: 'l', n: 'lait' });
    expect(parseIngredient('2 eggs')).toEqual({ q: 2, u: '', n: 'eggs' });
    expect(parseIngredient('1/2 tsp salt')).toEqual({ q: 0.5, u: 'tsp', n: 'salt' });
    expect(parseIngredient('1 1/2 tbsp honey')).toEqual({ q: 1.5, u: 'tbsp', n: 'honey' });
    expect(parseIngredient('½ cup rice')).toEqual({ q: 0.5, u: 'cup', n: 'rice' });
    expect(parseIngredient('- 3 cloves garlic')).toEqual({ q: 3, u: '', n: 'cloves garlic' });
  });
  it('reads French spoons, pinches and "of"', () => {
    expect(parseIngredient('2 c. à soupe huile d’olive')).toEqual({ q: 2, u: 'tbsp', n: 'huile d’olive' });
    expect(parseIngredient('1 cuillère à café de sel')).toEqual({ q: 1, u: 'tsp', n: 'sel' });
    expect(parseIngredient('3 cs de sucre')).toEqual({ q: 3, u: 'tbsp', n: 'sucre' });
    expect(parseIngredient('a pinch of salt')).toEqual({ q: 1, u: 'pinch', n: 'salt' });
    expect(parseIngredient('une pincée de sel')).toEqual({ q: 1, u: 'pinch', n: 'sel' });
    expect(parseIngredient('200 g of flour')).toEqual({ q: 200, u: 'g', n: 'flour' });
    expect(parseIngredient('200 g de farine')).toEqual({ q: 200, u: 'g', n: 'farine' });
  });
  it('keeps anything it cannot read safely as a name with no quantity', () => {
    expect(parseIngredient('salt')).toEqual({ q: null, u: '', n: 'salt' });
    expect(parseIngredient('2-3 apples')).toEqual({ q: null, u: '', n: '2-3 apples' });
    expect(parseIngredient('3x4 cm ginger')).toEqual({ q: null, u: '', n: '3x4 cm ginger' });
    expect(parseIngredient('200 g')).toEqual({ q: null, u: '', n: '200 g' });
    expect(parseIngredient('   ')).toBeNull();
  });
  it('writes a line back so that reading it gives the same ingredient', () => {
    for (const line of ['200 g flour', '2 eggs', '0.5 tsp salt', 'salt', '1 pinch salt', '1.5 kg potatoes', '2 tbsp olive oil']) {
      const a = parseIngredient(line)!;
      expect(parseIngredient(formatIngredient(a))).toEqual(a);
    }
    expect(formatIngredient({ q: 200, u: 'g', n: 'flour' }, 1.5)).toBe('300 g flour');
    expect(formatIngredient({ q: null, n: 'salt' }, 2)).toBe('salt');
  });
  it('takes a list of lines, skipping empty ones', () => {
    expect(parseIngredients('2 eggs\n\n  \n100 g sugar')).toHaveLength(2);
  });
});

describe('adding quantities up', () => {
  it('adds the same ingredient in units of the same kind', () => {
    const r = aggregate([{ q: 500, u: 'g', n: 'flour' }, { q: 1, u: 'kg', n: 'Flour' }, { q: 3, u: '', n: 'eggs' }, { q: 2, u: '', n: 'egg' }]);
    expect(r.map((x) => [x.n, x.v])).toEqual([['flour', 1500], ['eggs', 5]]);
    expect(fromBase(r[0]!.f, r[0]!.v)).toEqual({ q: 1.5, u: 'kg' });
  });
  it('never combines units of different kinds', () => {
    const r = aggregate([{ q: 1, u: 'tsp', n: 'salt' }, { q: 1, u: 'pinch', n: 'salt' }, { q: 100, u: 'g', n: 'salt' }, { q: 2, u: 'cup', n: 'milk' }, { q: 100, u: 'ml', n: 'milk' }, { q: null, n: 'salt' }]);
    expect(r).toHaveLength(6);
  });
  it('adds spoons and millilitres only within their own family', () => {
    expect(fromBase('spoon', 6)).toEqual({ q: 2, u: 'tbsp' });
    expect(fromBase('spoon', 4)).toEqual({ q: 4, u: 'tsp' });
    const r = aggregate([{ q: 1, u: 'tbsp', n: 'honey' }, { q: 3, u: 'tsp', n: 'honey' }]);
    expect(fromBase(r[0]!.f, r[0]!.v)).toEqual({ q: 2, u: 'tbsp' });
    const v = aggregate([{ q: 50, u: 'cl', n: 'cream' }, { q: 0.5, u: 'l', n: 'cream' }]);
    expect(fromBase(v[0]!.f, v[0]!.v)).toEqual({ q: 1, u: 'l' });
  });
  it('scales, and remembers which recipes it is for', () => {
    const r = aggregate([{ q: 100, u: 'g', n: 'rice', scale: 2, for: 'Pilaf' }, { q: 50, u: 'g', n: 'rice', for: 'Soup' }, { q: 1, u: 'g', n: 'rice', for: 'Soup' }]);
    expect(r[0]!.v).toBe(251);
    expect(r[0]!.for).toEqual(['Pilaf', 'Soup']);
  });
  it('treats names the same only when they match apart from case, accents and a plural s', () => {
    expect(keyOf('Crème fraîche')).toBe(keyOf('creme fraiche'));
    expect(keyOf('tomatoes')).not.toBe(keyOf('tomato')); // not guessed
    expect(keyOf('Eggs')).toBe(keyOf('egg'));
    expect(familyOf({ q: null, n: 'x' })).toBe('none');
  });
});

describe('the grocery list from the plan', () => {
  const pasta = R('r1', { title: 'Pasta', servings: 2, ingredients: [{ q: 200, u: 'g', n: 'pasta' }, { q: 2, u: '', n: 'tomatoes' }, { q: null, n: 'salt' }] });
  const soup = R('r2', { title: 'Soup', servings: 4, ingredients: [{ q: 2, u: '', n: 'tomatoes' }, { q: 1, u: 'l', n: 'stock' }] });
  const meals = [
    M('m1', { day: '2026-12-14', slot: 'dinner', recipe: 'r1', text: 'Pasta' }),
    M('m2', { day: '2026-12-15', slot: 'dinner', recipe: 'r2', text: 'Soup', servings: 8 }),
    M('m3', { day: '2026-12-16', slot: 'lunch', recipe: 'r1', text: 'Pasta', leftover: true }),
    M('m4', { day: '2026-12-17', slot: 'dinner', recipe: null, text: 'Takeaway' }),
    M('m5', { day: '2026-12-18', slot: 'dinner', recipe: 'r1', text: 'Pasta', listed: true }),
    M('m6', { day: '2026-12-30', slot: 'dinner', recipe: 'r1', text: 'Pasta' })
  ];
  it('lists only meals with a recipe that are not leftovers and not listed yet, in the range', () => {
    expect(pendingMeals(meals, [pasta, soup], '2026-12-14', '2026-12-20').map((m) => m.id)).toEqual(['m1', 'm2']);
  });
  it('adds ingredients up, scales to the servings planned, and leaves the pantry off', () => {
    const p = planGroceries(meals, [pasta, soup], [{ data: { name: 'Salt' } }], [], '2026-12-14', '2026-12-20');
    expect(p.listedMeals).toEqual(['m1', 'm2']);
    expect(p.inPantry).toBe(1);
    const by = Object.fromEntries(p.create.map((c) => [c.name, c]));
    expect(by['pasta']).toMatchObject({ q: 200, u: 'g', for: 'Pasta' });
    expect(by['tomatoes']).toMatchObject({ q: 6, u: '', for: 'Pasta · Soup' }); // 2 for the pasta, 4 for the soup doubled to 8 servings
    expect(by['stock']).toMatchObject({ q: 2, u: 'l' });
    expect(by['salt']).toBeUndefined();
  });
  it('adds onto an item that is already open instead of making a second one, and never onto a ticked one', () => {
    const items = [G('i1', { name: 'tomatoes', q: 3, u: '' }), G('i2', { name: 'pasta', q: 1, u: 'kg', done: true })];
    const p = planGroceries(meals, [pasta, soup], [], items, '2026-12-14', '2026-12-20');
    expect(p.update).toEqual([{ id: 'i1', patch: { q: 9, u: '', for: 'Pasta · Soup' } }]);
    expect(p.create.map((c) => c.name).sort()).toEqual(['pasta', 'salt', 'stock']);
  });
  it('keeps units of other kinds as separate lines', () => {
    const items = [G('i1', { name: 'pasta', q: 2, u: 'cup' })];
    const p = planGroceries([meals[0]!], [pasta], [], items, '2026-12-14', '2026-12-14');
    expect(p.update).toEqual([]);
    expect(p.create.find((c) => c.name === 'pasta')).toMatchObject({ q: 200, u: 'g' });
  });
  it('does nothing when no meal is waiting, so pressing it twice cannot double anything', () => {
    const done = meals.map((m) => ({ ...m, data: { ...m.data, listed: true } }));
    const p = planGroceries(done, [pasta, soup], [], [], '2026-12-14', '2026-12-20');
    expect(p.create).toEqual([]);
    expect(p.listedMeals).toEqual([]);
  });
  it('merges a line she types into the list the same way', () => {
    const p = mergeIntoList(aggregate([{ q: 500, u: 'g', n: 'Flour' }]), [G('i1', { name: 'flour', q: 1, u: 'kg' })]);
    expect(p.update).toEqual([{ id: 'i1', patch: { q: 1.5, u: 'kg' } }]);
  });
});

describe('choosing what to cook', () => {
  const rs = [R('a', { title: 'Alpha' }), R('b', { title: 'Beta' }), R('c', { title: 'Gamma' })];
  const meals = [
    M('1', { day: '2026-11-01', slot: 'dinner', recipe: 'b', text: 'Beta' }),
    M('2', { day: '2026-12-10', slot: 'dinner', recipe: 'c', text: 'Gamma' }),
    M('3', { day: '2026-12-12', slot: 'lunch', recipe: 'b', text: 'Beta', leftover: true }),
    M('4', { day: '2027-01-05', slot: 'dinner', recipe: 'a', text: 'Alpha' })
  ];
  it('finds the last day it was cooked, ignoring leftovers and the future', () => {
    expect(lastPlanned('b', meals, TODAY)).toBe('2026-11-01');
    expect(lastPlanned('c', meals, TODAY)).toBe('2026-12-10');
    expect(lastPlanned('a', meals, TODAY)).toBeNull();
  });
  it('puts what was never made first, then what was made longest ago', () => {
    expect(rotation(rs, meals, TODAY).map((x) => x.rec.id)).toEqual(['a', 'b', 'c']);
  });
  it('says how long ago in plain words', () => {
    expect(agoText(null, TODAY)).toBe('Not made yet');
    expect(agoText(TODAY, TODAY)).toBe('Made today');
    expect(agoText('2026-12-12', TODAY)).toBe('Made yesterday');
    expect(agoText('2026-12-08', TODAY)).toBe('Made 5 days ago');
    expect(agoText('2026-11-22', TODAY)).toBe('Made 3 weeks ago');
    expect(agoText('2026-08-01', TODAY)).toBe('Made 4 months ago');
  });
  it('tells what she has of a recipe’s ingredients', () => {
    const r = { title: 'x', ingredients: [{ q: 1, n: 'Eggs' }, { q: 1, n: 'flour' }, { q: null, n: 'butter' }] };
    const m = pantryMatch(r, pantrySet([{ data: { name: 'egg' } }, { data: { name: 'Butter' } }]));
    expect(m).toEqual({ have: 2, total: 3, missing: ['flour'] });
  });
  it('adds prep and cook time, and says it', () => {
    expect(totalMinutes({ title: 'x', prep: 10, cook: 25 })).toBe(35);
    expect(totalMinutes({ title: 'x', cook: 20 })).toBe(20);
    expect(totalMinutes({ title: 'x' })).toBeNull();
    expect(minutesText(35)).toBe('35 min');
    expect(minutesText(60)).toBe('1 h');
    expect(minutesText(95)).toBe('1 h 35');
  });
});

describe('the week', () => {
  it('gives seven days from Monday and orders a day by meal', () => {
    expect(weekDays('2026-12-14')).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
    const ms = [M('a', { day: '2026-12-14', slot: 'dinner', text: 'D' }), M('b', { day: '2026-12-14', slot: 'breakfast', text: 'B' }), M('c', { day: '2026-12-15', slot: 'lunch', text: 'L' })];
    expect(mealsOn(ms, '2026-12-14').map((m) => m.id)).toEqual(['b', 'a']);
  });
});

describe('the records', () => {
  it('accept a recipe with only a title and keep unknown fields', () => {
    expect(validate('recipe', { title: 'Soup', extra: 1 }).extra).toBe(1);
  });
  it('refuse an empty title, a web address as a photo and a meal without text', () => {
    expect(() => validate('recipe', { title: ' ' })).toThrow();
    expect(() => validate('recipe', { title: 'x', photo: 'https://example.com/a.jpg' })).toThrow();
    expect(() => validate('meal', { day: TODAY, slot: 'dinner', text: '' })).toThrow();
    expect(() => validate('meal', { day: TODAY, slot: 'brunch', text: 'x' })).toThrow();
    expect(() => validate('groceryitem', { name: ' ' })).toThrow();
    expect(() => validate('pantry', { name: '' })).toThrow();
    expect(validate('meal', { day: TODAY, slot: 'dinner', text: 'Takeaway' }).text).toBe('Takeaway');
  });
  it('apply a list plan in one undoable step', async () => {
    const { store } = await freshStore();
    const r = store.create('recipe', { title: 'Pasta', servings: 2, ingredients: [{ q: 200, u: 'g', n: 'pasta' }] });
    const m = store.create('meal', { day: '2026-12-14', slot: 'dinner', recipe: r.id, text: 'Pasta' });
    const plan = planGroceries([{ id: m.id, data: m.data as unknown as MealLike }], [{ id: r.id, data: r.data as unknown as RecipeLike }], [], [], '2026-12-14', '2026-12-14');
    store.transaction('Add the ingredients', { create: plan.create.map((c) => ({ type: 'groceryitem', data: c })), update: plan.listedMeals.map((id) => ({ id, patch: { listed: true } })) });
    expect(store.list('groceryitem')).toHaveLength(1);
    expect(store.get(m.id)!.data.listed).toBe(true);
    store.undo();
    expect(store.list('groceryitem')).toHaveLength(0);
    expect(store.get(m.id)!.data.listed).toBeUndefined();
  });
});
