// The Kitchen: recipes, a weekly plan, a grocery list and a pantry. Pure helpers, no network.
// The one rule for the grocery list: quantities are added up only when that is certainly right (the same ingredient in units of the same
// kind: grams with kilograms, millilitres with litres, teaspoons with tablespoons). A pinch is never added to a spoon, a cup is never
// turned into millilitres, and an ingredient with no quantity is never given one. When unsure, two lines are kept.
import { addDaysIso, dayDiff } from './planner';

export const SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export type Slot = (typeof SLOTS)[number];
export const SLOT_LABEL: Record<Slot, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };
export const EFFORT_LABEL = { easy: 'Easy', some: 'Some effort', project: 'A project' } as const;
export type Effort = keyof typeof EFFORT_LABEL;
export const effortOf = (r: { effort?: string }): Effort => (r.effort === 'easy' || r.effort === 'project' ? r.effort : 'some');
export const CATEGORIES = ['Breakfast', 'Main', 'Soup', 'Side', 'Dessert', 'Snack', 'Drink'];

type Row<T> = { id: string; created_at?: string; data: T };

// ---------------------------------------------------------------- units
export type Family = 'mass' | 'volume' | 'spoon' | 'cup' | 'pinch' | 'count' | 'none';
interface Unit { code: string; f: Family; k: number }
const TABLE: Record<string, Unit> = {};
const reg = (unit: Unit, ...names: string[]) => { for (const n of names) TABLE[n] = unit; };
reg({ code: 'g', f: 'mass', k: 1 }, 'g', 'gr', 'gram', 'grams', 'gramme', 'grammes');
reg({ code: 'kg', f: 'mass', k: 1000 }, 'kg', 'kilo', 'kilos', 'kilogram', 'kilograms', 'kilogramme', 'kilogrammes');
reg({ code: 'ml', f: 'volume', k: 1 }, 'ml', 'milliliter', 'milliliters', 'millilitre', 'millilitres');
reg({ code: 'cl', f: 'volume', k: 10 }, 'cl', 'centilitre', 'centilitres', 'centiliter', 'centiliters');
reg({ code: 'dl', f: 'volume', k: 100 }, 'dl', 'decilitre', 'decilitres', 'deciliter', 'deciliters');
reg({ code: 'l', f: 'volume', k: 1000 }, 'l', 'litre', 'litres', 'liter', 'liters');
reg({ code: 'tsp', f: 'spoon', k: 1 }, 'tsp', 'teaspoon', 'teaspoons', 'cac', 'cc');
reg({ code: 'tbsp', f: 'spoon', k: 3 }, 'tbsp', 'tbs', 'tablespoon', 'tablespoons', 'cas', 'cs');
reg({ code: 'cup', f: 'cup', k: 1 }, 'cup', 'cups');
reg({ code: 'pinch', f: 'pinch', k: 1 }, 'pinch', 'pinches', 'pincee', 'pincees');
const BY_CODE: Record<string, Unit> = {};
for (const u of Object.values(TABLE)) BY_CODE[u.code] = u;

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface Ingredient { q?: number | null; u?: string; n: string }

const VULGAR: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
function readQty(tok: string): number | null {
  const t = tok.trim();
  let m: RegExpExecArray | null;
  if ((m = /^(\d+)\s+(\d+)\/(\d+)$/.exec(t))) return Number(m[3]) ? Number(m[1]) + Number(m[2]) / Number(m[3]) : null;
  if ((m = /^(\d+)\/(\d+)$/.exec(t))) return Number(m[2]) ? Number(m[1]) / Number(m[2]) : null;
  if ((m = /^(\d+)([½¼¾⅓⅔])$/.exec(t))) return Number(m[1]) + VULGAR[m[2]!]!;
  if (VULGAR[t] !== undefined) return VULGAR[t]!;
  if (/^\d+(?:[.,]\d+)?$/.test(t)) return Number(t.replace(',', '.'));
  return null;
}
const trimNum = (n: number) => String(Math.round(n * 100) / 100);

/** One line she typed ("200 g flour", "2 eggs", "1/2 tsp salt", "a pinch of salt", "salt") as a quantity, a unit and a name. Anything that cannot be read safely stays a name with no quantity. */
export function parseIngredient(line: string): Ingredient | null {
  let s = line.trim().replace(/^[-•*–]\s*/, '');
  if (!s) return null;
  const whole = s;
  s = s
    .replace(/^(?:a|une?)\s+(?:pinch|pinc[ée]e)\s+(?:of|de|d['’])?\s*/i, '1 pinch ')
    .replace(/^(?:pinch|pinc[ée]e)\s+(?:of|de|d['’])?\s*/i, '1 pinch ')
    .replace(/^(\d[\d.,/\s½¼¾⅓⅔]*?)\s*c(?:uill[eè]res?)?\.?\s*à\.?\s*soupe\b\.?/i, '$1 tbsp ')
    .replace(/^(\d[\d.,/\s½¼¾⅓⅔]*?)\s*c(?:uill[eè]res?)?\.?\s*à\.?\s*caf[eé](?![a-zà-ÿ])\.?/i, '$1 tsp ');
  const m = /^(\d+\s+\d+\/\d+|\d+\/\d+|\d+[½¼¾⅓⅔]|[½¼¾⅓⅔]|\d+(?:[.,]\d+)?)\s*(.*)$/.exec(s);
  if (!m) return { q: null, u: '', n: whole.slice(0, 120) };
  const q = readQty(m[1]!);
  let rest = m[2]!.trim();
  // "2-3 apples", "2/3rds", "3x4": not safe to read as one number
  if (q === null || /^[-–—/x×]/i.test(rest) || /^\d/.test(rest)) return { q: null, u: '', n: whole.slice(0, 120) };
  let u = '';
  const w = /^([^\s\d]+?)\.?(?=\s|$)(.*)$/.exec(rest);
  if (w) {
    const hit = TABLE[plain(w[1]!).replace(/\./g, '')];
    if (hit) { u = hit.code; rest = w[2]!.trim().replace(/^(?:of|de|du|des|d['’])\s*/i, '').replace(/^d['’]/i, ''); }
  }
  rest = rest.replace(/[,;]\s*$/, '').trim();
  if (!rest) return { q: null, u: '', n: whole.slice(0, 120) };
  return { q, u, n: rest.slice(0, 120) };
}

/** "200 g flour", "2 eggs", "salt": the line as it goes back into the box. Reading it again gives the same ingredient. */
export function formatIngredient(i: Ingredient, scale = 1): string {
  if (i.q === null || i.q === undefined) return i.n;
  return [trimNum(i.q * scale), i.u, i.n].filter(Boolean).join(' ');
}
export const parseIngredients = (text: string): Ingredient[] => text.split('\n').map(parseIngredient).filter((x): x is Ingredient => !!x).slice(0, 80);

/** The same ingredient written two ways ("Tomatoes", "tomato") is only treated as one when the words are the same apart from a plural s. */
export function keyOf(name: string): string {
  const words = plain(name).replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);
  const last = words.length - 1;
  if (last >= 0 && words[last]!.length > 3 && words[last]!.endsWith('s') && !words[last]!.endsWith('ss')) words[last] = words[last]!.slice(0, -1);
  return words.join(' ');
}

export const familyOf = (i: Ingredient): Family => (i.q === null || i.q === undefined ? 'none' : (i.u && BY_CODE[i.u]?.f) || 'count');
function baseOf(i: Ingredient): number | null {
  if (i.q === null || i.q === undefined) return null;
  const u = i.u ? BY_CODE[i.u] : null;
  return i.q * (u ? u.k : 1);
}
/** The total in the clearest unit: 1200 g is 1.2 kg, 6 tsp is 2 tbsp, 250 ml stays 250 ml. */
export function fromBase(f: Family, v: number | null): { q: number | null; u: string } {
  if (v === null || f === 'none') return { q: null, u: '' };
  const r = (n: number) => Math.round(n * 100) / 100;
  if (f === 'mass') return v >= 1000 ? { q: r(v / 1000), u: 'kg' } : { q: r(v), u: 'g' };
  if (f === 'volume') return v >= 1000 ? { q: r(v / 1000), u: 'l' } : { q: r(v), u: 'ml' };
  if (f === 'spoon') return v >= 3 && Math.abs(v / 3 - Math.round(v / 3)) < 1e-9 ? { q: Math.round(v / 3), u: 'tbsp' } : { q: r(v), u: 'tsp' };
  if (f === 'cup') return { q: r(v), u: 'cup' };
  if (f === 'pinch') return { q: r(v), u: 'pinch' };
  return { q: r(v), u: '' };
}

export interface Agg { key: string; n: string; f: Family; v: number | null; for: string[] }
/** Adds ingredient lines up: the same ingredient in units of the same kind becomes one line; anything else stays separate. */
export function aggregate(lines: (Ingredient & { scale?: number; for?: string })[]): Agg[] {
  const out = new Map<string, Agg>();
  for (const l of lines) {
    const f = familyOf(l);
    const key = `${keyOf(l.n)}|${f}`;
    const base = baseOf(l);
    const v = base === null ? null : base * (l.scale ?? 1);
    const cur = out.get(key);
    if (!cur) out.set(key, { key, n: l.n.trim(), f, v, for: l.for ? [l.for] : [] });
    else { if (v !== null) cur.v = (cur.v ?? 0) + v; if (l.for && !cur.for.includes(l.for)) cur.for.push(l.for); }
  }
  return [...out.values()];
}

// ---------------------------------------------------------------- the grocery list
export interface GroceryLike { name: string; q?: number | null; u?: string; done?: boolean; archived?: boolean; for?: string }
export interface RecipeLike { title: string; servings?: number | null; ingredients?: Ingredient[]; prep?: number | null; cook?: number | null; effort?: string; favourite?: boolean; category?: string }
export interface MealLike { day: string; slot: string; recipe?: string | null; text: string; servings?: number | null; leftover?: boolean; listed?: boolean }
const SEP = ' · ';
const joinFor = (parts: string[]) => { let s = ''; for (const p of parts) { const next = s ? s + SEP + p : p; if (next.length > 300) break; s = next; } return s; };

export interface GroceryPlan {
  create: { name: string; q: number | null; u: string; for?: string }[];
  update: { id: string; patch: { q: number | null; u: string; for?: string } }[];
}
/** Puts lines onto the open items of the list: the same ingredient in the same kind of unit is added to the item that is there. */
export function mergeIntoList(aggs: Agg[], items: Row<GroceryLike>[]): GroceryPlan {
  const open = new Map<string, Row<GroceryLike>>();
  for (const it of items) {
    if (it.data.done || it.data.archived) continue;
    const ing = { q: it.data.q ?? null, u: it.data.u ?? '', n: it.data.name };
    const k = `${keyOf(it.data.name)}|${familyOf(ing)}`;
    if (!open.has(k)) open.set(k, it);
  }
  const plan: GroceryPlan = { create: [], update: [] };
  const patched = new Map<string, GroceryPlan['update'][number]>();
  for (const a of aggs) {
    const hit = open.get(a.key);
    if (hit) {
      const ing = { q: hit.data.q ?? null, u: hit.data.u ?? '', n: hit.data.name };
      const total = a.v === null ? baseOf(ing) : (baseOf(ing) ?? 0) + a.v;
      const shown = fromBase(a.f, total);
      const prev = patched.get(hit.id);
      const forParts = [...(prev ? (prev.patch.for ?? '') : (hit.data.for ?? '')).split(SEP).filter(Boolean), ...a.for].filter((x, i, arr) => arr.indexOf(x) === i);
      const patch = { q: shown.q, u: shown.u, ...(forParts.length ? { for: joinFor(forParts) } : {}) };
      if (prev) prev.patch = patch; else { const u = { id: hit.id, patch }; patched.set(hit.id, u); plan.update.push(u); }
    } else {
      const shown = fromBase(a.f, a.v);
      const created = plan.create.find((c) => `${keyOf(c.name)}|${familyOf({ q: c.q, u: c.u, n: c.name })}` === a.key);
      if (!created) plan.create.push({ name: a.n, q: shown.q, u: shown.u, ...(a.for.length ? { for: joinFor(a.for) } : {}) });
    }
  }
  return plan;
}

export interface PlanResult extends GroceryPlan { listedMeals: string[]; inPantry: number }
/** The meals between two days whose ingredients are not on the list yet (and that are not leftovers). */
export const pendingMeals = (meals: Row<MealLike>[], recipes: Row<RecipeLike>[], from: string, to: string) => {
  const have = new Set(recipes.map((r) => r.id));
  return meals.filter((m) => m.data.day >= from && m.data.day <= to && !m.data.leftover && !m.data.listed && m.data.recipe && have.has(m.data.recipe));
};

/** What to add to the list for the planned meals between two days. Ingredients already in the pantry are left off and counted. */
export function planGroceries(meals: Row<MealLike>[], recipes: Row<RecipeLike>[], pantry: { data: { name: string } }[], items: Row<GroceryLike>[], from: string, to: string): PlanResult {
  const byId = new Map(recipes.map((r) => [r.id, r]));
  const have = new Set(pantry.map((p) => keyOf(p.data.name)));
  const lines: (Ingredient & { scale?: number; for?: string })[] = [];
  const skipped = new Set<string>();
  const eligible = pendingMeals(meals, recipes, from, to);
  for (const m of eligible) {
    const r = byId.get(m.data.recipe!)!;
    const per = r.data.servings ?? null, want = m.data.servings ?? per;
    const scale = per && want ? want / per : 1;
    for (const ing of r.data.ingredients ?? []) {
      if (have.has(keyOf(ing.n))) { skipped.add(keyOf(ing.n)); continue; }
      lines.push({ ...ing, scale, for: r.data.title });
    }
  }
  return { ...mergeIntoList(aggregate(lines), items), listedMeals: eligible.map((m) => m.id), inPantry: skipped.size };
}

// ---------------------------------------------------------------- recipes: time, rotation, pantry
export const totalMinutes = (r: RecipeLike): number | null => (r.prep == null && r.cook == null ? null : (r.prep ?? 0) + (r.cook ?? 0));
export const minutesText = (n: number | null | undefined): string => {
  if (n == null) return '';
  if (n < 60) return `${n} min`;
  const h = Math.floor(n / 60), m = n % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
};

/** The day she last planned to cook it (leftovers do not count), on or before today. */
export function lastPlanned(recipeId: string, meals: Row<MealLike>[], todayIso: string): string | null {
  let best: string | null = null;
  for (const m of meals) if (m.data.recipe === recipeId && !m.data.leftover && m.data.day <= todayIso && (!best || m.data.day > best)) best = m.data.day;
  return best;
}
export function agoText(last: string | null, todayIso: string): string {
  if (!last) return 'Not made yet';
  const n = dayDiff(last, todayIso);
  if (n <= 0) return 'Made today';
  if (n === 1) return 'Made yesterday';
  if (n < 14) return `Made ${n} days ago`;
  if (n < 60) return `Made ${Math.floor(n / 7)} weeks ago`;
  return `Made ${Math.floor(n / 30)} months ago`;
}
/** For choosing what to cook: what she has never planned first, then what she has not made for longest. Nothing is hidden. */
export function rotation<T extends { id: string; data: RecipeLike }>(recipes: T[], meals: Row<MealLike>[], todayIso: string): { rec: T; last: string | null }[] {
  const rows = recipes.map((rec) => ({ rec, last: lastPlanned(rec.id, meals, todayIso) }));
  return rows.sort((a, b) => (a.last === b.last ? a.rec.data.title.localeCompare(b.rec.data.title) : !a.last ? -1 : !b.last ? 1 : a.last < b.last ? -1 : 1));
}

export interface PantryMatch { have: number; total: number; missing: string[] }
export function pantryMatch(r: RecipeLike, pantryKeys: Set<string>): PantryMatch {
  const ings = r.ingredients ?? [];
  const missing = ings.filter((i) => !pantryKeys.has(keyOf(i.n))).map((i) => i.n);
  return { have: ings.length - missing.length, total: ings.length, missing };
}
export const pantrySet = (pantry: { data: { name: string } }[]) => new Set(pantry.map((p) => keyOf(p.data.name)));

// ---------------------------------------------------------------- the week
export const weekDays = (mondayIso: string) => Array.from({ length: 7 }, (_, i) => addDaysIso(mondayIso, i));
export const mealsOn = <T extends { data: { day: string; slot: string } }>(meals: T[], day: string): T[] =>
  meals.filter((m) => m.data.day === day).sort((a, b) => SLOTS.indexOf(a.data.slot as Slot) - SLOTS.indexOf(b.data.slot as Slot));
export const mealTitle = (m: { text: string }) => m.text;
