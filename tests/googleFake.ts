// A SIMULATED Google Calendar for tests. It is not Google: it only imitates the parts of the API Inès uses
// (client-chosen ids, etags, incremental sync tokens, cancelled events, error injection).
import { GoogleError, type Api } from '../src/lib/google/api';
import type { GCal, GEvent } from '../src/lib/google/map';

interface Stored { ev: GEvent; ver: number }
export class FakeGoogle implements Api {
  version = 1;
  cals: GCal[] = [{ id: 'primary@x', summary: 'Main', accessRole: 'owner', primary: true }];
  private ev = new Map<string, Map<string, Stored>>();
  log: { op: string; cal: string; id?: string; body?: any; notify?: boolean }[] = [];
  failNext: GoogleError[] = [];
  staleTokens = new Set<string>();
  fullReads = 0;
  constructor() { this.ev.set('primary@x', new Map()); }

  private cal(id: string) { let m = this.ev.get(id); if (!m) this.ev.set(id, (m = new Map())); return m; }
  private boom() { const e = this.failNext.shift(); if (e) throw e; }
  private bump(c: string, ev: GEvent) { this.version++; const e = { ...ev, etag: `"v${this.version}"`, updated: new Date(this.version * 1000).toISOString() }; this.cal(c).set(e.id, { ev: e, ver: this.version }); return e; }

  /** Simulates a change made directly in Google Calendar. */
  put(c: string, ev: GEvent) { return this.bump(c, { status: 'confirmed', htmlLink: `https://calendar.example/${ev.id}`, ...ev }); }
  cancel(c: string, id: string) { const cur = this.cal(c).get(id)!.ev; return this.bump(c, { ...cur, status: 'cancelled' }); }
  get(c: string, id: string) { return this.cal(c).get(id)?.ev; }
  ops(op: string) { return this.log.filter((l) => l.op === op); }

  async listCalendars() { this.boom(); return this.cals; }
  async listEvents(c: string, o: { syncToken?: string | null; timeMin?: string }) {
    this.boom();
    if (o.syncToken && (this.staleTokens.has(o.syncToken) || !/^tok\d+$/.test(o.syncToken))) throw new GoogleError('gone', 'gone', 410);
    let since = 0;
    if (o.syncToken) since = Number(o.syncToken.slice(3)); else this.fullReads++;
    const events = [...this.cal(c).values()].filter((s) => s.ver > since).map((s) => s.ev).filter((e) => (o.syncToken ? true : true));
    return { events: structuredClone(events), nextSyncToken: `tok${this.version}` };
  }
  async getEvent(c: string, id: string) { this.boom(); const s = this.cal(c).get(id); if (!s) throw new GoogleError('nf', 'not-found', 404); return structuredClone(s.ev); }
  async insert(c: string, body: Record<string, any>, notify: boolean) {
    this.boom(); this.log.push({ op: 'insert', cal: c, id: body.id, body, notify });
    if (body.id && this.cal(c).has(body.id)) throw new GoogleError('exists', 'exists', 409);
    const id = body.id ?? `g${this.version + 1}`;
    return structuredClone(this.bump(c, { ...(body as object), id, status: 'confirmed', htmlLink: `https://calendar.example/${id}` } as GEvent));
  }
  async patch(c: string, id: string, body: Record<string, any>, notify: boolean) {
    this.boom(); this.log.push({ op: 'patch', cal: c, id, body, notify });
    const s = this.cal(c).get(id); if (!s || s.ev.status === 'cancelled') throw new GoogleError('nf', 'not-found', 404);
    const next: Record<string, any> = { ...s.ev };
    for (const [k, v] of Object.entries(body)) {
      if (v === null) delete next[k];
      else if (k === 'start' || k === 'end') next[k] = Object.fromEntries(Object.entries(v as object).filter(([, x]) => x !== null));
      else next[k] = v;
    }
    // Google answers with an offset on timed events; do the same so mapping is exercised.
    for (const k of ['start', 'end']) if (next[k]?.dateTime && !/(Z|[+-]\d\d:\d\d)$/.test(next[k].dateTime)) next[k] = { ...next[k], dateTime: `${next[k].dateTime}+01:00` };
    return structuredClone(this.bump(c, next as GEvent));
  }
  async remove(c: string, id: string, notify: boolean) {
    this.boom(); this.log.push({ op: 'remove', cal: c, id, notify });
    const s = this.cal(c).get(id); if (!s || s.ev.status === 'cancelled') throw new GoogleError('gone', 'gone', 410);
    this.bump(c, { ...s.ev, status: 'cancelled' });
  }
}
