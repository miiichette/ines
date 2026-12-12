// The two-way synchronisation engine for ONE Google calendar. No UI, no browser APIs apart from crypto: the store, the API and the
// token storage are passed in, so tests can use a simulated Google.
//
// Rules that keep your data safe:
//  - Google changes are read first; Inès changes are sent afterwards, and only the fields that changed.
//  - If an event changed on both sides, Google's version is shown and YOUR version is kept as a separate copy that is never sent to Google.
//  - Nothing is deleted in Google without a confirmation (see `pendingDeletes`). Something deleted in Google goes to Inès's recycle bin.
//  - Guests are never emailed unless the owner asked for it on that event.
//  - Every write is idempotent: events are created with an id derived from the record id, so a retry cannot duplicate.
import type { Store } from '../core/store';
import type { LocalRec } from '../core/types';
import { GoogleError, type Api } from './api';
import { eventIdFor, exceptionFrom, fromGoogle, insertBody, patchBody, recIdFromEventId, recordIdForImport, sameSnap, snapOf, type GCal, type GEvent, type Snap } from './map';

export interface SyncDeps {
  store: Store;
  api: Api;
  tokens: { get(calendarId: string): string | null; set(calendarId: string, token: string | null): void };
  now?: () => Date;
}
export interface Skipped { id: string; title: string; day: string; why: string; link: string }
export interface CalSummary {
  calendar: string; imported: number; updated: number; removed: number; pushed: number; conflicts: number; fullRead: boolean;
  skipped: Skipped[]; failures: string[];
}

type Rec = LocalRec & { data: Record<string, any> };
const WINDOW_DAYS = 60;

export const isWritable = (cal: Rec) => cal.data.g_role === 'owner' || cal.data.g_role === 'writer';

/** The Inès calendars that are linked to a Google calendar and switched on. */
export const syncedCalendars = (store: Store): Rec[] => (store.list('calendar') as Rec[]).filter((c) => !!c.data.g_id && c.data.g_sync !== false);

/** Link a Google calendar to a new Inès calendar (or switch an existing link back on). Never changes the Google calendar. */
export function linkCalendar(store: Store, g: GCal): Rec {
  const existing = (store.list('calendar') as Rec[]).find((c) => c.data.g_id === g.id);
  if (existing) return store.update(existing.id, { g_sync: true, g_role: g.accessRole, name: existing.data.name }, 'Sync a Google calendar') as Rec;
  const used = new Set((store.list('calendar') as Rec[]).map((c) => c.data.slot as number));
  let slot = 0;
  while (used.has(slot) && slot < 5) slot++;
  return store.create('calendar', { name: g.summary.slice(0, 80) || 'Google calendar', slot, g_id: g.id, g_sync: true, g_role: g.accessRole }, { label: 'Sync a Google calendar' }) as Rec;
}
/** Stop syncing. The events already in Inès stay; nothing is deleted anywhere. */
export function unlinkCalendar(store: Store, id: string): void { store.update(id, { g_sync: false }, 'Stop syncing a calendar'); }

const eventsOf = (store: Store, calId: string, withTrash = false): Rec[] => {
  const live = store.list('event') as Rec[];
  const all = withTrash ? (store.everything().filter((r) => r.type === 'event') as Rec[]) : live;
  return all.filter((e) => e.data.calendar === calId);
};

/** Events deleted in Inès whose Google copy still exists. Asked about, never deleted silently. */
export function pendingDeletes(store: Store): Rec[] {
  const cal = new Map(syncedCalendars(store).filter(isWritable).map((c) => [c.id, c]));
  return (store.trash().filter((r) => r.type === 'event') as Rec[]).filter((e) => !!e.data.g_id && !e.data.g_gone && !e.data.g_keep && !e.data.g_readonly && cal.has(e.data.calendar));
}

export async function deleteInGoogle(deps: SyncDeps, rec: Rec): Promise<void> {
  const cal = deps.store.get(rec.data.calendar as string) as Rec | undefined;
  if (!cal?.data.g_id || !rec.data.g_id) return;
  try { await deps.api.remove(cal.data.g_id, rec.data.g_id, false); }
  catch (e) { if (!(e instanceof GoogleError) || (e.kind !== 'not-found' && e.kind !== 'gone')) throw e; }
  deps.store.update(rec.id, { g_gone: true }, null);
}

export async function syncCalendar(deps: SyncDeps, cal: Rec): Promise<CalSummary> {
  const { store, api } = deps;
  const gcal = cal.data.g_id as string;
  const out: CalSummary = { calendar: cal.id, imported: 0, updated: 0, removed: 0, pushed: 0, conflicts: 0, fullRead: false, skipped: [], failures: [] };
  const readonlyCal = !isWritable(cal);
  const skippedBefore = (cal.data.g_skipped as Skipped[] | undefined) ?? [];
  const skipped = new Map<string, Skipped>(skippedBefore.map((s) => [s.id, s]));

  // ---- 1. read what changed in Google
  let token = deps.tokens.get(gcal);
  let read: { events: GEvent[]; nextSyncToken: string | null };
  const timeMin = new Date((deps.now?.() ?? new Date()).getTime() - WINDOW_DAYS * 86400000).toISOString();
  try {
    read = await api.listEvents(gcal, { syncToken: token, timeMin });
  } catch (e) {
    if (e instanceof GoogleError && e.kind === 'gone' && token) { deps.tokens.set(gcal, null); token = null; read = await api.listEvents(gcal, { timeMin }); }
    else throw e;
  }
  out.fullRead = !token;
  if (out.fullRead) skipped.clear();

  const events = read.events;
  const byG = new Map<string, Rec>();
  for (const e of eventsOf(store, cal.id, true)) if (e.data.g_id) byG.set(e.data.g_id as string, e);
  const findLocal = async (g: GEvent): Promise<Rec | undefined> => {
    const hit = byG.get(g.id);
    if (hit) return hit;
    const mine = recIdFromEventId(g.id);
    const m = mine ? (store.get(mine) as Rec | undefined) : undefined;
    if (m?.type === 'event' && m.data.calendar === cal.id) return m;
    const imported = store.get(await recordIdForImport(gcal, g.id)) as Rec | undefined;
    return imported?.type === 'event' ? imported : undefined;
  };
  const note = (g: GEvent, why: string) => skipped.set(g.id, { id: g.id, title: (g.summary ?? '(no title)').slice(0, 120), day: (g.start?.date ?? g.start?.dateTime ?? '').slice(0, 10), why, link: g.htmlLink ?? '' });

  const masters = events.filter((g) => !g.recurringEventId);
  const instances = events.filter((g) => !!g.recurringEventId);

  for (const g of masters) {
    try { await applyMaster(g); } catch (e) { note(g, `it could not be saved here (${(e as Error).message.slice(0, 100)})`); }
  }
  for (const g of instances) {
    try { applyInstance(g); } catch (e) { note(g, `one date of it could not be saved here (${(e as Error).message.slice(0, 100)})`); }
  }

  async function applyMaster(g: GEvent) {
    const local = await findLocal(g);
    if (g.status === 'cancelled') {
      skipped.delete(g.id);
      if (!local || local.deleted_at) return;
      if (local.data.g_gone) { store.update(local.id, { g_id: null, g_etag: null, g_base: null, g_skip: true, g_note: 'It was deleted in Google Calendar earlier and brought back here, so it stays here only.' }, null); return; }
      const changed = !local.data.g_readonly && !sameSnap(snapOf(local.data), local.data.g_base);
      if (!changed) { store.remove(local.id); out.removed++; }
      else { store.update(local.id, { g_id: null, g_etag: null, g_base: null, g_skip: true, g_note: 'It was deleted in Google Calendar, but you had changed it here, so it was kept here only.' }, null); out.conflicts++; }
      return;
    }
    const m = fromGoogle(g, readonlyCal);
    if (!m.ok) { note(g, m.why); return; }
    skipped.delete(g.id);
    const linkData = { g_id: g.id, g_etag: g.etag ?? null, g_base: m.snap, g_link: m.link, g_readonly: m.readonly, g_why: m.readonlyWhy, g_guests: m.guests, g_gone: false, g_skip: false, g_note: null };
    const content = { ...m.snap, calendar: cal.id, repeat: m.repeat };
    if (local) {
      if (local.deleted_at) return;
      if (local.data.g_skip) return;
      if (local.data.g_etag && local.data.g_etag === g.etag && local.data.g_id === g.id) return; // our own echo or no change
      const mine = snapOf(local.data);
      const localChanged = !local.data.g_readonly && !sameSnap(mine, local.data.g_base) && !!local.data.g_base;
      if (localChanged && !sameSnap(mine, m.snap)) {
        // Both sides changed: show Google's version, keep yours as a separate copy that is never sent to Google.
        store.create('event', { ...local.data, ...mine, title: `${mine.title} (my version)`.slice(0, 300), g_id: null, g_etag: null, g_base: null, g_link: '', g_skip: true, g_note: 'Your version from a moment when this event was changed in both places. It is not sent to Google.', g_conflict_of: local.id }, { undoable: false });
        out.conflicts++;
      }
      byG.set(g.id, store.update(local.id, { ...local.data, ...content, ...linkData, exceptions: mergeExceptions(local.data.exceptions, m.skipDays) }, null) as Rec);
      if (!(localChanged && !sameSnap(mine, m.snap))) out.updated++;
      return;
    }
    const id = await recordIdForImport(gcal, g.id);
    const existing = store.get(id);
    if (existing) { if (!existing.deleted_at) return; return; } // a record with this id exists (maybe in the bin): never duplicate
    const made = store.create('event', { ...content, ...linkData, exceptions: mergeExceptions(undefined, m.skipDays) }, { id, undoable: false }) as Rec;
    byG.set(g.id, made);
    out.imported++;
  }

  function applyInstance(g: GEvent) {
    const found = byG.get(g.recurringEventId!) ?? (() => { const r = recIdFromEventId(g.recurringEventId!); const x = r ? store.get(r) as Rec | undefined : undefined; return x?.type === 'event' ? x : undefined; })();
    const master = found ? (store.get(found.id) as Rec | undefined) : undefined; // the latest copy, after any update above
    if (!master || master.deleted_at || !master.data.g_id) return; // Inès does not show that series
    const r = exceptionFrom(g, { snap: (master.data.g_base as Snap | undefined) ?? snapOf(master.data) });
    if (!r) return;
    if ('why' in r) { note(g, r.why); return; }
    const ex = { ...(master.data.exceptions as Record<string, unknown> | undefined) };
    if (Object.keys(r.ex).length === 0) delete ex[r.orig]; else ex[r.orig] = r.ex;
    store.update(master.id, { exceptions: ex }, null);
    out.updated++;
  }

  // ---- 2. send what changed in Inès
  const writable = !readonlyCal;
  if (writable) {
    for (const e of eventsOf(store, cal.id)) {
      const id0 = e.id;
      try {
        let d = e.data;
        if (d.g_skip || d.g_readonly) continue;
        if (d.g_gone) { store.update(id0, { g_id: null, g_etag: null, g_base: null, g_skip: true, g_note: 'It was deleted in Google Calendar earlier and brought back here, so it stays here only.' }, null); continue; }
        if (d.repeat) continue; // repeating events made in Inès are not sent to Google yet
        const snap = snapOf(d);
        if (!d.g_id) {
          let created: GEvent;
          try { created = await api.insert(gcal, insertBody(snap, id0), !!d.g_notify); }
          catch (err) {
            if (err instanceof GoogleError && err.kind === 'exists') {
              const there = await api.getEvent(gcal, eventIdFor(id0));
              if (there.status === 'cancelled') { store.update(id0, { g_skip: true, g_note: 'Google already has a deleted event with this identity, so this one stays here only.' }, null); continue; }
              const m = fromGoogle(there, false);
              store.update(id0, { g_id: there.id, g_etag: there.etag ?? null, g_base: m.ok ? m.snap : snap, g_link: there.htmlLink ?? '' }, null);
              d = (store.get(id0) as Rec).data;
              if (!m.ok || sameSnap(snap, m.snap)) continue;
              created = await api.patch(gcal, there.id, patchBody(m.snap, snap), !!d.g_notify);
            } else throw err;
          }
          store.update(id0, { g_id: created.id, g_etag: created.etag ?? null, g_base: snap, g_link: created.htmlLink ?? '', g_notify: false, g_gone: false }, null);
          out.pushed++;
        } else if (!sameSnap(snap, d.g_base)) {
          const base = (d.g_base as Snap | undefined) ?? snap;
          const body = patchBody(base, snap);
          if (Object.keys(body).length === 0) continue;
          const res = await api.patch(gcal, d.g_id as string, body, !!d.g_notify);
          store.update(id0, { g_etag: res.etag ?? null, g_base: snap, g_notify: false }, null);
          out.pushed++;
        }
      } catch (err) {
        const ge = err instanceof GoogleError ? err : null;
        if (ge && (ge.kind === 'not-found' || ge.kind === 'gone')) {
          store.update(id0, { g_id: null, g_etag: null, g_base: null, g_skip: true, g_note: 'Google no longer has this event, so it stays here only.' }, null);
        } else if (ge?.kind === 'permission') {
          store.update(id0, { g_readonly: true, g_why: 'Google would not accept changes to this event, so your edits stayed here and were not sent.' }, null);
          out.failures.push(ge.message);
        } else if (ge && (ge.kind === 'auth' || ge.kind === 'network' || ge.kind === 'rate' || ge.kind === 'server')) {
          throw ge; // stop and report: the rest would fail the same way. Nothing is lost, it is sent next time.
        } else out.failures.push((err as Error).message);
      }
    }
  }

  // ---- 3. remember where we are, only when everything above worked
  if (read.nextSyncToken) deps.tokens.set(gcal, read.nextSyncToken);
  const list = [...skipped.values()].slice(0, 50);
  store.update(cal.id, { g_skipped: list, g_last: (deps.now?.() ?? new Date()).toISOString() }, null);
  out.skipped = list;
  return out;
}


function mergeExceptions(old: unknown, skipDays: string[]): Record<string, unknown> | undefined {
  const ex: Record<string, unknown> = { ...(old as Record<string, unknown> | undefined) };
  for (const d of skipDays) ex[d] = { ...(ex[d] as object | undefined), cancelled: true };
  return Object.keys(ex).length ? ex : undefined;
}
