// The Planner's pure logic: dates, repeating events, what appears on which day, layout of a day, free gaps, repeating tasks.
// No network, no clock: "today" and "now" are always passed in, in Europe/Paris terms. Nothing here edits a record.

export type Freq = 'daily' | 'weekly' | 'monthly' | 'yearly';
export interface Repeat { freq: Freq; interval: number; until?: string | null }
export interface Exception { cancelled?: boolean; day?: string; title?: string; start?: string; end?: string; where?: string; notes?: string }
export interface EventData {
  title: string; day: string; end_day?: string | null; all_day?: boolean; start?: string | null; end?: string | null;
  calendar?: string | null; where?: string; notes?: string; repeat?: Repeat | null; exceptions?: Record<string, Exception>;
  /** Set when the event is kept in step with a Google Calendar event. */
  g_id?: string | null;
}
export interface TaskData {
  title: string; done_at?: string | null; parked_until?: string | null; due?: string | null; plan_day?: string | null; plan_start?: string | null;
  minutes?: number | null; energy?: string | null; repeat?: Repeat | null; converted_to?: string | null; steps?: { text: string; done: boolean }[]; [k: string]: unknown;
}
type Row<T> = { id: string; data: T };

// ---------------------------------------------------------------- dates (pure calendar arithmetic, no time zones)
const utc = (iso: string) => { const [y, m, d] = iso.split('-').map(Number) as [number, number, number]; return new Date(Date.UTC(y, m - 1, d)); };
const isoOf = (d: Date) => d.toISOString().slice(0, 10);
const pad = (n: number) => String(n).padStart(2, '0');
export const makeIso = (y: number, m: number, d: number) => `${String(y).padStart(4, '0')}-${pad(m)}-${pad(d)}`;
export const daysInMonth = (y: number, m1: number) => new Date(Date.UTC(y, m1, 0)).getUTCDate();
export function addDaysIso(iso: string, n: number): string { const d = utc(iso); d.setUTCDate(d.getUTCDate() + n); return isoOf(d); }
export function dayDiff(fromIso: string, toIso: string): number { return Math.round((utc(toIso).getTime() - utc(fromIso).getTime()) / 86400000); }
/** 0 = Monday ... 6 = Sunday (weeks start on Monday). */
export const weekdayIndex = (iso: string) => (utc(iso).getUTCDay() + 6) % 7;
export const mondayOf = (iso: string) => addDaysIso(iso, -weekdayIndex(iso));
/** The same day-of-month `n` months away, or the last day of that month when it is shorter (for the month arrows). */
export function addMonthsClamped(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const total = m - 1 + n;
  const yy = y + Math.floor(total / 12), mm = ((total % 12) + 12) % 12;
  return makeIso(yy, mm + 1, Math.min(d, daysInMonth(yy, mm + 1)));
}
/** The days shown in a month view: whole weeks (Monday first) covering the month. */
export function monthGrid(iso: string): string[] {
  const [y, m] = iso.split('-').map(Number) as [number, number];
  const first = makeIso(y, m, 1), last = makeIso(y, m, daysInMonth(y, m));
  const start = mondayOf(first);
  const weeks = Math.ceil((dayDiff(start, last) + 1) / 7);
  return Array.from({ length: weeks * 7 }, (_, k) => addDaysIso(start, k));
}

export const toMin = (hm: string) => { const [h, m] = hm.split(':').map(Number) as [number, number]; return h * 60 + m; };
export const fromMin = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

// ---------------------------------------------------------------- repeating
/** The start dates of a series that fall in [from, to]. Monthly and yearly series skip months/years that lack the date (31st, 29 Feb). */
export function seriesDates(start: string, rep: Repeat, from: string, to: string, max = 5000): string[] {
  const out: string[] = [];
  const last = rep.until && rep.until < to ? rep.until : to;
  if (start > last) return out;
  const interval = Math.max(1, rep.interval || 1);
  if (rep.freq === 'daily' || rep.freq === 'weekly') {
    const stride = interval * (rep.freq === 'daily' ? 1 : 7);
    const gap = dayDiff(start, from);
    for (let k = gap > 0 ? Math.floor(gap / stride) : 0; k < 100000; k++) {
      const d = addDaysIso(start, k * stride);
      if (d > last) break;
      if (d >= from) { out.push(d); if (out.length >= max) break; }
    }
    return out;
  }
  const [y0, m0, d0] = start.split('-').map(Number) as [number, number, number];
  const step = rep.freq === 'monthly' ? interval : interval * 12;
  for (let k = 0; k < 100000; k++) {
    const total = m0 - 1 + k * step;
    const y = y0 + Math.floor(total / 12), m = (total % 12) + 1;
    if (makeIso(y, m, 1) > last) break;
    if (d0 > daysInMonth(y, m)) continue;
    const d = makeIso(y, m, d0);
    if (d >= from && d <= last) { out.push(d); if (out.length >= max) break; }
  }
  return out;
}

/** The first date of the series strictly after `after`, or null. */
export function nextInSeries(start: string, rep: Repeat, after: string): string | null {
  return seriesDates(start, rep, addDaysIso(after, 1), addDaysIso(after, 40000), 1)[0] ?? null;
}

export function describeRepeat(rep: Repeat | null | undefined): string {
  if (!rep) return 'Does not repeat';
  const n = rep.interval || 1;
  const unit = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' }[rep.freq];
  return n === 1 ? `Every ${unit}` : `Every ${n} ${unit}s`;
}

// ---------------------------------------------------------------- occurrences of events
export interface Occurrence {
  eventId: string; /** The occurrence's original date in the series (the key for exceptions). */ origDate: string;
  date: string; endDay: string; allDay: boolean; start: number | null; end: number | null;
  title: string; where: string; notes: string; calendar: string | null; repeating: boolean; changed: boolean;
}
export function occurrences(rec: Row<EventData>, from: string, to: string): Occurrence[] {
  const d = rec.data;
  const allDay = !!d.all_day;
  const span = allDay && d.end_day ? Math.max(0, dayDiff(d.day, d.end_day)) : 0;
  const moves = !!d.exceptions && Object.values(d.exceptions).some((x) => x.day);
  const pad62 = moves ? 62 : 0;
  const origs = d.repeat ? seriesDates(d.day, d.repeat, addDaysIso(from, -span - pad62), addDaysIso(to, pad62)) : [d.day];
  const out: Occurrence[] = [];
  for (const o of origs) {
    const ex = d.repeat ? d.exceptions?.[o] : undefined;
    if (ex?.cancelled) continue;
    const date = ex?.day ?? o;
    const endDay = addDaysIso(date, span);
    if (date > to || endDay < from) continue;
    const start = allDay ? null : toMin(ex?.start ?? d.start ?? '00:00');
    const end = allDay ? null : toMin(ex?.end ?? d.end ?? '00:00');
    out.push({ eventId: rec.id, origDate: o, date, endDay, allDay, start, end, title: ex?.title ?? d.title, where: ex?.where ?? d.where ?? '', notes: ex?.notes ?? d.notes ?? '', calendar: d.calendar ?? null, repeating: !!d.repeat, changed: !!ex });
  }
  return out;
}

// ---------------------------------------------------------------- what is on each day
export interface Chip { date: string; label: string; room: string; href: string }
export type ItemKind = 'event' | 'task' | 'due' | 'chip';
export interface PItem {
  key: string; kind: ItemKind; id: string; date: string; allDay: boolean; start: number | null; end: number | null;
  title: string; slot: number; calendar: string | null; where?: string; repeating?: boolean; changed?: boolean; done?: boolean; origDate?: string; g?: boolean;
  room?: string; href?: string; minutes?: number | null; energy?: string | null; planned?: boolean;
  /** For an event that lasts several days: its first and last day (the same day on every copy). */
  startDate?: string; endDate?: string;
}
export interface Cal { id: string; data: { name: string; slot?: number; hidden?: boolean } }
export const DEFAULT_SLOT = 2;
export const calSlot = (cals: Cal[], id: string | null | undefined): number => cals.find((c) => c.id === id)?.data.slot ?? DEFAULT_SLOT;

/** Tasks that count as "open and unscheduled" for the inbox: not done, not turned into an event, not parked for later, no planned day. */
export const isUnscheduled = (t: Row<TaskData>, todayIso: string) => !t.data.done_at && !t.data.converted_to && !t.data.plan_day && !(t.data.parked_until && t.data.parked_until > todayIso);

export function itemsByDay(
  from: string, to: string,
  src: { events: Row<EventData>[]; tasks: Row<TaskData>[]; calendars: Cal[]; chips?: Chip[]; todayIso: string; showDone?: boolean }
): Map<string, PItem[]> {
  const map = new Map<string, PItem[]>();
  const push = (day: string, it: PItem) => { if (day < from || day > to) return; (map.get(day) ?? map.set(day, []).get(day)!).push(it); };
  const hidden = new Set(src.calendars.filter((c) => c.data.hidden).map((c) => c.id));
  for (const ev of src.events) {
    if (ev.data.calendar && hidden.has(ev.data.calendar)) continue;
    for (const o of occurrences(ev, from, to)) {
      for (let d = o.date; d <= o.endDay; d = addDaysIso(d, 1)) {
        push(d, { key: `${ev.id}@${o.origDate}@${d}`, kind: 'event', id: ev.id, date: d, allDay: o.allDay, start: o.start, end: o.end, title: o.title, slot: calSlot(src.calendars, o.calendar), calendar: o.calendar, where: o.where, repeating: o.repeating, changed: o.changed, origDate: o.origDate, g: !!ev.data.g_id, startDate: o.date, endDate: o.endDay });
      }
    }
  }
  for (const t of src.tasks) {
    const d = t.data;
    if (d.converted_to) continue;
    const done = !!d.done_at;
    if (done && !src.showDone) continue;
    if (d.plan_day) {
      const start = d.plan_start ? toMin(d.plan_start) : null;
      const len = d.minutes ?? 30;
      push(d.plan_day, { key: `${t.id}@plan`, kind: 'task', id: t.id, date: d.plan_day, allDay: start === null, start, end: start === null ? null : Math.min(1440, start + len), title: d.title, slot: DEFAULT_SLOT, calendar: null, done, minutes: d.minutes ?? null, energy: d.energy ?? null, planned: true });
    }
    if (d.due && !done && d.due !== d.plan_day) push(d.due, { key: `${t.id}@due`, kind: 'due', id: t.id, date: d.due, allDay: true, start: null, end: null, title: d.title, slot: DEFAULT_SLOT, calendar: null });
  }
  for (const c of src.chips ?? []) push(c.date, { key: `chip@${c.href}@${c.date}@${c.label}`, kind: 'chip', id: c.href, date: c.date, allDay: true, start: null, end: null, title: c.label, slot: DEFAULT_SLOT, calendar: null, room: c.room, href: c.href });
  const rank: Record<ItemKind, number> = { chip: 0, event: 1, due: 2, task: 3 };
  for (const list of map.values()) {
    list.sort((a, b) => {
      if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
      if (a.allDay) return rank[a.kind] - rank[b.kind] || a.title.localeCompare(b.title);
      return (a.start ?? 0) - (b.start ?? 0) || (a.end ?? 0) - (b.end ?? 0) || a.title.localeCompare(b.title);
    });
  }
  return map;
}

// ---------------------------------------------------------------- a day's timeline
export interface Laid { item: PItem; lane: number; lanes: number }
/** Side-by-side columns for overlapping timed items. Only items that overlap each other share the width. */
export function layoutDay(items: PItem[]): Laid[] {
  const timed = items.filter((i) => !i.allDay && i.start !== null && i.end !== null).sort((a, b) => a.start! - b.start! || b.end! - a.end!);
  const out: Laid[] = [];
  let cluster: Laid[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -1;
  const close = () => { for (const l of cluster) l.lanes = laneEnds.length; out.push(...cluster); cluster = []; laneEnds = []; clusterEnd = -1; };
  for (const item of timed) {
    if (cluster.length && item.start! >= clusterEnd) close();
    let lane = laneEnds.findIndex((e) => e <= item.start!);
    if (lane < 0) { lane = laneEnds.length; laneEnds.push(0); }
    laneEnds[lane] = Math.max(item.end!, item.start! + 15);
    clusterEnd = Math.max(clusterEnd, laneEnds[lane]!);
    cluster.push({ item, lane, lanes: 1 });
  }
  close();
  return out;
}
/** Hours shown on a day's timeline: 07:00 to 21:00 normally, wider when something falls outside. */
export function dayRange(items: PItem[]): { from: number; to: number } {
  let from = 7, to = 21;
  for (const i of items) {
    if (i.allDay || i.start === null || i.end === null) continue;
    from = Math.min(from, Math.floor(i.start / 60));
    to = Math.max(to, Math.ceil(i.end / 60));
  }
  return { from: Math.max(0, from), to: Math.min(24, Math.max(to, from + 1)) };
}

/** The first gap of `minutes` on a day, in 15-minute steps between 08:00 and 21:00. For today pass `nowMin` so nothing is offered in the past. */
export function freeSlot(items: { start: number | null; end: number | null; allDay?: boolean }[], minutes: number, nowMin: number | null = null, dayStart = 8 * 60, dayEnd = 21 * 60): number | null {
  const busy = items.filter((i) => !i.allDay && i.start !== null && i.end !== null) as { start: number; end: number }[];
  let from = dayStart;
  if (nowMin !== null) from = Math.max(from, Math.ceil(nowMin / 15) * 15);
  for (let s = from; s + minutes <= dayEnd; s += 15) {
    if (!busy.some((b) => s < b.end && s + minutes > b.start)) return s;
  }
  return null;
}

// ---------------------------------------------------------------- repeating tasks
/**
 * The data for the next copy of a repeating task, or null when it does not repeat (or the series has ended).
 * The next date is the first one in the series strictly after the later of "its own date" and today, so a task
 * finished late does not leave a backlog of missed copies. The copy stays hidden from Today until its day.
 */
export function nextTaskCopy(d: TaskData, todayIso: string): TaskData | null {
  if (!d.repeat) return null;
  const anchor = d.plan_day ?? d.due;
  if (!anchor) return null;
  const after = anchor > todayIso ? anchor : todayIso;
  const next = nextInSeries(anchor, d.repeat, after);
  if (!next) return null;
  const { done_at: _a, converted_to: _c, parked_until: _p, ...rest } = d;
  const copy: TaskData = { ...rest, parked_until: next };
  if (d.steps) copy.steps = d.steps.map((s) => ({ ...s, done: false }));
  if (d.plan_day) {
    copy.plan_day = next;
    if (d.due) copy.due = addDaysIso(next, dayDiff(d.plan_day, d.due));
  } else {
    copy.due = next;
  }
  return copy;
}

/** Which tasks to show in the inbox for a filter. Energy and length are the owner's own words about the task; nothing is guessed. */
export function inboxFilter<T extends Row<TaskData>>(tasks: T[], f: 'all' | 'low' | 'quick'): T[] {
  if (f === 'low') return tasks.filter((t) => t.data.energy === 'low');
  if (f === 'quick') return tasks.filter((t) => t.data.minutes != null && t.data.minutes <= 10);
  return tasks;
}

// ---------------------------------------------------------------- showing, and words
const TIER_RANK: Record<string, number> = { recovery: 0, normal: 1, high: 2 };
/** The same view-only energy rule as Today: a task whose tier is above today's mode is hidden, never changed. */
export const tierShown = (tier: string | undefined | null, mode: string): boolean => (TIER_RANK[tier ?? 'normal'] ?? 1) <= (TIER_RANK[mode] ?? 1);

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...opts });
const at = (iso: string) => new Date(`${iso}T12:00:00Z`);
export const dayLong = (iso: string) => fmt({ weekday: 'long', day: 'numeric', month: 'long' }).format(at(iso));
export const dayShort = (iso: string) => fmt({ weekday: 'short', day: 'numeric', month: 'short' }).format(at(iso));
export const weekdayShort = (iso: string) => fmt({ weekday: 'short' }).format(at(iso));
export const monthTitle = (iso: string) => fmt({ month: 'long', year: 'numeric' }).format(at(iso));
export const dayNum = (iso: string) => String(Number(iso.slice(8, 10)));
/** "9:30" style clock for the 24-hour European convention. */
export const clock = (m: number) => fromMin(Math.max(0, Math.min(1439, m)));
