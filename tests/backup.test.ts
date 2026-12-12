import { describe, expect, it } from 'vitest';
import { freshStore } from './helpers';
import { applyImportMerge, exportBackup, previewImport } from '../src/lib/core/backup';
import { migrateRecord } from '../src/lib/core/migrate';

describe('backup and restore', () => {
  it('round-trips everything including the recycle bin', async () => {
    const a = await freshStore();
    const t = a.store.create('task', { title: 'keep', extra: { x: 1 } });
    const n = a.store.create('note', { text: 'trashed' });
    a.store.remove(n.id);
    const file = JSON.parse(JSON.stringify(exportBackup(a.store, '0.1.0')));
    const b = await freshStore();
    const preview = previewImport(b.store, file);
    expect(preview.ok).toBe(true);
    expect(preview.toAdd).toBe(2);
    applyImportMerge(b.store, preview);
    expect(b.store.get(t.id)!.data.extra).toEqual({ x: 1 });
    expect(b.store.trash()).toHaveLength(1);
  });

  it('rejects files that are not backups, and says why', async () => {
    const { store } = await freshStore();
    expect(previewImport(store, { hello: 1 }).ok).toBe(false);
    expect(previewImport(store, null).errors[0]).toMatch(/not an Inès backup/);
    expect(previewImport(store, { format: 'ines-backup', version: 9, records: [] }).errors[0]).toMatch(/newer version/);
  });

  it('reports bad records without importing anything from a broken file silently', async () => {
    const { store } = await freshStore();
    const p = previewImport(store, {
      format: 'ines-backup', version: 1, schema: 1, records: [
        { id: 'a', type: 'task', data: { title: '' }, schema: 1 },
        { id: 'b', type: 'task', data: { title: 'ok' }, schema: 1 },
        { id: 'b', type: 'task', data: { title: 'dup' }, schema: 1 },
        { type: 'task' }
      ]
    });
    expect(p.ok).toBe(false);
    expect(p.errors).toHaveLength(3);
    expect(p.records).toHaveLength(1);
  });

  it('merge keeps the newer edit and never deletes current data', async () => {
    const a = await freshStore();
    const t = a.store.create('note', { text: 'old' });
    const file = JSON.parse(JSON.stringify(exportBackup(a.store, '0.1.0')));
    a.store.update(t.id, { text: 'newer on this device' });
    a.store.create('note', { text: 'only here' });
    const p = previewImport(a.store, file);
    expect(p.toUpdate).toBe(1);
    applyImportMerge(a.store, p);
    expect(a.store.get(t.id)!.data.text).toBe('newer on this device');
    expect(a.store.list('note')).toHaveLength(2);
  });

  it('does not duplicate when the same backup is imported twice', async () => {
    const a = await freshStore();
    a.store.create('note', { text: 'x' });
    const file = JSON.parse(JSON.stringify(exportBackup(a.store, '0.1.0')));
    const b = await freshStore();
    applyImportMerge(b.store, previewImport(b.store, file));
    applyImportMerge(b.store, previewImport(b.store, file));
    expect(b.store.list('note')).toHaveLength(1);
  });
});

describe('migrations (synthetic legacy fixtures: no real legacy data exists yet)', () => {
  it('upgrades a v0 task and keeps unknown fields', () => {
    const legacy = { id: 'x', type: 'task', schema: 0, rev: 3, created_at: 'c', updated_at: 'u', deleted_at: null, data: { text: 'old title', completed: true, mystery: 7 } };
    const m = migrateRecord(legacy) as { schema: number; data: Record<string, unknown> };
    expect(m.schema).toBe(1);
    expect(m.data).toMatchObject({ title: 'old title', mystery: 7 });
    expect(m.data.done_at).toBeTruthy();
    expect(m.data).not.toHaveProperty('text');
  });

  it('leaves records from a newer app untouched', () => {
    const future = { id: 'x', type: 'task', schema: 5, rev: 1, created_at: 'c', updated_at: 'u', deleted_at: null, data: { title: 't', brandNew: true } };
    expect(migrateRecord(future)).toBe(future);
  });

  it('import migrates legacy records and flags newer ones', async () => {
    const { store } = await freshStore();
    const p = previewImport(store, {
      format: 'ines-backup', version: 1, schema: 1, records: [
        { id: 'l', type: 'task', schema: 0, data: { text: 'legacy', completed: false } },
        { id: 'f', type: 'task', schema: 9, data: { title: 'from the future' } }
      ]
    });
    expect(p.ok).toBe(true);
    expect(p.newerThanApp).toBe(1);
    expect(p.records.find((r) => r.id === 'l')!.data.title).toBe('legacy');
  });

  it('a restored record is really written to this device, even when handed over wrapped in a proxy', async () => {
    // Svelte wraps component state in proxies, and IndexedDB cannot copy a proxy. The restore screen once held
    // its records that way: the toast said "Restored", but nothing reached the device and a reload lost them.
    const { store, db } = await freshStore();
    // The test database copies loosely; a real browser refuses proxies. Make it as strict as the browser.
    const put = db.putMany.bind(db);
    db.putMany = async (recs) => { structuredClone(recs); return put(recs); };
    const now = '2026-12-12T10:00:00.000Z';
    const rec = { id: 'c1', type: 'calendar', data: { name: 'Writing', slot: 0 }, schema: 1, rev: 1, created_at: now, updated_at: now, deleted_at: null, dirty: 0 as const };
    // like Svelte's $state: every object read from it comes back wrapped in a proxy too
    const deep = <T extends object>(o: T): T => new Proxy(o, { get: (target, k, r) => { const v = Reflect.get(target, k, r); return v && typeof v === 'object' ? deep(v as object) : v; } });
    store.restoreRaw(deep(rec) as never);
    await store.flush();
    expect(store.lastWriteError).toBeNull();
    expect((await db.all()).map((r) => r.id)).toEqual(['c1']);
  });
});
