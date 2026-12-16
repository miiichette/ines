import { DEFAULT_GARDEN_PREFS, type GardenPrefs } from './core/garden';
import { DEFAULT_LANG_PREFS, type LangPrefs } from './core/lang';
import { DEFAULT_TODAY_PREFS, type TodayPrefs } from './core/todaylayout';
import type { SupabaseClient, Session } from '@supabase/supabase-js';
import { LocalDb } from './core/db';
import { Store } from './core/store';
import { Syncer } from './core/sync';
import type { SyncState } from './core/types';
import { makeClient, supabaseAdapter, type CloudConfig } from './adapters/supabase';
import { effectiveMode, type AdaptDecision, type Mode } from './core/modes';
import { TZ, parisDate } from './core/dates';
import { forgetGoogleLeftovers } from './core/legacy';
import { BUILTIN, DEFAULT_ATMOSPHERE, DEFAULT_DISPLAY, applyAtmosphere, applyDisplay, type Atmosphere, type Display } from './theme/atmospheres';

/** Fixed ids so every device shares ONE record per preference instead of creating duplicates. */
const PREF_IDS = {
  atmosphere: '00000000-0000-4000-8000-00000000f001',
  atmospheres: '00000000-0000-4000-8000-00000000f002',
  display: '00000000-0000-4000-8000-00000000f003',
  mode: '00000000-0000-4000-8000-00000000f004',
  adapt: '00000000-0000-4000-8000-00000000f005',
  garden: '00000000-0000-4000-8000-00000000f006',
  langs: '00000000-0000-4000-8000-00000000f007',
  today: '00000000-0000-4000-8000-00000000f008'
} as const;
type PrefKey = keyof typeof PREF_IDS;

export type Phase = 'loading' | 'signin' | 'ready' | 'error';
export interface Toast { id: number; text: string; undo: boolean }


class App {
  phase = $state<Phase>('loading');
  fatal = $state<string | null>(null);
  /** Bumped whenever the data changes; read it inside $derived to re-run when records change. */
  tick = $state(0);
  sync = $state<SyncState>({ kind: 'local-only' });
  saving = $state(false);
  dirtyCount = $state(0);
  writeError = $state<string | null>(null);
  cloud = $state(false);
  email = $state<string | null>(null);
  toasts = $state<Toast[]>([]);
  updateReady = $state(false);
  captureOpen = $state(false);
  paletteOpen = $state(false);
  openRecordId = $state<string | null>(null);
  signInError = $state<string | null>(null);

  db!: LocalDb;
  store!: Store;
  syncer!: Syncer;
  client: SupabaseClient | null = null;
  applyUpdate: (() => void) | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private toastId = 0;
  private started = false;
  adapter: ReturnType<typeof supabaseAdapter> | null = null;

  async init() {
    try {
      try { forgetGoogleLeftovers(localStorage); } catch { /* storage not available: nothing to clear */ }
      this.db = new LocalDb();
      this.store = new Store(this.db);
      this.syncer = new Syncer(this.store, null, { get: (k) => this.db.getMeta(k), set: (k, v) => this.db.setMeta(k, v) });
      this.syncer.onState((s) => (this.sync = s));
      this.store.subscribe(() => {
        this.tick++;
        this.saving = this.store.saving;
        this.dirtyCount = this.store.dirty().length;
        this.writeError = this.store.lastWriteError;
        this.applyAppearance();
        this.scheduleSync();
      });
      const raw = await readConfig();
      // config.json may still hold an old `googleClientId` line from the Google Calendar setup. It is ignored and can be deleted.
      const cfg: CloudConfig | null = raw.supabaseUrl && raw.supabaseAnonKey ? { supabaseUrl: raw.supabaseUrl, supabaseAnonKey: raw.supabaseAnonKey } : null;
      if (!cfg) {
        await this.store.load();
        await this.syncer.init();
        this.phase = 'ready';
        this.applyAppearance();
        return;
      }
      this.cloud = true;
      this.client = makeClient(cfg);
      this.client.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT') void this.afterSignOut();
        else if (session && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED')) void this.start(session);
      });
      const { data } = await this.client.auth.getSession();
      if (data.session) await this.start(data.session);
      else if (this.phase === 'loading') this.phase = 'signin';
      window.addEventListener('online', () => void this.syncNow());
      window.addEventListener('focus', () => void this.syncNow());
      setInterval(() => document.visibilityState === 'visible' && void this.syncNow(), 60_000);
    } catch (e) {
      this.fatal = (e as Error).message;
      this.phase = 'error';
    }
  }

  private async start(session: Session) {
    if (this.started) {
      this.email = session.user.email ?? null;
      return;
    }
    this.started = true;
    this.email = session.user.email ?? null;
    await this.store.load();
    this.adapter = supabaseAdapter(this.client!);
    this.syncer.setAdapter(this.adapter);
    await this.syncer.init();
    this.phase = 'ready';
    this.applyAppearance();
    void this.syncNow();
  }

  async signIn() {
    this.signInError = null;
    const { error } = await this.client!.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + import.meta.env.BASE_URL } });
    if (error) this.signInError = error.message;
  }

  /** Signs out and removes this device's copy. Unsynced changes would be lost, so the UI warns first (see dirtyCount). */
  async signOut() {
    await this.client?.auth.signOut();
  }
  private async afterSignOut() {
    this.started = false;
    this.email = null;
    this.store.replaceAll([]);
    await this.store.flush();
    await this.db.wipe();
    this.syncer.markSignedOut();
    this.phase = 'signin';
  }

  async syncNow() {
    if (this.cloud && this.phase === 'ready') await this.syncer.sync();
  }
  private scheduleSync() {
    if (!this.cloud || this.phase !== 'ready' || this.store.dirty().length === 0) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.syncNow(), 1200);
  }

  // ---- preferences (stored as ordinary records, so they sync) ----
  pref<T>(key: PrefKey, fallback: T): T {
    this.tick;
    const r = this.store?.get(PREF_IDS[key]);
    return r && !r.deleted_at && 'value' in r.data ? (r.data.value as T) : fallback;
  }
  setPref(key: PrefKey, value: unknown) {
    const id = PREF_IDS[key];
    if (this.store.get(id)) this.store.update(id, { value }, null);
    else this.store.create('pref', { value }, { id, undoable: false });
  }
  /** The Garden's choices (what search may show, what appears on Today). Everything is off until she turns it on. */
  get garden(): GardenPrefs {
    return { ...DEFAULT_GARDEN_PREFS, ...this.pref<Partial<GardenPrefs>>('garden', {}) };
  }
  setGarden(patch: Partial<GardenPrefs>) {
    this.setPref('garden', { ...this.garden, ...patch });
  }
  /** Which language is open in the Study, and how long a review session is. */
  get langs(): LangPrefs {
    return { ...DEFAULT_LANG_PREFS, ...this.pref<Partial<LangPrefs>>('langs', {}) };
  }
  setLangs(patch: Partial<LangPrefs>) {
    this.setPref('langs', { ...this.langs, ...patch });
  }
  /** Which cards Today shows and in what order. Only the arrangement; nothing about the cards' contents. */
  get todayPrefs(): TodayPrefs {
    return { ...DEFAULT_TODAY_PREFS, ...this.pref<Partial<TodayPrefs>>('today', {}) };
  }
  setTodayPrefs(next: TodayPrefs) {
    this.setPref('today', next);
  }
  resetAppearance() {
    for (const k of ['atmosphere', 'display'] as const) {
      const r = this.store.get(PREF_IDS[k]);
      if (r && !r.deleted_at) this.store.remove(r.id);
    }
  }

  get customAtmospheres(): Atmosphere[] {
    return this.pref<Atmosphere[]>('atmospheres', []);
  }
  get atmospheres(): Atmosphere[] {
    return [...BUILTIN, ...this.customAtmospheres];
  }
  get atmosphere(): Atmosphere {
    const id = this.pref<string>('atmosphere', DEFAULT_ATMOSPHERE);
    return this.atmospheres.find((a) => a.id === id) ?? BUILTIN[0]!;
  }
  get display(): Display {
    return { ...DEFAULT_DISPLAY, ...this.pref<Partial<Display>>('display', {}) };
  }
  previewing: Atmosphere | null = null;
  applyAppearance() {
    if (typeof document === 'undefined' || !this.store) return;
    applyAtmosphere(this.previewing ?? this.atmosphere);
    applyDisplay(this.display);
  }

  // ---- today ----
  get mode(): Mode {
    return this.pref<Mode>('mode', 'normal');
  }
  get todayIso(): string {
    return parisDate(new Date());
  }
  get adapt(): AdaptDecision {
    const a = this.pref<{ date: string; decision: AdaptDecision } | null>('adapt', null);
    return a && a.date === this.todayIso ? a.decision : null;
  }
  get effective() {
    return effectiveMode(this.mode, this.adapt);
  }
  setMode(m: Mode) {
    this.setPref('mode', m);
    this.setPref('adapt', null);
  }
  decideAdapt(d: AdaptDecision) {
    this.setPref('adapt', { date: this.todayIso, decision: d });
  }

  // ---- toasts ----
  toast(text: string, undo = false) {
    const id = ++this.toastId;
    // Undo always reverses the MOST RECENT change, so only the newest toast may offer it.
    this.toasts = [...(undo ? this.toasts.filter((x) => !x.undo) : this.toasts), { id, text, undo }];
    setTimeout(() => (this.toasts = this.toasts.filter((t) => t.id !== id)), 7000);
  }
  dismissToast(id: number) {
    this.toasts = this.toasts.filter((t) => t.id !== id);
  }
  undo() {
    const label = this.store.undo();
    if (label) this.toast(`Undone: ${label}`);
  }
}

async function readConfig(): Promise<Partial<CloudConfig>> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}config.json`, { cache: 'no-store' });
    return res.ok ? ((await res.json()) as Partial<CloudConfig>) : {};
  } catch {
    return {};
  }
}

export { parisDate };
export function parisHour(d: Date): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }).format(d)) % 24;
}
export function longDate(d: Date): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(d);
}
export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const app = new App();
