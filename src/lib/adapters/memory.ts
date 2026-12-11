import type { Adapter, PushResult, Rec, ServerRec } from '../core/types';

/**
 * An in-memory fake of the cloud backend. Used ONLY by automated tests to simulate a server
 * (revisions, conflicts, outages). It is never shown to the user as a real backend.
 */
export class MemoryServer {
  rows = new Map<string, ServerRec>();
  seq = 0;
  down = false;
  failNextPush = false;
  now = () => new Date().toISOString();

  client(): Adapter {
    return {
      kind: 'memory',
      pull: async (since) => {
        this.guard();
        const all = [...this.rows.values()].filter((r) => r.seq > since).sort((a, b) => a.seq - b.seq);
        const page = all.slice(0, 500);
        return { records: page, cursor: page.at(-1)?.seq ?? since, more: all.length > page.length };
      },
      push: async (rec: Rec): Promise<PushResult> => {
        this.guard();
        if (this.failNextPush) {
          this.failNextPush = false;
          throw new Error('Failed to fetch');
        }
        const cur = this.rows.get(rec.id);
        if (cur && cur.rev !== rec.rev) return { status: 'conflict', record: structuredClone(cur) };
        if (!cur && rec.rev !== 0) return { status: 'conflict', record: { ...rec, rev: 0, seq: 0 } as ServerRec };
        const next: ServerRec = { ...structuredClone(rec), rev: (cur?.rev ?? 0) + 1, seq: ++this.seq, updated_at: this.now() };
        this.rows.set(rec.id, next);
        return { status: 'ok', record: structuredClone(next) };
      },
      purge: async (ids) => {
        this.guard();
        for (const id of ids) if (this.rows.get(id)?.deleted_at) this.rows.delete(id);
      }
    };
  }
  private guard() {
    if (this.down) throw new Error('Failed to fetch');
  }
}
