// The Home room: rooms of the apartment, what is in them, projects, inspiration images and chores. Pure helpers, no network.
// A room budget only adds up prices she typed, and says how many things have no price. Nothing here guesses a date or an amount.
import { addDaysIso } from './planner';
import { addMonthsIso, euros, parsePrice } from './beauty';

export { euros, parsePrice };

export const ITEM_STATUS = ['have', 'want', 'gone'] as const;
export type ItemStatus = (typeof ITEM_STATUS)[number];
export const ITEM_STATUS_LABEL: Record<ItemStatus, string> = { have: 'Have it', want: 'Want it', gone: 'Gone' };
export const PROJECT_KINDS = ['decorate', 'upcycle', 'repair', 'other'] as const;
export type ProjectKind = (typeof PROJECT_KINDS)[number];
export const PROJECT_KIND_LABEL: Record<ProjectKind, string> = { decorate: 'Decorate', upcycle: 'Upcycle', repair: 'Repair', other: 'Other' };
export const PROJECT_STATUS = ['idea', 'planned', 'doing', 'done'] as const;
export type ProjectStatus = (typeof PROJECT_STATUS)[number];
export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = { idea: 'Idea', planned: 'Planned', doing: 'Doing', done: 'Done' };
export const INSPO_KINDS = ['layout', 'colour', 'furniture', 'decor', 'lighting', 'plants', 'other'] as const;
export type InspoKind = (typeof INSPO_KINDS)[number];
export const INSPO_LABEL: Record<InspoKind, string> = { layout: 'Layout', colour: 'Colour', furniture: 'Furniture', decor: 'Decor', lighting: 'Lighting', plants: 'Plants', other: 'Other' };
export const CHORE_UNITS = ['days', 'weeks', 'months'] as const;
export type ChoreUnit = (typeof CHORE_UNITS)[number];

export const itemStatus = (i: { status?: string }): ItemStatus => (i.status === 'want' || i.status === 'gone' ? i.status : 'have');
export const projectKind = (p: { kind?: string }): ProjectKind => ((PROJECT_KINDS as readonly string[]).includes(p.kind ?? '') ? (p.kind as ProjectKind) : 'decorate');
export const projectStatus = (p: { status?: string }): ProjectStatus => ((PROJECT_STATUS as readonly string[]).includes(p.status ?? '') ? (p.status as ProjectStatus) : 'idea');
export const inspoKind = (i: { kind?: string }): InspoKind => ((INSPO_KINDS as readonly string[]).includes(i.kind ?? '') ? (i.kind as InspoKind) : 'other');
export const choreUnit = (c: { unit?: string }): ChoreUnit => (c.unit === 'days' || c.unit === 'months' ? c.unit : 'weeks');

/** A size in centimetres typed by hand: "120", "120,5" (rounded), empty = none, anything else = undefined (refused). */
export function parseCm(s: string): number | null | undefined {
  const t = s.trim().replace(/\s*cm$/i, '').replace(',', '.');
  if (!t) return null;
  if (!/^\d+(\.\d+)?$/.test(t)) return undefined;
  const n = Math.round(Number(t));
  return n >= 1 && n <= 10000 ? n : undefined;
}

type Dims = { width?: number | null; length?: number | null; depth?: number | null; height?: number | null };
/** "Width 120 cm · Depth 60 cm · Height 75 cm", leaving out what she did not write. `third` is the name of the middle size. */
export function sizeText(d: Dims, third: 'Length' | 'Depth' = 'Depth'): string {
  const mid = third === 'Length' ? d.length : d.depth;
  return [['Width', d.width], [third, mid], ['Height', d.height]].filter(([, v]) => typeof v === 'number').map(([k, v]) => `${k} ${v} cm`).join(' · ');
}

// ---------------------------------------------------------------- money
type Priced = { id?: string; data: { status?: string; price?: number | null; space?: string | null; project?: string | null } };
export interface Spend { spent: number; planned: number; unpriced: number; left: number | null }
function spend(items: Priced[], budget: number | null | undefined): Spend {
  let spent = 0, planned = 0, unpriced = 0;
  for (const i of items) {
    const st = itemStatus(i.data);
    if (st === 'gone') continue;
    const p = i.data.price;
    if (typeof p !== 'number') { if (st === 'want') unpriced++; continue; }
    if (st === 'have') spent += p; else planned += p;
  }
  const r = (n: number) => Math.round(n * 100) / 100;
  return { spent: r(spent), planned: r(planned), unpriced, left: typeof budget === 'number' ? r(budget - spent - planned) : null };
}
/** What a room has cost so far, what is still planned, and what is left of the budget she typed. Only prices she wrote are added. */
export const roomSpend = (spaceId: string, budget: number | null | undefined, items: Priced[]): Spend => spend(items.filter((i) => i.data.space === spaceId), budget);
export const projectSpend = (projectId: string, budget: number | null | undefined, items: Priced[]): Spend => spend(items.filter((i) => i.data.project === projectId), budget);
export function spendText(s: Spend, budget: number | null | undefined): string {
  const parts: string[] = [];
  if (typeof budget === 'number') parts.push(`Budget ${euros(budget)}`);
  if (s.spent) parts.push(`spent ${euros(s.spent)}`);
  if (s.planned) parts.push(`planned ${euros(s.planned)}`);
  if (s.left !== null) parts.push(s.left >= 0 ? `${euros(s.left)} left` : `${euros(-s.left)} over`);
  return parts.join(', ');
}

// ---------------------------------------------------------------- chores
/** The day after a chore was done, plus its interval. A chore never done has no next day: it is simply not done yet. */
export function choreNext(c: { last?: string | null; every?: number; unit?: string }): string | null {
  if (!c.last) return null;
  const n = Math.max(1, c.every ?? 1);
  const u = choreUnit(c);
  return u === 'months' ? addMonthsIso(c.last, n) : addDaysIso(c.last, u === 'weeks' ? n * 7 : n);
}
export interface ChoreState { state: 'new' | 'due' | 'later'; next: string | null; days: number }
const diff = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
export function choreState(c: { last?: string | null; every?: number; unit?: string }, todayIso: string): ChoreState {
  const next = choreNext(c);
  if (!next) return { state: 'new', next: null, days: 0 };
  const days = diff(todayIso, next);
  return { state: days <= 0 ? 'due' : 'later', next, days };
}
const fr = (iso: string) => iso.split('-').reverse().join('/');
export function choreText(s: ChoreState): string {
  if (s.state === 'new') return 'Not done yet';
  if (s.days < 0) return `Due ${fr(s.next!)} (passed)`;
  if (s.days === 0) return 'Due today';
  if (s.days === 1) return 'Due tomorrow';
  if (s.days <= 14) return `Due in ${s.days} days`;
  return `Due ${fr(s.next!)}`;
}
export const choreEvery = (c: { every?: number; unit?: string }): string => { const n = c.every ?? 1; const u = choreUnit(c); return n === 1 ? `Every ${u.slice(0, -1)}` : `Every ${n} ${u}`; };
/** Chores that can be done now: due, or never done, the longest waiting first. */
export function choresDue<T extends { id: string; data: { last?: string | null; every?: number; unit?: string } }>(chores: T[], todayIso: string): T[] {
  return chores
    .map((c) => ({ c, s: choreState(c.data, todayIso) }))
    .filter((x) => x.s.state !== 'later')
    .sort((a, b) => (a.s.next ?? '') < (b.s.next ?? '') ? -1 : (a.s.next ?? '') > (b.s.next ?? '') ? 1 : 0)
    .map((x) => x.c);
}

// ---------------------------------------------------------------- tasks linked to a project
export function linkedTasks<T extends { deleted_at?: string | null }>(
  projectId: string,
  links: readonly { created_at?: string; data: { from: string; to: string; rel: string } }[],
  byId: (id: string) => T | undefined
): T[] {
  const mine = links.filter((l) => l.data.from === projectId && l.data.rel === 'home-task').sort((a, b) => ((a.created_at ?? '') < (b.created_at ?? '') ? -1 : 1));
  const out: T[] = [];
  const seen = new Set<string>();
  for (const l of mine) {
    if (seen.has(l.data.to)) continue;
    seen.add(l.data.to);
    const t = byId(l.data.to);
    if (t && !t.deleted_at) out.push(t);
  }
  return out;
}

// ---------------------------------------------------------------- colours
export const isHex = (s: unknown): s is string => typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s);
export const hexOf = (r: number, g: number, b: number): string => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
/** Black or white writing, whichever is easier to read on this colour. */
export function inkOn(hex: string): '#000000' | '#ffffff' {
  if (!isHex(hex)) return '#000000';
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000000' : '#ffffff';
}
/**
 * The main colours of a picture, from its pixels (RGBA, as a canvas gives them): pixels are grouped into sixteen steps for each
 * channel, the biggest groups win, and a colour too close to one already chosen is skipped. It runs on her device only.
 */
export function dominantColours(px: ArrayLike<number>, n = 5): string[] {
  const groups = new Map<number, { c: number; r: number; g: number; b: number }>();
  for (let i = 0; i + 3 < px.length; i += 4) {
    if ((px[i + 3] as number) < 128) continue;
    const r = px[i] as number, g = px[i + 1] as number, b = px[i + 2] as number;
    const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const e = groups.get(k);
    if (e) { e.c++; e.r += r; e.g += g; e.b += b; } else groups.set(k, { c: 1, r, g, b });
  }
  const chosen: [number, number, number][] = [];
  for (const e of [...groups.values()].sort((a, b) => b.c - a.c)) {
    const col: [number, number, number] = [Math.round(e.r / e.c), Math.round(e.g / e.c), Math.round(e.b / e.c)];
    if (chosen.every((o) => Math.hypot(o[0] - col[0], o[1] - col[1], o[2] - col[2]) >= 48)) chosen.push(col);
    if (chosen.length >= n) break;
  }
  return chosen.map(([r, g, b]) => hexOf(r, g, b));
}
