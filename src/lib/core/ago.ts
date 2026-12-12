// "How long ago" in plain words, in Paris days, for quiet status lines. Pure, so it is easy to test.
const PARIS_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
const PARIS_TIME = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' });
const dayNumber = (d: Date) => { const [y, m, dd] = PARIS_DAY.format(d).split('-').map(Number); return Date.UTC(y!, m! - 1, dd!) / 86_400_000; };

/** "just now", "12 minutes ago", "today at 09:40", "yesterday", "3 days ago". Empty text if the time is missing or not a time. */
export function ago(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return '';
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return '';
  const mins = Math.floor((now.getTime() - then.getTime()) / 60_000);
  if (mins < 1) return 'just now'; // also covers a clock a little ahead
  if (mins < 60) return mins === 1 ? '1 minute ago' : `${mins} minutes ago`;
  const days = dayNumber(now) - dayNumber(then);
  if (days <= 0) return `today at ${PARIS_TIME.format(then)}`;
  if (days === 1) return 'yesterday';
  return `${days} days ago`;
}
