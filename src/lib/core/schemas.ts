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

// ---- Writing studio ----
export const PROJECT_KINDS = ['fanfiction', 'original', 'other'] as const;
export const PROJECT_STATUS = ['planning', 'drafting', 'revising', 'resting', 'finished'] as const;
export const CHAPTER_STATUS = ['idea', 'drafting', 'drafted', 'revising', 'done'] as const;
export const SHELF_KINDS = ['doc', 'folder', 'pages', 'web', 'other'] as const;

export const projectSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    kind: z.enum(PROJECT_KINDS).default('original'),
    /** Free text, e.g. the fandom of a fanfiction. */
    fandom: z.string().max(200).optional(),
    summary: z.string().max(20000).optional(),
    status: z.enum(PROJECT_STATUS).default('drafting'),
    /** Optional, gentle targets. Never required. */
    daily_goal: z.number().int().positive().max(100000).nullable().optional()
  })
  .loose();

export const chapterSchema = z
  .object({
    project: z.string(),
    title: z.string().trim().min(1).max(300),
    status: z.enum(CHAPTER_STATUS).default('idea'),
    /** Position within the project (ascending). */
    order: z.number(),
    summary: z.string().max(20000).optional(),
    notes: z.string().max(100000).optional(),
    /** Typed by hand: words in this chapter right now. Optional. */
    words: z.number().int().min(0).max(10000000).nullable().optional()
  })
  .loose();

/** A pointer to a document that lives elsewhere. The app never reads, copies or changes the document itself. */
export const shelfSchema = z
  .object({
    project: z.string().nullable().optional(),
    title: z.string().trim().min(1).max(200),
    kind: z.enum(SHELF_KINDS).default('doc'),
    /** http(s) only; optional so that a reminder for a local file (e.g. Apple Pages) can be name-only. */
    url: z.string().max(2000).nullable().optional(),
    note: z.string().max(5000).optional()
  })
  .loose();

/** One manual count of the whole manuscript. Daily changes are worked out from the counts, never stored. */
export const wordlogSchema = z
  .object({
    project: z.string(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    total: z.number().int().min(0).max(10000000),
    note: z.string().max(500).optional()
  })
  .loose();

export const affirmationSchema = z.object({ text: z.string().trim().min(1).max(500) }).loose();

export const linkSchema = z.object({ from: z.string(), to: z.string(), rel: z.string().max(60) }).loose();
export const prefSchema = z.object({ value: z.unknown() }).loose();

const registry: Record<string, z.ZodType> = {
  task: taskSchema,
  note: noteSchema,
  affirmation: affirmationSchema,
  project: projectSchema,
  chapter: chapterSchema,
  shelf: shelfSchema,
  wordlog: wordlogSchema,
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
