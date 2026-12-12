// A thin client for the Google Calendar REST API. It takes the fetch function and the token as inputs so tests can supply a simulated Google.
// It never stores anything and never logs event contents.
import type { GCal, GEvent } from './map';

const BASE = 'https://www.googleapis.com/calendar/v3';

export type FailKind = 'auth' | 'permission' | 'not-found' | 'exists' | 'gone' | 'rate' | 'server' | 'network' | 'other';
export class GoogleError extends Error {
  constructor(message: string, readonly kind: FailKind, readonly status = 0) { super(message); this.name = 'GoogleError'; }
}

export interface Api {
  listCalendars(): Promise<GCal[]>;
  /** One full pass over a calendar's events (all pages). With a sync token, only what changed since. */
  listEvents(calendarId: string, opts: { syncToken?: string | null; timeMin?: string }): Promise<{ events: GEvent[]; nextSyncToken: string | null }>;
  getEvent(calendarId: string, id: string): Promise<GEvent>;
  insert(calendarId: string, body: Record<string, unknown>, notify: boolean): Promise<GEvent>;
  patch(calendarId: string, id: string, body: Record<string, unknown>, notify: boolean): Promise<GEvent>;
  remove(calendarId: string, id: string, notify: boolean): Promise<void>;
}

export interface ApiOptions { fetchFn?: typeof fetch; sleep?: (ms: number) => Promise<void>; retries?: number }

function explain(status: number, reason: string, text: string): GoogleError {
  if (status === 401) return new GoogleError('Google needs you to reconnect (the permission lasts about an hour).', 'auth', 401);
  if (status === 404) return new GoogleError('Google could not find that item. It may have been deleted there.', 'not-found', 404);
  if (status === 409) return new GoogleError('That event already exists in Google Calendar.', 'exists', 409);
  if (status === 410) return new GoogleError('Google asked for a fresh start of this calendar.', 'gone', 410);
  if (status === 403 && /rateLimit|quotaExceeded/i.test(reason)) return new GoogleError('Google is asking for a short pause (too many requests).', 'rate', 403);
  if (status === 403) return new GoogleError(`Google refused this change${reason ? ` (${reason})` : ''}. You may not be allowed to edit it, or the Calendar permission was not granted.`, 'permission', 403);
  if (status === 429) return new GoogleError('Google is asking for a short pause (too many requests).', 'rate', 429);
  if (status >= 500) return new GoogleError('Google Calendar is having trouble right now.', 'server', status);
  return new GoogleError(text || `Google answered with an error (${status}).`, 'other', status);
}

export function makeApi(getToken: () => string | null, o: ApiOptions = {}): Api {
  const f = o.fetchFn ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const retries = o.retries ?? 3;

  async function call<T>(method: string, path: string, query: Record<string, string | undefined> = {}, body?: unknown): Promise<T> {
    const token = getToken();
    if (!token) throw new GoogleError('Google needs you to reconnect.', 'auth', 401);
    const qs = Object.entries(query).filter(([, v]) => v !== undefined).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v!)}`).join('&');
    const url = `${BASE}${path}${qs ? `?${qs}` : ''}`;
    for (let attempt = 0; ; attempt++) {
      let res: Response;
      try {
        res = await f(url, { method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, referrerPolicy: 'no-referrer' });
      } catch {
        throw new GoogleError('Could not reach Google. Check your connection.', 'network');
      }
      if (res.ok) return (res.status === 204 ? undefined : await res.json()) as T;
      let reason = '', text = '';
      try { const j = (await res.json()) as { error?: { message?: string; errors?: { reason?: string }[] } }; reason = j.error?.errors?.[0]?.reason ?? ''; text = j.error?.message ?? ''; } catch { /* no body */ }
      const err = explain(res.status, reason, text);
      if ((err.kind === 'rate' || err.kind === 'server') && attempt < retries) { await sleep(500 * 2 ** attempt); continue; }
      throw err;
    }
  }

  const cal = (id: string) => `/calendars/${encodeURIComponent(id)}/events`;
  const notifyParam = (n: boolean) => (n ? 'all' : 'none'); // always explicit: guests are only emailed when asked

  return {
    async listCalendars() {
      const out: GCal[] = [];
      let pageToken: string | undefined;
      do {
        const r = await call<{ items?: GCal[]; nextPageToken?: string }>('GET', '/users/me/calendarList', { maxResults: '250', pageToken });
        out.push(...(r.items ?? []).filter((c) => !c.deleted));
        pageToken = r.nextPageToken;
      } while (pageToken);
      return out;
    },
    async listEvents(calendarId, opts) {
      const events: GEvent[] = [];
      let pageToken: string | undefined, nextSyncToken: string | null = null;
      do {
        const r = await call<{ items?: GEvent[]; nextPageToken?: string; nextSyncToken?: string }>('GET', cal(calendarId), {
          maxResults: '250', singleEvents: 'false', pageToken,
          ...(opts.syncToken ? { syncToken: opts.syncToken } : { timeMin: opts.timeMin, showDeleted: 'true' })
        });
        events.push(...(r.items ?? []));
        pageToken = r.nextPageToken;
        if (r.nextSyncToken) nextSyncToken = r.nextSyncToken;
      } while (pageToken);
      return { events, nextSyncToken };
    },
    getEvent: (c, id) => call<GEvent>('GET', `${cal(c)}/${encodeURIComponent(id)}`),
    insert: (c, body, n) => call<GEvent>('POST', cal(c), { sendUpdates: notifyParam(n) }, body),
    patch: (c, id, body, n) => call<GEvent>('PATCH', `${cal(c)}/${encodeURIComponent(id)}`, { sendUpdates: notifyParam(n) }, body),
    async remove(c, id, n) { await call<void>('DELETE', `${cal(c)}/${encodeURIComponent(id)}`, { sendUpdates: notifyParam(n) }); }
  };
}
