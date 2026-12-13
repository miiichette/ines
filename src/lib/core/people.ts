// My People: pure helpers, no network. Everything here is about dates she typed herself. There are no scores, no "last time you
// spoke" counters and no rules about how often to get in touch: the only reminders are days she chose.
import { daysBetween, whenText } from './study';

export interface PersonLike {
  name: string; nickname?: string; birthday?: string | null; birth_year?: number | null;
  dates?: { label: string; date: string; year?: number | null }[];
}
export interface MomentLike { person: string; kind?: string; date: string; text: string; photo?: string | null; follow?: string | null; follow_done?: boolean }
export interface GiftLike { person: string; text: string; link?: string; given?: boolean }
type Row<T> = { id: string; created_at?: string; data: T };

export const KIND_LABEL = { update: 'Update', milestone: 'Milestone', memory: 'Memory' } as const;
export type MomentKind = keyof typeof KIND_LABEL;
export const kindOfMoment = (m: { kind?: string }): MomentKind => (m.kind === 'milestone' || m.kind === 'memory' ? m.kind : 'update');

const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const two = (n: number) => String(n).padStart(2, '0');
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

export const isDayOfYear = (s: string) => {
  const m = /^(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const mo = Number(m[1]), d = Number(m[2]);
  return mo >= 1 && mo <= 12 && d >= 1 && d <= DAYS_IN[mo - 1]!;
};

/** What she types for a day, French order: 14/03, 14/03/1992, 14-03, 14.03.1992 or 14 03. Returns null when it cannot be read. */
export function parseDay(input: string): { mmdd: string; year: number | null } | null {
  const m = /^\s*(\d{1,2})\s*[/.\- ]\s*(\d{1,2})(?:\s*[/.\- ]\s*(\d{4}))?\s*$/.exec(input);
  if (!m) return null;
  const d = Number(m[1]), mo = Number(m[2]);
  const year = m[3] ? Number(m[3]) : null;
  const mmdd = `${two(mo)}-${two(d)}`;
  if (!isDayOfYear(mmdd)) return null;
  if (year !== null && (year < 1900 || year > 2200)) return null;
  // 29 February with a year that is not a leap year does not exist
  if (year !== null && mmdd === '02-29' && !isLeap(year)) return null;
  return { mmdd, year };
}

/** The text that goes back into the box: 14/03 or 14/03/1992. */
export const dayText = (mmdd: string | null | undefined, year?: number | null) =>
  mmdd && isDayOfYear(mmdd) ? `${mmdd.slice(3)}/${mmdd.slice(0, 2)}${year ? `/${year}` : ''}` : '';

/** 14 March. */
export const dayName = (mmdd: string) => (isDayOfYear(mmdd) ? `${Number(mmdd.slice(3))} ${MONTHS[Number(mmdd.slice(0, 2)) - 1]}` : '');

/** The date of a day-of-year in a given year. 29 February is kept on 28 February in years that have no 29th. */
export function occurrence(mmdd: string, year: number): string {
  const day = mmdd === '02-29' && !isLeap(year) ? '02-28' : mmdd;
  return `${year}-${day}`;
}

/** The first date on or after `todayIso` on which this day of the year falls. */
export function nextOccurrence(mmdd: string, todayIso: string): string {
  const y = Number(todayIso.slice(0, 4));
  const here = occurrence(mmdd, y);
  return here >= todayIso ? here : occurrence(mmdd, y + 1);
}

/** The age reached on a date, only when the year of birth is known. */
export const ageOn = (birthYear: number | null | undefined, iso: string): number | null => (birthYear ? Number(iso.slice(0, 4)) - birthYear : null);

export const initials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const pick = (s: string) => Array.from(s)[0] ?? '';
  return ((parts.length > 1 ? pick(parts[0]!) + pick(parts[parts.length - 1]!) : pick(parts[0] ?? '')) || '?').toUpperCase();
};

export const byName = <T extends { data: { name: string } }>(rows: T[]): T[] => [...rows].sort((a, b) => a.data.name.localeCompare(b.data.name, 'en', { sensitivity: 'base' }));
export function matches(p: PersonLike, q: string): boolean {
  const s = q.trim().toLowerCase();
  return !s || `${p.name} ${p.nickname ?? ''}`.toLowerCase().includes(s);
}

export interface DateItem { key: string; personId: string; name: string; kind: 'birthday' | 'date'; label: string; date: string; days: number; age: number | null }

/** Birthdays and other yearly dates that fall within `horizon` days from today (today included), nearest first. */
export function upcomingDates(people: Row<PersonLike>[], todayIso: string, horizon: number): DateItem[] {
  const out: DateItem[] = [];
  const add = (p: Row<PersonLike>, kind: 'birthday' | 'date', label: string, mmdd: string, year: number | null | undefined) => {
    const date = nextOccurrence(mmdd, todayIso);
    const days = daysBetween(todayIso, date);
    if (days > horizon) return;
    out.push({ key: `${p.id}:${kind}:${mmdd}:${label}`, personId: p.id, name: p.data.name, kind, label, date, days, age: ageOn(year, date) });
  };
  for (const p of people) {
    if (p.data.birthday && isDayOfYear(p.data.birthday)) add(p, 'birthday', 'Birthday', p.data.birthday, p.data.birth_year);
    for (const d of p.data.dates ?? []) if (isDayOfYear(d.date)) add(p, 'date', d.label, d.date, d.year);
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name) || a.kind.localeCompare(b.kind));
}

/** A moment is shown only while its person exists. */
const livePeople = (people: Row<PersonLike>[]) => new Set(people.map((p) => p.id));

export interface FollowItem { key: string; personId: string; name: string; momentId: string; text: string; date: string }
/** Days she chose to ask how something went, and has not marked as asked. `to` is the last date to include. */
export function followUps(people: Row<PersonLike>[], moments: Row<MomentLike>[], to: string, from = '0000-00-00'): FollowItem[] {
  const live = livePeople(people);
  const name = new Map(people.map((p) => [p.id, p.data.name]));
  const out: FollowItem[] = [];
  for (const m of moments) {
    const f = m.data.follow;
    if (!f || m.data.follow_done || !live.has(m.data.person) || f > to || f < from) continue;
    out.push({ key: `${m.id}:follow`, personId: m.data.person, name: name.get(m.data.person) ?? '', momentId: m.id, text: m.data.text, date: f });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

const clip = (s: string, n: number) => { const one = s.replace(/\s+/g, ' ').trim(); return one.length > n ? `${one.slice(0, n - 1)}…` : one; };

export interface TodayItem { key: string; personId: string; title: string; text: string }
/**
 * What Today shows from My People: yearly dates in the next 14 days and follow-ups that have come due. In Recovery only a date today
 * or tomorrow. Nothing is ever moved, postponed or hidden for good: everything stays on the friend's page.
 */
export function todayItems(people: Row<PersonLike>[], moments: Row<MomentLike>[], todayIso: string, mode: 'recovery' | 'normal' | 'high'): TodayItem[] {
  const dates = upcomingDates(people, todayIso, mode === 'recovery' ? 1 : 14).map<TodayItem>((d) => ({
    key: d.key, personId: d.personId, title: d.name,
    text: `${d.label} ${whenText(d.date, todayIso)}${d.kind === 'birthday' && d.age !== null ? ` · turns ${d.age}` : ''}`
  }));
  if (mode === 'recovery') return dates;
  const asks = followUps(people, moments, todayIso).map<TodayItem>((f) => ({
    key: f.key, personId: f.personId, title: f.name,
    text: `Ask about: ${clip(f.text, 70)}${f.date === todayIso ? '' : ` · ${whenText(f.date, todayIso)}`}`
  }));
  return [...dates, ...asks];
}

export interface PlanChip { date: string; label: string; room: string; href: string }
const ROOM = 'From My People';
/** The same things as small read-only chips in the Planner, for every date between `from` and `to`. Recovery: yearly dates only. */
export function planChips(people: Row<PersonLike>[], moments: Row<MomentLike>[], from: string, to: string, mode: 'recovery' | 'normal' | 'high'): PlanChip[] {
  const out: PlanChip[] = [];
  const y0 = Number(from.slice(0, 4)), y1 = Number(to.slice(0, 4));
  const put = (p: Row<PersonLike>, mmdd: string, year: number | null | undefined, text: (age: number | null) => string) => {
    for (let y = y0; y <= y1; y++) {
      const date = occurrence(mmdd, y);
      if (date < from || date > to) continue;
      out.push({ date, label: text(year && y >= year ? y - year : null), room: ROOM, href: `#people/${p.id}` });
    }
  };
  for (const p of people) {
    const n = p.data.name;
    if (p.data.birthday && isDayOfYear(p.data.birthday)) put(p, p.data.birthday, p.data.birth_year, (age) => `${n}’s birthday${age !== null ? ` (${age})` : ''}`);
    for (const d of p.data.dates ?? []) if (isDayOfYear(d.date)) put(p, d.date, d.year, () => `${n}: ${d.label}`);
  }
  if (mode !== 'recovery') {
    for (const f of followUps(people, moments, to, from)) out.push({ date: f.date, label: `Ask ${f.name} about: ${clip(f.text, 50)}`, room: ROOM, href: `#people/${f.personId}` });
  }
  return out;
}

/** The timeline of one friend: what is still ahead (nearest first), then what has passed (latest first). */
export function timeline(personId: string, moments: Row<MomentLike>[], todayIso: string): { coming: Row<MomentLike>[]; before: Row<MomentLike>[] } {
  const mine = moments.filter((m) => m.data.person === personId);
  const newer = (a: Row<MomentLike>, b: Row<MomentLike>) => b.data.date.localeCompare(a.data.date) || (b.created_at ?? '').localeCompare(a.created_at ?? '');
  const coming = mine.filter((m) => m.data.date > todayIso).sort((a, b) => a.data.date.localeCompare(b.data.date) || (a.created_at ?? '').localeCompare(b.created_at ?? ''));
  const before = mine.filter((m) => m.data.date <= todayIso).sort(newer);
  return { coming, before };
}

/** "Birthday today", "Birthday in 12 days", "Birthday 14 March". Only for the friend's card. */
export function birthdayText(p: PersonLike, todayIso: string): string {
  if (!p.birthday || !isDayOfYear(p.birthday)) return '';
  const d = nextOccurrence(p.birthday, todayIso);
  const n = daysBetween(todayIso, d);
  if (n <= 30) return `Birthday ${whenText(d, todayIso)}`;
  return `Birthday ${dayName(p.birthday)}`;
}

/** What is kept for one friend, so that deleting them can say what goes to the recycle bin with them. */
export const countsFor = (personId: string, moments: Row<MomentLike>[], gifts: Row<GiftLike>[]) => ({
  moments: moments.filter((m) => m.data.person === personId).length,
  gifts: gifts.filter((g) => g.data.person === personId).length
});
