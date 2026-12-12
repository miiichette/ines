// The app-side controller for Google Calendar: owns the connection state, runs the sync engine, and exposes simple actions to the screens.
// Only the pass (in memory) and a "connected on this device" flag are kept here. Nothing about Google is sent to the database except the events
// themselves and the link between an Inès calendar and a Google calendar.
import { app } from '../app.svelte';
import { GoogleAuth } from './auth';
import { GoogleError, makeApi } from './api';
import type { GCal } from './map';
import { deleteInGoogle, linkCalendar, pendingDeletes, syncCalendar, syncedCalendars, unlinkCalendar, type CalSummary, type SyncDeps } from './sync';

const FLAG = 'ines.google.connected';
/** When the last sync finished. A plain time, nothing from Google itself; it only lets the status line say how old the calendar view is. */
const LAST = 'ines.google.lastsync';
/** Quiet renewals are tried at most this often, so a refusal can never turn into a loop. */
const QUIET_GAP_MS = 5 * 60_000;
const tokenKey = (c: string) => `ines.gsync.${c}`;
const lsGet = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode */ } };

export interface Totals { imported: number; updated: number; removed: number; pushed: number; conflicts: number; skipped: number; failures: string[] }

class GoogleSync {
  auth: GoogleAuth | null = null;
  connected = $state(false);
  tokenOk = $state(false);
  loadingScript = $state(false);
  busy = $state(false);
  /** True while a quiet renewal is under way. */
  renewing = $state(false);
  /** Set when Google refused a quiet renewal: no more quiet attempts until the page is reloaded or the person taps Reconnect. */
  private silentFailed = false;
  private lastQuietAt = 0;
  error = $state<string | null>(null);
  lastRun = $state<string | null>(null);
  totals = $state<Totals | null>(null);
  gcals = $state<GCal[]>([]);
  private timers: ReturnType<typeof setInterval>[] = [];
  private queued: ReturnType<typeof setTimeout> | null = null;
  private lastAt = 0;

  get configured() { return !!app.googleClientId; }

  /** Safe to call often. Does nothing until the app is ready and a client ID exists. */
  init() {
    if (this.auth || !app.googleClientId) return;
    this.auth = new GoogleAuth(app.googleClientId);
    this.connected = lsGet(FLAG) === '1';
    this.lastRun = lsGet(LAST);
    this.loadingScript = true;
    this.auth.prepare().then(() => { this.loadingScript = false; void this.renewQuietly(); }, (e: Error) => { this.loadingScript = false; if (this.connected) this.error = e.message; });
    this.timers.push(setInterval(() => { this.tokenOk = !!this.auth?.valid; if (document.visibilityState === 'visible') void this.renewQuietly(); }, 15_000));
    this.timers.push(setInterval(() => { if (document.visibilityState === 'visible' && this.auth?.valid) void this.syncAll(); }, 5 * 60_000));
    window.addEventListener('focus', () => {
      if (this.auth?.valid && Date.now() - this.lastAt > 60_000) void this.syncAll();
      else void this.renewQuietly();
    });
  }

  /**
   * Ask Google for a new pass without any tap or window, when there is none or it is about to end. If Google refuses, nothing is shown:
   * the status line just offers "Reconnect", and no more quiet attempts are made until the page is reloaded or the person reconnects.
   * Whether Google accepts this on a given browser (Safari in particular) is not something the code can know in advance.
   */
  async renewQuietly(): Promise<void> {
    const a = this.auth;
    if (!a || !a.ready || !this.connected || this.renewing || this.silentFailed || !a.needsRenewal) return;
    if (Date.now() - this.lastQuietAt < QUIET_GAP_MS) return;
    this.lastQuietAt = Date.now();
    this.renewing = true;
    let ok = false;
    try { ok = await a.renew(); } finally { this.renewing = false; }
    if (!ok) { this.silentFailed = true; this.tokenOk = a.valid; return; }
    this.tokenOk = true; this.error = null;
    await this.syncAll();
  }

  private api() { return makeApi(() => (this.auth?.valid ? this.auth.token : null)); }
  private deps(): SyncDeps {
    return { store: app.store, api: this.api(), tokens: { get: (c) => lsGet(tokenKey(c)), set: (c, t) => lsSet(tokenKey(c), t) } };
  }
  private fail(e: unknown) {
    if (e instanceof GoogleError && e.kind === 'auth') { this.tokenOk = false; this.auth?.forget(); this.error = 'Google needs you to reconnect. Your changes are kept here and will be sent afterwards.'; }
    else this.error = (e as Error).message;
  }

  /** Call straight from a click handler: the Google window must open in response to the tap itself. */
  connect(): Promise<void> {
    if (!this.auth) return Promise.resolve();
    this.error = null;
    return this.auth.request().then(
      async () => {
        this.connected = true; this.tokenOk = true; this.silentFailed = false; lsSet(FLAG, '1');
        await this.refreshCalendars();
        await this.syncAll();
      },
      (e: Error) => { this.error = e.message; }
    );
  }

  async refreshCalendars() {
    try { this.gcals = (await this.api().listCalendars()).filter((c) => c.accessRole !== 'freeBusyReader'); }
    catch (e) { this.fail(e); }
  }

  async link(g: GCal) { linkCalendar(app.store, g); await this.syncAll(); }
  unlink(id: string) { unlinkCalendar(app.store, id); }

  /** Stop using Google on this device. Events stay in Inès; nothing is deleted in Google. */
  async disconnect() {
    await this.auth?.revoke();
    this.connected = false; this.tokenOk = false; lsSet(FLAG, null); lsSet(LAST, null); this.lastRun = null;
    for (const c of app.store.list('calendar')) lsSet(tokenKey(c.id), null);
    this.gcals = []; this.totals = null; this.error = null;
  }

  async syncAll() {
    if (this.busy || !this.auth) return;
    if (!this.auth.valid) { this.tokenOk = false; return; }
    this.busy = true; this.error = null;
    const t: Totals = { imported: 0, updated: 0, removed: 0, pushed: 0, conflicts: 0, skipped: 0, failures: [] };
    try {
      for (const cal of syncedCalendars(app.store)) {
        const r: CalSummary = await syncCalendar(this.deps(), cal);
        t.imported += r.imported; t.updated += r.updated; t.removed += r.removed; t.pushed += r.pushed; t.conflicts += r.conflicts; t.skipped += r.skipped.length; t.failures.push(...r.failures);
      }
      this.totals = t; this.lastRun = new Date().toISOString(); this.lastAt = Date.now(); lsSet(LAST, this.lastRun);
      if (t.failures.length) this.error = t.failures[0]!;
    } catch (e) { this.fail(e); }
    finally { this.busy = false; this.tokenOk = !!this.auth.valid; }
  }

  /** After a local change: send it shortly, when a pass is available. */
  queue() {
    if (!this.auth?.valid) return;
    if (this.queued) clearTimeout(this.queued);
    this.queued = setTimeout(() => { this.queued = null; void this.syncAll(); }, 2500);
  }

  pending() { app.tick; return pendingDeletes(app.store); }

  /** Delete an event in Google, after the owner confirmed. Throws a readable error and changes nothing if it cannot. */
  async deleteThere(id: string) {
    const rec = app.store.get(id);
    if (!rec) return;
    if (!this.auth?.valid) throw new Error('Reconnect Google first, so the event can be deleted there too.');
    await deleteInGoogle(this.deps(), rec as never);
  }
  /** The owner chose to keep an event in Google although it was deleted here. It stays hidden here. */
  keepThere(id: string) { app.store.update(id, { g_keep: true }, null); }
}

export const gsync = new GoogleSync();
