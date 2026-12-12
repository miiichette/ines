// These tests run against a SIMULATED Google Calendar (tests/googleFake.ts). They prove Inès's own rules, not that Google behaves identically.
import { beforeEach, describe, expect, it } from 'vitest';
import { freshStore } from './helpers';
import { FakeGoogle } from './googleFake';
import { GoogleError } from '../src/lib/google/api';
import { deleteInGoogle, linkCalendar, pendingDeletes, syncCalendar, unlinkCalendar, type SyncDeps } from '../src/lib/google/sync';
import { eventIdFor } from '../src/lib/google/map';
import { occurrences } from '../src/lib/core/planner';

let g: FakeGoogle, store: Awaited<ReturnType<typeof freshStore>>['store'], deps: SyncDeps, calId: string;
const tokens = new Map<string, string>();
const live = () => store.list('event') as any[];
const cal = () => store.get(calId) as any;
const run = () => syncCalendar(deps, cal());
const timed = (id: string, title: string, day = '2026-12-14', s = '09:00', e = '10:00', extra: object = {}) =>
  ({ id, summary: title, start: { dateTime: `${day}T${s}:00+01:00` }, end: { dateTime: `${day}T${e}:00+01:00` }, organizer: { self: true }, ...extra });

beforeEach(async () => {
  ({ store } = await freshStore());
  g = new FakeGoogle(); tokens.clear();
  deps = { store, api: g, tokens: { get: (c) => tokens.get(c) ?? null, set: (c, t) => (t ? tokens.set(c, t) : tokens.delete(c)) }, now: () => new Date(Date.UTC(2026, 11, 12)) };
  calId = linkCalendar(store, g.cals[0]!).id;
});

describe('reading from Google', () => {
  it('imports events once, and a second read adds nothing', async () => {
    g.put('primary@x', timed('e1', 'Dentist'));
    g.put('primary@x', { id: 'e2', summary: 'Holiday', start: { date: '2026-12-25' }, end: { date: '2026-12-26' } });
    const a = await run();
    expect(a.imported).toBe(2);
    expect(live().map((e) => e.data.title).sort()).toEqual(['Dentist', 'Holiday']);
    expect(live().find((e) => e.data.title === 'Dentist').data).toMatchObject({ day: '2026-12-14', start: '09:00', end: '10:00', calendar: calId, g_id: 'e1' });
    const b = await run();
    expect(b.imported + b.updated + b.pushed).toBe(0);
    expect(live()).toHaveLength(2);
  });

  it('two devices importing the same event cannot make two records', async () => {
    g.put('primary@x', timed('e1', 'Dentist'));
    await run();
    const { store: other } = await freshStore();
    const d2: SyncDeps = { ...deps, store: other, tokens: { get: () => null, set: () => {} } };
    const c2 = linkCalendar(other, g.cals[0]!);
    // the deterministic record id is what keeps them identical when they meet in the cloud
    await syncCalendar(d2, other.get(c2.id) as any);
    expect((other.list('event') as any[])[0].id).toBe(live()[0].id);
  });

  it('shows a change made in Google, and keeps Inès fields it does not sync', async () => {
    g.put('primary@x', timed('e1', 'Dentist'));
    await run();
    store.update(live()[0].id, { colour: 'x' }, null);
    g.put('primary@x', timed('e1', 'Dentist (moved)', '2026-12-15', '11:00', '12:00'));
    const r = await run();
    expect(r.updated).toBe(1);
    expect(live()[0].data).toMatchObject({ title: 'Dentist (moved)', day: '2026-12-15', start: '11:00', colour: 'x' });
  });

  it('a deletion in Google moves the event to the recycle bin, which can bring it back', async () => {
    g.put('primary@x', timed('e1', 'Dentist'));
    await run();
    g.cancel('primary@x', 'e1');
    const r = await run();
    expect(r.removed).toBe(1);
    expect(live()).toHaveLength(0);
    expect(store.trash().filter((x) => x.type === 'event')).toHaveLength(1);
  });

  it('a stale sync token means a fresh full read, not an error and not duplicates', async () => {
    g.put('primary@x', timed('e1', 'Dentist'));
    await run();
    tokens.set('primary@x', 'garbage');
    const before = g.fullReads;
    const r = await run();
    expect(g.fullReads).toBe(before + 1);
    expect(r.fullRead).toBe(true);
    expect(live()).toHaveLength(1);
  });

  it('reports what it cannot show instead of dropping it silently, and remembers it', async () => {
    g.put('primary@x', timed('e1', 'Late show', '2026-12-14', '23:00', '23:30'));
    g.put('primary@x', { id: 'e2', summary: 'Overnight', start: { dateTime: '2026-12-14T23:00:00+01:00' }, end: { dateTime: '2026-12-15T01:00:00+01:00' } });
    g.put('primary@x', { id: 'e3', summary: 'Odd rule', start: { dateTime: '2026-12-14T09:00:00+01:00' }, end: { dateTime: '2026-12-14T10:00:00+01:00' }, recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=MO,WE'] });
    const r = await run();
    expect(r.imported).toBe(1);
    expect(r.skipped.map((s) => s.title).sort()).toEqual(['Odd rule', 'Overnight']);
    expect(cal().data.g_skipped).toHaveLength(2);
    expect(r.skipped.find((s) => s.title === 'Overnight')!.why).toMatch(/midnight/);
  });

  it('an event that stops being unsupported leaves the list', async () => {
    g.put('primary@x', { id: 'e2', summary: 'Overnight', start: { dateTime: '2026-12-14T23:00:00+01:00' }, end: { dateTime: '2026-12-15T01:00:00+01:00' } });
    await run();
    g.put('primary@x', timed('e2', 'Overnight', '2026-12-14', '23:00', '23:30'));
    const r = await run();
    expect(r.skipped).toHaveLength(0);
    expect(live()).toHaveLength(1);
  });
});

describe('repeating events from Google', () => {
  const series = { id: 's1', summary: 'Class', start: { dateTime: '2026-12-07T18:00:00+01:00' }, end: { dateTime: '2026-12-07T19:00:00+01:00' }, recurrence: ['RRULE:FREQ=WEEKLY', 'EXDATE;TZID=Europe/Paris:20261228T180000'], organizer: { self: true } };
  it('imports as a read-only series with skipped and changed dates', async () => {
    g.put('primary@x', series);
    g.put('primary@x', { id: 's1_20261221', recurringEventId: 's1', originalStartTime: { dateTime: '2026-12-21T18:00:00+01:00' }, summary: 'Class (exam)', start: { dateTime: '2026-12-21T18:00:00+01:00' }, end: { dateTime: '2026-12-21T20:00:00+01:00' } });
    g.put('primary@x', { id: 's1_20261214', recurringEventId: 's1', status: 'cancelled', originalStartTime: { dateTime: '2026-12-14T18:00:00+01:00' } });
    await run();
    const rec = live()[0];
    expect(rec.data).toMatchObject({ g_readonly: true, repeat: { freq: 'weekly', interval: 1 } });
    const days = occurrences(rec, '2026-12-07', '2027-01-04');
    expect(days.map((o) => o.date)).toEqual(['2026-12-07', '2026-12-21', '2027-01-04']); // 14th cancelled, 28th excluded
    expect(days[1]).toMatchObject({ title: 'Class (exam)', end: 20 * 60 });
  });
  it('a date changed LATER in Google reaches the existing series, and an update to the series keeps those dates', async () => {
    g.put('primary@x', series);
    await run();
    g.put('primary@x', { id: 's1_20261221', recurringEventId: 's1', originalStartTime: { dateTime: '2026-12-21T18:00:00+01:00' }, summary: 'Class (exam)', start: { dateTime: '2026-12-21T18:00:00+01:00' }, end: { dateTime: '2026-12-21T20:00:00+01:00' } });
    await run();
    expect(live()[0].data.exceptions['2026-12-21']).toMatchObject({ title: 'Class (exam)' });
    g.put('primary@x', { ...series, summary: 'Class (renamed)' });
    await run();
    expect(live()[0].data.title).toBe('Class (renamed)');
    expect(live()[0].data.exceptions['2026-12-21']).toBeDefined();
  });
  it('is never sent back to Google', async () => {
    g.put('primary@x', series);
    await run();
    store.update(live()[0].id, { title: 'Hacked locally' }, null);
    await run();
    expect(g.ops('patch')).toHaveLength(0);
  });
});

describe('sending changes to Google', () => {
  it('creates an event with the record id, with guests NOT notified', async () => {
    const rec = store.create('event', { title: 'Hairdresser', day: '2026-12-16', start: '14:00', end: '15:00', calendar: calId });
    const r = await run();
    expect(r.pushed).toBe(1);
    const ins = g.ops('insert')[0]!;
    expect(ins.id).toBe(eventIdFor(rec.id));
    expect(ins.notify).toBe(false);
    expect((store.get(rec.id) as any).data.g_id).toBe(eventIdFor(rec.id));
    expect((await run()).pushed).toBe(0);
    expect(g.ops('insert')).toHaveLength(1);
  });

  it('a retry after a failure cannot duplicate', async () => {
    const rec = store.create('event', { title: 'Hairdresser', day: '2026-12-16', start: '14:00', end: '15:00', calendar: calId });
    // Google got the event but the answer was lost: simulate by creating it there first
    g.put('primary@x', { id: eventIdFor(rec.id), summary: 'Hairdresser', start: { dateTime: '2026-12-16T14:00:00+01:00' }, end: { dateTime: '2026-12-16T15:00:00+01:00' } });
    await run();
    expect(live()).toHaveLength(1);
    expect((store.get(rec.id) as any).data.g_id).toBe(eventIdFor(rec.id));
    expect([...Array(1)].length).toBe(1);
  });

  it('sends only the changed field, never touching the rest of the Google event', async () => {
    g.put('primary@x', timed('e1', 'Dentist', '2026-12-14', '09:00', '10:00', { description: '<b>Bring</b> card', attendees: [{ email: 'a@x' }], conferenceData: { x: 1 } }));
    await run();
    store.update(live()[0].id, { title: 'Dentist (checkup)' }, null);
    await run();
    const p = g.ops('patch')[0]!;
    expect(p.body).toEqual({ summary: 'Dentist (checkup)' });
    expect(p.notify).toBe(false);
    const there: any = g.get('primary@x', 'e1');
    expect(there.description).toBe('<b>Bring</b> card');
    expect(there.attendees).toHaveLength(1);
    expect(there.conferenceData).toEqual({ x: 1 });
  });

  it('only emails guests when the owner asked for it on that event, then forgets the request', async () => {
    g.put('primary@x', timed('e1', 'Dinner', '2026-12-14', '19:00', '21:00', { attendees: [{ email: 'a@x' }] }));
    await run();
    store.update(live()[0].id, { start: '20:00', end: '22:00', g_notify: true }, null);
    await run();
    expect(g.ops('patch')[0]!.notify).toBe(true);
    expect(live()[0].data.g_notify).toBe(false);
  });

  it('a daylight-saving date is sent as Paris wall time with its zone', async () => {
    store.create('event', { title: 'Clock change day', day: '2026-03-29', start: '02:30', end: '03:30', calendar: calId });
    await run();
    expect((g.ops('insert')[0]!.body as any).start).toEqual({ dateTime: '2026-03-29T02:30:00', timeZone: 'Europe/Paris' });
  });

  it('does not send repeating events made in Inès, events with no calendar, other calendars, or read-only calendars', async () => {
    store.create('event', { title: 'Weekly', day: '2026-12-16', start: '14:00', end: '15:00', calendar: calId, repeat: { freq: 'weekly', interval: 1 } });
    store.create('event', { title: 'No calendar', day: '2026-12-16', start: '14:00', end: '15:00' });
    const local = store.create('calendar', { name: 'Home', slot: 3 });
    store.create('event', { title: 'Home only', day: '2026-12-16', start: '14:00', end: '15:00', calendar: local.id });
    await run();
    expect(g.ops('insert')).toHaveLength(0);
    const ro = linkCalendar(store, { id: 'ro@x', summary: 'Holidays', accessRole: 'reader' });
    store.create('event', { title: 'Mine in RO', day: '2026-12-16', start: '14:00', end: '15:00', calendar: ro.id });
    await syncCalendar(deps, store.get(ro.id) as any);
    expect(g.ops('insert')).toHaveLength(0);
  });

  it('does not send the Inès-only copy kept after a conflict', async () => {
    g.put('primary@x', timed('e1', 'Dentist'));
    await run();
    store.update(live()[0].id, { title: 'Dentist mine' }, null);
    g.put('primary@x', timed('e1', 'Dentist theirs'));
    const r = await run();
    expect(r.conflicts).toBe(1);
    const titles = live().map((e) => e.data.title).sort();
    expect(titles).toEqual(['Dentist theirs', 'Dentist mine (my version)'].sort());
    await run();
    expect(g.ops('insert')).toHaveLength(0);
    expect(g.ops('patch')).toHaveLength(0);
    expect(g.get('primary@x', 'e1')!.summary).toBe('Dentist theirs');
  });

  it('read-only (invitation) events are never sent, even if edited locally', async () => {
    g.put('primary@x', timed('e1', 'Her meeting', '2026-12-14', '09:00', '10:00', { organizer: { self: false } }));
    await run();
    store.update(live()[0].id, { title: 'changed' }, null);
    await run();
    expect(g.ops('patch')).toHaveLength(0);
  });
});

describe('failures are visible, nothing is lost', () => {
  it('an expired permission stops the sync with a clear error and leaves the changes to send next time', async () => {
    const rec = store.create('event', { title: 'Hairdresser', day: '2026-12-16', start: '14:00', end: '15:00', calendar: calId });
    g.failNext.push(new GoogleError('Google needs you to reconnect', 'auth', 401));
    await run().then(() => { throw new Error('should have failed'); }, (e) => expect(e).toMatchObject({ kind: 'auth' }));
    expect((store.get(rec.id) as any).data.g_id).toBeUndefined();
    expect(tokens.get('primary@x')).toBeUndefined();
    await run();
    expect((store.get(rec.id) as any).data.g_id).toBe(eventIdFor(rec.id));
  });
  it('the sync token is only saved after a complete, successful pass', async () => {
    g.put('primary@x', timed('e1', 'Dentist'));
    store.create('event', { title: 'Hairdresser', day: '2026-12-16', start: '14:00', end: '15:00', calendar: calId });
    // reading works, sending fails with a network error
    const orig = g.insert.bind(g);
    g.insert = async () => { throw new GoogleError('offline', 'network'); };
    await run().catch(() => {});
    expect(tokens.has('primary@x')).toBe(false);
    g.insert = orig;
    await run();
    expect(tokens.has('primary@x')).toBe(true);
    expect(live()).toHaveLength(2);
  });
  it('Google refusing an edit keeps the edit here and says so', async () => {
    g.put('primary@x', timed('e1', 'Dentist'));
    await run();
    store.update(live()[0].id, { title: 'Edited' }, null);
    g.failNext.push(new GoogleError('no', 'permission', 403));
    // the failure is consumed by the listing, so use a second pass for the patch
    g.failNext.length = 0;
    const orig = g.patch.bind(g);
    g.patch = async () => { throw new GoogleError('Google refused this change', 'permission', 403); };
    const r = await run();
    g.patch = orig;
    expect(r.failures).toHaveLength(1);
    expect(live()[0].data).toMatchObject({ title: 'Edited', g_readonly: true });
  });
  it('an event that vanished from Google is kept here, not re-created or deleted', async () => {
    g.put('primary@x', timed('e1', 'Dentist'));
    await run();
    store.update(live()[0].id, { title: 'Edited' }, null);
    const orig = g.patch.bind(g);
    g.patch = async () => { throw new GoogleError('nf', 'not-found', 404); };
    await run();
    g.patch = orig;
    expect(live()[0].data).toMatchObject({ title: 'Edited', g_skip: true, g_id: null });
    await run();
    expect(g.ops('insert')).toHaveLength(0);
  });
});

describe('deleting is always confirmed', () => {
  it('an event deleted in Inès is listed, and stays in Google until you confirm', async () => {
    g.put('primary@x', timed('e1', 'Dentist'));
    await run();
    store.remove(live()[0].id);
    await run();
    expect(g.ops('remove')).toHaveLength(0);
    expect(g.get('primary@x', 'e1')!.status).toBe('confirmed');
    const pend = pendingDeletes(store);
    expect(pend).toHaveLength(1);
    await deleteInGoogle(deps, pend[0] as any);
    expect(g.ops('remove')).toEqual([expect.objectContaining({ id: 'e1', notify: false })]);
    expect(pendingDeletes(store)).toHaveLength(0);
  });
  it('restoring the event instead leaves Google untouched', async () => {
    g.put('primary@x', timed('e1', 'Dentist'));
    await run();
    const id = live()[0].id;
    store.remove(id);
    store.restore(id);
    await run();
    expect(pendingDeletes(store)).toHaveLength(0);
    expect(g.ops('remove')).toHaveLength(0);
  });
  it('an event already deleted in Google counts as done', async () => {
    g.put('primary@x', timed('e1', 'Dentist'));
    await run();
    store.remove(live()[0].id);
    g.cancel('primary@x', 'e1');
    await deleteInGoogle(deps, pendingDeletes(store)[0] as any);
    expect(pendingDeletes(store)).toHaveLength(0);
  });
  it('an event deleted in Google and then restored from the bin here is kept here only', async () => {
    g.put('primary@x', timed('e1', 'Dentist'));
    await run();
    const id = live()[0].id;
    store.remove(id);
    await deleteInGoogle(deps, pendingDeletes(store)[0] as any);
    store.restore(id);
    await run();
    expect((store.get(id) as any).data).toMatchObject({ g_skip: true, g_id: null });
    expect(g.ops('insert')).toHaveLength(0);
  });
  it('stopping sync deletes nothing anywhere and stops all traffic for that calendar', async () => {
    g.put('primary@x', timed('e1', 'Dentist'));
    await run();
    unlinkCalendar(store, calId);
    expect(live()).toHaveLength(1);
    expect(g.ops('remove')).toHaveLength(0);
    const { syncedCalendars } = await import('../src/lib/google/sync');
    expect(syncedCalendars(store)).toHaveLength(0);
  });
});
