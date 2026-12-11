import { describe, expect, it } from 'vitest';
import { freshStore, meta } from './helpers';
import { Syncer } from '../src/lib/core/sync';
import { MemoryServer } from '../src/lib/adapters/memory';

async function device(server: MemoryServer, clock?: { t: number }) {
  const d = await freshStore(clock);
  const sync = new Syncer(d.store, server.client(), meta(d.db));
  await sync.init();
  return { ...d, sync };
}

describe('Syncer (simulated server)', () => {
  it('pushes local records and another device pulls them', async () => {
    const server = new MemoryServer();
    const a = await device(server);
    const b = await device(server);
    const t = a.store.create('task', { title: 'Send the form' });
    await a.sync.sync();
    expect(a.store.get(t.id)).toMatchObject({ dirty: 0, rev: 1 });
    await b.sync.sync();
    expect(b.store.get(t.id)?.data.title).toBe('Send the form');
  });

  it('propagates deletes to the recycle bin on other devices', async () => {
    const server = new MemoryServer();
    const a = await device(server);
    const b = await device(server);
    const n = a.store.create('note', { text: 'x' });
    await a.sync.sync();
    await b.sync.sync();
    a.store.remove(n.id);
    await a.sync.sync();
    await b.sync.sync();
    expect(b.store.list('note')).toHaveLength(0);
    expect(b.store.trash()).toHaveLength(1);
  });

  it('keeps BOTH versions when a note is edited on two devices (no silent overwrite)', async () => {
    const server = new MemoryServer();
    const a = await device(server);
    const b = await device(server);
    const n = a.store.create('note', { text: 'original' });
    await a.sync.sync();
    await b.sync.sync();
    a.store.update(n.id, { text: 'phone version' });
    b.store.update(n.id, { text: 'laptop version' });
    await a.sync.sync();
    await b.sync.sync();
    const notes = b.store.list('note').map((r) => r.data.text).sort();
    expect(notes).toEqual(['laptop version', 'phone version']);
    const copy = b.store.list('note').find((r) => r.data.conflict_of);
    expect(copy?.data.text).toBe('laptop version');
    await b.sync.sync();
    await a.sync.sync();
    expect(a.store.list('note')).toHaveLength(2);
  });

  it('preferences: the latest local value wins instead of creating copies', async () => {
    const server = new MemoryServer();
    const a = await device(server);
    const b = await device(server);
    const p = a.store.create('pref', { value: 'forest' }, { id: '00000000-0000-4000-8000-0000000000aa' });
    await a.sync.sync();
    await b.sync.sync();
    a.store.update(p.id, { value: 'burgundy' });
    b.store.update(p.id, { value: 'rose' });
    await a.sync.sync();
    await b.sync.sync();
    expect(b.store.list('pref')).toHaveLength(1);
    expect(b.store.get(p.id)!.data.value).toBe('rose');
    await a.sync.sync();
    expect(a.store.get(p.id)!.data.value).toBe('rose');
  });

  it('survives an outage: edits stay local and are sent when the connection returns', async () => {
    const server = new MemoryServer();
    const a = await device(server);
    const t = a.store.create('task', { title: 'offline task' });
    server.down = true;
    await a.sync.sync();
    expect(a.sync.state.kind).toBe('offline');
    expect(a.store.get(t.id)!.dirty).toBe(1);
    server.down = false;
    await a.sync.sync();
    expect(a.sync.state.kind).toBe('idle');
    expect(server.rows.get(t.id)).toBeTruthy();
  });

  it('recovers from a failed save without losing the edit', async () => {
    const server = new MemoryServer();
    const a = await device(server);
    const t = a.store.create('note', { text: 'precious' });
    server.failNextPush = true;
    await a.sync.sync();
    expect(a.sync.state.kind).toBe('offline');
    await a.sync.sync();
    expect(server.rows.get(t.id)?.data.text).toBe('precious');
  });

  it('keeps an edit made while a push was in flight', async () => {
    const server = new MemoryServer();
    const a = await device(server);
    const n = a.store.create('note', { text: 'v1' });
    const client = server.client();
    const slow = { ...client, push: async (r: Parameters<typeof client.push>[0]) => { const res = await client.push(r); a.store.update(n.id, { text: 'v2 typed during save' }); return res; } };
    a.sync.setAdapter(slow);
    await a.sync.sync();
    expect(a.store.get(n.id)!.dirty).toBe(1);
    a.sync.setAdapter(client);
    await a.sync.sync();
    expect(server.rows.get(n.id)!.data.text).toBe('v2 typed during save');
  });

  it('works with no cloud at all (local-only)', async () => {
    const d = await freshStore();
    const sync = new Syncer(d.store, null, meta(d.db));
    expect(sync.state.kind).toBe('local-only');
    await sync.sync();
    expect(sync.state.kind).toBe('local-only');
  });

  it('pulls more than one page', async () => {
    const server = new MemoryServer();
    const a = await device(server);
    const b = await device(server);
    for (let i = 0; i < 620; i++) a.store.create('note', { text: `n${i}` });
    await a.sync.sync();
    await b.sync.sync();
    expect(b.store.list('note')).toHaveLength(620);
  });
});
