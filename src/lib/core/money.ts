// Study part 2: money. Pure helpers, no network. Every amount and every date here was typed by the owner: the app never invents a
// price, an entitlement or a due date. Actual money (a txn) and expected money (a recurring bill or income) stay separate, and an
// expected item is only ever counted once: a txn that settles it carries the bill id and the date it was due.
import { addMonthsIso, euros } from './beauty';
import { daysBetween } from './study';

export { euros };
export type Kind = 'in' | 'out';
export type Every = 'once' | 'week' | 'month' | 'year';
type Row<T> = { id: string; created_at?: string; data: T };

export interface Txn { date: string; kind: Kind; amount: number; category?: string; label?: string; note?: string; project?: string; bill?: string | null; due?: string | null }
export interface Recurring {
  label: string; kind: Kind; amount: number; every?: Every; step?: number; start: string; end?: string | null;
  category?: string; essential?: boolean; sub?: boolean; paused?: boolean; skips?: string[]; note?: string;
}
export interface Account { name?: string; balance: number; as_of: string }
export interface Limit { kind?: 'month' | 'project'; name?: string; amount: number }
export interface Goal { name: string; target: number; saved?: number; due?: string | null; note?: string }
export interface Debt { name: string; owed: number; original?: number | null; payment?: number | null; to?: string; note?: string; log?: { date: string; amount: number }[] }

export const STARTER_OUT = ['Housing', 'Groceries', 'Eating out', 'Transport', 'Health', 'Bills', 'Subscriptions', 'Personal care', 'Fun', 'Gifts', 'Other'];
export const STARTER_IN = ['Work', 'Allowance', 'Gift', 'Refund', 'Other'];
export const EVERY_LABEL: Record<Every, string> = { once: 'Once', week: 'Week', month: 'Month', year: 'Year' };

// ---- amounts ----
export const cents = (n: number): number => Math.round(n * 100);
export const fromCents = (c: number): number => c / 100;
const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Reads "12,5", "12.50", "1 200,50" or "12 €". null when empty, undefined when it is not an amount. A minus is only read when `signed`. */
export function parseAmount(s: string, signed = false): number | null | undefined {
  const t = s.replace(/[€\s  ]/g, '');
  if (!t) return null;
  if (t.includes(',') && t.includes('.')) return undefined;
  const u = t.replace(',', '.');
  if (!(signed ? /^-?\d+(\.\d{1,2})?$/ : /^\d+(\.\d{1,2})?$/).test(u)) return undefined;
  const n = Number(u);
  return Math.abs(n) <= 10000000 ? n : undefined;
}
/** "12,50" for a text box. */
export const amountText = (n: number): string => (Math.round(n * 100) % 100 === 0 ? String(Math.round(n)) : n.toFixed(2).replace('.', ','));

// ---- dates (pure calendar arithmetic) ----
export const plusDays = (iso: string, n: number): string => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${String(t.getUTCFullYear()).padStart(4, '0')}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
};
export const monthKey = (iso: string): string => iso.slice(0, 7);
export function shiftMonth(key: string, n: number): string { return addMonthsIso(`${key}-01`, n).slice(0, 7); }
export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number) as [number, number];
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(Date.UTC(y, m - 1, 1)));
}
export function shortMonth(key: string): string {
  const [y, m] = key.split('-').map(Number) as [number, number];
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'short' }).format(new Date(Date.UTC(y, m - 1, 1)));
}
const monthIndex = (iso: string): number => { const [y, m] = iso.split('-').map(Number) as [number, number]; return y * 12 + (m - 1); };

// ---- expected money ----
const stepOf = (r: Recurring): number => Math.max(1, Math.min(24, Math.round(r.step ?? 1)));

/** The dates an expected item falls on between two dates (inclusive). Not on a skipped date, not after its end, none when paused. */
export function dueDates(r: Recurring, fromIso: string, toIso: string): string[] {
  if (r.paused || !r.start || fromIso > toIso) return [];
  const last = r.end && r.end < toIso ? r.end : toIso;
  const out: string[] = [];
  const skip = new Set(r.skips ?? []);
  const push = (d: string) => { if (d >= fromIso && d <= last && d >= r.start && !skip.has(d)) out.push(d); };
  const every = r.every ?? 'month';
  if (every === 'once') { push(r.start); return out; }
  const step = stepOf(r);
  if (every === 'week') {
    const period = 7 * step;
    let n = Math.max(0, Math.floor(daysBetween(r.start, fromIso) / period) - 1);
    for (let i = 0; i < 2000; i++, n++) { const d = plusDays(r.start, n * period); if (d > last) break; push(d); }
    return out;
  }
  const months = every === 'month' ? step : 12 * step;
  let n = Math.max(0, Math.floor((monthIndex(fromIso) - monthIndex(r.start)) / months) - 1);
  for (let i = 0; i < 2000; i++, n++) { const d = addMonthsIso(r.start, n * months); if (d > last) break; push(d); }
  return out;
}

export const isSettled = (txns: Row<Txn>[], recId: string, due: string): boolean => txns.some((t) => t.data.bill === recId && t.data.due === due);

export interface Coming { id: string; label: string; kind: Kind; amount: number; date: string; essential: boolean; category: string; sub: boolean }
const comingOf = (r: Row<Recurring>, date: string): Coming => ({ id: r.id, label: r.data.label, kind: r.data.kind, amount: r.data.amount, date, essential: r.data.essential === true, category: r.data.category ?? '', sub: r.data.sub === true });
const byDate = (a: Coming, b: Coming) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.kind === b.kind ? a.label.localeCompare(b.label) : a.kind === 'out' ? -1 : 1);

/** Expected items still to come between two dates, not yet settled by a recorded txn. */
export function upcoming(recs: Row<Recurring>[], txns: Row<Txn>[], fromIso: string, toIso: string): Coming[] {
  const out: Coming[] = [];
  for (const r of recs) for (const d of dueDates(r.data, fromIso, toIso)) if (!isSettled(txns, r.id, d)) out.push(comingOf(r, d));
  return out.sort(byDate);
}
/** Expected items from the last days that were neither recorded nor skipped. Older ones are left alone. */
export const recentlyDue = (recs: Row<Recurring>[], txns: Row<Txn>[], todayIso: string, days = 14): Coming[] => upcoming(recs, txns, plusDays(todayIso, -days), plusDays(todayIso, -1));

/** The txn that "Mark paid" records: the bill's own amount and name, dated the day it was due (or today, when paid early). */
export function settleTxn(r: Row<Recurring>, due: string, todayIso: string): Txn {
  return { date: due < todayIso ? due : todayIso, kind: r.data.kind, amount: r.data.amount, ...(r.data.category ? { category: r.data.category } : {}), label: r.data.label, bill: r.id, due };
}

/** What a recurring item costs (or brings) per month and per year. "Once" is neither. */
export function perMonth(r: Recurring): number {
  const step = stepOf(r);
  const every = r.every ?? 'month';
  if (every === 'once') return 0;
  return round2(every === 'month' ? r.amount / step : every === 'year' ? r.amount / (12 * step) : (r.amount * 52) / (12 * step));
}
export function perYear(r: Recurring): number {
  const step = stepOf(r);
  const every = r.every ?? 'month';
  if (every === 'once') return 0;
  return round2(every === 'month' ? (r.amount * 12) / step : every === 'year' ? r.amount / step : (r.amount * 52) / step);
}
export const everyText = (r: Recurring): string => {
  const e = r.every ?? 'month';
  if (e === 'once') return 'Once';
  const s = stepOf(r);
  const w = e === 'week' ? 'week' : e === 'month' ? 'month' : 'year';
  return s === 1 ? `Every ${w}` : `Every ${s} ${w}s`;
};
/** The next date it falls on from today (today counts), if any. */
export const nextDue = (r: Recurring, todayIso: string): string | null => dueDates(r, todayIso, plusDays(todayIso, 800))[0] ?? null;

export interface Subscriptions { rows: Row<Recurring>[]; month: number; year: number }
export function subscriptions(recs: Row<Recurring>[]): Subscriptions {
  const rows = recs.filter((r) => r.data.kind === 'out' && r.data.sub === true && !r.data.paused && (r.data.every ?? 'month') !== 'once');
  return { rows, month: round2(rows.reduce((s, r) => s + perMonth(r.data), 0)), year: round2(rows.reduce((s, r) => s + perYear(r.data), 0)) };
}

// ---- what happened ----
export interface Month { in: number; out: number; net: number; byCategory: { name: string; amount: number }[] }
const norm = (s: string | undefined): string => (s ?? '').trim().toLowerCase();
export function monthTotals(txns: Row<Txn>[], key: string): Month {
  let cin = 0, cout = 0;
  const cat = new Map<string, { name: string; c: number }>();
  for (const t of txns) {
    if (monthKey(t.data.date) !== key) continue;
    if (t.data.kind === 'in') { cin += cents(t.data.amount); continue; }
    cout += cents(t.data.amount);
    const name = (t.data.category ?? '').trim() || 'No category';
    const e = cat.get(name.toLowerCase()) ?? { name, c: 0 };
    e.c += cents(t.data.amount);
    cat.set(name.toLowerCase(), e);
  }
  const byCategory = [...cat.values()].sort((a, b) => b.c - a.c || a.name.localeCompare(b.name)).map((e) => ({ name: e.name, amount: fromCents(e.c) }));
  return { in: fromCents(cin), out: fromCents(cout), net: fromCents(cin - cout), byCategory };
}
/** The last `n` months up to and including `endKey`, oldest first. */
export function monthsHistory(txns: Row<Txn>[], endKey: string, n: number): { key: string; in: number; out: number }[] {
  const out: { key: string; in: number; out: number }[] = [];
  for (let i = n - 1; i >= 0; i--) { const key = shiftMonth(endKey, -i); const m = monthTotals(txns, key); out.push({ key, in: m.in, out: m.out }); }
  return out;
}
export const txnsInMonth = (txns: Row<Txn>[], key: string): Row<Txn>[] =>
  txns.filter((t) => monthKey(t.data.date) === key).sort((a, b) => (a.data.date < b.data.date ? 1 : a.data.date > b.data.date ? -1 : (b.created_at ?? '') > (a.created_at ?? '') ? 1 : -1));

/** The balance today: what she typed for a date, plus what she recorded after that. A record dated that same day counts when it was
 *  made after she typed the balance (she checked, then paid), and not when it was made before (the balance already had it). Nothing dated after today counts. */
export function balanceNow(account: (Row<Account> & { updated_at?: string }) | null | undefined, txns: Row<Txn>[], todayIso: string): number | null {
  if (!account) return null;
  const since = account.updated_at ?? account.created_at ?? '';
  let c = cents(account.data.balance);
  for (const t of txns) {
    const d = t.data.date;
    if (d > todayIso || d < account.data.as_of) continue;
    if (d === account.data.as_of && (t.created_at ?? '') <= since) continue;
    c += t.data.kind === 'in' ? cents(t.data.amount) : -cents(t.data.amount);
  }
  return fromCents(c);
}

// ---- looking ahead ----
export interface Forecast {
  balance: number; ins: number; outs: number; essentialOuts: number; afterEssentials: number; afterAll: number;
  lowest: { amount: number; date: string } | null; belowZero: string | null;
  steps: (Coming & { running: number })[];
}
export function forecast(balance: number, items: Coming[]): Forecast {
  let ins = 0, outs = 0, ess = 0;
  for (const i of items) { if (i.kind === 'in') ins += cents(i.amount); else { outs += cents(i.amount); if (i.essential) ess += cents(i.amount); } }
  let run = cents(balance);
  let lowest: { amount: number; date: string } | null = null;
  let belowZero: string | null = null;
  const steps = items.slice().sort(byDate).map((i) => {
    run += i.kind === 'in' ? cents(i.amount) : -cents(i.amount);
    if (!lowest || run < cents(lowest.amount)) lowest = { amount: fromCents(run), date: i.date };
    if (belowZero === null && run < 0) belowZero = i.date;
    return { ...i, running: fromCents(run) };
  });
  return {
    balance, ins: fromCents(ins), outs: fromCents(outs), essentialOuts: fromCents(ess),
    afterEssentials: fromCents(cents(balance) - ess), afterAll: fromCents(cents(balance) + ins - outs), lowest, belowZero, steps
  };
}

// ---- limits, goals, debts ----
export function limitSpent(l: Limit, txns: Row<Txn>[], key: string): number {
  let c = 0;
  if ((l.kind ?? 'month') === 'project') {
    const p = norm(l.name);
    for (const t of txns) if (norm(t.data.project) === p) c += t.data.kind === 'out' ? cents(t.data.amount) : -cents(t.data.amount);
    return fromCents(c);
  }
  const cat = norm(l.name);
  for (const t of txns) {
    if (t.data.kind !== 'out' || monthKey(t.data.date) !== key) continue;
    if (!cat || norm(t.data.category) === cat) c += cents(t.data.amount);
  }
  return fromCents(c);
}
export interface LimitState { spent: number; left: number; over: boolean; ratio: number }
export function limitState(l: Limit, txns: Row<Txn>[], key: string): LimitState {
  const spent = limitSpent(l, txns, key);
  const left = fromCents(cents(l.amount) - cents(spent));
  return { spent, left, over: left < 0, ratio: l.amount > 0 ? Math.max(0, Math.min(1, spent / l.amount)) : 0 };
}
export const limitName = (l: Limit): string => ((l.kind ?? 'month') === 'month' && !(l.name ?? '').trim() ? 'The whole month' : (l.name ?? '').trim());

export interface GoalState { saved: number; target: number; left: number; pct: number; done: boolean; monthsLeft: number | null; perMonth: number | null }
export function goalState(g: Goal, todayIso: string): GoalState {
  const saved = g.saved ?? 0;
  const left = fromCents(Math.max(0, cents(g.target) - cents(saved)));
  let monthsLeft: number | null = null, per: number | null = null;
  if (g.due && g.due > todayIso && left > 0) {
    monthsLeft = Math.max(1, Math.ceil(daysBetween(todayIso, g.due) / 30.4375));
    per = Math.ceil((cents(left) / monthsLeft)) / 100;
  }
  return { saved, target: g.target, left, pct: g.target > 0 ? Math.min(100, Math.floor((saved / g.target) * 100)) : 0, done: left === 0, monthsLeft, perMonth: per };
}
export interface DebtState { owed: number; original: number | null; paidPct: number | null; paymentsLeft: number | null; done: boolean }
export function debtState(d: Debt): DebtState {
  const original = d.original && d.original > 0 ? d.original : null;
  return {
    owed: d.owed, original,
    paidPct: original ? Math.max(0, Math.min(100, Math.floor(((original - d.owed) / original) * 100))) : null,
    paymentsLeft: d.payment && d.payment > 0 && d.owed > 0 ? Math.ceil(cents(d.owed) / cents(d.payment)) : null,
    done: d.owed === 0
  };
}
/** What a recorded debt payment does: the amount owed goes down (never below zero) and the payment is logged. */
export function payDebt(d: Debt, amount: number, todayIso: string): { owed: number; log: { date: string; amount: number }[] } {
  const paid = Math.min(amount, d.owed);
  return { owed: fromCents(cents(d.owed) - cents(paid)), log: [...(d.log ?? []), { date: todayIso, amount: paid }].slice(-200) };
}

// ---- Today ----
export interface BillDue { key: string; id: string; title: string; text: string; date: string }
/** What from the money part belongs on Today: bills due soon or recently due and not yet marked. No amounts on the front page.
 *  Recovery keeps only the essential bills due today, tomorrow or just past. Nothing is moved, skipped or marked. */
export function billsDue(recs: Row<Recurring>[], txns: Row<Txn>[], todayIso: string, mode: 'recovery' | 'normal' | 'high'): BillDue[] {
  const horizon = mode === 'recovery' ? 1 : 7;
  const list = [...recentlyDue(recs, txns, todayIso, 7), ...upcoming(recs, txns, todayIso, plusDays(todayIso, horizon))].filter((i) => i.kind === 'out' && (mode !== 'recovery' || i.essential));
  return list.map((i) => {
    const n = daysBetween(todayIso, i.date);
    return { key: `${i.id}-${i.date}`, id: i.id, title: i.label, date: i.date, text: n === 0 ? 'due today' : n === 1 ? 'due tomorrow' : n < 0 ? (n === -1 ? 'was due yesterday' : `was due ${-n} days ago`) : `due in ${n} days` };
  }).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

// ---- export ----
const cell = (s: string): string => {
  const t = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
/** A spreadsheet file the French way (semicolons, decimal commas). Text that could be read as a formula is made safe. */
export function txnCsv(txns: Row<Txn>[]): string {
  const rows = txns.slice().sort((a, b) => (a.data.date < b.data.date ? -1 : a.data.date > b.data.date ? 1 : 0));
  const head = ['Date', 'Type', 'Amount (EUR)', 'Category', 'Label', 'Project', 'Note'].join(';');
  const lines = rows.map((r) => {
    const d = r.data;
    return [d.date, d.kind === 'in' ? 'Income' : 'Expense', d.amount.toFixed(2).replace('.', ','), cell(d.category ?? ''), cell(d.label ?? ''), cell(d.project ?? ''), cell((d.note ?? '').replace(/\r?\n/g, ' '))].join(';');
  });
  return [head, ...lines].join('\r\n') + '\r\n';
}

/** "13 Dec" for a list; the year only when it is not the current one. */
export function dayMonth(iso: string, todayIso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const showYear = iso.slice(0, 4) !== todayIso.slice(0, 4);
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', ...(showYear ? { year: 'numeric' } : {}) }).format(new Date(Date.UTC(y, m - 1, d)));
}
/** Category names for a suggestion list: what she has used, then the starter names she has not. */
export function categoryNames(txns: { data: { category?: string; kind: Kind } }[], recs: { data: { category?: string; kind: Kind } }[], kind: Kind, starter: string[]): string[] {
  const seen = new Map<string, string>();
  for (const r of [...txns, ...recs]) { const c = (r.data.category ?? '').trim(); if (c && r.data.kind === kind && !seen.has(c.toLowerCase())) seen.set(c.toLowerCase(), c); }
  for (const s of starter) if (!seen.has(s.toLowerCase())) seen.set(s.toLowerCase(), s);
  return [...seen.values()];
}
