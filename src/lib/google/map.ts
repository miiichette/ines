// Google Calendar <-> Inès event mapping. Pure functions: no network, no clock, no store.
//
// What is supported (everything else is reported as "not shown", never silently altered):
//  - timed events that start and end on the same Paris day, and all-day events (one or several days);
//  - repeating events whose rule is simple (daily / weekly / monthly / yearly, every N, until or count),
//    with changed or cancelled single dates. These are READ-ONLY in Inès for now;
//  - Google events that Inès must not edit (invitations from others, birthdays, focus time...) are read-only too.
import { addDaysIso, dayDiff, seriesDates, weekdayIndex, type Freq, type Repeat } from '../core/planner';

export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly'
] as const;

export interface GTime { date?: string | null; dateTime?: string | null; timeZone?: string | null }
export interface GEvent {
  id: string; status?: string; etag?: string; summary?: string; description?: string; location?: string; htmlLink?: string;
  start?: GTime; end?: GTime; recurrence?: string[]; recurringEventId?: string; originalStartTime?: GTime;
  eventType?: string; organizer?: { self?: boolean }; guestsCanModify?: boolean; attendees?: { self?: boolean; email?: string }[]; updated?: string;
}
export interface GCal { id: string; summary: string; accessRole: string; primary?: boolean; selected?: boolean; backgroundColor?: string; deleted?: boolean }

/** The fields that are synchronised. Anything else in a Google event (guests, video links, colours, reminders) is never touched. */
export interface Snap { title: string; day: string; end_day: string | null; all_day: boolean; start: string | null; end: string | null; where: string; notes: string }
export const SNAP_KEYS: (keyof Snap)[] = ['title', 'day', 'end_day', 'all_day', 'start', 'end', 'where', 'notes'];

export const PARIS = 'Europe/Paris';

// ---------------------------------------------------------------- time
const dtf = new Intl.DateTimeFormat('en-GB', { timeZone: PARIS, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** The Paris wall-clock day and time of an instant. A string without an offset is taken as Paris time already. */
export function parisParts(dateTime: string): { day: string; hm: string } | null {
  if (!/(Z|[+-]\d{2}:?\d{2})$/.test(dateTime)) {
    const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(dateTime);
    return m ? { day: m[1]!, hm: m[2]! } : null;
  }
  const d = new Date(dateTime);
  if (Number.isNaN(d.getTime())) return null;
  const p = Object.fromEntries(dtf.formatToParts(d).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hm: `${p.hour}:${p.minute}` };
}

/** The Paris day of a Google time (date or dateTime). */
export function dayOf(t: GTime | undefined): string | null {
  if (!t) return null;
  if (t.date) return t.date;
  return t.dateTime ? parisParts(t.dateTime)?.day ?? null : null;
}

// ---------------------------------------------------------------- ids
/** Google lets the client choose an event id (letters a-v and digits, 5-1024 characters). A record id without hyphens qualifies, so creating twice cannot duplicate. */
export const eventIdFor = (recId: string) => recId.replace(/-/g, '').toLowerCase();
export const looksLikeOurId = (gid: string) => /^[0-9a-f]{32}$/.test(gid);
export function recIdFromEventId(gid: string): string | null {
  if (!looksLikeOurId(gid)) return null;
  return `${gid.slice(0, 8)}-${gid.slice(8, 12)}-${gid.slice(12, 16)}-${gid.slice(16, 20)}-${gid.slice(20)}`;
}
/** The same Google event always becomes the same record id, whichever device imports it first (so two devices cannot make two copies). */
export async function recordIdForImport(calendarId: string, gid: string): Promise<string> {
  const ours = recIdFromEventId(gid);
  if (ours) return ours;
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`ines-google-import|${calendarId}|${gid}`)));
  const b = Array.from(bytes.slice(0, 16));
  b[6] = (b[6]! & 0x0f) | 0x50; // version 5-style
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = b.map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// ---------------------------------------------------------------- text
const ENT: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
/** Google descriptions may contain HTML. Inès keeps plain text. */
export function htmlToText(s: string | undefined | null): string {
  if (!s) return '';
  if (!/[<&]/.test(s)) return s;
  return s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENT[m] ?? m)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ---------------------------------------------------------------- repeating rules
export type RuleResult = { ok: true; repeat: Repeat; skip: string[] } | { ok: false; why: string };
const FREQ: Record<string, Freq> = { DAILY: 'daily', WEEKLY: 'weekly', MONTHLY: 'monthly', YEARLY: 'yearly' };
const WD = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const ymd = (s: string) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;

/** Understands only rules Inès can show exactly. Anything else is refused, with a reason, and never approximated. */
export function parseRecurrence(lines: string[] | undefined, startDay: string): RuleResult {
  if (!lines?.length) return { ok: false, why: 'it has no repeat rule' };
  let rule: string | null = null;
  const skip: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (/^RRULE:/i.test(line)) { if (rule) return { ok: false, why: 'it has several repeat rules' }; rule = line.slice(6); }
    else if (/^EXDATE/i.test(line)) {
      const val = line.slice(line.indexOf(':') + 1);
      for (const v of val.split(',')) { if (/^\d{8}/.test(v)) skip.push(ymd(v)); else return { ok: false, why: 'it has an unreadable excluded date' }; }
    } else return { ok: false, why: 'it has extra dates (RDATE) that Inès cannot show' };
  }
  if (!rule) return { ok: false, why: 'it has no repeat rule' };
  const kv: Record<string, string> = {};
  for (const part of rule.split(';')) { const [k, v] = part.split('='); if (k && v !== undefined) kv[k.toUpperCase()] = v.toUpperCase(); }
  const freq = FREQ[kv.FREQ ?? ''];
  if (!freq) return { ok: false, why: 'it repeats more often than daily' };
  const allowed = new Set(['FREQ', 'INTERVAL', 'UNTIL', 'COUNT', 'WKST', 'BYDAY', 'BYMONTHDAY', 'BYMONTH']);
  for (const k of Object.keys(kv)) if (!allowed.has(k)) return { ok: false, why: `its rule uses ${k}, which Inès cannot show` };
  const interval = kv.INTERVAL ? Number(kv.INTERVAL) : 1;
  if (!Number.isInteger(interval) || interval < 1 || interval > 99) return { ok: false, why: 'its interval is out of range' };
  if (kv.UNTIL && kv.COUNT) return { ok: false, why: 'it has both an end date and a count' };
  if (kv.BYDAY) {
    if (freq !== 'weekly' || kv.BYDAY.includes(',') || /\d/.test(kv.BYDAY) || kv.BYDAY !== WD[weekdayIndex(startDay)]) return { ok: false, why: 'it repeats on several weekdays, or on a weekday of the month' };
  }
  if (kv.BYMONTHDAY) {
    if (freq !== 'monthly' || kv.BYMONTHDAY !== String(Number(startDay.slice(8)))) return { ok: false, why: 'it repeats on a day of the month that differs from its first date' };
  }
  if (kv.BYMONTH && (freq !== 'yearly' || Number(kv.BYMONTH) !== Number(startDay.slice(5, 7)))) return { ok: false, why: 'it repeats in other months' };
  let until: string | null = null;
  if (kv.UNTIL) {
    const u = kv.UNTIL;
    if (/^\d{8}$/.test(u)) until = ymd(u);
    else if (/^\d{8}T\d{6}Z$/.test(u)) until = parisParts(`${ymd(u)}T${u.slice(9, 11)}:${u.slice(11, 13)}:${u.slice(13, 15)}Z`)?.day ?? null;
    else if (/^\d{8}T\d{6}$/.test(u)) until = ymd(u);
    if (!until) return { ok: false, why: 'its end date is unreadable' };
  }
  if (kv.COUNT) {
    const n = Number(kv.COUNT);
    if (!Number.isInteger(n) || n < 1 || n > 5000) return { ok: false, why: 'its count is out of range' };
    const dates = seriesDates(startDay, { freq, interval }, startDay, '9999-12-31', n);
    until = dates[dates.length - 1] ?? startDay;
  }
  return { ok: true, repeat: { freq, interval, until }, skip };
}

// ---------------------------------------------------------------- Google -> Inès
export type Mapped =
  | { ok: true; snap: Snap; repeat: Repeat | null; skipDays: string[]; readonly: boolean; readonlyWhy: string; guests: number; link: string }
  | { ok: false; why: string };

/** `calendarReadOnly`: the whole Google calendar is read-only for this account. */
export function fromGoogle(g: GEvent, calendarReadOnly = false): Mapped {
  const title = ((g.summary ?? '').trim() || '(no title)').slice(0, 300);
  const where = (g.location ?? '').slice(0, 300), notes = htmlToText(g.description).slice(0, 20000);
  const startDay = dayOf(g.start), endRaw = g.end;
  if (!g.start || !startDay || !endRaw) return { ok: false, why: 'it has no readable start' };
  let snap: Snap;
  if (g.start.date) {
    const exclusiveEnd = endRaw.date ?? addDaysIso(g.start.date, 1);
    const last = addDaysIso(exclusiveEnd, -1);
    snap = { title, day: g.start.date, end_day: last > g.start.date ? last : null, all_day: true, start: null, end: null, where, notes };
  } else {
    const s = parisParts(g.start.dateTime ?? ''), e = endRaw.dateTime ? parisParts(endRaw.dateTime) : null;
    if (!s || !e) return { ok: false, why: 'it has no readable time' };
    if (e.day !== s.day) {
      // Ending at exactly midnight is the same as ending at 24:00 of the start day; Inès cannot hold 24:00.
      return { ok: false, why: 'it runs past midnight, which Inès cannot show yet' };
    }
    if (e.hm <= s.hm) return { ok: false, why: 'its end is not after its start' };
    snap = { title, day: s.day, end_day: null, all_day: false, start: s.hm, end: e.hm, where, notes };
  }
  let repeat: Repeat | null = null, skipDays: string[] = [];
  if (g.recurrence?.length) {
    const r = parseRecurrence(g.recurrence, snap.day);
    if (!r.ok) return { ok: false, why: r.why };
    repeat = r.repeat; skipDays = r.skip;
    if (snap.all_day && snap.end_day) return { ok: false, why: 'it is a repeating event that lasts several days' };
  }
  let readonly = calendarReadOnly, readonlyWhy = calendarReadOnly ? 'This Google calendar is read-only for your account.' : '';
  if (!readonly && g.eventType && g.eventType !== 'default') { readonly = true; readonlyWhy = 'Google keeps this kind of event (birthday, focus time, out of office...) to itself.'; }
  if (!readonly && g.organizer && g.organizer.self === false && g.guestsCanModify !== true) { readonly = true; readonlyWhy = 'Someone else organises this event. Answer or change it in Google Calendar.'; }
  if (!readonly && repeat) { readonly = true; readonlyWhy = 'Repeating events from Google are read-only here for now. Change the series in Google Calendar.'; }
  const guests = (g.attendees ?? []).filter((a) => !a.self).length;
  return { ok: true, snap, repeat, skipDays, readonly, readonlyWhy, guests, link: g.htmlLink ?? '' };
}

/** One changed date of a repeating event (a Google "instance") as an Inès exception, or null when Inès cannot show it. */
export function exceptionFrom(inst: GEvent, master: { snap: Snap }): { orig: string; ex: Record<string, unknown> } | { orig: string; why: string } | null {
  const orig = dayOf(inst.originalStartTime);
  if (!orig) return null;
  if (inst.status === 'cancelled') return { orig, ex: { cancelled: true } };
  const m = fromGoogle({ ...inst, recurrence: undefined });
  if (!m.ok) return { orig, why: m.why };
  if (m.snap.all_day !== master.snap.all_day || m.snap.end_day !== master.snap.end_day) return { orig, why: 'one date of it changed in a way Inès cannot show' };
  const ex: Record<string, unknown> = {};
  if (m.snap.day !== orig) ex.day = m.snap.day;
  if (m.snap.title !== master.snap.title) ex.title = m.snap.title;
  if (!m.snap.all_day) { if (m.snap.start !== master.snap.start) ex.start = m.snap.start; if (m.snap.end !== master.snap.end) ex.end = m.snap.end; }
  if (m.snap.where !== master.snap.where) ex.where = m.snap.where;
  if (m.snap.notes !== master.snap.notes) ex.notes = m.snap.notes;
  return { orig, ex };
}

// ---------------------------------------------------------------- Inès -> Google
export const snapOf = (d: Record<string, unknown>): Snap => ({
  title: String(d.title ?? ''), day: String(d.day ?? ''), end_day: (d.end_day as string | null | undefined) || null, all_day: !!d.all_day,
  start: (d.start as string | null | undefined) || null, end: (d.end as string | null | undefined) || null, where: String(d.where ?? ''), notes: String(d.notes ?? '')
});
export const sameSnap = (a: Snap | null | undefined, b: Snap | null | undefined) => !!a && !!b && SNAP_KEYS.every((k) => a[k] === b[k]);
export const changedKeys = (a: Snap, b: Snap) => SNAP_KEYS.filter((k) => a[k] !== b[k]);

const when = (s: Snap) => {
  if (s.all_day) return { start: { date: s.day, dateTime: null, timeZone: null }, end: { date: addDaysIso(s.end_day && s.end_day >= s.day ? s.end_day : s.day, 1), dateTime: null, timeZone: null } };
  return { start: { dateTime: `${s.day}T${s.start}:00`, timeZone: PARIS, date: null }, end: { dateTime: `${s.day}T${s.end}:00`, timeZone: PARIS, date: null } };
};

/** A whole new event. `id` is the record's own id, so a retry can never create a second copy. */
export function insertBody(s: Snap, recId: string): Record<string, unknown> {
  const w = when(s);
  const strip = (t: Record<string, unknown>) => Object.fromEntries(Object.entries(t).filter(([, v]) => v !== null));
  return { id: eventIdFor(recId), summary: s.title, location: s.where || undefined, description: s.notes || undefined, start: strip(w.start), end: strip(w.end) };
}

/** Only what changed, so everything else in the Google event (guests, links, formatting) is left exactly as it is. */
export function patchBody(was: Snap, now: Snap): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (was.title !== now.title) body.summary = now.title;
  if (was.where !== now.where) body.location = now.where || null;
  if (was.notes !== now.notes) body.description = now.notes || null;
  if (['day', 'end_day', 'all_day', 'start', 'end'].some((k) => was[k as keyof Snap] !== now[k as keyof Snap])) Object.assign(body, when(now));
  return body;
}

/** Days from the first to the last of a multi-day all-day event (0 for one day). Kept here so tests can pin the end-date rule. */
export const spanDays = (s: Snap) => (s.all_day && s.end_day ? Math.max(0, dayDiff(s.day, s.end_day)) : 0);
