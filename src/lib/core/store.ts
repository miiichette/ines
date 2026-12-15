import { LocalDb } from './db';
import { migrateRecord } from './migrate';
import { targetVersion } from './migrate';
import { validate } from './schemas';
import type { LocalRec, Rec, ServerRec } from './types';

interface UndoEntry {
  label: string;
  /** State to return to, per record. `null` means "did not exist" (undo = move to recycle bin). */
  before: { id: string; rec: LocalRec | null }[];
}

export interface StoreOptions {
  now?: () => string;
  uuid?: () => string;
}

/**
 * All records live in memory (a personal dataset is small) and are written through to IndexedDB.
 * Every change marks the record `dirty` until the sync engine confirms the server has it.
 */
/** Which kinds of record belong to which owner, and the field that names the owner. */
const OWNED: Record<string, { kinds: string[]; by: string }> = {
  person: { kinds: ['moment', 'gift'], by: 'person' },
  routine: { kinds: ['routinelog'], by: 'routine' },
  space: { kinds: ['homeitem', 'homeproject', 'inspo', 'chore'], by: 'space' },
  chapter: { kinds: ['scene'], by: 'chapter' }
};

export class Store {
  private map = new Map<string, LocalRec>();
  private listeners = new Set<() => void>();
  private undoStack: UndoEntry[] = [];
  private writeChain: Promise<void> = Promise.resolve();
  private pendingWrites = 0;
  private writeError: string | null = null;
  readonly now: () => string;
  readonly uuid: () => string;

  constructor(private db: LocalDb, opts: StoreOptions = {}) {
    this.now = opts.now ?? (() => new Date().toISOString());
    this.uuid = opts.uuid ?? (() => crypto.randomUUID());
  }

  async load(): Promise<void> {
    const rows = await this.db.all();
    const upgraded: LocalRec[] = [];
    for (const row of rows) {
      const m = migrateRecord(row);
      if (m !== row) {
        const up: LocalRec = { ...(m as LocalRec), dirty: 1 };
        upgraded.push(up);
        this.map.set(row.id, up);
      } else this.map.set(row.id, row);
    }
    if (upgraded.length) await this.db.putMany(upgraded);
    this.emit();
  }

  // ---- reading ----
  get(id: string): LocalRec | undefined {
    return this.map.get(id);
  }
  /** Live (not deleted) records of a type, newest first. */
  list<T extends Record<string, unknown> = Record<string, unknown>>(type: string): (LocalRec & { data: T })[] {
    const out: LocalRec[] = [];
    for (const r of this.map.values()) if (r.type === type && !r.deleted_at) out.push(r);
    return out.sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0)) as (LocalRec & { data: T })[];
  }
  /** Records in the recycle bin. */
  trash(): LocalRec[] {
    return [...this.map.values()].filter((r) => r.deleted_at).sort((a, b) => (a.deleted_at! < b.deleted_at! ? 1 : -1));
  }
  /** Everything, including deleted. Used by backup. */
  everything(): LocalRec[] {
    return [...this.map.values()];
  }
  dirty(): LocalRec[] {
    return [...this.map.values()].filter((r) => r.dirty === 1);
  }
  get size(): number {
    return this.map.size;
  }
  /** Links that touch a record, in either direction. */
  linksOf(id: string): LocalRec[] {
    return this.list('link').filter((l) => l.data.from === id || l.data.to === id);
  }

  // ---- writing ----
  create(type: string, data: Record<string, unknown>, opts: { id?: string; label?: string; undoable?: boolean } = {}): LocalRec {
    const t = this.now();
    const rec: LocalRec = {
      id: opts.id ?? this.uuid(),
      type,
      data: validate(type, data),
      schema: targetVersion(type),
      rev: 0,
      created_at: t,
      updated_at: t,
      deleted_at: null,
      dirty: 1
    };
    if (opts.undoable !== false) this.pushUndo(opts.label ?? `Add ${type}`, [{ id: rec.id, rec: null }]);
    this.commit([rec]);
    return rec;
  }

  /** Several changes that are validated together, saved together and undone together (for example: tick a task and create its next copy). */
  transaction(label: string, ops: { update?: { id: string; patch: Record<string, unknown> }[]; create?: { type: string; data: Record<string, unknown>; id?: string }[] }): LocalRec[] {
    const t = this.now();
    const before: UndoEntry['before'] = [];
    const out: LocalRec[] = [];
    for (const u of ops.update ?? []) {
      const cur = this.must(u.id);
      before.push({ id: u.id, rec: cur });
      out.push({ ...cur, data: validate(cur.type, { ...cur.data, ...u.patch }), updated_at: t, dirty: 1 });
    }
    for (const c of ops.create ?? []) {
      const rec: LocalRec = { id: c.id ?? this.uuid(), type: c.type, data: validate(c.type, c.data), schema: targetVersion(c.type), rev: 0, created_at: t, updated_at: t, deleted_at: null, dirty: 1 };
      before.push({ id: rec.id, rec: null });
      out.push(rec);
    }
    this.pushUndo(label, before);
    this.commit(out);
    return out;
  }

  /** `label: null` = do not add to the undo history (used for preferences). */
  update(id: string, patch: Record<string, unknown>, label?: string | null): LocalRec {
    const cur = this.must(id);
    const next: LocalRec = {
      ...cur,
      data: validate(cur.type, { ...cur.data, ...patch }),
      updated_at: this.now(),
      dirty: 1
    };
    if (label !== null) this.pushUndo(label ?? `Edit ${cur.type}`, [{ id, rec: cur }]);
    this.commit([next]);
    return next;
  }

  /** Move to the recycle bin. Also moves links that touch it, so nothing dangles. */
  /** Records that belong to another one and go to the recycle bin and come back with it: a friend's timeline and gift ideas. */
  private owned(cur: LocalRec, deleted: boolean): LocalRec[] {
    const own = OWNED[cur.type];
    if (!own) return [];
    return [...this.map.values()].filter((r) => own.kinds.includes(r.type) && r.data[own.by] === cur.id && (deleted ? r.deleted_at === cur.deleted_at : !r.deleted_at));
  }

  remove(id: string): void {
    const cur = this.must(id);
    if (cur.deleted_at) return;
    const t = this.now();
    const affected = [cur, ...this.linksOf(id), ...this.owned(cur, false)];
    this.pushUndo(`Delete ${cur.type}`, affected.map((r) => ({ id: r.id, rec: r })));
    this.commit(affected.map((r) => ({ ...r, deleted_at: t, updated_at: t, dirty: 1 as const })));
  }

  restore(id: string): void {
    const cur = this.must(id);
    if (!cur.deleted_at) return;
    const t = this.now();
    const linked = this.trash().filter((r) => r.type === 'link' && (r.data.from === id || r.data.to === id));
    const affected = [cur, ...linked, ...this.owned(cur, true)];
    this.pushUndo(`Restore ${cur.type}`, affected.map((r) => ({ id: r.id, rec: r })));
    this.commit(affected.map((r) => ({ ...r, deleted_at: null, updated_at: t, dirty: 1 as const })));
  }

  link(from: string, to: string, rel: string): LocalRec {
    const existing = this.list('link').find((l) => l.data.from === from && l.data.to === to && l.data.rel === rel);
    return existing ?? this.create('link', { from, to, rel }, { label: 'Link records' });
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }
  get undoLabel(): string | null {
    return this.undoStack.at(-1)?.label ?? null;
  }
  /** Reverse the last change. Undo is itself a normal edit, so it syncs like one. */
  undo(): string | null {
    const e = this.undoStack.pop();
    if (!e) return null;
    const t = this.now();
    const next: LocalRec[] = [];
    for (const b of e.before) {
      const cur = this.map.get(b.id);
      if (!cur) continue;
      if (b.rec === null) next.push({ ...cur, deleted_at: t, updated_at: t, dirty: 1 });
      else next.push({ ...b.rec, rev: cur.rev, updated_at: t, dirty: 1 });
    }
    this.commit(next);
    return e.label;
  }

  // ---- sync hooks (used by Syncer) ----
  /** Store the server's version of a record. Never overwrites unsynced local edits. */
  applyServer(s: ServerRec): boolean {
    const cur = this.map.get(s.id);
    if (cur && cur.dirty === 1) return false;
    if (cur && cur.rev > s.rev) return false;
    const m = migrateRecord(s);
    const { seq: _seq, ...rest } = m as ServerRec;
    this.commit([{ ...rest, dirty: 0 }], { silentUndo: true });
    return true;
  }
  markSynced(localId: string, s: ServerRec, sentUpdatedAt: string): void {
    const cur = this.map.get(localId);
    const { seq: _seq, ...rest } = s;
    // If the user edited again while the push was in flight, keep their newer edit dirty.
    const editedSince = cur && cur.updated_at !== sentUpdatedAt;
    this.commit([editedSince ? { ...cur!, rev: s.rev, dirty: 1 } : { ...rest, dirty: 0 }], { silentUndo: true });
  }
  /** Keep local content but adopt the server's revision, so the next push is accepted. */
  rebase(id: string, rev: number): void {
    const cur = this.must(id);
    this.commit([{ ...cur, rev, dirty: 1 }], { silentUndo: true });
  }
  /** Accept the server's version of a record, discarding the local unsynced edit (the caller has kept a copy). */
  rebaseOnServer(id: string, s: ServerRec): void {
    const { seq: _seq, ...rest } = s;
    this.commit([{ ...rest, dirty: 0 }], { silentUndo: true });
  }
  /** Insert or overwrite a record exactly as given (import/restore). Marked unsynced. */
  restoreRaw(rec: LocalRec): void {
    // A plain copy: records can arrive wrapped in a reactive proxy, which device storage cannot clone.
    this.commit([{ ...(JSON.parse(JSON.stringify(rec)) as LocalRec), dirty: 1 }], { silentUndo: true });
  }
  dropLocal(ids: string[]): void {
    for (const id of ids) this.map.delete(id);
    this.enqueue(() => this.db.delete(ids));
    this.emit();
  }
  /** Replace the whole dataset (used by "restore backup: replace"). */
  replaceAll(recs: LocalRec[]): void {
    const ids = [...this.map.keys()];
    this.map.clear();
    this.undoStack = [];
    this.enqueue(() => this.db.delete(ids));
    this.commit(JSON.parse(JSON.stringify(recs)) as LocalRec[], { silentUndo: true });
  }

  // ---- change notification + persistence ----
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  /** True while a write to this device's storage is still in flight. */
  get saving(): boolean {
    return this.pendingWrites > 0;
  }
  get lastWriteError(): string | null {
    return this.writeError;
  }
  /** Resolves when everything accepted so far has been written to this device. */
  flush(): Promise<void> {
    return this.writeChain;
  }

  private must(id: string): LocalRec {
    const r = this.map.get(id);
    if (!r) throw new Error(`No record ${id}`);
    return r;
  }
  private pushUndo(label: string, before: UndoEntry['before']) {
    this.undoStack.push({ label, before });
    if (this.undoStack.length > 50) this.undoStack.shift();
  }
  private commit(recs: LocalRec[], _opts: { silentUndo?: boolean } = {}) {
    for (const r of recs) this.map.set(r.id, r);
    this.enqueue(() => this.db.putMany(recs));
    this.emit();
  }
  private enqueue(job: () => Promise<void>) {
    this.pendingWrites++;
    this.writeChain = this.writeChain
      .then(job)
      .then(() => {
        this.writeError = null;
      })
      .catch((e) => {
        this.writeError = (e as Error).message || 'Could not save to this device';
      })
      .finally(() => {
        this.pendingWrites--;
        this.emit();
      });
  }
  private emit() {
    for (const fn of this.listeners) fn();
  }
}

export type { Rec };
