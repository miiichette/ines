// The Private Garden: pure logic for journal pages, good things and intentions.
// Nothing here counts days, keeps a streak or compares one day with another. It only answers "which of these is current?".

export const MOODS = ['low', 'okay', 'good'] as const;
export type Mood = (typeof MOODS)[number];
export const MOOD_LABEL: Record<Mood, string> = { low: 'Low', okay: 'Okay', good: 'Good' };

export const SPANS = ['day', 'week', 'season'] as const;
export type Span = (typeof SPANS)[number];

export const PROMPTS = [
  'What was one small good thing today?',
  'What is taking up room in your head?',
  'What do you want to remember about today?',
  'What would be kind to do for yourself tonight?',
  'Write about anything. Nothing needs a point.'
];

const utc = (iso: string) => new Date(`${iso}T12:00:00Z`);
const isoOf = (d: Date) => d.toISOString().slice(0, 10);

/** The Monday of the week that contains `iso` (weeks start on Monday). */
export function weekStart(iso: string): string {
  const d = utc(iso);
  const back = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - back);
  return isoOf(d);
}

const SEASONS = ['winter', 'spring', 'summer', 'autumn'] as const;
/** Meteorological seasons in the northern hemisphere (winter is December to February, and belongs to the year it starts in). */
export function seasonOf(iso: string): { key: string; name: string } {
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7));
  const idx = m === 12 || m <= 2 ? 0 : m <= 5 ? 1 : m <= 8 ? 2 : 3;
  const year = idx === 0 && m <= 2 ? y - 1 : y;
  const name = idx === 0 ? `winter ${year}–${String(year + 1).slice(2)}` : `${SEASONS[idx]} ${year}`;
  return { key: `${year}-${idx}`, name };
}

/** What period an intention set on `iso` belongs to. Two days with the same key share an intention's period. */
export function periodKey(span: Span, iso: string): string {
  return span === 'day' ? iso : span === 'week' ? weekStart(iso) : seasonOf(iso).key;
}

export interface IntentionLike { id: string; created_at: string; data: { text: string; span: Span; from: string } }

export const isCurrent = (i: IntentionLike, today: string) => periodKey(i.data.span, i.data.from) === periodKey(i.data.span, today);

/** The newest intention still in its day, week or season. Older ones are not removed, only no longer current. */
export function currentIntentions<T extends IntentionLike>(list: readonly T[], today: string): Record<Span, T | null> {
  const out: Record<Span, T | null> = { day: null, week: null, season: null };
  const newest = [...list].sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));
  for (const i of newest) if (isCurrent(i, today) && !out[i.data.span]) out[i.data.span] = i;
  return out;
}

/** Intentions whose time has passed, newest first. */
export function pastIntentions<T extends IntentionLike>(list: readonly T[], today: string): T[] {
  return list
    .filter((i) => !isCurrent(i, today) && i.data.from <= today)
    .sort((a, b) => (a.data.from < b.data.from ? 1 : a.data.from > b.data.from ? -1 : a.created_at < b.created_at ? 1 : -1));
}

/** Everything except what is shown as current, newest set first: shadowed and finished intentions both stay findable. */
export function earlierIntentions<T extends IntentionLike>(list: readonly T[], today: string): T[] {
  const shown = new Set(Object.values(currentIntentions(list, today)).filter(Boolean).map((i) => i!.id));
  return list
    .filter((i) => !shown.has(i.id) && i.data.from <= today)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));
}

/** Intentions set for a day that has not come yet (the evening step writes tomorrow's). They show on their own day. */
export function waitingIntentions<T extends IntentionLike>(list: readonly T[], today: string): T[] {
  return list.filter((i) => i.data.from > today).sort((a, b) => (a.data.from < b.data.from ? -1 : a.data.from > b.data.from ? 1 : 0));
}

export const SPAN_LABEL: Record<Span, string> = { day: 'Today', week: 'This week', season: 'This season' };
export const spanWhen = (i: IntentionLike) =>
  i.data.span === 'day' ? i.data.from : i.data.span === 'week' ? `week of ${weekStart(i.data.from)}` : seasonOf(i.data.from).name;

/** Pages written on this calendar day (month and day) in an earlier year. */
export function sameDayEarlier<T extends { data: { day: string } }>(list: readonly T[], today: string): T[] {
  const md = today.slice(5);
  return list.filter((p) => p.data.day.slice(5) === md && p.data.day < today).sort((a, b) => (a.data.day < b.data.day ? 1 : -1));
}

/** The page for a day: the newest one written on it. */
export function pageOfDay<T extends { created_at: string; data: { day: string } }>(list: readonly T[], day: string): T | null {
  const mine = list.filter((p) => p.data.day === day).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return mine[0] ?? null;
}

/** A short plain-text look at a page, for search and lists. */
export function snippet(text: string, max = 90): string {
  const one = text.replace(/\s+/g, ' ').trim();
  return one.length <= max ? one : `${one.slice(0, max - 1).trimEnd()}…`;
}

// ---- seeds: things she wants to grow ----
export const STAGES = ['seed', 'sprouting', 'bloom', 'resting'] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABEL: Record<Stage, string> = { seed: 'Seed', sprouting: 'Sprouting', bloom: 'In bloom', resting: 'Resting' };
export const STAGE_NOTE: Record<Stage, string> = {
  seed: 'Just an idea',
  sprouting: 'You have taken a first step',
  bloom: 'You have it, or you did it',
  resting: 'Let go of, for now or for good'
};
/** The one gentle forward move on each card. Any stage can also be chosen directly when editing. */
export const NEXT_STAGE: Record<Stage, { to: Stage; label: string }> = {
  seed: { to: 'sprouting', label: 'Water it' },
  sprouting: { to: 'bloom', label: 'It bloomed' },
  bloom: { to: 'resting', label: 'Let it rest' },
  resting: { to: 'seed', label: 'Wake it up' }
};
export const stageOf = (s: { data: { stage?: string } }): Stage => ((STAGES as readonly string[]).includes(s.data.stage ?? '') ? (s.data.stage as Stage) : 'seed');

/** Seeds grouped by stage, newest first. A seed with an unknown stage counts as a plain seed rather than disappearing. */
export function seedsByStage<T extends { created_at: string; data: { stage?: string } }>(list: readonly T[]): Record<Stage, T[]> {
  const out: Record<Stage, T[]> = { seed: [], sprouting: [], bloom: [], resting: [] };
  for (const s of [...list].sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0))) out[stageOf(s)].push(s);
  return out;
}

/** The tasks planted as first steps of a seed, oldest first. A step that was deleted simply is not listed. */
export function linkedSteps<T extends { deleted_at?: string | null }>(
  seedId: string,
  links: readonly { created_at?: string; data: { from: string; to: string; rel: string } }[],
  byId: (id: string) => T | undefined
): T[] {
  const mine = links.filter((l) => l.data.from === seedId && l.data.rel === 'seed-step').sort((a, b) => ((a.created_at ?? '') < (b.created_at ?? '') ? -1 : 1));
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

// ---- letters to her future self ----
export type LetterState = 'draft' | 'sealed' | 'opened';
export type LetterStatus = 'draft' | 'sealed' | 'ready' | 'opened';
export interface LetterLike { id: string; created_at: string; data: { state?: string; open_on?: string | null; opened_on?: string | null } }

/** `ready` means sealed and its day has come. A letter with no valid state counts as a draft, so nothing is ever hidden by mistake. */
export function letterStatus(l: LetterLike, today: string): LetterStatus {
  if (l.data.state === 'opened') return 'opened';
  if (l.data.state === 'sealed') return l.data.open_on && l.data.open_on <= today ? 'ready' : l.data.open_on ? 'sealed' : 'draft';
  return 'draft';
}

/** A letter can only be sealed with some words and a date after today. Returns the problem in plain words, or null. */
export function sealProblem(body: string, openOn: string | null | undefined, today: string): string | null {
  if (!body.trim()) return 'Write something in the letter first.';
  if (!openOn) return 'Choose the day it should open.';
  if (openOn <= today) return 'Choose a day after today. A letter that opens now would not be sealed.';
  return null;
}

export function letterGroups<T extends LetterLike>(list: readonly T[], today: string) {
  const g = { ready: [] as T[], sealed: [] as T[], drafts: [] as T[], opened: [] as T[] };
  for (const l of list) {
    const s = letterStatus(l, today);
    (s === 'ready' ? g.ready : s === 'sealed' ? g.sealed : s === 'opened' ? g.opened : g.drafts).push(l);
  }
  g.ready.sort((a, b) => ((a.data.open_on ?? '') < (b.data.open_on ?? '') ? -1 : 1));
  g.sealed.sort((a, b) => ((a.data.open_on ?? '') < (b.data.open_on ?? '') ? -1 : 1));
  g.opened.sort((a, b) => ((a.data.opened_on ?? '') < (b.data.opened_on ?? '') ? 1 : -1));
  g.drafts.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return g;
}

// ---- closing the day ----
export interface ClosingInput { openTasks: number; good: string; tomorrow: string; take: { open: boolean; good: boolean; tomorrow: boolean } }

/** The lines the evening step writes on today's page: only what she ticked, and nothing for an empty box. */
export function closingLines(c: ClosingInput): string[] {
  const out: string[] = [];
  if (c.take.open) out.push(c.openTasks === 0 ? 'Nothing is waiting for today.' : `Set down for tonight: ${c.openTasks} open ${c.openTasks === 1 ? 'task, left where it is' : 'tasks, left where they are'}.`);
  if (c.take.good && c.good.trim()) out.push(`One good thing: ${c.good.trim()}`);
  if (c.take.tomorrow && c.tomorrow.trim()) out.push(`Tomorrow, first: ${c.tomorrow.trim()}`);
  return out;
}

/** Adds the closing lines under what she already wrote. Nothing she wrote is changed or removed. */
export function appendClosing(existing: string, lines: string[]): string {
  if (!lines.length) return existing;
  const block = `Closing the day\n${lines.join('\n')}`;
  const base = existing.replace(/\s+$/, '');
  return base ? `${base}\n\n${block}` : block;
}

// ---- looking back: one month of her own words, side by side ----
export const isMonth = (s: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export const monthOf = (iso: string) => iso.slice(0, 7);
export function shiftMonth(ym: string, n: number): string {
  const total = Number(ym.slice(0, 4)) * 12 + (Number(ym.slice(5, 7)) - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}
const monthFmt = (o: Intl.DateTimeFormatOptions) => (ym: string) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' }).format(new Date(`${ym}-15T12:00:00Z`));
export const monthName = monthFmt({ month: 'long', year: 'numeric' });
export const monthWord = monthFmt({ month: 'long' });

export interface BackData {
  goods: readonly { id: string; created_at: string; data: { day: string; text: string } }[];
  intentions: readonly (IntentionLike & { data: { text: string; span: Span; from: string } })[];
  seeds: readonly { id: string; created_at: string; data: { title: string; stage?: string; moved?: string } }[];
  pages: readonly { id: string; created_at: string; data: { day: string; text: string; mood?: string | null; starred?: boolean } }[];
}

/**
 * What the month page shows. Only data she entered as a short line (good things, intentions, seed titles) is listed,
 * and a journal page can contribute one line only if she starred it. Nothing is scored or compared with another month.
 */
export function lookBack(ym: string, today: string, d: BackData) {
  const goods = d.goods.filter((g) => monthOf(g.data.day) === ym).sort((a, b) => (a.data.day < b.data.day ? -1 : a.data.day > b.data.day ? 1 : a.created_at < b.created_at ? -1 : 1));
  const intentions = d.intentions
    .filter((i) => monthOf(i.data.from) === ym && i.data.from <= today && !isCurrent(i, today))
    .sort((a, b) => (a.data.from < b.data.from ? -1 : a.data.from > b.data.from ? 1 : 0));
  const seeds = d.seeds.filter((s) => !!s.data.moved && monthOf(s.data.moved) === ym).sort((a, b) => ((a.data.moved ?? '') < (b.data.moved ?? '') ? -1 : 1));
  const written = d.pages.filter((p) => monthOf(p.data.day) === ym && (p.data.text.trim() !== '' || !!p.data.mood));
  const starred = written.filter((p) => p.data.starred === true && p.data.text.trim() !== '').sort((a, b) => (a.data.day < b.data.day ? -1 : 1));
  let line: { day: string; text: string } | null = null;
  if (starred.length) {
    const pick = starred[[...ym].reduce((a, c) => a + c.charCodeAt(0), 0) % starred.length]!;
    const first = pick.data.text.split('\n').map((x) => x.trim()).find((x) => x !== '') ?? '';
    line = { day: pick.data.day, text: snippet(first, 220) };
  }
  return { goods, intentions, seeds, line, numbers: { pages: written.length, goods: goods.length, seeds: seeds.length }, empty: !goods.length && !intentions.length && !seeds.length && !line };
}

export interface GardenPrefs { search: boolean; todayIntention: boolean; todayGood: boolean; yearAgo: boolean; todayLetter: boolean; closing: boolean; backNumbers: boolean }
export const DEFAULT_GARDEN_PREFS: GardenPrefs = { search: false, todayIntention: false, todayGood: false, yearAgo: false, todayLetter: false, closing: false, backNumbers: false };

/** Whether a journal page may appear in search: only if she allowed everything, or took this page off the "keep out" switch. */
export const pageSearchable = (hideSearch: boolean | undefined, prefs: GardenPrefs) => prefs.search || hideSearch === false;
