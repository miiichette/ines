import { describe, expect, it } from 'vitest';
import {
  ageOn, birthdayText, byName, countsFor, dayName, dayText, followUps, initials, isDayOfYear, matches, nextOccurrence, occurrence, parseDay, planChips, timeline, todayItems, upcomingDates,
  type MomentLike, type PersonLike
} from '../src/lib/core/people';
import { validate } from '../src/lib/core/schemas';
import { freshStore } from './helpers';

const P = (id: string, data: PersonLike) => ({ id, created_at: '2026-01-01T00:00:00Z', data });
const M = (id: string, data: MomentLike, created = '2026-01-01T00:00:00Z') => ({ id, created_at: created, data });
const TODAY = '2026-12-13';

describe('typing a day', () => {
  it('reads French order with several separators', () => {
    expect(parseDay('14/03')).toEqual({ mmdd: '03-14', year: null });
    expect(parseDay('14/03/1992')).toEqual({ mmdd: '03-14', year: 1992 });
    expect(parseDay(' 5-6 ')).toEqual({ mmdd: '06-05', year: null });
    expect(parseDay('14.03.1992')).toEqual({ mmdd: '03-14', year: 1992 });
    expect(parseDay('14 03')).toEqual({ mmdd: '03-14', year: null });
  });
  it('refuses what is not a day', () => {
    for (const bad of ['', 'x', '32/01', '31/04', '00/05', '12/13', '30/02', '14/03/92', '14/03/1800', '29/02/2025']) expect(parseDay(bad), bad).toBeNull();
  });
  it('keeps 29 February, with or without a leap year', () => {
    expect(parseDay('29/02')).toEqual({ mmdd: '02-29', year: null });
    expect(parseDay('29/02/1996')).toEqual({ mmdd: '02-29', year: 1996 });
  });
  it('writes a day back the way it was typed', () => {
    expect(dayText('03-14', null)).toBe('14/03');
    expect(dayText('03-14', 1992)).toBe('14/03/1992');
    expect(dayText(null)).toBe('');
    expect(dayName('03-14')).toBe('14 March');
    expect(isDayOfYear('02-29')).toBe(true);
    expect(isDayOfYear('04-31')).toBe(false);
  });
});

describe('yearly dates', () => {
  it('finds the next time a day comes round', () => {
    expect(nextOccurrence('12-13', TODAY)).toBe('2026-12-13'); // today counts
    expect(nextOccurrence('12-12', TODAY)).toBe('2027-12-12');
    expect(nextOccurrence('01-05', TODAY)).toBe('2027-01-05');
  });
  it('keeps 29 February on 28 February in years without one', () => {
    expect(occurrence('02-29', 2027)).toBe('2027-02-28');
    expect(occurrence('02-29', 2028)).toBe('2028-02-29');
    expect(nextOccurrence('02-29', TODAY)).toBe('2027-02-28');
    expect(nextOccurrence('02-29', '2027-03-01')).toBe('2028-02-29');
  });
  it('gives an age only when the year of birth is known', () => {
    expect(ageOn(1995, '2026-12-20')).toBe(31);
    expect(ageOn(null, '2026-12-20')).toBeNull();
  });
});

describe('what is coming up', () => {
  const people = [
    P('a', { name: 'Ada', birthday: '12-20', birth_year: 1995 }),
    P('b', { name: 'Bram', birthday: '12-13' }),
    P('c', { name: 'Cleo', birthday: '03-02', dates: [{ label: 'Moving day', date: '12-25' }] }),
    P('d', { name: 'Dev', birthday: '12-12' })
  ];
  it('lists dates within the horizon, nearest first, today included', () => {
    const r = upcomingDates(people, TODAY, 14);
    expect(r.map((x) => x.name + ':' + x.label)).toEqual(['Bram:Birthday', 'Ada:Birthday', 'Cleo:Moving day']);
    expect(r[1]!.age).toBe(31);
    expect(r[0]!.days).toBe(0);
  });
  it('does not show a birthday that was yesterday until next year', () => {
    expect(upcomingDates(people, TODAY, 14).some((x) => x.name === 'Dev')).toBe(false);
    expect(upcomingDates(people, TODAY, 400).some((x) => x.name === 'Dev')).toBe(true);
  });
  it('words the birthday on a friend’s card', () => {
    expect(birthdayText(people[0]!.data, TODAY)).toBe('Birthday in 7 days');
    expect(birthdayText(people[1]!.data, TODAY)).toBe('Birthday today');
    expect(birthdayText(people[2]!.data, TODAY)).toBe('Birthday 2 March');
    expect(birthdayText({ name: 'X' }, TODAY)).toBe('');
  });
});

describe('follow-ups', () => {
  const people = [P('a', { name: 'Ada' }), P('b', { name: 'Bram' })];
  const moments = [
    M('m1', { person: 'a', date: '2026-12-01', text: 'Job interview', follow: '2026-12-10' }),
    M('m2', { person: 'a', date: '2026-12-01', text: 'Asked already', follow: '2026-12-09', follow_done: true }),
    M('m3', { person: 'b', date: '2026-12-01', text: 'Exam', follow: '2026-12-20' }),
    M('m4', { person: 'gone', date: '2026-12-01', text: 'Orphan', follow: '2026-12-10' }),
    M('m5', { person: 'b', date: '2026-12-01', text: 'No follow-up' })
  ];
  it('lists only days she chose that have come, are not asked, and belong to someone who exists', () => {
    expect(followUps(people, moments, TODAY).map((f) => f.momentId)).toEqual(['m1']);
    expect(followUps(people, moments, '2026-12-31').map((f) => f.momentId)).toEqual(['m1', 'm3']);
  });
  it('shows on Today with neutral words, and not in Recovery', () => {
    const n = todayItems(people, moments, TODAY, 'normal');
    expect(n).toHaveLength(1);
    expect(n[0]!.title).toBe('Ada');
    expect(n[0]!.text).toBe('Ask about: Job interview · 3 days ago');
    expect(todayItems(people, moments, TODAY, 'recovery')).toEqual([]);
  });
});

describe('Today and Recovery', () => {
  const people = [P('a', { name: 'Ada', birthday: '12-14', birth_year: 1990 }), P('b', { name: 'Bram', birthday: '12-20' })];
  it('shows birthdays within two weeks, with the age', () => {
    const r = todayItems(people, [], TODAY, 'normal');
    expect(r.map((x) => x.text)).toEqual(['Birthday tomorrow · turns 36', 'Birthday in 7 days']);
  });
  it('shows only today and tomorrow in Recovery', () => {
    expect(todayItems(people, [], TODAY, 'recovery').map((x) => x.title)).toEqual(['Ada']);
  });
});

describe('Planner chips', () => {
  const people = [P('a', { name: 'Ada', birthday: '12-14', birth_year: 1990, dates: [{ label: 'Moving day', date: '12-30' }] })];
  const moments = [M('m1', { person: 'a', date: '2026-12-01', text: 'Interview', follow: '2026-12-16' })];
  it('turns each date and follow-up in the range into a chip that opens the friend', () => {
    const r = planChips(people, moments, '2026-12-13', '2026-12-31', 'normal');
    expect(r.map((c) => c.date + ' ' + c.label)).toEqual(['2026-12-14 Ada’s birthday (36)', '2026-12-30 Ada: Moving day', '2026-12-16 Ask Ada about: Interview']);
    expect(r.every((c) => c.href === '#people/a' && c.room === 'From My People')).toBe(true);
  });
  it('repeats each year across a long range and leaves out follow-ups in Recovery', () => {
    const r = planChips(people, moments, '2026-12-01', '2027-12-31', 'recovery');
    expect(r.filter((c) => c.label.startsWith('Ada’s')).map((c) => c.date)).toEqual(['2026-12-14', '2027-12-14']);
    expect(r.some((c) => c.label.startsWith('Ask'))).toBe(false);
  });
  it('shows a day that is outside the range nowhere', () => {
    expect(planChips(people, moments, '2026-12-20', '2026-12-26', 'normal')).toEqual([]);
  });
});

describe('the timeline', () => {
  const moments = [
    M('a', { person: 'p', date: '2027-01-10', text: 'Interview' }),
    M('b', { person: 'p', date: '2026-12-01', text: 'New job' }, '2026-12-01T10:00:00Z'),
    M('c', { person: 'p', date: '2026-12-01', text: 'Same day, later' }, '2026-12-01T12:00:00Z'),
    M('d', { person: 'p', date: '2027-02-01', text: 'Move' }),
    M('e', { person: 'other', date: '2026-12-02', text: 'Not hers' })
  ];
  it('puts what is ahead first (nearest first) and then the past (latest first)', () => {
    const t = timeline('p', moments, TODAY);
    expect(t.coming.map((m) => m.id)).toEqual(['a', 'd']);
    expect(t.before.map((m) => m.id)).toEqual(['c', 'b']);
  });
  it('counts a moment dated today as the past', () => {
    expect(timeline('p', [M('t', { person: 'p', date: TODAY, text: 'x' })], TODAY).before).toHaveLength(1);
  });
});

describe('small helpers', () => {
  it('makes initials', () => {
    expect(initials('Ada Lovelace')).toBe('AL');
    expect(initials('bram')).toBe('B');
    expect(initials('  ')).toBe('?');
  });
  it('sorts by name and searches name and nickname', () => {
    expect(byName([P('2', { name: 'bram' }), P('1', { name: 'Ada' })]).map((p) => p.id)).toEqual(['1', '2']);
    expect(matches({ name: 'Ada', nickname: 'Lovie' }, 'lov')).toBe(true);
    expect(matches({ name: 'Ada' }, 'zz')).toBe(false);
    expect(matches({ name: 'Ada' }, ' ')).toBe(true);
  });
  it('counts what goes with a friend', () => {
    expect(countsFor('p', [M('a', { person: 'p', date: TODAY, text: 'x' })], [{ id: 'g', data: { person: 'p', text: 'x' } }, { id: 'h', data: { person: 'q', text: 'y' } }])).toEqual({ moments: 1, gifts: 1 });
  });
});

describe('the records', () => {
  it('accept a person with only a name and keep unknown fields', () => {
    const r = validate('person', { name: 'Ada', extra: 1 });
    expect(r.name).toBe('Ada');
    expect(r.extra).toBe(1);
  });
  it('refuse an empty name, a day that does not exist and a picture that is a web address', () => {
    expect(() => validate('person', { name: ' ' })).toThrow();
    expect(() => validate('person', { name: 'A', birthday: '04-31' })).toThrow();
    expect(() => validate('person', { name: 'A', dates: [{ label: 'x', date: '13-01' }] })).toThrow();
    expect(() => validate('person', { name: 'A', photo: 'https://example.com/a.jpg' })).toThrow();
    expect(() => validate('moment', { person: 'p', date: TODAY, text: 'x', photo: 'javascript:alert(1)' })).toThrow();
  });
  it('accept 29 February and a moment without a follow-up day', () => {
    expect(validate('person', { name: 'A', birthday: '02-29' }).birthday).toBe('02-29');
    expect(validate('moment', { person: 'p', date: TODAY, text: 'x' }).kind).toBe('update');
  });
  it('refuse a moment or a gift without text', () => {
    expect(() => validate('moment', { person: 'p', date: TODAY, text: ' ' })).toThrow();
    expect(() => validate('gift', { person: 'p', text: '' })).toThrow();
    expect(validate('gift', { person: 'p', text: 'A book' }).text).toBe('A book');
  });
});

describe('deleting a friend', () => {
  it('takes the timeline and gift ideas to the recycle bin together, and brings them back together', async () => {
    const { store } = await freshStore();
    const a = store.create('person', { name: 'Ada' });
    const b = store.create('person', { name: 'Bram' });
    const m = store.create('moment', { person: a.id, date: TODAY, text: 'New job' });
    const g = store.create('gift', { person: a.id, text: 'A book' });
    const other = store.create('moment', { person: b.id, date: TODAY, text: 'Not hers' });
    store.remove(a.id);
    expect(store.list('person').map((r) => r.id)).toEqual([b.id]);
    expect(store.list('moment').map((r) => r.id)).toEqual([other.id]);
    expect(store.list('gift')).toEqual([]);
    expect(store.get(m.id)!.deleted_at).toBe(store.get(a.id)!.deleted_at);
    store.restore(a.id);
    expect(store.list('person')).toHaveLength(2);
    expect(store.list('moment')).toHaveLength(2);
    expect(store.list('gift').map((r) => r.id)).toEqual([g.id]);
  });
  it('undoes in one step', async () => {
    const { store } = await freshStore();
    const a = store.create('person', { name: 'Ada' });
    store.create('moment', { person: a.id, date: TODAY, text: 'x' });
    store.remove(a.id);
    store.undo();
    expect(store.list('person')).toHaveLength(1);
    expect(store.list('moment')).toHaveLength(1);
  });
  it('does not bring back a moment that was removed on its own earlier', async () => {
    const { store } = await freshStore();
    const a = store.create('person', { name: 'Ada' });
    const gone = store.create('moment', { person: a.id, date: TODAY, text: 'removed first' });
    store.create('moment', { person: a.id, date: TODAY, text: 'kept' });
    store.remove(gone.id);
    await new Promise((r) => setTimeout(r, 5));
    store.remove(a.id);
    store.restore(a.id);
    expect(store.list('moment').map((r) => r.data.text)).toEqual(['kept']);
  });
});
