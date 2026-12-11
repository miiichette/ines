import { describe, expect, it } from 'vitest';
import { daysBetween, docProgress, dueItems, groupCases, lastContact, niceDate, parseDocLines, sortHistory, turnOf, whenText, caseTitle } from '../src/lib/core/study';
import { validate } from '../src/lib/core/schemas';

type D = { org?: string; subject?: string; turn?: string; next?: string; next_due?: string | null; ask_again?: string | null; deadline?: string | null };
let n = 0;
const row = (data: D, id = `c${++n}`) => ({ id, created_at: `2026-01-01T00:00:${String(n).padStart(2, '0')}Z`, data });
const TODAY = '2026-12-11';

describe('dates', () => {
  it('counts calendar days, across months and years, with no time-zone drift', () => {
    expect(daysBetween('2026-12-11', '2026-12-11')).toBe(0);
    expect(daysBetween('2026-12-11', '2026-12-12')).toBe(1);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2); // across the clocks changing
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
    expect(daysBetween('2026-12-11', '2026-12-01')).toBe(-10);
  });
  it('says dates in neutral words', () => {
    expect(whenText('2026-12-11', TODAY)).toBe('today');
    expect(whenText('2026-12-12', TODAY)).toBe('tomorrow');
    expect(whenText('2026-12-10', TODAY)).toBe('yesterday');
    expect(whenText('2026-12-16', TODAY)).toBe('in 5 days');
    expect(whenText('2026-12-08', TODAY)).toBe('3 days ago');
    expect(whenText(null, TODAY)).toBe('');
    expect(niceDate('2027-01-15')).toBe('15 Jan 2027');
  });
});

describe('the three groups', () => {
  it('splits by whose turn it is; an unknown turn counts as mine; nothing is dropped', () => {
    const rows = [row({ org: 'A', turn: 'me' }), row({ org: 'B', turn: 'them' }), row({ org: 'C', turn: 'done' }), row({ org: 'D', turn: 'whatever' }), row({ org: 'E' })];
    const g = groupCases(rows);
    expect(g.me.map((r) => r.data.org)).toEqual(expect.arrayContaining(['A', 'D', 'E']));
    expect(g.them).toHaveLength(1);
    expect(g.done).toHaveLength(1);
    expect(g.me.length + g.them.length + g.done.length).toBe(rows.length);
    expect(turnOf({ turn: 'weird' })).toBe('me');
  });
  it('puts the nearest date first in My move (deadline or next step), undated last', () => {
    const g = groupCases([row({ org: 'none' }), row({ org: 'later', deadline: '2027-02-01' }), row({ org: 'soon', next_due: '2026-12-20' }), row({ org: 'soonest', deadline: '2026-12-15', next_due: '2027-01-01' })]);
    expect(g.me.map((r) => r.data.org)).toEqual(['soonest', 'soon', 'later', 'none']);
  });
  it('puts the earliest "ask again" first while waiting', () => {
    const g = groupCases([row({ org: 'b', turn: 'them', ask_again: '2026-12-30' }), row({ org: 'a', turn: 'them', ask_again: '2026-12-12' }), row({ org: 'z', turn: 'them' })]);
    expect(g.them.map((r) => r.data.org)).toEqual(['a', 'b', 'z']);
  });
});

describe('what the Study puts on Today', () => {
  const rows = [
    row({ org: 'CAF', subject: 'review', turn: 'them', ask_again: '2026-12-11' }),
    row({ org: 'MDPH', subject: 'renewal', turn: 'me', next: 'Book the appointment', next_due: '2026-12-10', deadline: '2026-12-20' }),
    row({ org: 'Bank', subject: 'close', turn: 'done', deadline: '2026-12-12', ask_again: '2026-12-01' }),
    row({ org: 'Far', turn: 'me', deadline: '2027-06-01' }),
    row({ org: 'Future ask', turn: 'them', ask_again: '2026-12-25' })
  ];
  it('shows only what is due, deadlines first, never a finished case', () => {
    const d = dueItems(rows, TODAY, 'normal');
    expect(d.map((x) => `${x.kind}:${x.title}`)).toEqual(['deadline:MDPH · renewal', 'next:MDPH · renewal', 'ask:CAF · review']);
    expect(d.some((x) => x.title.startsWith('Bank'))).toBe(false); // done: resting
    expect(d.some((x) => x.title.startsWith('Far'))).toBe(false); // deadline far away
    expect(d.some((x) => x.title.startsWith('Future ask'))).toBe(false);
  });
  it('keeps only near hard deadlines in Recovery, and changes nothing', () => {
    const before = JSON.stringify(rows);
    expect(dueItems(rows, TODAY, 'recovery')).toHaveLength(0); // the MDPH deadline is 9 days away: outside the 7-day window
    const close = [...rows, row({ org: 'Soon', turn: 'me', deadline: '2026-12-14' })];
    expect(dueItems(close, TODAY, 'recovery').map((x) => x.title)).toEqual(['Soon']);
    expect(JSON.stringify(rows)).toBe(before);
  });
  it('says plainly, and without alarm, when a deadline date has passed', () => {
    const d = dueItems([row({ org: 'X', turn: 'me', deadline: '2026-12-01' })], TODAY, 'normal');
    expect(d[0]!.text).toContain('has passed');
    expect(d[0]!.text).not.toMatch(/late|overdue|missed|urgent/i);
  });
  it('treats the 14-day and 7-day edges inclusively', () => {
    expect(dueItems([row({ turn: 'me', org: 'e', deadline: '2026-12-25' })], TODAY, 'normal')).toHaveLength(1); // exactly 14 days
    expect(dueItems([row({ turn: 'me', org: 'e', deadline: '2026-12-26' })], TODAY, 'normal')).toHaveLength(0);
    expect(dueItems([row({ turn: 'me', org: 'e', deadline: '2026-12-18' })], TODAY, 'recovery')).toHaveLength(1); // exactly 7 days
    expect(dueItems([row({ turn: 'me', org: 'e', deadline: '2026-12-19' })], TODAY, 'recovery')).toHaveLength(0);
  });
});

describe('document lists', () => {
  it('turns a pasted list into names: bullets, numbers and ticks stripped, blanks and repeats dropped', () => {
    expect(parseDocLines('- Form\n• ID copy\n1. Proof of address\n2) Payslip\n☐ Photo\n\n   \nform\n')).toEqual(['Form', 'ID copy', 'Proof of address', 'Payslip', 'Photo']);
  });
  it('keeps the words of a line that merely starts with a number or dash inside it', () => {
    expect(parseDocLines('3-month bank statements\n12 payslips')).toEqual(['3-month bank statements', '12 payslips']);
  });
  it('caps the list and the length of each line', () => {
    expect(parseDocLines(Array.from({ length: 150 }, (_, i) => `doc ${i}`).join('\n'))).toHaveLength(100);
    expect(parseDocLines('x'.repeat(500))[0]).toHaveLength(300);
  });
  it('counts what has been sent', () => {
    expect(docProgress([{ s: 'sent' }, { s: 'have' }, { s: 'not' }, { s: 'sent' }])).toEqual({ sent: 2, have: 1, total: 4 });
    expect(docProgress(undefined)).toEqual({ sent: 0, have: 0, total: 0 });
  });
});

describe('history', () => {
  const note = (date: string, at: string) => ({ created_at: at, data: { date, created_at: at } });
  it('puts the newest first, and the later entry on top within one day', () => {
    const s = sortHistory([note('2026-11-14', '2026-11-14T09:00:00Z'), note('2026-11-20', '2026-11-20T09:00:00Z'), note('2026-11-20', '2026-11-20T17:00:00Z')]);
    expect(s.map((x) => x.created_at)).toEqual(['2026-11-20T17:00:00Z', '2026-11-20T09:00:00Z', '2026-11-14T09:00:00Z']);
  });
  it('finds the last contact', () => {
    expect(lastContact([{ data: { date: '2026-11-14' } }, { data: { date: '2026-11-20' } }])).toBe('2026-11-20');
    expect(lastContact([])).toBeNull();
  });
});

describe('records', () => {
  it('needs an organisation or a few words, and nothing else', () => {
    expect(() => validate('case', { org: '', subject: '' })).toThrow();
    expect(validate('case', { org: 'CAF' })).toMatchObject({ org: 'CAF', turn: 'me' });
    expect(validate('case', { subject: 'something' })).toMatchObject({ subject: 'something' });
    expect(caseTitle({ org: 'CAF' })).toBe('CAF');
    expect(caseTitle({ org: 'CAF', subject: 'review' })).toBe('review');
  });
  it('accepts real dates only, and keeps fields it does not know', () => {
    expect(() => validate('case', { org: 'x', deadline: '15/01/2027' })).toThrow();
    expect(() => validate('case', { org: 'x', turn: 'sideways' })).toThrow();
    expect(validate('case', { org: 'x', deadline: null, ask_again: '2026-12-11', future: 1 })).toMatchObject({ future: 1, ask_again: '2026-12-11' });
  });
  it('keeps documents and reference numbers in a bounded shape', () => {
    const c = validate('case', { org: 'x', docs: [{ t: 'Form' }], refs: [{ k: 'File number', v: '123' }] }) as any;
    expect(c.docs[0].s).toBe('not');
    expect(() => validate('case', { org: 'x', docs: [{ t: '   ' }] })).toThrow();
  });
  it('validates history entries', () => {
    expect(validate('casenote', { case: 'c', date: '2026-11-14', text: 'Sent the form' })).toMatchObject({ kind: 'in' });
    expect(() => validate('casenote', { case: 'c', date: 'yesterday', text: 'x' })).toThrow();
    expect(() => validate('casenote', { case: 'c', date: '2026-11-14', text: '  ' })).toThrow();
  });
});
