import { LocalDb } from '../src/lib/core/db';
import { Store } from '../src/lib/core/store';

let n = 0;
export async function freshStore(clock?: { t: number }) {
  const db = new LocalDb(`test-${++n}-${Math.random()}`);
  let i = 0;
  const c = clock ?? { t: Date.UTC(2026, 11, 11, 18, 0, 0) };
  const store = new Store(db, {
    now: () => new Date((c.t += 1000)).toISOString(),
    uuid: () => `00000000-0000-4000-8000-${String(++i).padStart(12, '0')}`
  });
  await store.load();
  return { db, store, clock: c };
}
export const meta = (db: LocalDb) => ({ get: <T>(k: string) => db.getMeta<T>(k), set: (k: string, v: unknown) => db.setMeta(k, v) });
