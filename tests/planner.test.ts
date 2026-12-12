import { describe, expect, it } from 'vitest';
import { freshStore } from './helpers';
import { validate } from '../src/lib/core/schemas';
import { parisMinutes } from '../src/lib/core/dates';
import { toggleTask } from '../src/lib/core/tasks';
import { studyDates } from '../src/lib/core/study';
import {
  addDaysIso, addMonthsClamped, dayDiff, dayRange, describeRepeat, freeSlot, inboxFilter, isUnscheduled, itemsByDay, layoutDay, mondayOf, monthGrid,
  nextInSeries, nextTaskCopy, occurrences, seriesDates, toMin, fromMin, type EventData, type PItem
} from '../src/lib/core/planner';

const ev = (data: Partial<EventData> & { title: string; day: string }, id = 'e1') => ({ id, data: { all_day: false, start: '10:00', end: '11:00', ...data } as EventData });

describe('calendar dates', () => {
  it('weeks start on Monday', () => {
    expect(mondayOf('2026-12-12')).toBe('2026-12-07'); // a Saturday
    expect(mondayOf('2026-12-14')).toBe('2026-12-14'); // a Monday
    expect(mondayOf('2026-12-13')).toBe('2026-12-07'); // a Sunday belongs to the week before
  });
  it('month grids are whole Monday-first weeks that cover the month', () => {
    const g = monthGrid('2026-12-12');
    expect(g.length % 7).toBe(0);
    expect(g[0]).toBe('2026-11-30');
    expect(g).toContain('2026-12-31');
    expect(monthGrid('2027-02-10').length).toBe(28); // 1 Feb 2027 is a Monday: exactly four weeks
  });
  it('month arrows clamp to the last day of a shorter month', () => {
    expect(addMonthsClamped('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonthsClamped('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonthsClamped('2026-12-15', 1)).toBe('2027-01-15');
    expect(addMonthsClamped('2026-01-15', -1)).toBe('2025-12-15');
  });
  it('clock helpers round-trip and the Paris clock follows daylight saving', () => {
    expect(fromMin(toMin('09:05'))).toBe('09:05');
    expect(parisMinutes(new Date('2026-12-12T12:20:00Z'))).toBe(13 * 60 + 20); // winter: UTC+1
    expect(parisMinutes(new Date('2026-07-12T12:20:00Z'))).toBe(14 * 60 + 20); // summer: UTC+2
  });
  it('a day is the same length across the clock change (dates never slide)', () => {
    expect(dayDiff('2026-03-28', '2026-03-30')).toBe(2);
    expect(addDaysIso('2026-03-28', 2)).toBe('2026-03-30');
    expect(addDaysIso('2026-10-24', 2)).toBe('2026-10-26');
  });
});

describe('repeating series', () => {
  it('daily and weekly series, with an interval and an end date', () => {
    expect(seriesDates('2026-12-01', { freq: 'daily', interval: 2 }, '2026-12-01', '2026-12-08')).toEqual(['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-07']);
    expect(seriesDates('2026-12-02', { freq: 'weekly', interval: 1 }, '2026-12-10', '2026-12-31')).toEqual(['2026-12-16', '2026-12-23', '2026-12-30']);
    expect(seriesDates('2026-12-02', { freq: 'weekly', interval: 1, until: '2026-12-20' }, '2026-12-01', '2026-12-31')).toEqual(['2026-12-02', '2026-12-09', '2026-12-16']);
    expect(seriesDates('2026-12-02', { freq: 'weekly', interval: 2 }, '2026-12-01', '2026-12-31')).toEqual(['2026-12-02', '2026-12-16', '2026-12-30']);
  });
  it('monthly series skip months that lack the date (31st) instead of moving it', () => {
    expect(seriesDates('2026-01-31', { freq: 'monthly', interval: 1 }, '2026-01-01', '2026-06-30')).toEqual(['2026-01-31', '2026-03-31', '2026-05-31']);
    expect(seriesDates('2026-01-15', { freq: 'monthly', interval: 2 }, '2026-01-01', '2026-07-31')).toEqual(['2026-01-15', '2026-03-15', '2026-05-15', '2026-07-15']);
  });
  it('yearly series on 29 February only happen in leap years', () => {
    expect(seriesDates('2024-02-29', { freq: 'yearly', interval: 1 }, '2024-01-01', '2033-12-31')).toEqual(['2024-02-29', '2028-02-29', '2032-02-29']);
  });
  it('the next date is strictly after the given one, and a series that ended has none', () => {
    expect(nextInSeries('2026-12-07', { freq: 'weekly', interval: 1 }, '2026-12-07')).toBe('2026-12-14');
    expect(nextInSeries('2026-12-07', { freq: 'weekly', interval: 1 }, '2026-12-10')).toBe('2026-12-14');
    expect(nextInSeries('2026-12-07', { freq: 'weekly', interval: 1, until: '2026-12-10' }, '2026-12-07')).toBeNull();
  });
  it('far-off windows are cheap and exact', () => {
    expect(seriesDates('2026-12-07', { freq: 'weekly', interval: 1 }, '2046-01-01', '2046-01-14').length).toBe(2);
  });
  it('describes a repeat in plain words', () => {
    expect(describeRepeat(null)).toBe('Does not repeat');
    expect(describeRepeat({ freq: 'weekly', interval: 1 })).toBe('Every week');
    expect(describeRepeat({ freq: 'monthly', interval: 3 })).toBe('Every 3 months');
  });
});

describe('occurrences of an event', () => {
  it('a single event appears once, and only in its window', () => {
    const e = ev({ title: 'A', day: '2026-12-12' });
    expect(occurrences(e, '2026-12-07', '2026-12-13')).toHaveLength(1);
    expect(occurrences(e, '2026-12-14', '2026-12-20')).toHaveLength(0);
  });
  it('a repeating event appears on each date, with the original date as its key', () => {
    const e = ev({ title: 'Call', day: '2026-12-02', repeat: { freq: 'weekly', interval: 1 } });
    const o = occurrences(e, '2026-12-07', '2026-12-20');
    expect(o.map((x) => x.date)).toEqual(['2026-12-09', '2026-12-16']);
    expect(o.every((x) => x.repeating && !x.changed)).toBe(true);
  });
  it('one occurrence can be skipped, changed, or moved to another day, without touching the others', () => {
    const e = ev({
      title: 'Call', day: '2026-12-02', repeat: { freq: 'weekly', interval: 1 },
      exceptions: { '2026-12-09': { cancelled: true }, '2026-12-16': { title: 'Call (long)', start: '15:00', end: '16:30', where: 'Elsewhere' }, '2026-12-23': { day: '2026-12-25' } }
    });
    const o = occurrences(e, '2026-12-01', '2026-12-31');
    expect(o.map((x) => x.date)).toEqual(['2026-12-02', '2026-12-16', '2026-12-25', '2026-12-30']);
    const changed = o.find((x) => x.origDate === '2026-12-16')!;
    expect(changed).toMatchObject({ title: 'Call (long)', start: 15 * 60, end: 16 * 60 + 30, where: 'Elsewhere', changed: true });
    expect(o.find((x) => x.origDate === '2026-12-02')).toMatchObject({ title: 'Call', start: 600, changed: false });
    // a moved occurrence is found from the window it moved into, even if its original date is outside it
    expect(occurrences(e, '2026-12-24', '2026-12-26').map((x) => x.date)).toEqual(['2026-12-25']);
    expect(occurrences(e, '2026-12-22', '2026-12-23')).toHaveLength(0);
  });
  it('exceptions on an event that does not repeat are ignored', () => {
    const e = ev({ title: 'A', day: '2026-12-12', exceptions: { '2026-12-12': { cancelled: true } } });
    expect(occurrences(e, '2026-12-12', '2026-12-12')).toHaveLength(1);
  });
  it('a multi-day all-day event is found from any day it covers, and a repeating one from before its start', () => {
    const e = ev({ title: 'Trip', day: '2026-12-10', end_day: '2026-12-13', all_day: true, start: null, end: null });
    expect(occurrences(e, '2026-12-12', '2026-12-12')).toHaveLength(1);
    expect(occurrences(e, '2026-12-14', '2026-12-20')).toHaveLength(0);
    const r = ev({ title: 'Trip', day: '2026-12-10', end_day: '2026-12-13', all_day: true, start: null, end: null, repeat: { freq: 'weekly', interval: 1 } });
    expect(occurrences(r, '2026-12-19', '2026-12-19').map((x) => x.origDate)).toEqual(['2026-12-17']);
  });
});

describe('what is on each day', () => {
  const cals = [{ id: 'cw', data: { name: 'Writing', slot: 1 } }, { id: 'ch', data: { name: 'Hidden', slot: 4, hidden: true } }];
  const tasks = [
    { id: 't1', data: { title: 'Plan', plan_day: '2026-12-12', plan_start: '11:00', minutes: 45 } },
    { id: 't2', data: { title: 'Deadline task', due: '2026-12-15' } },
    { id: 't3', data: { title: 'Both', plan_day: '2026-12-14', due: '2026-12-14' } },
    { id: 't4', data: { title: 'Done', plan_day: '2026-12-12', done_at: '2026-12-11T10:00:00Z' } },
    { id: 't5', data: { title: 'Converted', plan_day: '2026-12-12', converted_to: 'e9' } }
  ];
  const events = [ev({ title: 'Mine', day: '2026-12-12', calendar: 'cw' }, 'e1'), ev({ title: 'Secret', day: '2026-12-12', calendar: 'ch' }, 'e2'), ev({ title: 'Birthday', day: '2026-12-12', all_day: true, start: null, end: null }, 'e3')];
  const map = itemsByDay('2026-12-07', '2026-12-20', { events, tasks, calendars: cals, todayIso: '2026-12-12', chips: [{ date: '2026-12-12', label: 'Deadline: X', room: 'From the Study', href: '#study/1' }] });
  it('puts events, time blocks, deadlines and other rooms\' dates on the right day', () => {
    const day = map.get('2026-12-12')!;
    expect(day.map((i) => `${i.kind}:${i.title}`)).toEqual(['chip:Deadline: X', 'event:Birthday', 'event:Mine', 'task:Plan']); // all-day first, then by time
    expect(day.find((i) => i.title === 'Plan')).toMatchObject({ start: 660, end: 705, allDay: false });
    expect(map.get('2026-12-15')!.map((i) => i.kind)).toEqual(['due']);
  });
  it('hides a hidden calendar, finished tasks (unless asked) and tasks turned into events', () => {
    const titles = [...map.values()].flat().map((i) => i.title);
    expect(titles).not.toContain('Secret');
    expect(titles).not.toContain('Done');
    expect(titles).not.toContain('Converted');
  });
  it('a task with both a planned day and the same deadline appears once', () => {
    expect(map.get('2026-12-14')!.filter((i) => i.title === 'Both')).toHaveLength(1);
  });
  it('calendar colours come from the calendar, with a default for events that have none', () => {
    const day = map.get('2026-12-12')!;
    expect(day.find((i) => i.title === 'Mine')!.slot).toBe(1);
    expect(day.find((i) => i.title === 'Birthday')!.slot).toBe(2);
  });
  it('finished tasks can be shown when asked', () => {
    const m = itemsByDay('2026-12-12', '2026-12-12', { events: [], tasks, calendars: [], todayIso: '2026-12-12', showDone: true });
    expect(m.get('2026-12-12')!.find((i) => i.title === 'Done')).toMatchObject({ done: true });
  });
});

describe('a day on the timeline', () => {
  const it_ = (key: string, s: number, e: number): PItem => ({ key, kind: 'event', id: key, date: 'd', allDay: false, start: s, end: e, title: key, slot: 0, calendar: null });
  it('overlapping items sit side by side; others keep the full width', () => {
    const laid = layoutDay([it_('a', 600, 660), it_('b', 630, 700), it_('c', 900, 960)]);
    const by = Object.fromEntries(laid.map((l) => [l.item.key, l]));
    expect([by.a!.lane, by.b!.lane, by.a!.lanes, by.b!.lanes]).toEqual([0, 1, 2, 2]);
    expect([by.c!.lane, by.c!.lanes]).toEqual([0, 1]);
  });
  it('items that merely touch do not overlap', () => {
    const laid = layoutDay([it_('a', 600, 660), it_('b', 660, 720)]);
    expect(laid.map((l) => l.lanes)).toEqual([1, 1]);
  });
  it('the timeline widens for early or late items and never shrinks below 07:00 to 21:00', () => {
    expect(dayRange([])).toEqual({ from: 7, to: 21 });
    expect(dayRange([it_('a', 5 * 60 + 30, 6 * 60), it_('b', 21 * 60, 22 * 60 + 15)])).toEqual({ from: 5, to: 23 });
  });
  it('finds the first free gap, never in the past, never overlapping', () => {
    const busy = [{ start: 9 * 60, end: 10 * 60 }, { start: 10 * 60 + 15, end: 11 * 60 }];
    expect(freeSlot([], 30)).toBe(8 * 60);
    expect(freeSlot(busy, 30)).toBe(8 * 60);
    expect(freeSlot(busy, 90)).toBe(11 * 60);
    expect(freeSlot(busy, 15, 9 * 60 + 10)).toBe(10 * 60); // 10:00 to 10:15 is the gap
    expect(freeSlot(busy, 60, 13 * 60 + 20)).toBe(13 * 60 + 30);
    expect(freeSlot(busy, 60, 20 * 60 + 10)).toBeNull();
    expect(freeSlot([{ start: null, end: null, allDay: true }], 30)).toBe(8 * 60); // all-day items do not block
  });
});

describe('repeating tasks', () => {
  it('the next copy is the next date after today, so a late task does not leave a backlog', () => {
    const copy = nextTaskCopy({ title: 'Water plants', plan_day: '2026-12-07', repeat: { freq: 'weekly', interval: 1 } }, '2026-12-12')!;
    expect(copy.plan_day).toBe('2026-12-14');
    expect(copy.parked_until).toBe('2026-12-14');
  });
  it('finished early, it continues from its own date', () => {
    expect(nextTaskCopy({ title: 'x', due: '2026-12-20', repeat: { freq: 'weekly', interval: 1 } }, '2026-12-12')!.due).toBe('2026-12-27');
  });
  it('keeps the time, the gap to the deadline and the other details, and resets the steps', () => {
    const c = nextTaskCopy({ title: 'Plan', plan_day: '2026-12-07', plan_start: '09:30', due: '2026-12-09', minutes: 20, energy: 'low', steps: [{ text: 'a', done: true }], notes: 'n', repeat: { freq: 'weekly', interval: 1 } }, '2026-12-07')!;
    expect(c).toMatchObject({ plan_day: '2026-12-14', plan_start: '09:30', due: '2026-12-16', minutes: 20, energy: 'low', notes: 'n' });
    expect(c.steps).toEqual([{ text: 'a', done: false }]);
    expect(c.done_at).toBeUndefined();
  });
  it('no repeat, no date, or a finished series gives no copy', () => {
    expect(nextTaskCopy({ title: 'x', due: '2026-12-20' }, '2026-12-12')).toBeNull();
    expect(nextTaskCopy({ title: 'x', repeat: { freq: 'daily', interval: 1 } }, '2026-12-12')).toBeNull();
    expect(nextTaskCopy({ title: 'x', due: '2026-12-10', repeat: { freq: 'daily', interval: 1, until: '2026-12-11' } }, '2026-12-12')).toBeNull();
  });
  it('ticking a repeating task makes the next copy, and one Undo takes back both', async () => {
    const { store } = await freshStore();
    const t = store.create('task', { title: 'Water plants', plan_day: '2026-12-12', repeat: { freq: 'daily', interval: 1 } });
    const r = toggleTask(store, t, '2026-12-12', '2026-12-12T09:00:00Z');
    expect(r.next).toBe('2026-12-13');
    expect(store.get(t.id)!.data.done_at).toBe('2026-12-12T09:00:00Z');
    const open = store.list('task').filter((x) => !x.data.done_at);
    expect(open).toHaveLength(1);
    expect(open[0]!.data).toMatchObject({ title: 'Water plants', plan_day: '2026-12-13', parked_until: '2026-12-13' });
    store.undo();
    expect(store.list('task')).toHaveLength(1);
    expect(store.get(t.id)!.data.done_at).toBeUndefined();
  });
  it('ticking an ordinary task just completes it; unticking reopens it', async () => {
    const { store } = await freshStore();
    const t = store.create('task', { title: 'x' });
    expect(toggleTask(store, t, '2026-12-12').next).toBeNull();
    expect(store.get(t.id)!.data.done_at).toBeTruthy();
    toggleTask(store, store.get(t.id)!, '2026-12-12');
    expect(store.get(t.id)!.data.done_at).toBeNull();
    expect(store.list('task')).toHaveLength(1);
  });
});

describe('inbox', () => {
  const t = (id: string, data: Record<string, unknown>) => ({ id, data: { title: id, ...data } as never });
  it('lists only open tasks with no planned day that are not parked or converted', () => {
    const rows = [t('a', {}), t('b', { plan_day: '2026-12-12' }), t('c', { done_at: 'x' }), t('d', { parked_until: '2026-12-13' }), t('e', { parked_until: '2026-12-12' }), t('f', { converted_to: 'q' })];
    expect(rows.filter((r) => isUnscheduled(r, '2026-12-12')).map((r) => r.id)).toEqual(['a', 'e']);
  });
  it('filters by the owner\'s own words about energy and length, never by a guess', () => {
    const rows = [t('a', { energy: 'low', minutes: 5 }), t('b', { energy: 'high', minutes: 60 }), t('c', {})];
    expect(inboxFilter(rows, 'low').map((r) => r.id)).toEqual(['a']);
    expect(inboxFilter(rows, 'quick').map((r) => r.id)).toEqual(['a']);
    expect(inboxFilter(rows, 'all')).toHaveLength(3);
  });
});

describe('Study dates in the Planner', () => {
  const rows: any[] = [
    { id: 'm', data: { org: 'CAF', subject: 'Review', turn: 'me', next: 'Send form', next_due: '2026-12-14', deadline: '2026-12-20' } },
    { id: 'w', data: { org: 'MDPH', subject: 'Renewal', turn: 'them', ask_again: '2026-12-16' } },
    { id: 'd', data: { org: 'Bank', subject: 'Close', turn: 'done', deadline: '2026-12-18' } }
  ];
  it('shows deadlines, next-step dates and ask-again dates of open cases, never finished ones', () => {
    expect(studyDates(rows, 'normal').map((x) => x.label)).toEqual(['Deadline: CAF · Review', 'Do by: Send form', 'Ask again: MDPH · Renewal']);
  });
  it('in Recovery only hard deadlines', () => {
    expect(studyDates(rows, 'recovery').map((x) => x.label)).toEqual(['Deadline: CAF · Review']);
  });
});

describe('records', () => {
  it('an event needs a title, a date, and a start before its end', () => {
    expect(() => validate('event', { title: '', day: '2026-12-12', start: '10:00', end: '11:00' })).toThrow();
    expect(() => validate('event', { title: 'A', day: '12/12/2026', start: '10:00', end: '11:00' })).toThrow();
    expect(() => validate('event', { title: 'A', day: '2026-12-12', start: '11:00', end: '10:00' })).toThrow(/end must be after/);
    expect(() => validate('event', { title: 'A', day: '2026-12-12', start: '10:00' })).toThrow(/start and an end/);
    expect(validate('event', { title: 'A', day: '2026-12-12', start: '10:00', end: '11:00' })).toMatchObject({ tz: 'Europe/Paris', all_day: false });
  });
  it('an all-day event needs no times, and a multi-day one cannot end before it starts', () => {
    expect(validate('event', { title: 'A', day: '2026-12-12', all_day: true })).toMatchObject({ all_day: true });
    expect(() => validate('event', { title: 'A', day: '2026-12-12', end_day: '2026-12-10', all_day: true })).toThrow(/cannot be before/);
  });
  it('unknown fields on an event are kept', () => {
    expect(validate('event', { title: 'A', day: '2026-12-12', start: '10:00', end: '11:00', google_id: 'abc' })).toMatchObject({ google_id: 'abc' });
  });
  it('a task keeps working with the old shape, and a repeat needs a date to repeat from', () => {
    expect(validate('task', { title: 'x' })).toMatchObject({ title: 'x' });
    expect(() => validate('task', { title: 'x', repeat: { freq: 'daily', interval: 1 } })).toThrow(/date to repeat from/);
    expect(validate('task', { title: 'x', due: '2026-12-12', repeat: { freq: 'daily' } })).toMatchObject({ repeat: { freq: 'daily', interval: 1 } });
    expect(() => validate('task', { title: 'x', plan_start: '10:00' })).toThrow(/needs a day/);
    expect(() => validate('task', { title: 'x', due: 'tomorrow' })).toThrow();
  });
  it('a calendar needs a name and one of six colours', () => {
    expect(validate('calendar', { name: 'Writing' })).toMatchObject({ slot: 0 });
    expect(() => validate('calendar', { name: 'x', slot: 6 })).toThrow();
    expect(() => validate('calendar', { name: ' ' })).toThrow();
  });
});
