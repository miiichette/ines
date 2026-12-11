import type { Rec } from './types';

/** Accepts only http(s) addresses. Returns a normalised URL, or null for anything else (javascript:, data:, junk). */
export function safeUrl(input: string | null | undefined): string | null {
  const s = (input ?? '').trim();
  if (!s) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (!u.hostname.includes('.')) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** A friendly guess at what an address points to. Only looks at the text of the address; never fetches it. */
export function guessKind(url: string | null): 'doc' | 'folder' | 'web' {
  if (!url) return 'web';
  try {
    const u = new URL(url);
    if (u.hostname === 'docs.google.com') return 'doc';
    if (u.hostname === 'drive.google.com' && u.pathname.includes('/folders/')) return 'folder';
    if (u.hostname === 'drive.google.com') return 'doc';
  } catch { /* fall through */ }
  return 'web';
}

export const hostOf = (url: string | null | undefined): string => {
  try { return url ? new URL(url).hostname.replace(/^www\./, '') : ''; } catch { return ''; }
};

type Log = Rec & { data: { project: string; date: string; total: number; note?: string } };
export interface Counted { rec: Log; delta: number | null }

/**
 * A project's counts in time order (by date, then by when they were entered), each with its change since the
 * previous count. The first count is a starting point (delta null), not a day of writing.
 * Worked out on the fly, so deleting or back-dating an entry can never leave stale numbers behind.
 */
export function withDeltas(logs: Log[], project: string): Counted[] {
  const mine = logs
    .filter((l) => l.data.project === project)
    .sort((a, b) => (a.data.date < b.data.date ? -1 : a.data.date > b.data.date ? 1 : a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
  return mine.map((rec, i) => ({ rec, delta: i === 0 ? null : rec.data.total - mine[i - 1]!.data.total }));
}

/** The most recent count for a project, or null. */
export function latestLog(logs: Log[], project: string): Log | null {
  const c = withDeltas(logs, project);
  return c.length ? c[c.length - 1]!.rec : null;
}

/** Sum of changes on one date. Counts the dates the person actually wrote; never invents zeros. */
export function wordsOn(logs: Log[], project: string, date: string): number {
  return withDeltas(logs, project).filter((c) => c.rec.data.date === date).reduce((n, c) => n + (c.delta ?? 0), 0);
}

/** Monday of the week containing an ISO date (YYYY-MM-DD). Calendar arithmetic only, so no time-zone drift. */
export function weekStart(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7));
  return dt.toISOString().slice(0, 10);
}

export function wordsInWeek(logs: Log[], project: string, today: string): number {
  const start = weekStart(today);
  return withDeltas(logs, project)
    .filter((c) => c.rec.data.date >= start && c.rec.data.date <= today)
    .reduce((n, c) => n + (c.delta ?? 0), 0);
}

/** New position that puts a chapter at the end of its project. */
export function nextOrder(orders: number[]): number {
  return orders.length ? Math.max(...orders) + 1 : 1;
}

/** Swap a chapter with its neighbour in a list already sorted by `order`. Returns the two changes, or null at the ends. */
export function swapOrder(sorted: { id: string; order: number }[], id: string, dir: -1 | 1): { id: string; order: number }[] | null {
  const i = sorted.findIndex((c) => c.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= sorted.length) return null;
  const a = sorted[i]!, b = sorted[j]!;
  // Equal orders (e.g. from two devices) are separated rather than swapped into the same state.
  if (a.order === b.order) return [{ id: a.id, order: dir === -1 ? b.order - 0.5 : b.order + 0.5 }];
  return [{ id: a.id, order: b.order }, { id: b.id, order: a.order }];
}

export const KIND_LABEL: Record<string, string> = { fanfiction: 'Fanfiction', original: 'Original work', other: 'Other' };
export const STATUS_LABEL: Record<string, string> = { planning: 'Planning', drafting: 'Drafting', revising: 'Revising', resting: 'Resting', finished: 'Finished' };
export const CHAPTER_LABEL: Record<string, string> = { idea: 'Ideas', drafting: 'Drafting', drafted: 'Drafted', revising: 'Revising', done: 'Done' };
export const SHELF_LABEL: Record<string, string> = { doc: 'Google Doc or file', folder: 'Drive folder', pages: 'Apple Pages file (name only)', web: 'Web page', other: 'Other' };

export const THREAD_KIND_LABEL: Record<string, string> = { foreshadow: 'Foreshadowing', plot: 'Plot thread', question: 'Open question' };
export const THREAD_STATUS_LABEL: Record<string, string> = { open: 'Still open', paid: 'Paid off', dropped: 'Set aside' };

export interface ThreadLike { planted?: string | null; payoff?: string | null; status?: string }
export type Dot = { id: string; kind: 'planted' | 'payoff' | 'span' | 'plain' };

/** One dot per chapter in book order: where a thread is planted, where it pays off (only once it has), and the chapters between.
 *  A chapter id that is no longer in the book simply does not appear. */
export function threadTrack(chapterIds: string[], t: ThreadLike): Dot[] {
  const from = t.planted ? chapterIds.indexOf(t.planted) : -1;
  const to = t.status === 'paid' && t.payoff ? chapterIds.indexOf(t.payoff) : -1;
  return chapterIds.map((id, i) => ({
    id,
    kind: i === from ? 'planted' : i === to ? 'payoff' : from >= 0 && to > from && i > from && i < to ? 'span' : 'plain'
  }));
}

/** What a chapter plants and what it pays off. A thread that was set aside no longer counts as paid off. */
export function threadsInChapter<T extends ThreadLike & { id: string }>(threads: T[], chapterId: string): { plants: T[]; pays: T[] } {
  return {
    plants: threads.filter((t) => t.planted === chapterId),
    pays: threads.filter((t) => t.status === 'paid' && t.payoff === chapterId)
  };
}

/** Book order: threads planted earliest first, those not planted in any chapter last (newest first among them). */
export function orderThreads<T extends ThreadLike & { created_at: string }>(threads: T[], chapterIds: string[]): T[] {
  const pos = (t: T) => { const i = t.planted ? chapterIds.indexOf(t.planted) : -1; return i < 0 ? Number.MAX_SAFE_INTEGER : i; };
  return threads.slice().sort((a, b) => pos(a) - pos(b) || (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));
}

export interface EventLike { arc?: string | null; side: string; order: number; aware?: string[]; created_at: string }

/** The events of one arc on one side, in order. `arcId` null means "not placed": no arc, or an arc that is no longer in the book.
 *  `person` limits the list to events that character is aware of; 'all' shows everything. */
export function eventsIn<T extends EventLike>(events: T[], arcId: string | null, side: 'canon' | 'mine', arcIds: string[], person = 'all'): T[] {
  return events
    .filter((e) => e.side === side)
    .filter((e) => (arcId === null ? !e.arc || !arcIds.includes(e.arc) : e.arc === arcId))
    .filter((e) => person === 'all' || (e.aware ?? []).includes(person))
    .sort((a, b) => a.order - b.order || (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
}

/** Arcs after the one the story has reached. If none is chosen, or it no longer exists, nothing counts as later. */
export function laterArcs(arcIds: string[], reached: string | null | undefined): Set<string> {
  const i = reached ? arcIds.indexOf(reached) : -1;
  return new Set(i < 0 ? [] : arcIds.slice(i + 1));
}

