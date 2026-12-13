// The Dressing Room: products, routines for some days and some energy levels, and pictures to be inspired by.
// Pure helpers, no network. Nothing here counts, scores or streaks, and nothing tells her to buy.
import { keyOf } from './kitchen';
import { weekdayIndex } from './planner';
import { daysBetween } from './study';

export const CATEGORIES = ['face', 'hair', 'body', 'makeup', 'perfume', 'other'] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_LABEL: Record<Category, string> = { face: 'Face', hair: 'Hair', body: 'Body', makeup: 'Makeup', perfume: 'Perfume', other: 'Other' };
export const categoryOf = (p: { category?: string }): Category => (CATEGORIES as readonly string[]).includes(p.category ?? '') ? (p.category as Category) : 'other';

export const AREAS = ['face', 'hair', 'body', 'other'] as const;
export type Area = (typeof AREAS)[number];
export const AREA_LABEL: Record<Area, string> = { face: 'Face', hair: 'Hair', body: 'Body', other: 'Other' };
export const WHENS = ['morning', 'evening', 'anytime'] as const;
export type When = (typeof WHENS)[number];
export const WHEN_LABEL: Record<When, string> = { morning: 'Morning', evening: 'Evening', anytime: 'Any time' };
export const ENERGIES = ['any', 'low', 'high'] as const;
export type Energy = (typeof ENERGIES)[number];
export const ENERGY_LABEL: Record<Energy, string> = { any: 'Any energy', low: 'Low energy', high: 'High energy' };
export const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const LOOKS = ['style', 'outfit', 'hair', 'makeup', 'other'] as const;
export const LOOK_LABEL: Record<(typeof LOOKS)[number], string> = { style: 'Style', outfit: 'Outfit', hair: 'Hair', makeup: 'Makeup', other: 'Other' };

export interface ProductLike { name: string; brand?: string; category?: string; type?: string; status?: string; opened?: string | null; pao?: number | null; expires?: string | null; favourite?: boolean; price?: number | null }
export interface Step { text: string; product?: string | null }
export interface RoutineLike { name: string; area?: string; when?: string; energy?: string; days?: number[]; steps?: Step[] }
type Row<T> = { id: string; data: T & Record<string, any> };

export const statusOf = (p: { status?: string }): 'owned' | 'wish' | 'finished' => (p.status === 'wish' || p.status === 'finished' ? p.status : 'owned');
export const whenOf = (r: { when?: string }): When => (r.when === 'morning' || r.when === 'evening' ? r.when : 'anytime');
export const energyOf = (r: { energy?: string }): Energy => (r.energy === 'low' || r.energy === 'high' ? r.energy : 'any');
export const areaOf = (r: { area?: string }): Area => ((AREAS as readonly string[]).includes(r.area ?? '') ? (r.area as Area) : 'face');

// ---------------------------------------------------------------- when to replace
/** Adds whole months to a date, and stays on the last day of a shorter month (31 January + 1 month is 28 or 29 February). */
export function addMonthsIso(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const total = y * 12 + (m - 1) + n;
  const yy = Math.floor(total / 12), mm = total % 12;
  const last = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
  return `${String(yy).padStart(4, '0')}-${String(mm + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

/** The first date to replace it by: the printed expiry, or the opening date plus the months on the jar symbol, whichever is earlier. */
export function dueDate(p: ProductLike): string | null {
  const a = p.expires || null;
  const b = p.opened && p.pao ? addMonthsIso(p.opened, p.pao) : null;
  if (a && b) return a < b ? a : b;
  return a ?? b;
}

export interface DueState { date: string; days: number; state: 'past' | 'soon' | 'later' }
export function dueState(p: ProductLike, todayIso: string, soonDays = 30): DueState | null {
  if (statusOf(p) !== 'owned') return null;
  const date = dueDate(p);
  if (!date) return null;
  const days = daysBetween(todayIso, date);
  return { date, days, state: days < 0 ? 'past' : days <= soonDays ? 'soon' : 'later' };
}
const dateFr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
export function dueText(d: DueState | null): string {
  if (!d) return '';
  if (d.state === 'past') return d.days === -1 ? 'Replace by yesterday' : `Replace by ${dateFr(d.date)} (passed)`;
  if (d.days === 0) return 'Replace by today';
  if (d.state === 'soon') return `Replace in ${d.days} day${d.days === 1 ? '' : 's'}`;
  return `Replace by ${dateFr(d.date)}`;
}
/** Owned products whose date has passed or is close, soonest first. */
export function replaceSoon<T extends Row<ProductLike>>(products: T[], todayIso: string, soonDays = 30): { rec: T; due: DueState }[] {
  const out: { rec: T; due: DueState }[] = [];
  for (const rec of products) { const due = dueState(rec.data, todayIso, soonDays); if (due && due.state !== 'later') out.push({ rec, due }); }
  return out.sort((a, b) => a.due.days - b.due.days || a.rec.data.name.localeCompare(b.rec.data.name));
}

// ---------------------------------------------------------------- routines
type Mode = 'recovery' | 'normal' | 'high';
/** Which energy levels a day can use, best first: a low day looks for the short version, a good day for the long one. */
export const energyOrder = (mode: Mode): Energy[] => (mode === 'recovery' ? ['low', 'any'] : mode === 'high' ? ['high', 'any', 'low'] : ['any', 'low', 'high']);

/**
 * The routines for one weekday and one mode. For each area and time of day, the best matching energy level is used, so a short
 * "low energy" morning routine replaces the usual one on a hard day and the usual one is back the day after. A routine that is
 * left out is never changed or deleted: it is returned in `other`.
 */
export function routinesFor<T extends Row<RoutineLike>>(routines: T[], weekday: number, mode: Mode): { shown: T[]; other: T[] } {
  const today = routines.filter((r) => !(r.data.days ?? []).length || (r.data.days ?? []).includes(weekday));
  const groups = new Map<string, T[]>();
  for (const r of today) { const k = `${areaOf(r.data)}|${whenOf(r.data)}`; groups.set(k, [...(groups.get(k) ?? []), r]); }
  const shown = new Set<string>();
  for (const list of groups.values()) {
    for (const level of energyOrder(mode)) {
      const hit = list.filter((r) => energyOf(r.data) === level);
      if (hit.length) { hit.forEach((r) => shown.add(r.id)); break; }
    }
  }
  return { shown: today.filter((r) => shown.has(r.id)), other: routines.filter((r) => !shown.has(r.id)) };
}
export const routineDays = (r: RoutineLike): string => ((r.days ?? []).length === 0 || (r.days ?? []).length === 7 ? 'Every day' : [...(r.days ?? [])].sort((a, b) => a - b).map((i) => DAY_SHORT[i]).join(' '));

/** Morning routines in the morning, evening ones from the evening, the others at any hour. */
export const routineNow = (r: RoutineLike, hour: number): boolean => { const w = whenOf(r); return w === 'anytime' || (w === 'morning' ? hour < 14 : hour >= 17); };

export const stepsDone = (routineId: string, day: string, logs: Row<{ routine: string; day: string; done: number[] }>[]): number[] =>
  logs.find((l) => l.data.routine === routineId && l.data.day === day)?.data.done ?? [];
/** The ticks after one tap: a tick is added or taken away, and ticks for steps that no longer exist are dropped. */
export function nextDone(done: number[], i: number, steps: number): number[] {
  const set = new Set(done.filter((x) => x < steps));
  if (set.has(i)) set.delete(i); else if (i >= 0 && i < steps) set.add(i);
  return [...set].sort((a, b) => a - b);
}
export function moveStep<T>(steps: T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir;
  if (i < 0 || j < 0 || i >= steps.length || j >= steps.length) return steps;
  const out = steps.slice();
  [out[i], out[j]] = [out[j]!, out[i]!];
  return out;
}

// ---------------------------------------------------------------- the shelf and the wishlist
export const inRoutines = (productId: string, routines: Row<RoutineLike>[]): Row<RoutineLike>[] => routines.filter((r) => (r.data.steps ?? []).some((s) => s.product === productId));
/** Products she owns that no routine uses: a quiet way to remember what is already here. */
export const notInRoutine = <T extends Row<ProductLike>>(products: T[], routines: Row<RoutineLike>[]): T[] =>
  products.filter((p) => statusOf(p.data) === 'owned' && categoryOf(p.data) !== 'perfume' && inRoutines(p.id, routines).length === 0);
/** What she already owns of the same kind as something on the wishlist ("cleanser" matches "Cleansers"). */
export function similarOwned<T extends Row<ProductLike>>(wish: ProductLike, products: T[]): T[] {
  const k = keyOf(wish.type ?? '');
  if (!k) return [];
  return products.filter((p) => statusOf(p.data) === 'owned' && keyOf(p.data.type ?? '') === k);
}
export const wishTotal = (products: Row<ProductLike>[]): { total: number; priced: number; count: number } => {
  const wishes = products.filter((p) => statusOf(p.data) === 'wish');
  const priced = wishes.filter((p) => typeof p.data.price === 'number');
  return { total: Math.round(priced.reduce((s, p) => s + (p.data.price as number), 0) * 100) / 100, priced: priced.length, count: wishes.length };
};
/** "12,50 €" the French way. */
export const euros = (n: number): string => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n);
/** Reads "12,5", "12.50" or "12 €"; null when it is not a price. */
export function parsePrice(s: string): number | null | undefined {
  const t = s.replace(/€/g, '').replace(/\s+/g, '').replace(',', '.');
  if (!t) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return undefined;
  const n = Number(t);
  return n <= 100000 ? n : undefined;
}
export const todayWeekday = (todayIso: string): number => weekdayIndex(todayIso);
