// The Library: pure logic for books, manga, anime, series, films and her own categories.
// Nothing here scores, ranks her or sets a goal. It only sorts, filters and counts what she has typed.

export const KINDS = ['book', 'manga', 'anime', 'tv', 'film'] as const;
export type BuiltInKind = (typeof KINDS)[number];

export const KIND_LABEL: Record<BuiltInKind, string> = { book: 'Book', manga: 'Manga', anime: 'Anime', tv: 'Series', film: 'Film' };
export const KIND_PLURAL: Record<BuiltInKind, string> = { book: 'Books', manga: 'Manga', anime: 'Anime', tv: 'Series', film: 'Films' };
/** What a kind counts by default. A film has no progress to count. */
const KIND_UNIT: Record<BuiltInKind, string> = { book: 'pages', manga: 'chapters', anime: 'episodes', tv: 'episodes', film: '' };

export const STATUSES = ['want', 'doing', 'done', 'paused', 'dropped'] as const;
export type Status = (typeof STATUSES)[number];

export const VIEWS = ['shelf', 'spines', 'gallery', 'tapes', 'posters', 'list', 'table'] as const;
export type View = (typeof VIEWS)[number];
export const VIEW_LABEL: Record<View, string> = {
  shelf: 'Bookshelf',
  spines: 'Spines',
  gallery: 'Covers',
  tapes: 'Tapes',
  posters: 'Posters',
  list: 'List',
  table: 'Table'
};

export const FILTERS = ['all', 'doing', 'want', 'done', 'paused', 'dropped', 'again', 'favourite'] as const;
export type FilterKey = (typeof FILTERS)[number];
export const FILTER_LABEL: Record<FilterKey, string> = {
  all: 'All',
  doing: 'Currently',
  want: 'Wishlist',
  done: 'Finished',
  paused: 'Paused',
  dropped: 'Dropped',
  again: 'Again',
  favourite: 'Favourites'
};

export const SORTS = ['recent', 'title', 'rating', 'creator', 'year', 'finished'] as const;
export type SortKey = (typeof SORTS)[number];
export const SORT_LABEL: Record<SortKey, string> = {
  recent: 'Recently added',
  title: 'Title',
  rating: 'Rating',
  creator: 'Creator',
  year: 'Year',
  finished: 'Date finished'
};

export interface MediaData {
  title: string;
  kind?: string;
  creator?: string;
  year?: number | null;
  tags?: string[];
  status?: Status;
  unit?: string;
  current?: number | null;
  total?: number | null;
  season?: number | null;
  rating?: number | null;
  review?: string;
  started?: string | null;
  finished?: string | null;
  favourite?: boolean;
  again?: boolean;
  why?: string;
  where?: string;
  link?: string;
  characters?: string[];
  cover?: string | null;
}
export interface MediaRec {
  id: string;
  created_at: string;
  updated_at?: string;
  deleted_at?: string | null;
  data: MediaData;
}

/** Kinds are stored as lowercase words: "Light novel" and "light novel" are the same category. */
export const normKind = (k: string | undefined | null): string => (k ?? '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 40) || 'book';
export const isBuiltIn = (k: string): k is BuiltInKind => (KINDS as readonly string[]).includes(k);
export const kindOf = (m: { data: MediaData }): string => normKind(m.data.kind);
const capital = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
export const kindLabel = (k: string): string => (isBuiltIn(k) ? KIND_LABEL[k] : capital(k));
export const kindPlural = (k: string): string => (isBuiltIn(k) ? KIND_PLURAL[k] : capital(k));
export const defaultUnit = (k: string): string => (isBuiltIn(k) ? KIND_UNIT[k] : '');
/** Things she reads rather than watches. Her own categories count as neither, so they get neutral words. */
export const isReading = (k: string) => k === 'book' || k === 'manga';
export const isScreen = (k: string) => k === 'anime' || k === 'tv' || k === 'film';
export const unitOf = (m: { data: MediaData }): string => (m.data.unit ?? defaultUnit(kindOf(m))).trim();

export function statusLabel(kind: string, s: Status): string {
  if (s === 'want') return 'Wishlist';
  if (s === 'done') return 'Finished';
  if (s === 'paused') return 'Paused';
  if (s === 'dropped') return 'Dropped';
  return isReading(kind) ? 'Reading' : isScreen(kind) ? 'Watching' : 'In progress';
}
export const statusOf = (m: { data: MediaData }): Status => (STATUSES as readonly string[]).includes(m.data.status as string) ? (m.data.status as Status) : 'want';

/** pages → page, episodes → episode. A unit she typed in another form is left alone. */
export const unitSingular = (u: string): string => (/s$/i.test(u) && u.length > 2 ? u.slice(0, -1) : u);

/** "S2 · ep 5 / 12", "p. 120 / 320", "ch. 15". Empty when nothing is counted. */
export function progressText(m: { data: MediaData }): string {
  const { current, total, season } = m.data;
  const u = unitOf(m);
  const short = u === 'pages' ? 'p.' : u === 'chapters' ? 'ch.' : u === 'volumes' ? 'vol.' : u === 'episodes' ? 'ep' : u;
  const bits: string[] = [];
  if (season) bits.push(`S${season}`);
  if (current != null || total != null) {
    const c = current ?? 0;
    bits.push((total != null && total > 0 ? `${short} ${c} / ${total}` : `${short} ${c}`).trim());
  }
  return bits.join(' · ');
}
/** 0..1 when both numbers are known, else null. */
export function progressFraction(m: { data: MediaData }): number | null {
  const { current, total } = m.data;
  if (current == null || !total || total <= 0) return null;
  return Math.max(0, Math.min(1, current / total));
}

/** Patch for "one more" (page, chapter, episode). Reaching the total finishes it, and that can be undone. */
export function bump(m: { data: MediaData }, today: string, by = 1): { patch: Record<string, unknown>; finished: boolean } {
  const total = m.data.total ?? null;
  let next = (m.data.current ?? 0) + by;
  if (next < 0) next = 0;
  if (total != null && total > 0 && next > total) next = total;
  const patch: Record<string, unknown> = { current: next };
  if (statusOf(m) === 'want' || statusOf(m) === 'paused' || statusOf(m) === 'dropped') {
    patch.status = 'doing';
    if (!m.data.started) patch.started = today;
  }
  if (!m.data.started && !patch.started) patch.started = today;
  let finished = false;
  if (total != null && total > 0 && next >= total) {
    patch.status = 'done';
    if (!m.data.finished) patch.finished = today;
    finished = true;
  }
  return { patch, finished };
}

/** Episodes, chapters and volumes are counted one at a time. Pages are not: she sets the page she is on. */
export const canTick = (unit: string): boolean => !!unit.trim() && !/^pages?$/i.test(unit.trim());

/** Patch for "I am on page n": the same rules as counting one more (it starts the item, and reaching the end finishes it). */
export function setProgress(m: { data: MediaData }, today: string, to: number): { patch: Record<string, unknown>; finished: boolean } {
  return bump(m, today, Math.max(0, Math.floor(to)) - (m.data.current ?? 0));
}

/** The two progress boxes are named after what is being counted. */
export function progressLabels(unit: string): { now: string; total: string } {
  const u = unit.trim().toLowerCase();
  if (!u) return { now: 'Now', total: 'Of' };
  const one = unitSingular(u);
  return { now: `On ${one}`, total: `${capital(u)} in all` };
}

/** Patch when she changes the status: dates are filled in only when they are empty, and nothing is ever erased. */
export function statusPatch(m: { data: MediaData }, to: Status, today: string): Record<string, unknown> {
  const patch: Record<string, unknown> = { status: to };
  if (to === 'doing' && !m.data.started) patch.started = today;
  if (to === 'done') {
    if (!m.data.finished) patch.finished = today;
    if (!m.data.started) patch.started = m.data.finished ?? today;
  }
  return patch;
}

export interface Query {
  filter: FilterKey;
  kind: string; // '' = every kind
  q: string;
  sort: SortKey;
}
export const DEFAULT_QUERY: Query = { filter: 'all', kind: '', q: '', sort: 'recent' };

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function matchesFilter(m: { data: MediaData }, f: FilterKey): boolean {
  if (f === 'all') return true;
  if (f === 'again') return !!m.data.again;
  if (f === 'favourite') return !!m.data.favourite;
  return statusOf(m) === f;
}
export function matchesText(m: { data: MediaData }, q: string): boolean {
  const s = norm(q.trim());
  if (!s) return true;
  const d = m.data;
  return norm([d.title, d.creator, d.why, d.where, (d.tags ?? []).join(' '), (d.characters ?? []).join(' ')].filter(Boolean).join(' ')).includes(s);
}

const cmpText = (a: string, b: string) => norm(a).localeCompare(norm(b), 'en');
/** Missing values sort last whatever the direction. */
function byNullable<T>(va: T | null | undefined, vb: T | null | undefined, cmp: (a: T, b: T) => number): number {
  if (va == null && vb == null) return 0;
  if (va == null) return 1;
  if (vb == null) return -1;
  return cmp(va, vb);
}

export function sortMedia<T extends MediaRec>(items: T[], key: SortKey): T[] {
  const out = [...items];
  const title = (a: T, b: T) => cmpText(a.data.title, b.data.title);
  out.sort((a, b) => {
    let c = 0;
    if (key === 'title') c = title(a, b);
    else if (key === 'rating') c = byNullable(a.data.rating, b.data.rating, (x, y) => y - x);
    else if (key === 'creator') c = byNullable(a.data.creator?.trim() || null, b.data.creator?.trim() || null, cmpText);
    else if (key === 'year') c = byNullable(a.data.year, b.data.year, (x, y) => y - x);
    else if (key === 'finished') c = byNullable(a.data.finished, b.data.finished, (x, y) => (x < y ? 1 : x > y ? -1 : 0));
    else c = a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0;
    return c !== 0 ? c : title(a, b);
  });
  return out;
}

export function applyQuery<T extends MediaRec>(items: T[], q: Query): T[] {
  const kept = items.filter((m) => !m.deleted_at && matchesFilter(m, q.filter) && (!q.kind || kindOf(m) === q.kind) && matchesText(m, q.q));
  return sortMedia(kept, q.sort);
}

/** How many items each filter would show, so the chips can say so. Counts follow the kind and the search, not the filter itself. */
export function filterCounts(items: MediaRec[], q: Pick<Query, 'kind' | 'q'>): Record<FilterKey, number> {
  const base = items.filter((m) => !m.deleted_at && (!q.kind || kindOf(m) === q.kind) && matchesText(m, q.q));
  const out = {} as Record<FilterKey, number>;
  for (const f of FILTERS) out[f] = base.filter((m) => matchesFilter(m, f)).length;
  return out;
}

/** Built-in kinds first (always offered), then her own categories in the order they were first used. */
export function kindsInUse(items: MediaRec[]): string[] {
  const extra: string[] = [];
  for (const m of [...items].sort((a, b) => (a.created_at < b.created_at ? -1 : 1))) {
    const k = kindOf(m);
    if (!isBuiltIn(k) && !extra.includes(k)) extra.push(k);
  }
  return [...KINDS, ...extra];
}

/** 2026-03-14 as 14/03/2026, the way dates are written here. */
export const dateFr = (iso?: string | null): string => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

/** One shelf per kind: built-in kinds first, then her own in the order she started using them. Order inside a shelf is kept. */
export function groupByKind<T extends MediaRec>(items: T[]): { kind: string; items: T[] }[] {
  const by = new Map<string, T[]>();
  for (const m of items) {
    const k = kindOf(m);
    const list = by.get(k);
    if (list) list.push(m); else by.set(k, [m]);
  }
  return kindsInUse(items).filter((k) => by.has(k)).map((k) => ({ kind: k, items: by.get(k)! }));
}

/** Comma- or line-separated words into a clean list: trimmed, no empties, no repeats (ignoring case). */
export function parseList(text: string, max = 40, each = 60): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[,\n;]/)) {
    const v = raw.trim().replace(/\s+/g, ' ').slice(0, each);
    if (!v || seen.has(v.toLowerCase())) continue;
    seen.add(v.toLowerCase());
    out.push(v);
    if (out.length >= max) break;
  }
  return out;
}

/** Whole numbers only. Empty or nonsense gives null, never zero. */
export function parseCount(text: string, max = 1000000): number | null {
  const s = text.trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return n > max ? max : n;
}

/** A steady colour for a title, so a cover made of letters looks the same every time. Hue 0..359. */
export function hueOf(title: string): number {
  let h = 7;
  for (const c of title.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 360;
}
/** Deep, muted background and a pale ink. The pair always has far more than 4.5:1 contrast (checked in the tests). */
export function coverColours(title: string): { bg: string; ink: string; edge: string } {
  const h = hueOf(title);
  return { bg: `hsl(${h} 32% 24%)`, ink: '#f6efe2', edge: `hsl(${h} 30% 15%)` };
}

// ---- collections (her own shelves) ----
export const IN_LIST = 'in-list';
interface LinkRec { id: string; deleted_at?: string | null; data: { from: string; to: string; rel: string } }

/** Ids of the things on a list. */
export function memberIds(listId: string, links: LinkRec[]): string[] {
  return links.filter((l) => !l.deleted_at && l.data.rel === IN_LIST && l.data.to === listId).map((l) => l.data.from);
}
/** Ids of the lists a thing is on. */
export function listIdsOf(mediaId: string, links: LinkRec[]): string[] {
  return links.filter((l) => !l.deleted_at && l.data.rel === IN_LIST && l.data.from === mediaId).map((l) => l.data.to);
}
export const linkOf = (mediaId: string, listId: string, links: LinkRec[]): LinkRec | undefined =>
  links.find((l) => !l.deleted_at && l.data.rel === IN_LIST && l.data.from === mediaId && l.data.to === listId);

// ---- the year in review ----
export interface YearSummary {
  year: number;
  total: number;
  byKind: { kind: string; count: number }[];
  finished: MediaRec[]; // newest first
  favourites: MediaRec[];
}
/** Years in which something was finished, newest first. Dates are the day she typed or ticked, never worked out. */
export function yearsWithFinished(items: MediaRec[]): number[] {
  const ys = new Set<number>();
  for (const m of items) if (!m.deleted_at && statusOf(m) === 'done' && m.data.finished && /^\d{4}/.test(m.data.finished)) ys.add(Number(m.data.finished.slice(0, 4)));
  return [...ys].sort((a, b) => b - a);
}
export function yearSummary(items: MediaRec[], year: number): YearSummary {
  const done = items.filter((m) => !m.deleted_at && statusOf(m) === 'done' && m.data.finished?.startsWith(String(year)));
  const finished = sortMedia(done, 'finished');
  const counts = new Map<string, number>();
  for (const m of done) counts.set(kindOf(m), (counts.get(kindOf(m)) ?? 0) + 1);
  const order = kindsInUse(items);
  const byKind = [...counts.entries()].map(([kind, count]) => ({ kind, count })).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  return { year, total: done.length, byKind, finished, favourites: finished.filter((m) => m.data.favourite) };
}

/** Short text for a card: creator and year, as she typed them. */
export function byline(m: { data: MediaData }): string {
  return [m.data.creator?.trim(), m.data.year ? String(m.data.year) : ''].filter(Boolean).join(' · ');
}

/** The "currently" strip: things in progress, the most recently touched first. */
export function currently<T extends MediaRec>(items: T[]): T[] {
  return items
    .filter((m) => !m.deleted_at && statusOf(m) === 'doing')
    .sort((a, b) => ((a.updated_at ?? a.created_at) < (b.updated_at ?? b.created_at) ? 1 : -1));
}

/** The words for a note that a Library item inspired. Only what she typed about it. */
export function ideaText(m: { data: MediaData }): string {
  return `Inspired by ${m.data.title}${m.data.creator ? `, ${m.data.creator}` : ''}\n`;
}
