// A link that opens Google Calendar's own "new event" form with the fields filled in.
// It is a plain address the person opens in a new tab: nothing is sent by Inès, and Inès asks Google for no extra permission.
// Google documents no official spec for these addresses (the format is widely used and community-documented),
// so it may change; if it ever stops filling the form, the link still opens Google Calendar.
import { addDaysIso } from './planner';

export interface NewGoogleEvent { title: string; day: string; endDay?: string | null; allDay: boolean; start?: string | null; end?: string | null; where?: string; notes?: string }

const ymd = (iso: string) => iso.replaceAll('-', '');
const hms = (hm: string) => `${hm.replace(':', '')}00`;

/** Times are Paris wall-clock times, passed with `ctz`, so Google reads them in the same zone as Inès. */
export function googleNewEventUrl(e: NewGoogleEvent): string {
  const p = new URLSearchParams();
  p.set('action', 'TEMPLATE');
  p.set('text', e.title.trim());
  if (e.allDay) {
    const last = e.endDay && e.endDay > e.day ? e.endDay : e.day;
    p.set('dates', `${ymd(e.day)}/${ymd(addDaysIso(last, 1))}`); // Google's all-day end is the day after the last day
  } else {
    const s = e.start || '10:00';
    const en = e.end && e.end > s ? e.end : s;
    p.set('dates', `${ymd(e.day)}T${hms(s)}/${ymd(e.day)}T${hms(en)}`);
    p.set('ctz', 'Europe/Paris');
  }
  if (e.where?.trim()) p.set('location', e.where.trim());
  if (e.notes?.trim()) p.set('details', e.notes.trim().slice(0, 1500)); // very long addresses are refused by some browsers
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}
