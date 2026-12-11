// Dates in Europe/Paris. Stored timestamps are UTC instants (ISO strings), but "today" means today in Paris, so the two must never be
// compared by cutting the first ten characters off a timestamp: between 00:00 and 01:00 in winter (02:00 in summer) Paris is already
// on the next calendar day, and a task ticked then would otherwise vanish from "done today".

export const TZ = 'Europe/Paris';

/** Calendar date (YYYY-MM-DD) in Europe/Paris, regardless of the device's own time zone. */
export function parisDate(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

/** The Paris calendar date of a stored timestamp, or '' if it is missing or not a real time. */
export function parisDateOfStamp(stamp: string | null | undefined): string {
  if (!stamp) return '';
  const d = new Date(stamp);
  return Number.isNaN(d.getTime()) ? '' : parisDate(d);
}
