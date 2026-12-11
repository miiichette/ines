import type { Store } from './store';
import type { Adapter, ConflictPolicy, LocalRec, ServerRec, SyncState } from './types';

export const conflictPolicyFor = (type: string): ConflictPolicy => (type === 'pref' ? 'local-wins' : 'copy');

export interface SyncOptions {
  /** Milliseconds; set to 0 in tests. */
  backoffMs?: number[];
}

/**
 * Reconciles the on-device store with a cloud adapter.
 *  - push: send each unsynced record with the server revision it was based on;
 *  - conflict (edited elsewhere meanwhile): never overwrite silently. Writing-type records keep the
 *    server version AND save the local text as a separate "conflict copy"; preferences take the newest local value;
 *  - pull: apply changes by server sequence number (idempotent).
 */
export class Syncer {
  state: SyncState;
  private listeners = new Set<(s: SyncState) => void>();
  private running = false;
  private cursor = 0;
  private lastSyncedAt: string | null = null;
  private again = false;

  constructor(private store: Store, private adapter: Adapter | null, private meta: { get<T>(k: string): Promise<T | undefined>; set(k: string, v: unknown): Promise<void> }, private opts: SyncOptions = {}) {
    this.state = adapter ? { kind: 'idle', lastSyncedAt: null } : { kind: 'local-only' };
  }

  async init() {
    this.cursor = (await this.meta.get<number>('cursor')) ?? 0;
    this.lastSyncedAt = (await this.meta.get<string>('lastSyncedAt')) ?? null;
    if (this.adapter) this.set({ kind: 'idle', lastSyncedAt: this.lastSyncedAt });
  }

  onState(fn: (s: SyncState) => void): () => void {
    this.listeners.add(fn);
    fn(this.state);
    return () => this.listeners.delete(fn);
  }

  private set(s: SyncState) {
    this.state = s;
    for (const fn of this.listeners) fn(s);
  }

  setAdapter(a: Adapter | null) {
    this.adapter = a;
    this.set(a ? { kind: 'idle', lastSyncedAt: this.lastSyncedAt } : { kind: 'local-only' });
  }

  markSignedOut() {
    this.set({ kind: 'signed-out' });
  }

  /** Run one full cycle: push local changes, then pull. Safe to call often; overlapping calls are merged. */
  async sync(): Promise<void> {
    if (!this.adapter) return;
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = true;
    this.set({ kind: 'syncing' });
    try {
      await this.store.flush();
      do {
        this.again = false;
        await this.pushAll();
        await this.pullAll();
      } while (this.again);
      this.lastSyncedAt = this.store.now();
      await this.meta.set('lastSyncedAt', this.lastSyncedAt);
      this.set({ kind: 'idle', lastSyncedAt: this.lastSyncedAt });
    } catch (e) {
      this.set(classify(e));
    } finally {
      this.running = false;
    }
  }

  private async pushAll() {
    const adapter = this.adapter!;
    for (const rec of this.store.dirty()) {
      const sentUpdatedAt = rec.updated_at;
      const { dirty: _d, ...wire } = rec;
      const res = await adapter.push(wire);
      if (res.status === 'ok') {
        this.store.markSynced(rec.id, res.record, sentUpdatedAt);
      } else {
        await this.resolveConflict(rec, res.record);
      }
    }
  }

  private async resolveConflict(local: LocalRec, server: ServerRec) {
    if (conflictPolicyFor(local.type) === 'local-wins') {
      // Re-base our edit onto the server revision and push again (next loop iteration).
      this.store.rebase(local.id, server.rev);
      this.again = true;
      return;
    }
    // Keep the other device's version in place; keep OUR version as a visible copy so no words are lost.
    const sameContent = JSON.stringify(local.data) === JSON.stringify(server.data) && !!local.deleted_at === !!server.deleted_at;
    this.store.rebaseOnServer(local.id, server);
    if (!sameContent && !local.deleted_at) {
      this.store.create(local.type, { ...local.data, conflict_of: local.id }, { label: 'Conflict copy', undoable: false });
    }
    this.again = true;
  }

  private async pullAll() {
    const adapter = this.adapter!;
    let more = true;
    while (more) {
      // Re-read a small overlap so a change committed late on the server is never skipped.
      const res = await adapter.pull(Math.max(0, this.cursor - 20));
      for (const r of res.records) this.store.applyServer(r);
      if (res.cursor > this.cursor) {
        this.cursor = res.cursor;
        await this.meta.set('cursor', this.cursor);
      }
      more = res.more;
    }
  }
}

function classify(e: unknown): SyncState {
  const msg = (e as Error)?.message ?? String(e);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { kind: 'offline' };
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(msg)) return { kind: 'offline' };
  if (/JWT|401|not authenticated|signed out|refresh_token/i.test(msg)) return { kind: 'signed-out' };
  return { kind: 'error', message: msg };
}
