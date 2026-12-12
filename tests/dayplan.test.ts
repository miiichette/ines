import { describe, expect, it } from 'vitest';
import type { PItem } from '../src/lib/core/planner';
import { anotherTime, busyBlocks, capacity, duration, findSlot, lanes, leaveBy, loadLevel, minutesOf, monthMarks, plannedMinutes, proposeDay, segments, untilNext } from '../src/lib/core/dayplan';

const ev = (id: string, start: number, end: number, travel?: number): PItem => ({ key: id, kind: 'event', id, date: '2026-12-12', allDay: false, start, end, title: id, travel });
const task = (id: string, start: number | null, minutes: number | null = 25, extra: Partial<PItem> = {}): PItem => ({ key: id, kind: 'task', id, date: '2026-12-12', allDay: start === null, start, end: start === null ? null : start + (minutes ?? 30), title: id, minutes, planned: true, ...extra });
const m = (h: number, min = 0) => h * 60 + min;

describe('basics', () => {
  it('assumes 30 minutes when a task has no length, and says it in words', () => {
    expect(minutesOf(null)).toBe(30); expect(minutesOf(0)).toBe(30); expect(minutesOf(12)).toBe(12);
    expect(duration(8)).toBe('8 min'); expect(duration(60)).toBe('1 h'); expect(duration(90)).toBe('1 h 30'); expect(duration(125)).toBe('2 h 05');
  });
  it('leave-by only exists when travel was typed', () => {
    expect(leaveBy(ev('a', m(14, 30), m(15, 15), 30))).toBe(m(14));
    expect(leaveBy(ev('a', m(14, 30), m(15, 15)))).toBeNull();
    expect(leaveBy(task('t', m(9), 10))).toBeNull();
  });
});

describe('until the next appointment', () => {
  it('counts to the next appointment and to the time to leave', () => {
    const u = untilNext([ev('past', m(9), m(10)), ev('dentist', m(14, 30), m(15, 15), 30), ev('call', m(19), m(19, 30))], m(13, 43))!;
    expect(u.item.id).toBe('dentist'); expect(u.minutes).toBe(47); expect(u.leave).toBe(m(14)); expect(u.minutesToLeave).toBe(17);
  });
  it('is null when nothing is left today, and ignores tasks', () => {
    expect(untilNext([ev('a', m(9), m(10)), task('t', m(16))], m(12))).toBeNull();
  });
  it('can say the time to leave has passed (negative), without inventing anything', () => {
    expect(untilNext([ev('d', m(14, 30), m(15), 30)], m(14, 10))!.minutesToLeave).toBe(-10);
  });
});

describe('now, next, later', () => {
  const items = [task('varnish', m(13, 45), 8), ev('dentist', m(14, 30), m(15, 15)), task('reply', m(16, 5), 25), task('water', m(17), 10), ev('call', m(19), m(19, 30)), task('anytime', null)];
  it('puts the task that is due about now first, then the next two things, then the rest', () => {
    const l = lanes(items, m(13, 43));
    expect(l.now?.id).toBe('varnish'); expect(l.next.map((i) => i.id)).toEqual(['dentist', 'reply']); expect(l.later.map((i) => i.id)).toEqual(['water', 'call']);
    expect(l.sometime.map((i) => i.id)).toEqual(['anytime']);
  });
  it('has no "now" when the next task is not close, and drops what is over', () => {
    const l = lanes([task('over', m(8), 10), task('later', m(15), 25)], m(12));
    expect(l.now).toBeNull(); expect(l.next.map((i) => i.id)).toEqual(['later']);
  });
  it('lists any other day in order, with nothing "now"', () => {
    const l = lanes(items, null);
    expect(l.now).toBeNull(); expect(l.next.map((i) => i.id)).toEqual(['varnish', 'dentist', 'reply', 'water', 'call']); expect(l.later).toEqual([]);
  });
  it('never counts a finished task as now or next', () => {
    expect(lanes([task('d', m(13, 45), 8, { done: true })], m(13, 43)).now).toBeNull();
  });
});

describe('how full', () => {
  it('adds up open tasks only, with the assumption for tasks without a length', () => {
    expect(plannedMinutes([task('a', m(9), 20), task('b', null, null), task('c', m(11), 40, { done: true }), ev('e', m(12), m(13))])).toBe(50);
  });
  it('compares with the mode', () => {
    expect(capacity([task('a', m(9), 100)], 'normal')).toMatchObject({ cap: 150, used: 100, over: false });
    expect(capacity([task('a', m(9), 100)], 'recovery').over).toBe(true);
  });
  it('gives a rough level from free to full', () => {
    expect(loadLevel([])).toBe(0);
    expect(loadLevel([task('a', m(9), 20)])).toBe(1);
    expect(loadLevel([task('a', m(9), 60), ev('e', m(12), m(13))])).toBe(3);
    expect(loadLevel([task('a', m(9), 120), ev('e', m(12), m(14))])).toBe(4);
  });
  it('month marks: up to three dots, a ring for an appointment, a square for the Study', () => {
    const chip: PItem = { key: 'c', kind: 'chip', id: 'c', date: 'x', allDay: true, start: null, end: null, title: 'c', room: 'Study', href: '#study' };
    expect(monthMarks([task('a', null), task('b', null), task('c', null), task('d', null), ev('e', m(9), m(10)), chip])).toEqual({ dots: 3, appointment: true, study: true });
    expect(monthMarks([])).toEqual({ dots: 0, appointment: false, study: false });
    expect(monthMarks([task('a', null, 10, { done: true })]).dots).toBe(0);
  });
});

describe('the time strip', () => {
  it('draws the trip before an appointment and sizes tasks by their estimate', () => {
    const s = segments([ev('d', m(14, 30), m(15, 15), 30), task('t', m(16), 25), task('no', null)]);
    expect(s.map((x) => [x.kind, x.start, x.end])).toEqual([['travel', m(14), m(14, 30)], ['appt', m(14, 30), m(15, 15)], ['task', m(16), m(16, 25)]]);
  });
});

describe('finding a place', () => {
  it('leaves a gap around everything and never starts before the minute given', () => {
    const busy = [{ start: m(9), end: m(10) }];
    expect(findSlot(busy, 30, m(8))).toBe(m(8));
    expect(findSlot([{ start: m(8, 30), end: m(10) }], 30, m(8))).toBe(m(10, 5));
    expect(findSlot([], 30, m(13, 43))).toBe(m(13, 45));
  });
  it('returns null when the day is full', () => {
    expect(findSlot([{ start: m(8), end: m(21) }], 15, 0)).toBeNull();
    expect(findSlot([], 60, m(20, 10))).toBeNull();
    expect(findSlot([], 60, m(20))).toBe(m(20)); // exactly until 21:00 still fits
  });
  it('keeps the trip before an appointment free', () => {
    const busy = busyBlocks([ev('d', m(14, 30), m(15, 15), 30)]);
    expect(findSlot(busy, 25, m(13, 45))).not.toBe(m(13, 45)); // 13:45 + 25 min runs into the trip that starts at 14:00
    expect(findSlot(busy, 10, m(13, 45))).toBe(m(13, 45));
  });
});

describe('plan my day', () => {
  const pool = [{ id: 'hi', minutes: 25, energy: 'high' }, { id: 'lo', minutes: 8, energy: 'low' }, { id: 'mid', minutes: 25, energy: 'medium' }, { id: 'big', minutes: 90, energy: 'low' }];
  it('offers the gentlest things first and stays inside the comfortable amount', () => {
    const out = proposeDay({ busy: [], pool, nowMin: m(13, 43), capacity: 140, used: 0 });
    expect(out.map((p) => p.id)).toEqual(['lo', 'big', 'mid']);   // 8 + 90 + 25 = 123; adding the high-energy 25 would make 148, over 140
    expect(proposeDay({ busy: [], pool, nowMin: null, capacity: 150, used: 0 }).map((p) => p.id)).toEqual(['lo', 'big', 'mid', 'hi']); // 148 fits in 150
  });
  it('skips what no longer fits instead of squeezing it in', () => {
    const out = proposeDay({ busy: [], pool, nowMin: null, capacity: 40, used: 10 });
    expect(out.map((p) => p.id)).toEqual(['lo']);
    expect(out.reduce((a, p) => a + p.minutes, 10)).toBeLessThanOrEqual(40);
  });
  it('never overlaps anything, leaves a gap between suggestions, and never starts in the past', () => {
    const busy = busyBlocks([ev('d', m(14, 30), m(15, 15), 30)]);
    const out = proposeDay({ busy, pool, nowMin: m(13, 43), capacity: 240, used: 0 });
    for (const p of out) { expect(p.start).toBeGreaterThanOrEqual(m(13, 45)); expect(busy.every((b) => p.start >= b.end || p.start + p.minutes <= b.start)).toBe(true); }
    const s = [...out].sort((a, b) => a.start - b.start);
    for (let k = 1; k < s.length; k++) expect(s[k]!.start - (s[k - 1]!.start + s[k - 1]!.minutes)).toBeGreaterThanOrEqual(5);
  });
  it('leaves out tasks the owner said not today', () => {
    expect(proposeDay({ busy: [], pool, nowMin: null, capacity: 240, used: 0, skip: new Set(['lo']) }).map((p) => p.id)).not.toContain('lo');
  });
  it('offers nothing when the day is full or over, and says nothing about the past', () => {
    expect(proposeDay({ busy: [{ start: m(8), end: m(21) }], pool, nowMin: null, capacity: 240, used: 0 })).toEqual([]);
    expect(proposeDay({ busy: [], pool, nowMin: m(20, 50), capacity: 240, used: 0 }).every((p) => p.start + p.minutes <= m(21))).toBe(true);
  });
  it('another time moves one suggestion later without touching the others', () => {
    const out = proposeDay({ busy: [], pool: pool.slice(0, 3), nowMin: m(9), capacity: 240, used: 0 });
    const one = out[0]!;
    const t = anotherTime([], out, one)!;
    expect(t).toBeGreaterThan(one.start);
    const rest = out.filter((p) => p.id !== one.id);
    expect(rest.every((p) => t >= p.start + p.minutes + 5 || t + one.minutes + 5 <= p.start)).toBe(true);
  });
});

import { itemsByDay } from '../src/lib/core/planner';
import { validate } from '../src/lib/core/schemas';

describe('travel time on an event', () => {
  const rec = (data: Record<string, unknown>) => ({ id: 'e1', data: { title: 'Doctor', day: '2026-12-12', all_day: false, start: '14:30', end: '15:15', tz: 'Europe/Paris', ...data } as never });
  it('reaches the planner items for timed events only', () => {
    const m = itemsByDay('2026-12-12', '2026-12-12', { events: [rec({ travel: 30 })], tasks: [], todayIso: '2026-12-12' });
    expect(m.get('2026-12-12')![0]!.travel).toBe(30);
    const allDay = itemsByDay('2026-12-12', '2026-12-12', { events: [rec({ travel: 30, all_day: true, start: null, end: null })], tasks: [], todayIso: '2026-12-12' });
    expect(allDay.get('2026-12-12')![0]!.travel).toBeUndefined();
  });
  it('is validated: a whole number of minutes from 0 to 600, or nothing', () => {
    const base = { title: 'Doctor', day: '2026-12-12', all_day: false, start: '14:30', end: '15:15' };
    expect(validate('event', { ...base, travel: 30 })).toMatchObject({ travel: 30 });
    expect(validate('event', { ...base, travel: null })).toMatchObject({ travel: null });
    expect(validate('event', base)).not.toHaveProperty('travel');
    for (const bad of [-5, 2.5, 601, 'abc']) expect(() => validate('event', { ...base, travel: bad })).toThrow();
  });
  it('an event saved before this field existed (or with unknown fields) still loads', () => {
    expect(validate('event', { title: 'Old', day: '2026-12-12', all_day: false, start: '09:00', end: '10:00', g_id: 'abc' })).toMatchObject({ g_id: 'abc' });
  });
});
