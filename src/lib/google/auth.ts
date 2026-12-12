// Google sign-in for Calendar access, using Google Identity Services' "token model": the browser asks Google for a short-lived
// access pass (about an hour). The pass lives in memory only: it is never written to storage, never sent to the database, never logged.
// Google asks for a new one from a tap, so reconnecting is a button, not a background task.
import { GOOGLE_SCOPES } from './map';

interface TokenResponse { access_token?: string; expires_in?: number; scope?: string; error?: string; error_description?: string }
interface TokenClient { requestAccessToken(o?: { prompt?: string }): void }
/** How long a quiet renewal may take before it is treated as refused. Google shows nothing during it, so there is nothing to wait for. */
const QUIET_LIMIT_MS = 10_000;
/** A new pass is asked for this long before the old one ends, so the connection never visibly lapses while the app is open. */
const RENEW_AHEAD_MS = 10 * 60_000;
interface GisWindow { google?: { accounts?: { oauth2?: { initTokenClient(c: Record<string, unknown>): TokenClient; revoke(t: string, done?: () => void): void } } } }

const SRC = 'https://accounts.google.com/gsi/client';
let loading: Promise<void> | null = null;
const gis = () => (window as unknown as GisWindow).google?.accounts?.oauth2;

export function loadGis(): Promise<void> {
  if (gis()) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SRC; s.async = true; s.referrerPolicy = 'no-referrer';
    s.onload = () => (gis() ? resolve() : reject(new Error("Google's sign-in code loaded but is not usable.")));
    s.onerror = () => { loading = null; s.remove(); reject(new Error("Could not load Google's sign-in code. Check your connection, or a content blocker that may be stopping accounts.google.com.")); };
    document.head.append(s);
  });
  return loading;
}

const why = (type: string) =>
  type === 'popup_closed' ? 'The Google window was closed before you finished.'
  : type === 'popup_failed_to_open' ? 'Your browser blocked the Google window. Allow pop-ups for this site and tap again.'
  : 'Google could not complete the connection.';

export class GoogleAuth {
  token: string | null = null;
  expiresAt = 0;
  private client: TokenClient | null = null;
  private waiting: { ok: (t: string) => void; fail: (e: Error) => void } | null = null;
  private quiet: Promise<boolean> | null = null;
  constructor(readonly clientId: string) {}

  /** True when there is no pass, or it ends within ten minutes: the moment to ask for a new one quietly. */
  get needsRenewal() { return !this.token || Date.now() > this.expiresAt - RENEW_AHEAD_MS; }

  /** True while the pass is good for at least another minute. */
  get valid() { return !!this.token && Date.now() < this.expiresAt - 60_000; }

  /** Load Google's code ahead of time. The tap that asks for a pass must not wait for a download, or iPhone Safari may block the window. */
  async prepare(): Promise<void> {
    await loadGis();
    this.client ??= gis()!.initTokenClient({
      client_id: this.clientId,
      scope: GOOGLE_SCOPES.join(' '),
      callback: (r: TokenResponse) => this.got(r),
      error_callback: (e: { type?: string }) => { this.waiting?.fail(new Error(why(e?.type ?? ''))); this.waiting = null; }
    });
  }
  get ready() { return !!this.client; }

  /** Call this directly from a button's click handler. */
  request(): Promise<string> {
    if (!this.client) return Promise.reject(new Error("Google's sign-in code is still loading. Try again in a moment."));
    return new Promise((ok, fail) => { this.waiting = { ok, fail }; this.client!.requestAccessToken(); });
  }

  /**
   * Ask Google for a new pass without showing anything (`prompt: 'none'`). It works only if Google still remembers the approval and the
   * person is still signed in to Google in this browser; otherwise it answers with an error and nothing is shown.
   * Never throws: it returns whether a new pass arrived. It runs without a tap, so it must never open a window and never wait for one.
   */
  renew(): Promise<boolean> {
    if (!this.client || this.waiting || this.quiet) return this.quiet ?? Promise.resolve(false);
    this.quiet = new Promise<boolean>((done) => {
      let over = false;
      const end = (ok: boolean) => { if (over) return; over = true; clearTimeout(timer); this.waiting = null; this.quiet = null; done(ok); };
      const timer = setTimeout(() => end(false), QUIET_LIMIT_MS);
      this.waiting = { ok: () => end(true), fail: () => end(false) };
      try { this.client!.requestAccessToken({ prompt: 'none' }); } catch { end(false); }
    });
    return this.quiet;
  }

  private got(r: TokenResponse) {
    const w = this.waiting; this.waiting = null;
    if (r.error || !r.access_token) { w?.fail(new Error(r.error === 'access_denied' ? 'The connection was cancelled.' : `Google said no${r.error_description ? `: ${r.error_description}` : '.'}`)); return; }
    const scopes = (r.scope ?? '').split(' ');
    if (!GOOGLE_SCOPES.every((s) => scopes.includes(s))) { w?.fail(new Error('Both Calendar permissions are needed (to see your calendars and to read and edit events). Tap again and leave both ticked.')); return; }
    this.token = r.access_token;
    this.expiresAt = Date.now() + (r.expires_in ?? 3600) * 1000;
    w?.ok(r.access_token);
  }

  forget() { this.token = null; this.expiresAt = 0; }
  /** Ask Google to cancel this pass now. Events in Google and in Inès are untouched. */
  revoke(): Promise<void> {
    const t = this.token; this.forget();
    return new Promise((done) => { if (t && gis()) gis()!.revoke(t, () => done()); else done(); });
  }
}
