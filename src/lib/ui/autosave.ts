/** Text is saved while she types (after a short pause) and at once when she leaves the box; whatever is waiting is flushed on leaving the page. */
export function createAutosave(delay = 700) {
  type Pending = { v: string; run: (v: string) => void; timer: ReturnType<typeof setTimeout> | null };
  const pend = new Map<string, Pending>();
  function flush(key: string) { const p = pend.get(key); if (!p) return; pend.delete(key); if (p.timer) clearTimeout(p.timer); p.run(p.v); }
  function flushAll() { for (const k of [...pend.keys()]) flush(k); }
  const valueOf = (e: Event) => (e.currentTarget as HTMLInputElement | HTMLTextAreaElement).value;
  const typed = (key: string, run: (v: string) => void) => (e: Event) => {
    const old = pend.get(key); if (old?.timer) clearTimeout(old.timer);
    pend.set(key, { v: valueOf(e), run, timer: setTimeout(() => flush(key), delay) });
  };
  const committed = (key: string, run: (v: string) => void) => (e: Event) => {
    const old = pend.get(key); if (old?.timer) clearTimeout(old.timer);
    pend.set(key, { v: valueOf(e), run, timer: null });
    flush(key);
  };
  return { typed, committed, flush, flushAll };
}
