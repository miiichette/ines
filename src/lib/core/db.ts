import { openDB, type IDBPDatabase } from 'idb';
import type { LocalRec } from './types';

const NAME = 'ines';
const VERSION = 1;

/** The on-device copy (IndexedDB). It is a cache + outbox; the cloud copy is the source of truth when connected. */
export class LocalDb {
  private db!: Promise<IDBPDatabase>;

  constructor(private name = NAME) {
    this.db = openDB(this.name, VERSION, {
      upgrade(db) {
        const records = db.createObjectStore('records', { keyPath: 'id' });
        records.createIndex('dirty', 'dirty');
        db.createObjectStore('meta', { keyPath: 'key' });
      }
    });
  }

  async all(): Promise<LocalRec[]> {
    return (await this.db).getAll('records');
  }
  async put(rec: LocalRec): Promise<void> {
    await (await this.db).put('records', rec);
  }
  async putMany(recs: LocalRec[]): Promise<void> {
    const db = await this.db;
    const tx = db.transaction('records', 'readwrite');
    await Promise.all([...recs.map((r) => tx.store.put(r)), tx.done]);
  }
  async delete(ids: string[]): Promise<void> {
    const db = await this.db;
    const tx = db.transaction('records', 'readwrite');
    await Promise.all([...ids.map((id) => tx.store.delete(id)), tx.done]);
  }
  async getMeta<T>(key: string): Promise<T | undefined> {
    return ((await (await this.db).get('meta', key)) as { key: string; value: T } | undefined)?.value;
  }
  async setMeta(key: string, value: unknown): Promise<void> {
    await (await this.db).put('meta', { key, value });
  }
  /** Remove everything stored on this device (used on sign-out and "wipe this device"). */
  async wipe(): Promise<void> {
    const db = await this.db;
    const tx = db.transaction(['records', 'meta'], 'readwrite');
    await Promise.all([tx.objectStore('records').clear(), tx.objectStore('meta').clear(), tx.done]);
  }
  async close(): Promise<void> {
    (await this.db).close();
  }
}
