import { describe, expect, it } from 'vitest';
import { googleNewEventUrl } from '../src/lib/core/googlelink';

const q = (u: string) => new URL(u).searchParams;

describe('the "make it in Google Calendar" link', () => {
  it('fills a timed event with Paris wall-clock times and the zone', () => {
    const u = googleNewEventUrl({ title: 'Dentist', day: '2026-12-14', allDay: false, start: '09:30', end: '10:15', where: 'Rue Example 1' });
    expect(u.startsWith('https://calendar.google.com/calendar/render?')).toBe(true);
    expect(q(u).get('action')).toBe('TEMPLATE');
    expect(q(u).get('text')).toBe('Dentist');
    expect(q(u).get('dates')).toBe('20261214T093000/20261214T101500');
    expect(q(u).get('ctz')).toBe('Europe/Paris');
    expect(q(u).get('location')).toBe('Rue Example 1');
  });
  it('ends an all-day event on the day after its last day, as Google expects', () => {
    expect(q(googleNewEventUrl({ title: 'Trip', day: '2026-12-30', endDay: '2027-01-02', allDay: true })).get('dates')).toBe('20261230/20270103');
    expect(q(googleNewEventUrl({ title: 'One day', day: '2026-12-31', allDay: true })).get('dates')).toBe('20261231/20270101');
    expect(q(googleNewEventUrl({ title: 'x', day: '2026-12-31', allDay: true })).get('ctz')).toBeNull();
  });
  it('never produces an end before the start, and encodes odd text safely', () => {
    const u = googleNewEventUrl({ title: 'A & B = "C" #1 é', day: '2026-12-14', allDay: false, start: '18:00', end: '17:00', notes: '<script>x</script> line\nbreak' });
    expect(q(u).get('dates')).toBe('20261214T180000/20261214T180000');
    expect(q(u).get('text')).toBe('A & B = "C" #1 é');
    expect(q(u).get('details')).toBe('<script>x</script> line\nbreak'); // carried as data in the address, never as markup on our page
    expect(u).not.toContain('<');
  });
  it('leaves out empty place and notes, and caps very long notes', () => {
    const u = googleNewEventUrl({ title: 'x', day: '2026-12-14', allDay: false, where: '  ', notes: 'n'.repeat(5000) });
    expect(q(u).has('location')).toBe(false);
    expect(q(u).get('details')!.length).toBe(1500);
  });
});
