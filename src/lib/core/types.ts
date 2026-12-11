/** Current data-format version. Bump when a record type's shape changes and add a migration in migrate.ts. */
export const SCHEMA_VERSION = 1;

/** One thing the user owns. Everything (tasks, notes, links, preferences...) is a record. */
export interface Rec<T extends Record<string, unknown> = Record<string, unknown>> {
  id: string;
  type: string;
  data: T;
  /** Data-format version of `data` for this type. */
  schema: number;
  /** Server revision this copy is based on. 0 = never reached the server. */
  rev: number;
  created_at: string;
  updated_at: string;
  /** Soft delete: set = in the recycle bin. Records are never silently destroyed. */
  deleted_at: string | null;
}

/** A record as held on this device: also says whether it has unsaved (unsynced) changes. */
export interface LocalRec extends Rec {
  dirty: 0 | 1;
}

/** A record as the server returns it. `seq` orders changes for incremental pulls. */
export interface ServerRec extends Rec {
  seq: number;
}

export type PushResult =
  | { status: 'ok'; record: ServerRec }
  | { status: 'conflict'; record: ServerRec };

/** What a cloud backend must provide. The app also works with no adapter (this device only). */
export interface Adapter {
  readonly kind: string;
  pull(sinceSeq: number): Promise<{ records: ServerRec[]; cursor: number; more: boolean }>;
  push(rec: Rec): Promise<PushResult>;
  /** Permanently delete records that are already in the recycle bin. */
  purge(ids: string[]): Promise<void>;
}

export type SyncState =
  | { kind: 'local-only' }
  | { kind: 'idle'; lastSyncedAt: string | null }
  | { kind: 'syncing' }
  | { kind: 'offline' }
  | { kind: 'signed-out' }
  | { kind: 'error'; message: string };

/** How to resolve "edited on two devices". */
export type ConflictPolicy = 'copy' | 'local-wins';
