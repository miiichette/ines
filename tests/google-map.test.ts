import { describe, expect, it } from 'vitest';
import {
  eventIdFor, exceptionFrom, fromGoogle, htmlToText, insertBody, parisParts, parseRecurrence, patchBody, recIdFromEventId, recordIdForImport, snapOf, type GEvent, type Snap
} from '../src/lib/google/map';

const base: Snap = { title: 'Dentist', day: '2026-12-14', end_day: null, all_day: false, start: '09:00', end: '10:00', where: '', notes: '' };

describe('Google times become Paris wall-clock time', () => {
  it('handles the offsets either side of the spring and autumn clock changes', () => {
    expect(parisParts('2026-03-29T00:30:00Z')).toEqual({ day: '2026-03-29', hm: '01:30' }); // still winter time
    expect(parisParts('2026-03-29T01:30:00Z')).toEqual({ day: '2026-03-29', hm: '03:30' }); // 02:00-03:00 does not exist
    expect(parisParts('2026-10-25T00:30:00Z')).toEqual({ day: '2026-10-25', hm: '02:30' }); // summer time
    expect(parisParts('2026-10-25T01:30:00Z')).toEqual({ day: '2026-10-25', hm: '02:30' }); // winter time: 02:30 happens twice
  });
  it('converts an event made in another time zone, and can change the day', () => {
    expect(parisParts('2026-12-14T23:30:00-05:00')).toEqual({ day: '2026-12-15', hm: '05:30' });
    expect(parisParts('2026-12-14T09:00:00+01:00')).toEqual({ day: '2026-12-14', hm: '09:00' });
  });
  it('takes a time without an offset as Paris time', () => { expect(parisParts('2026-12-14T09:00:00')).toEqual({ day: '2026-12-14', hm: '09:00' }); });
});

describe('fromGoogle', () => {
  const timed: GEvent = { id: 'a', summary: ' Dentist ', start: { dateTime: '2026-12-14T09:00:00+01:00' }, end: { dateTime: '2026-12-14T10:00:00+01:00' }, organizer: { self: true } };
  it('maps a timed event', () => {
    const m = fromGoogle(timed);
    expect(m).toMatchObject({ ok: true, snap: { title: 'Dentist', day: '2026-12-14', start: '09:00', end: '10:00', all_day: false }, readonly: false });
  });
  it('maps all-day events: Google ends the day AFTER the last one', () => {
    const one = fromGoogle({ id: 'b', summary: 'Holiday', start: { date: '2026-12-25' }, end: { date: '2026-12-26' } });
    expect(one).toMatchObject({ ok: true, snap: { all_day: true, day: '2026-12-25', end_day: null } });
    const many = fromGoogle({ id: 'c', summary: 'Trip', start: { date: '2026-12-28' }, end: { date: '2027-01-02' } });
    expect(many).toMatchObject({ ok: true, snap: { day: '2026-12-28', end_day: '2027-01-01' } });
  });
  it('refuses, with a reason, what Inès cannot show', () => {
    expect(fromGoogle({ id: 'd', start: { dateTime: '2026-12-14T23:00:00+01:00' }, end: { dateTime: '2026-12-15T01:00:00+01:00' } })).toMatchObject({ ok: false, why: expect.stringMatching(/midnight/) });
    expect(fromGoogle({ id: 'e' })).toMatchObject({ ok: false });
  });
  it('marks events Inès must not edit as read-only, with the reason', () => {
    expect(fromGoogle({ ...timed, organizer: { self: false } })).toMatchObject({ ok: true, readonly: true, readonlyWhy: expect.stringMatching(/organises/) });
    expect(fromGoogle({ ...timed, organizer: { self: false }, guestsCanModify: true })).toMatchObject({ readonly: false });
    expect(fromGoogle({ ...timed, eventType: 'birthday' })).toMatchObject({ readonly: true });
    expect(fromGoogle(timed, true)).toMatchObject({ readonly: true });
  });
  it('counts guests but never imports them', () => {
    const m = fromGoogle({ ...timed, attendees: [{ self: true }, { email: 'a@x' }, { email: 'b@x' }] });
    expect(m).toMatchObject({ guests: 2 });
    expect(JSON.stringify(m)).not.toContain('a@x');
  });
  it('keeps text within the limits of Inès records', () => {
    const m = fromGoogle({ ...timed, summary: 'x'.repeat(500), description: 'y'.repeat(30000) });
    expect(m.ok && m.snap.title.length).toBe(300);
    expect(m.ok && m.snap.notes.length).toBe(20000);
  });
  it('turns descriptions with HTML into plain text', () => {
    expect(htmlToText('Bring <b>ID</b><br>and the form &amp; photo')).toBe('Bring ID\nand the form & photo');
    expect(htmlToText('plain text')).toBe('plain text');
  });
});

describe('repeating rules: only what Inès can show exactly', () => {
  it('accepts simple rules, with until and count', () => {
    expect(parseRecurrence(['RRULE:FREQ=WEEKLY'], '2026-12-14')).toMatchObject({ ok: true, repeat: { freq: 'weekly', interval: 1, until: null } });
    expect(parseRecurrence(['RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO'], '2026-12-14')).toMatchObject({ ok: true, repeat: { freq: 'weekly', interval: 2 } });
    expect(parseRecurrence(['RRULE:FREQ=DAILY;COUNT=3'], '2026-12-14')).toMatchObject({ ok: true, repeat: { freq: 'daily', until: '2026-12-16' } });
    expect(parseRecurrence(['RRULE:FREQ=MONTHLY;UNTIL=20270301'], '2026-12-14')).toMatchObject({ ok: true, repeat: { until: '2027-03-01' } });
    expect(parseRecurrence(['RRULE:FREQ=YEARLY'], '2026-12-14')).toMatchObject({ ok: true, repeat: { freq: 'yearly' } });
  });
  it('reads an end date given in UTC as the Paris day', () => {
    // 23:30 UTC on the 31st is already 1 January in Paris
    expect(parseRecurrence(['RRULE:FREQ=DAILY;UNTIL=20261231T233000Z'], '2026-12-14')).toMatchObject({ ok: true, repeat: { until: '2027-01-01' } });
  });
  it('collects excluded dates as skipped days', () => {
    expect(parseRecurrence(['RRULE:FREQ=WEEKLY', 'EXDATE;TZID=Europe/Paris:20261221T090000,20261228T090000'], '2026-12-14')).toMatchObject({ ok: true, skip: ['2026-12-21', '2026-12-28'] });
  });
  it('refuses rules it would have to approximate', () => {
    for (const r of ['RRULE:FREQ=WEEKLY;BYDAY=MO,WE', 'RRULE:FREQ=WEEKLY;BYDAY=TU', 'RRULE:FREQ=MONTHLY;BYDAY=2TU', 'RRULE:FREQ=MONTHLY;BYMONTHDAY=3', 'RRULE:FREQ=HOURLY', 'RRULE:FREQ=MONTHLY;BYSETPOS=1', 'RRULE:FREQ=DAILY;COUNT=2;UNTIL=20270101']) {
      expect(parseRecurrence([r], '2026-12-14'), r).toMatchObject({ ok: false });
    }
    expect(parseRecurrence(['RRULE:FREQ=DAILY', 'RDATE:20270101T090000Z'], '2026-12-14')).toMatchObject({ ok: false });
  });
});

describe('a changed single date of a series', () => {
  const master = { snap: base };
  it('becomes an exception with only what differs', () => {
    const inst: GEvent = { id: 'a_20261221', recurringEventId: 'a', originalStartTime: { dateTime: '2026-12-21T09:00:00+01:00' }, summary: 'Dentist (moved)', start: { dateTime: '2026-12-22T09:30:00+01:00' }, end: { dateTime: '2026-12-22T10:00:00+01:00' } };
    expect(exceptionFrom(inst, master)).toEqual({ orig: '2026-12-21', ex: { day: '2026-12-22', title: 'Dentist (moved)', start: '09:30' } });
  });
  it('a cancelled date becomes a skipped date', () => {
    expect(exceptionFrom({ id: 'a_20261221', recurringEventId: 'a', status: 'cancelled', originalStartTime: { dateTime: '2026-12-21T09:00:00+01:00' } }, master)).toEqual({ orig: '2026-12-21', ex: { cancelled: true } });
  });
});

describe('ids', () => {
  it('a record id is a valid, reversible Google event id', () => {
    const id = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
    expect(eventIdFor(id)).toBe('0a1b2c3d4e5f4a6b8c7d9e0f1a2b3c4d');
    expect(eventIdFor(id)).toMatch(/^[a-v0-9]{5,1024}$/);
    expect(recIdFromEventId(eventIdFor(id))).toBe(id);
    expect(recIdFromEventId('abc')).toBeNull();
  });
  it('an imported Google event always gets the same record id', async () => {
    const a = await recordIdForImport('cal', 'xyz123'), b = await recordIdForImport('cal', 'xyz123'), c = await recordIdForImport('cal2', 'xyz123');
    expect(a).toBe(b); expect(a).not.toBe(c);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('what is sent to Google', () => {
  it('a new timed event carries Europe/Paris, so daylight saving is Google\'s job, and a stable id', () => {
    const b = insertBody(base, '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d') as any;
    expect(b.id).toBe('0a1b2c3d4e5f4a6b8c7d9e0f1a2b3c4d');
    expect(b.start).toEqual({ dateTime: '2026-12-14T09:00:00', timeZone: 'Europe/Paris' });
    expect(b.end).toEqual({ dateTime: '2026-12-14T10:00:00', timeZone: 'Europe/Paris' });
    expect(b).not.toHaveProperty('attendees');
  });
  it('all-day: the end date is the day after the last day', () => {
    const b = insertBody({ ...base, all_day: true, start: null, end: null, day: '2026-12-28', end_day: '2026-12-30' }, 'a-b') as any;
    expect(b.start).toEqual({ date: '2026-12-28' }); expect(b.end).toEqual({ date: '2026-12-31' });
  });
  it('a change sends only the fields that changed', () => {
    expect(patchBody(base, { ...base, title: 'Dentist!' })).toEqual({ summary: 'Dentist!' });
    expect(patchBody(base, { ...base, notes: 'bring card' })).toEqual({ description: 'bring card' });
    expect(patchBody(base, { ...base, notes: '' })).toEqual({});
    const moved = patchBody(base, { ...base, start: '10:00', end: '11:00' }) as any;
    expect(Object.keys(moved).sort()).toEqual(['end', 'start']);
  });
  it('switching a timed event to all-day clears the time fields in Google', () => {
    const b = patchBody(base, { ...base, all_day: true, start: null, end: null }) as any;
    expect(b.start).toEqual({ date: '2026-12-14', dateTime: null, timeZone: null });
  });
  it('snapOf reads an event record', () => { expect(snapOf({ title: 'a', day: '2026-01-01', all_day: false, start: '08:00', end: '09:00' })).toMatchObject({ where: '', notes: '', end_day: null }); });
});
