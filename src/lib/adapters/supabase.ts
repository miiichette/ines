import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Adapter, PushResult, Rec, ServerRec } from '../core/types';

export interface CloudConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

/** The anon key is public by design: what protects the data is row-level security plus the single-owner rule in the database. */
export function makeClient(cfg: CloudConfig): SupabaseClient {
  return createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
}

const PAGE = 500;

export function supabaseAdapter(client: SupabaseClient): Adapter {
  return {
    kind: 'supabase',
    async pull(since) {
      const { data, error } = await client.from('records').select('*').gt('seq', since).order('seq', { ascending: true }).limit(PAGE);
      if (error) throw new Error(error.message);
      const rows = (data ?? []).map(toRec);
      return { records: rows, cursor: rows.at(-1)?.seq ?? since, more: rows.length === PAGE };
    },
    async push(rec: Rec): Promise<PushResult> {
      const { data, error } = await client.rpc('upsert_record', {
        p_id: rec.id,
        p_type: rec.type,
        p_data: rec.data,
        p_schema: rec.schema,
        p_base_rev: rec.rev,
        p_deleted_at: rec.deleted_at,
        p_created_at: rec.created_at
      });
      if (error) throw new Error(error.message);
      const res = data as { status: 'ok' | 'conflict'; record: Record<string, unknown> };
      return { status: res.status, record: toRec(res.record) };
    },
    async purge(ids) {
      const { error } = await client.rpc('purge_records', { p_ids: ids });
      if (error) throw new Error(error.message);
    }
  };
}

function toRec(r: Record<string, unknown>): ServerRec {
  return {
    id: r.id as string,
    type: r.type as string,
    data: (r.data ?? {}) as Record<string, unknown>,
    schema: r.schema as number,
    rev: r.rev as number,
    seq: Number(r.seq),
    created_at: r.created_at as string,
    updated_at: r.updated_at as string,
    deleted_at: (r.deleted_at as string | null) ?? null
  };
}
