import { SCHEMA_VERSION, type LocalRec } from './types';
import { CURRENT, migrateRecord } from './migrate';
import { validate } from './schemas';
import type { Store } from './store';

export const BACKUP_FORMAT = 'ines-backup';

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  schema: number;
  exportedAt: string;
  app: string;
  counts: Record<string, number>;
  records: Omit<LocalRec, 'dirty'>[];
}

/** A complete copy of everything, including the recycle bin. Treat the file as sensitive: it is plain JSON. */
export function exportBackup(store: Store, appVersion: string): BackupFile {
  const records = store.everything().map(({ dirty: _d, ...r }) => r);
  const counts: Record<string, number> = {};
  for (const r of records) if (!r.deleted_at) counts[r.type] = (counts[r.type] ?? 0) + 1;
  return { format: BACKUP_FORMAT, version: 1, schema: SCHEMA_VERSION, exportedAt: store.now(), app: appVersion, counts, records };
}

export interface ImportPreview {
  ok: boolean;
  errors: string[];
  total: number;
  toAdd: number;
  toUpdate: number;
  unchanged: number;
  /** Records from a newer app version: kept as-is, never rewritten. */
  newerThanApp: number;
  records: LocalRec[];
}

/** Check a backup file WITHOUT changing anything, and say what importing it would do. */
export function previewImport(store: Store, raw: unknown): ImportPreview {
  const empty: ImportPreview = { ok: false, errors: [], total: 0, toAdd: 0, toUpdate: 0, unchanged: 0, newerThanApp: 0, records: [] };
  const f = raw as Partial<BackupFile> | null;
  if (!f || typeof f !== 'object' || f.format !== BACKUP_FORMAT || !Array.isArray(f.records)) {
    return { ...empty, errors: ['This is not an Inès backup file.'] };
  }
  if (typeof f.version !== 'number' || f.version > 1) {
    return { ...empty, errors: [`This backup was made by a newer version of the app (format ${String(f.version)}). Update the app first.`] };
  }
  const out: ImportPreview = { ...empty, ok: true, total: f.records.length };
  const seen = new Set<string>();
  for (const [i, r] of f.records.entries()) {
    const where = `record ${i + 1}`;
    if (!r || typeof r.id !== 'string' || typeof r.type !== 'string' || typeof r.data !== 'object' || r.data === null) {
      out.errors.push(`${where}: missing id, type or data`);
      continue;
    }
    if (seen.has(r.id)) {
      out.errors.push(`${where}: duplicate id ${r.id}`);
      continue;
    }
    seen.add(r.id);
    const rec: LocalRec = {
      id: r.id,
      type: r.type,
      data: r.data as Record<string, unknown>,
      schema: typeof r.schema === 'number' ? r.schema : 0,
      rev: typeof r.rev === 'number' ? r.rev : 0,
      created_at: r.created_at ?? new Date(0).toISOString(),
      updated_at: r.updated_at ?? r.created_at ?? new Date(0).toISOString(),
      deleted_at: r.deleted_at ?? null,
      dirty: 1
    };
    if (rec.schema > (CURRENT[rec.type] ?? 1)) {
      out.newerThanApp++;
    } else {
      try {
        const m = migrateRecord(rec) as LocalRec;
        if (!m.deleted_at) m.data = validate(m.type, m.data);
        Object.assign(rec, m);
      } catch (e) {
        out.errors.push(`${where} (${r.type}): ${(e as Error).message}`);
        continue;
      }
    }
    const cur = store.get(rec.id);
    if (!cur) out.toAdd++;
    else if (JSON.stringify(cur.data) === JSON.stringify(rec.data) && !!cur.deleted_at === !!rec.deleted_at) out.unchanged++;
    else out.toUpdate++;
    out.records.push(rec);
  }
  out.ok = out.errors.length === 0;
  return out;
}

/**
 * Merge: add what's missing, and for records in both keep the one edited most recently.
 * Nothing in the current data is deleted. Returns how many records changed.
 */
export function applyImportMerge(store: Store, preview: ImportPreview): number {
  let n = 0;
  for (const r of preview.records) {
    const cur = store.get(r.id);
    if (!cur) {
      store.restoreRaw(r);
      n++;
    } else if (r.updated_at > cur.updated_at && JSON.stringify(cur.data) !== JSON.stringify(r.data)) {
      store.restoreRaw({ ...r, rev: cur.rev });
      n++;
    }
  }
  return n;
}
