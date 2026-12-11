import type { Rec } from './types';

/** Current schema version per record type. Types not listed are at version 1. */
export const CURRENT: Record<string, number> = { task: 1, note: 1, affirmation: 1, link: 1, pref: 1 };

/**
 * Migrations: `MIGRATIONS[type][n]` upgrades data from version n to n+1.
 * Rules: never drop unknown fields, never throw on missing fields, return a new object.
 */
export const MIGRATIONS: Record<string, Record<number, (d: Record<string, unknown>) => Record<string, unknown>>> = {
  // Version 0 never shipped; this step exists so the migration path is exercised by tests
  // against a representative "legacy" shape (tasks that used `text`/`completed`).
  task: {
    0: (d) => {
      const { text, completed, ...rest } = d as { text?: string; completed?: boolean } & Record<string, unknown>;
      return {
        ...rest,
        title: (rest.title as string | undefined) ?? text ?? 'Untitled',
        done_at: completed ? ((rest.done_at as string | undefined) ?? new Date(0).toISOString()) : (rest.done_at ?? null)
      };
    }
  }
};

export function targetVersion(type: string): number {
  return CURRENT[type] ?? 1;
}

export class MigrationError extends Error {}

/** Upgrade one record to the current format. Records from a NEWER app are returned untouched. */
export function migrateRecord<T extends Rec>(rec: T): T {
  const target = targetVersion(rec.type);
  if (rec.schema >= target) return rec;
  let data = rec.data;
  let v = rec.schema;
  try {
    while (v < target) {
      const step = MIGRATIONS[rec.type]?.[v];
      if (step) data = step(data);
      v += 1;
    }
  } catch (e) {
    throw new MigrationError(`Could not upgrade ${rec.type} ${rec.id} from v${rec.schema}: ${(e as Error).message}`);
  }
  return { ...rec, data, schema: target };
}
