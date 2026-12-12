// The Study: administrative cases. Pure helpers, no network. The app never works out a deadline, a required document or an
// entitlement: every date and every list here was typed (or pasted) by the owner from a letter or an official page.

export type Turn = 'me' | 'them' | 'done';
export type DocState = 'not' | 'have' | 'sent';

export const TURN_LABEL: Record<Turn, string> = { me: 'My move', them: 'Waiting on them', done: 'Done' };
export const DOC_LABEL: Record<DocState, string> = { not: 'Not yet', have: 'Have it', sent: 'Sent' };
export const NEXT_DOC: Record<DocState, DocState> = { not: 'have', have: 'sent', sent: 'not' };
export const NOTE_KIND_LABEL = { in: 'Received', out: 'Sent', call: 'Call or visit' } as const;
export const ORGS = ['CAF', 'MDPH / RQTH / AAH', 'France Travail', 'CPAM / health insurance', 'Taxes', 'Banking', 'Banque de France', 'Micro-entreprise', 'Housing', 'Employment'];
export const STAGES = ['To start', 'Preparing', 'Sent', 'Waiting', 'Needs a reply', 'Decided'];

export interface CaseLike {
  org?: string; subject?: string; turn?: string; next?: string;
  next_due?: string | null; ask_again?: string | null; deadline?: string | null;
}
type Row<T> = { id: string; created_at: string; updated_at?: string; data: T };

export const caseTitle = (d: CaseLike) => (d.subject ?? '').trim() || (d.org ?? '').trim() || 'A case';
export const turnOf = (d: CaseLike): Turn => (d.turn === 'them' || d.turn === 'done' ? d.turn : 'me');

/** Whole calendar days from one ISO date to another (positive when `to` is later). Pure date arithmetic, no time zones. */
export function daysBetween(fromIso: string, toIso: string): number {
  const f = fromIso.split('-').map(Number) as [number, number, number];
  const t = toIso.split('-').map(Number) as [number, number, number];
  return Math.round((Date.UTC(t[0], t[1] - 1, t[2]) - Date.UTC(f[0], f[1] - 1, f[2])) / 86400000);
}

/** "today", "tomorrow", "in 5 days", "yesterday", "3 days ago". Neutral wording: a past date is just a date that has passed. */
export function whenText(iso: string | null | undefined, todayIso: string): string {
  if (!iso) return '';
  const n = daysBetween(todayIso, iso);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}

/** 15 Jan 2027, in the way the rest of the app writes dates. */
export function niceDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(Date.UTC(y, m - 1, d)));
}

const earliest = (d: CaseLike) => [d.deadline, d.next_due].filter((x): x is string => !!x).sort()[0] ?? '9999-12-31';

/** The Study's three groups. My move: nearest date first. Waiting: the date to ask again first. Done: most recently touched first. */
export function groupCases<T extends CaseLike>(rows: Row<T>[]): Record<Turn, Row<T>[]> {
  const g: Record<Turn, Row<T>[]> = { me: [], them: [], done: [] };
  for (const r of rows) g[turnOf(r.data)].push(r);
  const byNew = (a: Row<T>, b: Row<T>) => ((b.updated_at ?? b.created_at) > (a.updated_at ?? a.created_at) ? 1 : -1);
  g.me.sort((a, b) => (earliest(a.data) < earliest(b.data) ? -1 : earliest(a.data) > earliest(b.data) ? 1 : byNew(a, b)));
  g.them.sort((a, b) => {
    const x = a.data.ask_again ?? '9999-12-31', y = b.data.ask_again ?? '9999-12-31';
    return x < y ? -1 : x > y ? 1 : byNew(a, b);
  });
  g.done.sort(byNew);
  return g;
}

export interface DueItem { key: string; caseId: string; kind: 'ask' | 'next' | 'deadline'; date: string; title: string; text: string }

/** What from the Study belongs on Today. Only what is due: an "ask again" date that has come, a next step whose date has come, or a hard
 *  deadline that is near. Recovery keeps only hard deadlines in view (nothing is changed or postponed: the rest is simply not shown). */
export function dueItems<T extends CaseLike>(rows: Row<T>[], todayIso: string, mode: 'recovery' | 'normal' | 'high'): DueItem[] {
  const horizon = mode === 'recovery' ? 7 : 14;
  const out: DueItem[] = [];
  for (const r of rows) {
    const d = r.data;
    const turn = turnOf(d);
    if (turn === 'done') continue;
    const title = [d.org, d.subject].filter(Boolean).join(' · ') || 'A case';
    if (d.deadline && daysBetween(todayIso, d.deadline) <= horizon) {
      const n = daysBetween(todayIso, d.deadline);
      out.push({ key: `${r.id}-deadline`, caseId: r.id, kind: 'deadline', date: d.deadline, title, text: n < 0 ? `The deadline date has passed (${niceDate(d.deadline)})` : `Deadline ${whenText(d.deadline, todayIso)} (${niceDate(d.deadline)})` });
    }
    if (mode === 'recovery') continue;
    if (turn === 'them' && d.ask_again && d.ask_again <= todayIso) out.push({ key: `${r.id}-ask`, caseId: r.id, kind: 'ask', date: d.ask_again, title, text: 'You wanted to ask again about this' });
    if (turn === 'me' && d.next && d.next_due && d.next_due <= todayIso) out.push({ key: `${r.id}-next`, caseId: r.id, kind: 'next', date: d.next_due, title, text: `Next step: ${d.next}` });
  }
  const rank = { deadline: 0, next: 1, ask: 2 } as const;
  return out.sort((a, b) => rank[a.kind] - rank[b.kind] || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Turn a pasted list into document names: one per line, bullets and numbers stripped, blanks and repeats dropped. */
export function parseDocLines(text: string, max = 100): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const t = raw.trim().replace(/^(?:[-*•·▪◦–—]|\d{1,3}[.)])\s+/, '').replace(/^[☐☑✓✔□■]\s*/, '').trim().slice(0, 300);
    if (!t || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase());
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
}

export function docProgress(docs: { s?: string }[] | undefined): { sent: number; have: number; total: number } {
  const list = docs ?? [];
  return { sent: list.filter((d) => d.s === 'sent').length, have: list.filter((d) => d.s === 'have').length, total: list.length };
}

/** History, newest first; same-day entries keep the order they were added in (latest on top). */
export function sortHistory<R extends { data: { date?: string }; created_at: string }>(notes: R[]): R[] {
  const day = (r: R) => r.data.date ?? '';
  return notes.slice().sort((a, b) => (day(a) < day(b) ? 1 : day(a) > day(b) ? -1 : a.created_at < b.created_at ? 1 : -1));
}

/** The last time something was sent, received or said, for "last contact". */
export function lastContact(notes: { data: { date?: string } }[]): string | null {
  return notes.map((n) => n.data.date).filter((x): x is string => !!x).sort().pop() ?? null;
}

export interface StudyDate { date: string; label: string; room: string; href: string }
/** Dates from the Study to show in the Planner, as read-only reminders. Only dates the owner typed. In Recovery only hard deadlines. */
export function studyDates<T extends CaseLike>(rows: Row<T>[], mode: 'recovery' | 'normal' | 'high'): StudyDate[] {
  const out: StudyDate[] = [];
  for (const r of rows) {
    const d = r.data;
    const turn = turnOf(d);
    if (turn === 'done') continue;
    const title = [d.org, d.subject].filter(Boolean).join(' · ') || 'A case';
    const href = `#study/${r.id}`;
    if (d.deadline) out.push({ date: d.deadline, label: `Deadline: ${title}`, room: 'From the Study', href });
    if (mode === 'recovery') continue;
    if (turn === 'me' && d.next_due) out.push({ date: d.next_due, label: `Do by: ${d.next ? d.next : title}`, room: 'From the Study', href });
    if (turn === 'them' && d.ask_again) out.push({ date: d.ask_again, label: `Ask again: ${title}`, room: 'From the Study', href });
  }
  return out;
}
