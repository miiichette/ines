import { z } from 'zod';

/**
 * Per-type validation. Schemas are deliberately loose (`.loose()`): unknown fields are preserved,
 * so a newer version of the app never loses data written by another version.
 */
export const SHELVES = ['holds', 'like', 'wait', 'forward'] as const;
export const TIERS = ['recovery', 'normal', 'high'] as const;
export const ROOMS = ['writing', 'study', 'stars', 'friends', 'library', 'kitchen', 'dressing', 'garden'] as const;

export const taskSchema = z
  .object({
    title: z.string().trim().min(1).max(500),
    shelf: z.enum(SHELVES).default('like'),
    /** Lowest energy mode in which this task is shown. A task is never altered by a mode change. */
    tier: z.enum(TIERS).default('normal'),
    room: z.enum(ROOMS).nullable().optional(),
    done_at: z.string().nullable().optional(),
    parked_until: z.string().nullable().optional(),
    due: z.string().nullable().optional(),
    minutes: z.number().int().positive().max(1440).nullable().optional(),
    steps: z.array(z.object({ text: z.string().max(300), done: z.boolean().default(false) })).max(50).optional(),
    notes: z.string().max(20000).optional()
  })
  .loose();

export const noteSchema = z
  .object({
    text: z.string().max(100000),
    tags: z.array(z.string().max(60)).max(30).optional(),
    pinned: z.boolean().optional(),
    archived: z.boolean().optional(),
    room: z.enum(ROOMS).nullable().optional(),
    /** Set when this note was turned into another record. The note is kept, never consumed. */
    converted_to: z.string().nullable().optional(),
    conflict_of: z.string().nullable().optional()
  })
  .loose();

export const affirmationSchema = z.object({ text: z.string().trim().min(1).max(500) }).loose();

export const linkSchema = z.object({ from: z.string(), to: z.string(), rel: z.string().max(60) }).loose();
export const prefSchema = z.object({ value: z.unknown() }).loose();

const registry: Record<string, z.ZodType> = {
  task: taskSchema,
  note: noteSchema,
  affirmation: affirmationSchema,
  link: linkSchema,
  pref: prefSchema
};

export type TaskData = z.infer<typeof taskSchema>;
export type NoteData = z.infer<typeof noteSchema>;

export class ValidationError extends Error {
  constructor(public type: string, public issues: string[]) {
    super(`Invalid ${type}: ${issues.join('; ')}`);
  }
}

/** Validate and normalise `data` for a record type. Unknown types pass through untouched. */
export function validate(type: string, data: unknown): Record<string, unknown> {
  const schema = registry[type];
  if (!schema) return (data ?? {}) as Record<string, unknown>;
  const r = schema.safeParse(data);
  if (!r.success) {
    throw new ValidationError(
      type,
      r.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
    );
  }
  return r.data as Record<string, unknown>;
}

export const knownTypes = () => Object.keys(registry);
