import { describe, expect, it } from 'vitest';
import { freshStore } from './helpers';
import { LocalDb } from '../src/lib/core/db';
import { Store } from '../src/lib/core/store';

describe('Store', () => {
  it('creates, edits and persists records across a reload', async () => {
    const { db, store } = await freshStore();
    const t = store.create('task', { title: 'Write 300 words' });
    store.update(t.id, { shelf: 'holds' });
    await store.flush();
    const again = new Store(db);
    await again.load();
    expect(again.get(t.id)?.data).toMatchObject({ title: 'Write 300 words', shelf: 'holds' });
    expect(again.get(t.id)?.dirty).toBe(1);
  });

  it('rejects invalid data and keeps unknown fields', async () => {
    const { store } = await freshStore();
    expect(() => store.create('task', { title: '   ' })).toThrow(/Invalid task/);
    const t = store.create('task', { title: 'x', future_field: { a: 1 } });
    expect(t.data.future_field).toEqual({ a: 1 });
    store.update(t.id, { title: 'y' });
    expect(store.get(t.id)!.data.future_field).toEqual({ a: 1 });
  });

  it('soft-deletes into a recycle bin, takes links with it, and restores them', async () => {
    const { store } = await freshStore();
    const a = store.create('note', { text: 'a' });
    const b = store.create('task', { title: 'b' });
    store.link(a.id, b.id, 'became');
    store.remove(a.id);
    expect(store.list('note')).toHaveLength(0);
    expect(store.list('link')).toHaveLength(0);
    expect(store.trash().map((r) => r.type).sort()).toEqual(['link', 'note']);
    store.restore(a.id);
    expect(store.list('note')).toHaveLength(1);
    expect(store.list('link')).toHaveLength(1);
  });

  it('undoes edits, deletes and creates', async () => {
    const { store } = await freshStore();
    const t = store.create('task', { title: 'one' });
    store.update(t.id, { title: 'two' });
    expect(store.undo()).toBe('Edit task');
    expect(store.get(t.id)!.data.title).toBe('one');
    store.remove(t.id);
    store.undo();
    expect(store.list('task')).toHaveLength(1);
    store.undo(); // undo the create
    expect(store.list('task')).toHaveLength(0);
    expect(store.canUndo).toBe(false);
  });

  it('does not duplicate identical links', async () => {
    const { store } = await freshStore();
    const a = store.create('note', { text: 'a' });
    const b = store.create('task', { title: 'b' });
    store.link(a.id, b.id, 'became');
    store.link(a.id, b.id, 'became');
    expect(store.list('link')).toHaveLength(1);
  });

  it('wipes the device copy', async () => {
    const { db, store } = await freshStore();
    store.create('note', { text: 'private' });
    await store.flush();
    await db.wipe();
    const again = new Store(db);
    await again.load();
    expect(again.size).toBe(0);
  });
});

describe('LocalDb', () => {
  it('stores meta values', async () => {
    const db = new LocalDb('meta-test');
    await db.setMeta('k', 5);
    expect(await db.getMeta('k')).toBe(5);
  });
});
