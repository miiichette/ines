import { describe, expect, it } from 'vitest';
import {
  amountText, balanceNow, billsDue, debtState, dueDates, everyText, forecast, goalState, isSettled, limitName, limitState, monthLabel, monthTotals, monthsHistory,
  nextDue, parseAmount, payDebt, perMonth, perYear, plusDays, recentlyDue, settleTxn, shiftMonth, subscriptions, txnCsv, txnsInMonth, upcoming,
  type Recurring, type Txn
} from '../src/lib/core/money';
import { validate } from '../src/lib/core/schemas';

const TODAY = '2026-12-13';
const rec = (id: string, data: Recurring) => ({ id, data });
const tx = (id: string, data: Txn, created_at = '2026-12-01T00:00:00Z') => ({ id, created_at, data });
const rent = rec('r1', { label: 'Rent', kind: 'out', amount: 500, every: 'month', start: '2026-01-31', essential: true });

describe('amounts', () => {
  it('reads what is typed by hand', () => {
    expect(parseAmount('12,5')).toBe(12.5);
    expect(parseAmount('12.50')).toBe(12.5);
    expect(parseAmount(' 1 200,50 € ')).toBe(1200.5);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeUndefined();
    expect(parseAmount('1.200,50')).toBeUndefined();
    expect(parseAmount('12,555')).toBeUndefined();
    expect(parseAmount('-5')).toBeUndefined();
    expect(parseAmount('-5', true)).toBe(-5);
    expect(parseAmount('99999999')).toBeUndefined();
  });
  it('writes an amount back for a text box', () => {
    expect(amountText(12)).toBe('12');
    expect(amountText(12.5)).toBe('12,50');
    expect(amountText(0.07)).toBe('0,07');
  });
});

describe('dates', () => {
  it('adds days and months without time zones', () => {
    expect(plusDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(plusDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(monthLabel('2026-12')).toBe('December 2026');
  });
});

describe('when an expected item falls', () => {
  it('keeps the day of the month and shortens it in short months, never drifting', () => {
    expect(dueDates(rent.data, '2026-01-01', '2026-05-31')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31']);
  });
  it('steps by weeks, months and years', () => {
    const w: Recurring = { label: 'x', kind: 'out', amount: 1, every: 'week', step: 2, start: '2026-12-01' };
    expect(dueDates(w, '2026-12-01', '2027-01-12')).toEqual(['2026-12-01', '2026-12-15', '2026-12-29', '2027-01-12']);
    expect(dueDates({ ...w, every: 'month', step: 3 }, '2026-12-01', '2027-12-31')).toEqual(['2026-12-01', '2027-03-01', '2027-06-01', '2027-09-01', '2027-12-01']);
    expect(dueDates({ ...w, every: 'year', step: 1, start: '2024-02-29' }, '2026-01-01', '2028-12-31')).toEqual(['2026-02-28', '2027-02-28', '2028-02-29']);
  });
  it('treats a once item as one date, and honours the end, a pause and skipped dates', () => {
    expect(dueDates({ ...rent.data, every: 'once', start: '2026-12-20' }, TODAY, '2027-12-31')).toEqual(['2026-12-20']);
    expect(dueDates({ ...rent.data, end: '2026-03-31' }, '2026-01-01', '2026-12-31')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31']);
    expect(dueDates({ ...rent.data, paused: true }, '2026-01-01', '2026-12-31')).toEqual([]);
    expect(dueDates({ ...rent.data, skips: ['2026-02-28'] }, '2026-01-01', '2026-03-31')).toEqual(['2026-01-31', '2026-03-31']);
    expect(dueDates(rent.data, '2026-12-31', '2026-12-01')).toEqual([]);
  });
  it('never lists a date before the first one', () => {
    expect(dueDates({ ...rent.data, start: '2026-12-20' }, '2026-01-01', '2026-12-31')).toEqual(['2026-12-20']);
  });
  it('finds the next date from today, today included', () => {
    expect(nextDue({ ...rent.data, start: '2026-12-13' }, TODAY)).toBe('2026-12-13');
    expect(nextDue({ ...rent.data, every: 'once', start: '2026-12-01' }, TODAY)).toBeNull();
  });
  it('words how often it is', () => {
    expect(everyText({ ...rent.data })).toBe('Every month');
    expect(everyText({ ...rent.data, every: 'week', step: 2 })).toBe('Every 2 weeks');
    expect(everyText({ ...rent.data, every: 'once' })).toBe('Once');
  });
});

describe('settling an expected item, never counted twice', () => {
  const r = rec('r1', { label: 'Phone', kind: 'out', amount: 20, every: 'month', start: '2026-12-10', essential: true });
  it('a recorded payment removes that date only', () => {
    const paid = [tx('t1', { date: '2026-12-10', kind: 'out', amount: 20, bill: 'r1', due: '2026-12-10' })];
    expect(isSettled(paid, 'r1', '2026-12-10')).toBe(true);
    expect(isSettled(paid, 'r1', '2027-01-10')).toBe(false);
    expect(upcoming([r], paid, '2026-12-01', '2027-01-31').map((i) => i.date)).toEqual(['2027-01-10']);
    expect(upcoming([r], [], '2026-12-01', '2027-01-31').map((i) => i.date)).toEqual(['2026-12-10', '2027-01-10']);
  });
  it('finds what was due in the last days and neither marked nor skipped', () => {
    expect(recentlyDue([r], [], TODAY).map((i) => i.date)).toEqual(['2026-12-10']);
    expect(recentlyDue([rec('r1', { ...r.data, skips: ['2026-12-10'] })], [], TODAY)).toEqual([]);
    expect(recentlyDue([rec('r1', { ...r.data, start: '2026-11-10' })], [], TODAY, 3).map((i) => i.date)).toEqual(['2026-12-10']);
  });
  it('mark paid records the bill as it is, dated the day it was due, or today when paid early', () => {
    expect(settleTxn(r, '2026-12-10', TODAY)).toEqual({ date: '2026-12-10', kind: 'out', amount: 20, label: 'Phone', bill: 'r1', due: '2026-12-10' });
    expect(settleTxn(r, '2026-12-20', TODAY).date).toBe(TODAY);
    expect(validate('txn', settleTxn(r, '2026-12-10', TODAY))).toBeTruthy();
  });
});

describe('what an item costs', () => {
  it('works out a month and a year, for any step', () => {
    expect(perMonth({ ...rent.data, amount: 12, every: 'year' })).toBe(1);
    expect(perYear({ ...rent.data, amount: 12, every: 'year' })).toBe(12);
    expect(perMonth({ ...rent.data, amount: 30, every: 'month', step: 3 })).toBe(10);
    expect(perYear({ ...rent.data, amount: 30, every: 'month', step: 3 })).toBe(120);
    expect(perMonth({ ...rent.data, amount: 10, every: 'week' })).toBe(43.33);
    expect(perYear({ ...rent.data, amount: 10, every: 'week' })).toBe(520);
    expect(perMonth({ ...rent.data, every: 'once' })).toBe(0);
  });
  it('adds up only subscriptions that are running', () => {
    const list = [
      rec('a', { label: 'A', kind: 'out', amount: 10, every: 'month', start: '2026-01-01', sub: true }),
      rec('b', { label: 'B', kind: 'out', amount: 24, every: 'year', start: '2026-01-01', sub: true }),
      rec('c', { label: 'C', kind: 'out', amount: 99, every: 'month', start: '2026-01-01', sub: true, paused: true }),
      rec('d', { label: 'D', kind: 'out', amount: 50, every: 'month', start: '2026-01-01' }),
      rec('e', { label: 'E', kind: 'in', amount: 50, every: 'month', start: '2026-01-01', sub: true })
    ];
    const s = subscriptions(list);
    expect(s.rows.map((r) => r.id)).toEqual(['a', 'b']);
    expect(s.month).toBe(12);
    expect(s.year).toBe(144);
  });
});

describe('a month of what happened', () => {
  const t = [
    tx('1', { date: '2026-12-02', kind: 'out', amount: 0.1, category: 'Fun' }),
    tx('2', { date: '2026-12-03', kind: 'out', amount: 0.2, category: 'fun ' }),
    tx('3', { date: '2026-12-04', kind: 'out', amount: 40, category: 'Groceries' }),
    tx('4', { date: '2026-12-05', kind: 'out', amount: 5 }),
    tx('5', { date: '2026-12-06', kind: 'in', amount: 100, category: 'Work' }),
    tx('6', { date: '2026-11-30', kind: 'out', amount: 7 })
  ];
  it('adds in whole cents and merges categories that differ by case or spaces', () => {
    const m = monthTotals(t, '2026-12');
    expect(m.out).toBe(45.3);
    expect(m.in).toBe(100);
    expect(m.net).toBe(54.7);
    expect(m.byCategory).toEqual([{ name: 'Groceries', amount: 40 }, { name: 'No category', amount: 5 }, { name: 'Fun', amount: 0.3 }]);
  });
  it('lists a month newest first and gives a history oldest first', () => {
    expect(txnsInMonth(t, '2026-12').map((x) => x.id)).toEqual(['5', '4', '3', '2', '1']);
    const h = monthsHistory(t, '2026-12', 3);
    expect(h.map((x) => x.key)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(h.map((x) => x.out)).toEqual([0, 7, 45.3]);
  });
});

describe('the balance today', () => {
  const acc = { id: 'a', created_at: '2026-12-01T08:00:00Z', updated_at: '2026-12-01T12:00:00Z', data: { balance: 100, as_of: '2026-12-01' } };
  it('counts what was recorded after the date she typed, and not after today', () => {
    const t = [
      tx('1', { date: '2026-12-02', kind: 'out', amount: 30.5 }),
      tx('2', { date: '2026-12-13', kind: 'in', amount: 10 }),
      tx('3', { date: '2026-12-14', kind: 'out', amount: 999 }),
      tx('4', { date: '2026-11-20', kind: 'out', amount: 500 }, '2026-12-02T00:00:00Z')
    ];
    expect(balanceNow(acc, t, TODAY)).toBe(79.5);
    expect(balanceNow(null, t, TODAY)).toBeNull();
  });
  it('on the same day, counts what she recorded after typing the balance and not what she recorded before', () => {
    const t = [
      tx('before', { date: '2026-12-01', kind: 'out', amount: 50 }, '2026-12-01T09:00:00Z'),
      tx('after', { date: '2026-12-01', kind: 'out', amount: 20 }, '2026-12-01T15:00:00Z')
    ];
    expect(balanceNow(acc, t, TODAY)).toBe(80);
  });
  it('can be below zero', () => {
    expect(balanceNow({ id: 'a', data: { balance: -20, as_of: '2026-12-01' } }, [], TODAY)).toBe(-20);
  });
});

describe('looking ahead', () => {
  const items = upcoming([
    rec('rent', { label: 'Rent', kind: 'out', amount: 500, every: 'month', start: '2026-12-15', essential: true }),
    rec('net', { label: 'Internet', kind: 'out', amount: 30, every: 'month', start: '2026-12-20', essential: false }),
    rec('pay', { label: 'Pay', kind: 'in', amount: 600, every: 'month', start: '2026-12-15' })
  ], [], TODAY, '2026-12-31');
  it('puts what goes out before what comes in on the same day, as the careful order', () => {
    expect(items.map((i) => i.label)).toEqual(['Rent', 'Pay', 'Internet']);
  });
  it('shows what is left after the essentials, with and without the income', () => {
    const f = forecast(400, items);
    expect(f.ins).toBe(600);
    expect(f.outs).toBe(530);
    expect(f.essentialOuts).toBe(500);
    expect(f.afterEssentials).toBe(-100);
    expect(f.afterAll).toBe(470);
    expect(f.steps.map((s) => s.running)).toEqual([-100, 500, 470]);
    expect(f.lowest).toEqual({ amount: -100, date: '2026-12-15' });
    expect(f.belowZero).toBe('2026-12-15');
  });
  it('has no low point or date below zero when nothing is expected', () => {
    const f = forecast(400, []);
    expect(f.lowest).toBeNull();
    expect(f.belowZero).toBeNull();
    expect(f.afterEssentials).toBe(400);
  });
});

describe('limits', () => {
  const t = [
    tx('1', { date: '2026-12-02', kind: 'out', amount: 40, category: 'Groceries', project: 'Desk' }),
    tx('2', { date: '2026-12-03', kind: 'out', amount: 20, category: 'Fun' }),
    tx('3', { date: '2026-11-03', kind: 'out', amount: 15, category: 'Groceries', project: 'desk' }),
    tx('4', { date: '2026-12-04', kind: 'in', amount: 5, project: 'Desk' })
  ];
  it('a category limit counts that month only; no name counts the whole month', () => {
    expect(limitState({ name: 'groceries', amount: 100 }, t, '2026-12')).toEqual({ spent: 40, left: 60, over: false, ratio: 0.4 });
    expect(limitState({ name: 'Fun', amount: 10 }, t, '2026-12')).toMatchObject({ left: -10, over: true, ratio: 1 });
    expect(limitState({ name: '', amount: 100 }, t, '2026-12').spent).toBe(60);
    expect(limitName({ name: '', amount: 1 })).toBe('The whole month');
  });
  it('a project limit counts every month, and what comes back counts against it', () => {
    expect(limitState({ kind: 'project', name: 'Desk', amount: 100 }, t, '2026-12').spent).toBe(50);
  });
});

describe('goals and debts', () => {
  it('a goal says how far it is, and what a month would take only when a date is set', () => {
    expect(goalState({ name: 'g', target: 300, saved: 100 }, TODAY)).toMatchObject({ pct: 33, left: 200, done: false, monthsLeft: null, perMonth: null });
    const g = goalState({ name: 'g', target: 300, saved: 100, due: '2027-06-13' }, TODAY);
    expect(g.monthsLeft).toBe(6);
    expect(g.perMonth).toBe(33.34);
    expect(goalState({ name: 'g', target: 300, saved: 300 }, TODAY).done).toBe(true);
    expect(goalState({ name: 'g', target: 300, saved: 400 }, TODAY).pct).toBe(100);
    expect(goalState({ name: 'g', target: 300, saved: 0, due: '2026-12-01' }, TODAY).perMonth).toBeNull();
  });
  it('a debt counts payments, never below zero, and keeps a log', () => {
    expect(debtState({ name: 'd', owed: 250, original: 1000, payment: 100 })).toEqual({ owed: 250, original: 1000, paidPct: 75, paymentsLeft: 3, done: false });
    expect(debtState({ name: 'd', owed: 0 }).done).toBe(true);
    const p = payDebt({ name: 'd', owed: 50 }, 80, TODAY);
    expect(p.owed).toBe(0);
    expect(p.log).toEqual([{ date: TODAY, amount: 50 }]);
    expect(payDebt({ name: 'd', owed: 50.1, log: [{ date: '2026-12-01', amount: 5 }] }, 0.1, TODAY).owed).toBe(50);
  });
});

describe('Today', () => {
  const r = [
    rec('rent', { label: 'Rent', kind: 'out', amount: 500, every: 'month', start: '2026-12-14', essential: true }),
    rec('net', { label: 'Internet', kind: 'out', amount: 30, every: 'month', start: '2026-12-16' }),
    rec('late', { label: 'Phone', kind: 'out', amount: 20, every: 'month', start: '2026-12-10', essential: true }),
    rec('pay', { label: 'Pay', kind: 'in', amount: 600, every: 'month', start: '2026-12-14' })
  ];
  it('lists bills due soon or just past, words only, no amounts', () => {
    const d = billsDue(r, [], TODAY, 'normal');
    expect(d.map((x) => [x.title, x.text])).toEqual([['Phone', 'was due 3 days ago'], ['Rent', 'due tomorrow'], ['Internet', 'due in 3 days']]);
    expect(JSON.stringify(d)).not.toMatch(/500|30|20\b/);
  });
  it('in Recovery keeps only essential bills due today or tomorrow, or just past', () => {
    expect(billsDue(r, [], TODAY, 'recovery').map((x) => x.title)).toEqual(['Phone', 'Rent']);
  });
  it('shows nothing once it is marked paid', () => {
    const paid = [tx('t', { date: '2026-12-10', kind: 'out', amount: 20, bill: 'late', due: '2026-12-10' })];
    expect(billsDue(r, paid, TODAY, 'normal').map((x) => x.title)).toEqual(['Rent', 'Internet']);
  });
});

describe('the spreadsheet export', () => {
  it('uses semicolons and decimal commas, quotes text, and defuses anything a spreadsheet would run as a formula', () => {
    const csv = txnCsv([
      tx('2', { date: '2026-12-05', kind: 'out', amount: 12.5, category: 'Fun', label: '=HYPERLINK("x")', note: 'a;b\nc' }),
      tx('1', { date: '2026-12-01', kind: 'in', amount: 1000, label: 'Pay', project: '@desk' })
    ]);
    const lines = csv.trim().split('\r\n');
    expect(lines[0]).toBe('Date;Type;Amount (EUR);Category;Label;Project;Note');
    expect(lines[1]).toBe('2026-12-01;Income;1000,00;;Pay;\'@desk;');
    expect(lines[2]).toBe('2026-12-05;Expense;12,50;Fun;"\'=HYPERLINK(""x"")";;"a;b c"');
  });
});

describe('the saved records', () => {
  it('a txn needs a real date and an amount above zero', () => {
    expect(() => validate('txn', { date: '2026-12-01', kind: 'out', amount: 0 })).toThrow();
    expect(() => validate('txn', { date: '12/01', kind: 'out', amount: 5 })).toThrow();
    expect(() => validate('txn', { date: '2026-12-01', kind: 'sideways', amount: 5 })).toThrow();
    expect(validate('txn', { date: '2026-12-01', kind: 'out', amount: 5, extra: 1 }).extra).toBe(1);
  });
  it('an expected item needs a name and a first date; the balance may be negative', () => {
    expect(() => validate('recurring', { label: ' ', kind: 'out', amount: 5, start: '2026-12-01' })).toThrow();
    expect(validate('recurring', { label: 'Rent', kind: 'out', amount: 5, start: '2026-12-01' }).every).toBe('month');
    expect(validate('account', { balance: -50, as_of: '2026-12-01' }).balance).toBe(-50);
    expect(() => validate('goal', { name: 'x', target: 0 })).toThrow();
    expect(validate('limit', { amount: 10 }).kind).toBe('month');
    expect(() => validate('debt', { name: 'x', owed: -1 })).toThrow();
  });
});
