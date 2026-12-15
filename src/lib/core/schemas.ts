import { z } from 'zod';

/**
 * Per-type validation. Schemas are deliberately loose (`.loose()`): unknown fields are preserved,
 * so a newer version of the app never loses data written by another version.
 */
export const SHELVES = ['holds', 'like', 'wait', 'forward'] as const;
export const TIERS = ['recovery', 'normal', 'high'] as const;
export const ROOMS = ['writing', 'study', 'stars', 'friends', 'library', 'kitchen', 'dressing', 'garden', 'home'] as const;

const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2027-01-15');
const CLOCK = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a time like 14:30');
export const FREQS = ['daily', 'weekly', 'monthly', 'yearly'] as const;
export const ENERGIES = ['low', 'medium', 'high'] as const;
/** How big a step feels. The minutes behind each size live in breakdown.ts; the owner's own usual times replace them over time. */
export const SIZES = ['quick', 'short', 'medium', 'long'] as const;
/** What kind of step it is: something to do, buy or find out, or time that has to pass (drying, delivery). */
export const STEP_KINDS = ['do', 'buy', 'find', 'wait'] as const;
const stepSchema = z.object({
  text: z.string().max(300),
  done: z.boolean().default(false),
  size: z.enum(SIZES).nullable().optional(),
  kind: z.enum(STEP_KINDS).nullable().optional(),
  energy: z.enum(ENERGIES).nullable().optional(),
  /** Minutes it really took, saved only when the focus timer was used for at least a minute. */
  took: z.number().int().min(1).max(600).nullable().optional()
});

/** "Every `interval` days/weeks/months/years", optionally until a date. Dates come from the series' own start, never from a clock. */
export const repeatSchema = z.object({ freq: z.enum(FREQS), interval: z.number().int().min(1).max(99).default(1), until: ISO_DATE.nullable().optional() }).loose();

export const taskSchema = z
  .object({
    title: z.string().trim().min(1).max(500),
    shelf: z.enum(SHELVES).default('like'),
    /** Lowest energy mode in which this task is shown. A task is never altered by a mode change. */
    tier: z.enum(TIERS).default('normal'),
    room: z.enum(ROOMS).nullable().optional(),
    done_at: z.string().nullable().optional(),
    parked_until: z.string().nullable().optional(),
    /** A deadline. Not a time block: see `plan_day`. */
    due: ISO_DATE.nullable().optional(),
    /** The day (and optionally the start time) the owner chose to do it: a time block in the Planner. */
    plan_day: ISO_DATE.nullable().optional(),
    plan_start: CLOCK.nullable().optional(),
    /** How much energy it takes, if the owner said. Separate from `tier`, which controls when it is shown. */
    energy: z.enum(ENERGIES).nullable().optional(),
    repeat: repeatSchema.nullable().optional(),
    /** Set when the task was turned into a calendar event (the task is kept, ticked off). */
    converted_to: z.string().nullable().optional(),
    minutes: z.number().int().positive().max(1440).nullable().optional(),
    /** Minutes the whole task really took, saved only when it was done with the focus timer. */
    took: z.number().int().min(1).max(600).nullable().optional(),
    steps: z.array(stepSchema).max(50).optional(),
    notes: z.string().max(20000).optional()
  })
  .loose()
  .refine((d) => !d.repeat || !!(d.plan_day || d.due), { path: ['repeat'], message: 'Choose a date to repeat from.' })
  .refine((d) => !d.plan_start || !!d.plan_day, { path: ['plan_start'], message: 'A start time needs a day.' });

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
    daily_goal: z.number().int().positive().max(100000).nullable().optional(),
    /** Address of the wiki used to look up canon characters, e.g. "example.fandom.com". Typed by the owner; never built in. */
    wiki_host: z.string().max(200).nullable().optional(),
    /** The timeline arc this story has reached, so later arcs can be shown as not reached yet. Never hides anything. */
    story_at: z.string().nullable().optional(),
    /** Keys of "to check" lines the owner marked "Fine as is". Only hides a line; never changes the story. */
    checks_off: z.array(z.string().max(300)).max(500).default([])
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

/** One scene inside a chapter. Words are typed by hand, as for chapters; a chapter with scenes that have a count adds them up. */
export const sceneSchema = z
  .object({
    project: z.string(),
    /** Chapter record id. A scene goes to the recycle bin with its chapter and comes back with it. */
    chapter: z.string(),
    title: z.string().trim().min(1).max(300),
    /** Position within the chapter (ascending). */
    order: z.number(),
    /** Character record ids who are in the scene. May point at a character in the recycle bin; the name shows again when it is restored. */
    who: z.array(z.string()).max(200).default([]),
    /** Whose point of view, one of the characters. */
    pov: z.string().nullable().optional(),
    summary: z.string().max(20000).optional(),
    words: z.number().int().min(0).max(10000000).nullable().optional(),
    /** Timeline event record ids this scene touches. May point at an event in the recycle bin; it is left out until restored. */
    events: z.array(z.string()).max(300).default([]),
    /** Other ways the scene could go, and the ones she kept. */
    ideas: z.array(z.object({ text: z.string().max(5000), kept: z.boolean().default(false) }).loose()).max(50).default([])
  })
  .loose();

export const THREAD_KINDS = ['foreshadow', 'plot', 'question'] as const;
export const THREAD_STATUS = ['open', 'paid', 'dropped'] as const;

/** Something promised to the reader: a hint to pay off later, a plot thread, or an open question. One list holds all three. */
export const threadSchema = z
  .object({
    project: z.string(),
    title: z.string().trim().min(1).max(300),
    kind: z.enum(THREAD_KINDS).default('foreshadow'),
    status: z.enum(THREAD_STATUS).default('open'),
    /** Chapter record ids where it is planted, in book order. May point at a chapter in the recycle bin; it comes back if the chapter is restored. */
    plants: z.array(z.string()).max(300).optional(),
    /** The first chapter in `plants`, kept so older copies of the app can still read it. Threads made before `plants` existed have only this. */
    planted: z.string().nullable().optional(),
    /** Chapter record id where it pays off. */
    payoff: z.string().nullable().optional(),
    note: z.string().max(20000).optional(),
    /** Character record ids this thread is about. */
    characters: z.array(z.string()).max(200).default([])
  })
  .loose();

export const EVENT_SIDES = ['canon', 'mine'] as const;

/** One arc of the source work, typed by the owner (never built in), in story order. */
export const storyarcSchema = z
  .object({
    project: z.string(),
    name: z.string().trim().min(1).max(200),
    order: z.number()
  })
  .loose();

/** Something that happens in story time: in canon, or in the owner's own version. Not to be confused with calendar events. */
/** A saved list of steps the owner can reuse ("Redo a piece of furniture"). Holds only what she wrote; nothing is pre-filled. */
export const steptemplateSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    steps: z.array(stepSchema.omit({ done: true, took: true })).max(50).default([])
  })
  .loose();

export const storyeventSchema = z
  .object({
    project: z.string(),
    /** Arc record id. May point at an arc in the recycle bin; the event shows as "not placed" until it is restored. */
    arc: z.string().nullable().optional(),
    side: z.enum(EVENT_SIDES),
    text: z.string().trim().min(1).max(500),
    note: z.string().max(20000).optional(),
    /** For the owner's own events: the chapter that shows it. */
    chapter: z.string().nullable().optional(),
    /** Character record ids who are aware of this. */
    aware: z.array(z.string()).max(300).default([]),
    order: z.number()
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

export const CHARACTER_KINDS = ['canon', 'original'] as const;

/** One short line in a list (a like, a habit, a thing to avoid). `src` says whether it came from a wiki snapshot or was written by the owner. */
const itemSchema = z.object({ t: z.string().trim().min(1).max(500), src: z.enum(['wiki', 'mine']).default('mine') }).loose();

/** A frozen copy of what a wiki said when it was looked up. Kept apart from the owner's own notes, so a refresh never overwrites them. */
const wikiSnapshotSchema = z
  .object({
    host: z.string().max(200),
    title: z.string().max(300),
    url: z.string().max(2000),
    revid: z.number().nullable().optional(),
    fetched: z.string().max(40),
    license: z.string().max(200).default(''),
    license_url: z.string().max(2000).nullable().optional(),
    appearance: z.string().max(40000).default(''),
    personality: z.string().max(40000).default('')
  })
  .loose();

export const characterSchema = z
  .object({
    project: z.string(),
    name: z.string().trim().min(1).max(200),
    kind: z.enum(CHARACTER_KINDS).default('original'),
    /** One line, e.g. "Rival, second year". */
    role: z.string().max(500).optional(),
    /** Infobox facts from the wiki snapshot (height, hair, birthday...). */
    basics: z.array(z.object({ k: z.string().max(100), v: z.string().max(600) }).loose()).max(60).optional(),
    /** The owner's own appearance notes. */
    appearance: z.string().max(20000).optional(),
    likes: z.array(itemSchema).max(200).optional(),
    dislikes: z.array(itemSchema).max(200).optional(),
    voice: z.string().max(20000).optional(),
    always: z.array(itemSchema).max(200).optional(),
    avoid: z.array(itemSchema).max(200).optional(),
    /** How the owner's story changes this character. */
    differs: z.string().max(20000).optional(),
    notes: z.string().max(100000).optional(),
    wiki: wikiSnapshotSchema.nullable().optional()
  })
  .loose();

// ---- Study: administrative cases ----
export const CASE_TURNS = ['me', 'them', 'done'] as const;
export const DOC_STATES = ['not', 'have', 'sent'] as const;
export const CASE_NOTE_KINDS = ['in', 'out', 'call'] as const;
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** One administrative procedure. "turn" says whose move it is, so what the owner must do and what she is waiting for never mix.
 *  Dates are calendar dates typed by the owner from a letter or an official page: the app never works out a deadline itself. */
export const caseSchema = z
  .object({
    org: z.string().trim().max(200).default(''),
    subject: z.string().trim().max(300).default(''),
    turn: z.enum(CASE_TURNS).default('me'),
    /** A word or two, free text: "Preparing", "Sent". */
    stage: z.string().max(100).optional(),
    /** Where things stand, in the owner's words. */
    summary: z.string().max(5000).optional(),
    next: z.string().max(500).optional(),
    next_due: isoDate.nullable().optional(),
    /** When to ask again, while waiting on someone. */
    ask_again: isoDate.nullable().optional(),
    deadline: isoDate.nullable().optional(),
    refs: z.array(z.object({ k: z.string().max(100), v: z.string().max(300) }).loose()).max(40).optional(),
    docs: z.array(z.object({ t: z.string().trim().min(1).max(300), s: z.enum(DOC_STATES).default('not'), where: z.string().max(300).optional() }).loose()).max(200).optional(),
    contact: z.string().max(3000).optional(),
    site: z.string().max(2000).nullable().optional(),
    notes: z.string().max(100000).optional()
  })
  .loose()
  .refine((d) => !!(d.org.trim() || d.subject.trim()), { message: 'A case needs an organisation or a few words about it', path: ['subject'] });

/** One line in a case's history: something sent, received, or said. */
export const casenoteSchema = z
  .object({
    case: z.string(),
    kind: z.enum(CASE_NOTE_KINDS).default('in'),
    date: isoDate,
    text: z.string().trim().min(1).max(5000),
    /** A link the owner pasted (for example to the email in Gmail). Nothing is read from it. */
    link: z.string().max(2000).nullable().optional()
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

/** A page of the journal. One per sitting; usually one a day. `hide_search` is true unless she turns it off for the page. */
export const journalSchema = z
  .object({
    day: isoDate,
    text: z.string().max(200000).default(''),
    mood: z.enum(['low', 'okay', 'good']).nullable().optional(),
    hide_search: z.boolean().default(true),
    /** Only a starred page can lend a line to Looking back. */
    starred: z.boolean().optional()
  })
  .loose();
/** One small good thing she noticed. */
export const goodthingSchema = z.object({ day: isoDate, text: z.string().trim().min(1).max(500) }).loose();
/** A few words for a day, a week or a season. `from` is the day it was set; whether it is current follows from that. */
export const intentionSchema = z
  .object({ text: z.string().trim().min(1).max(300), span: z.enum(['day', 'week', 'season']).default('day'), from: isoDate })
  .loose();

/** Something she wants to grow in her life. The stage is hers to set; first steps are ordinary tasks linked to it. */
export const seedSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    why: z.string().max(2000).default(''),
    stage: z.enum(['seed', 'sprouting', 'bloom', 'resting']).default('seed'),
    moved: isoDate.optional()
  })
  .loose();

/** A letter to her future self. "Sealed" only hides the text until `open_on`; it is a kindness to herself, not encryption. */
export const letterSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    body: z.string().max(200000).default(''),
    written: isoDate,
    state: z.enum(['draft', 'sealed', 'opened']).default('draft'),
    open_on: isoDate.nullable().optional(),
    opened_on: isoDate.nullable().optional()
  })
  .loose();
/** Marks that she closed a day (the optional evening step). It only says that, so Today stops offering it. */
export const closingSchema = z.object({ day: isoDate }).loose();

// ---- Library ----
export const MEDIA_STATUS = ['want', 'doing', 'done', 'paused', 'dropped'] as const;
/** One book, manga, anime, series, film (or anything in a category she typed herself). `kind` is free text so her own categories need no setup. */
export const mediaSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    kind: z.string().trim().min(1).max(40).default('book'),
    creator: z.string().max(200).optional(),
    year: z.number().int().min(0).max(3000).nullable().optional(),
    tags: z.array(z.string().trim().min(1).max(60)).max(40).optional(),
    status: z.enum(MEDIA_STATUS).default('want'),
    /** What progress counts: pages, chapters, volumes, episodes... */
    unit: z.string().max(30).optional(),
    current: z.number().int().min(0).max(1000000).nullable().optional(),
    total: z.number().int().min(0).max(1000000).nullable().optional(),
    season: z.number().int().min(0).max(1000).nullable().optional(),
    rating: z.number().int().min(1).max(5).nullable().optional(),
    review: z.string().max(20000).optional(),
    started: isoDate.nullable().optional(),
    finished: isoDate.nullable().optional(),
    favourite: z.boolean().optional(),
    /** On the list of things to read or watch again. */
    again: z.boolean().optional(),
    why: z.string().max(300).optional(),
    where: z.string().max(200).optional(),
    link: z.string().max(2000).optional(),
    characters: z.array(z.string().trim().min(1).max(120)).max(40).optional(),
    /** A small picture she uploaded, shrunk in the browser first (a data URL). Nothing is fetched from anywhere. */
    cover: z
      .string()
      .max(200000)
      .regex(/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/, 'A cover must be a picture saved inside the record.')
      .nullable()
      .optional()
  })
  .loose();
/** A line she wants to keep from something in the Library. `media` is that record's id. */
export const quoteSchema = z
  .object({ media: z.string(), text: z.string().trim().min(1).max(2000), where: z.string().max(100).optional() })
  .loose();
/** A shelf of her own ("comfort anime", "to watch with friends"). Which things are on it is kept as link records. */
export const medialistSchema = z.object({ name: z.string().trim().min(1).max(120), note: z.string().max(2000).optional() }).loose();

export const affirmationSchema = z.object({ text: z.string().trim().min(1).max(500) }).loose();

// ---- Languages (Japanese and Korean) ----
export const LANG_IDS = ['ja', 'ko'] as const;
export const SCRIPT_IDS = ['hiragana', 'katakana', 'hangul'] as const;
/** A word or phrase she is learning. `box` is where it sits in the review (null: not seen yet); `due` is the day it is ready again. */
export const wordSchema = z
  .object({
    lang: z.enum(LANG_IDS),
    text: z.string().trim().min(1).max(200),
    reading: z.string().trim().max(200).optional(),
    /** Another way to write it (for Japanese, the kanji). */
    alt: z.string().trim().max(100).optional(),
    meaning: z.string().trim().min(1).max(500),
    example: z.string().max(500).optional(),
    example_meaning: z.string().max(500).optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
    /** A Library item the word came from (an anime, a book...). */
    source: z.string().max(80).nullable().optional(),
    note: z.string().max(2000).optional(),
    /** Part of the starter set: it can be removed again while nothing has been reviewed. */
    starter: z.boolean().optional(),
    /** Order inside the starter set. */
    n: z.number().int().min(0).max(100000).optional(),
    box: z.number().int().min(0).max(5).nullable().optional(),
    due: ISO_DATE.nullable().optional(),
    last: ISO_DATE.nullable().optional(),
    seen: z.number().int().min(0).max(1000000).optional(),
    paused: z.boolean().optional()
  })
  .loose();
/** A grammar pattern or a note about the language. */
export const langnoteSchema = z
  .object({
    lang: z.enum(LANG_IDS),
    title: z.string().trim().min(1).max(200),
    rule: z.string().max(3000).optional(),
    examples: z.string().max(4000).optional(),
    note: z.string().max(4000).optional(),
    starter: z.boolean().optional(),
    n: z.number().int().min(0).max(100000).optional()
  })
  .loose();
/** The characters she finds shaky in one script. One record for each script. */
export const scriptprogSchema = z
  .object({
    script: z.enum(SCRIPT_IDS),
    shaky: z.array(z.string().min(1).max(8)).max(600)
  })
  .loose();
export const linkSchema = z.object({ from: z.string(), to: z.string(), rel: z.string().max(60) }).loose();
export const prefSchema = z.object({ value: z.unknown() }).loose();

// ---- Planner ----
const exceptionSchema = z
  .object({
    cancelled: z.boolean().optional(),
    day: ISO_DATE.optional(),
    title: z.string().trim().min(1).max(300).optional(),
    start: CLOCK.optional(),
    end: CLOCK.optional(),
    where: z.string().max(300).optional(),
    notes: z.string().max(20000).optional()
  })
  .loose();

/** A calendar event. Times are Paris wall-clock times; all-day events are plain dates (never a time that could slide to another day). */
export const eventSchema = z
  .object({
    title: z.string().trim().min(1).max(300),
    day: ISO_DATE,
    /** Last day of an all-day event that covers several days. */
    end_day: ISO_DATE.nullable().optional(),
    all_day: z.boolean().default(false),
    start: CLOCK.nullable().optional(),
    end: CLOCK.nullable().optional(),
    calendar: z.string().nullable().optional(),
    where: z.string().max(300).optional(),
    /** Optional minutes of travel before a timed event, typed by hand. Only used to say when to leave. */
    travel: z.number().int().min(0).max(600).nullable().optional(),
    notes: z.string().max(20000).optional(),
    repeat: repeatSchema.nullable().optional(),
    /** Changes to single occurrences of a repeating event, keyed by the occurrence's original date. */
    exceptions: z.record(ISO_DATE, exceptionSchema).optional(),
    tz: z.string().max(60).default('Europe/Paris')
  })
  .loose()
  .superRefine((d, ctx) => {
    if (d.all_day) {
      if (d.end_day && d.end_day < d.day) ctx.addIssue({ code: 'custom', path: ['end_day'], message: 'The last day cannot be before the first day.' });
    } else {
      if (!d.start || !d.end) ctx.addIssue({ code: 'custom', path: ['start'], message: 'A timed event needs a start and an end time.' });
      else if (d.end <= d.start) ctx.addIssue({ code: 'custom', path: ['end'], message: 'The end must be after the start.' });
    }
  });

// ---------------------------------------------------------------- My People
const MMDD_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** A day of the year without a year, "03-14". 02-29 is allowed. */
const MMDD = z.string().regex(/^\d{2}-\d{2}$/, 'Use a day like 14/03').refine((s) => {
  const m = Number(s.slice(0, 2)), d = Number(s.slice(3));
  return m >= 1 && m <= 12 && d >= 1 && d <= MMDD_DAYS[m - 1]!;
}, 'That day does not exist.');
const PHOTO = z.string().max(200000).regex(/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/, 'A photo must be a picture saved inside the record.').nullable().optional();
/** One friend. Everything here was typed by her: nothing is imported, nothing is scored, nothing is counted. */
export const personSchema = z
  .object({
    name: z.string().trim().min(1, 'Write a name first.').max(120),
    nickname: z.string().trim().max(80).optional(),
    photo: PHOTO,
    birthday: MMDD.nullable().optional(),
    birth_year: z.number().int().min(1900).max(2200).nullable().optional(),
    /** Other days that come back every year. */
    dates: z.array(z.object({ label: z.string().trim().min(1).max(60), date: MMDD, year: z.number().int().min(1900).max(2200).nullable().optional() }).loose()).max(20).optional(),
    now: z.string().max(1000).optional(),
    contact: z.string().max(300).optional(),
    favourites: z.string().max(1000).optional(),
    hobbies: z.string().max(1000).optional(),
    places: z.string().max(1000).optional(),
    wants: z.string().max(1000).optional(),
    notes: z.string().max(20000).optional()
  })
  .loose();
/** Something on a friend's timeline. `person` is that record's id; a moment whose person is deleted is simply not shown. */
export const momentSchema = z
  .object({
    person: z.string().min(1),
    kind: z.enum(['update', 'milestone', 'memory']).default('update'),
    date: ISO_DATE,
    text: z.string().trim().min(1, 'Write something first.').max(2000),
    photo: PHOTO,
    /** A day to ask how it went. Only when she typed one. */
    follow: ISO_DATE.nullable().optional(),
    follow_done: z.boolean().optional()
  })
  .loose();
export const giftSchema = z
  .object({
    person: z.string().min(1),
    text: z.string().trim().min(1, 'Write the idea first.').max(300),
    link: z.string().max(2000).optional(),
    given: z.boolean().optional()
  })
  .loose();

// ---------------------------------------------------------------- Kitchen
export const MEAL_SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
/** A recipe she wrote or copied by hand. `ingredients` keeps the quantity as a number and the unit as a short code so lists can add them up. */
export const recipeSchema = z
  .object({
    title: z.string().trim().min(1, 'Write a title first.').max(200),
    photo: PHOTO,
    category: z.string().trim().max(40).optional(),
    servings: z.number().int().min(1).max(100).nullable().optional(),
    prep: z.number().int().min(0).max(1440).nullable().optional(),
    cook: z.number().int().min(0).max(1440).nullable().optional(),
    effort: z.enum(['easy', 'some', 'project']).optional(),
    favourite: z.boolean().optional(),
    ingredients: z.array(z.object({ q: z.number().min(0).max(100000).nullable().optional(), u: z.string().max(20).optional(), n: z.string().trim().min(1).max(120) }).loose()).max(80).optional(),
    steps: z.string().max(20000).optional(),
    notes: z.string().max(5000).optional(),
    link: z.string().max(2000).optional(),
    nutrition: z.string().max(500).optional()
  })
  .loose();
/** One thing planned for a day and a slot. `text` is the title when it was planned, so the plan still reads if the recipe is deleted later. */
export const mealSchema = z
  .object({
    day: ISO_DATE,
    slot: z.enum(MEAL_SLOTS),
    recipe: z.string().nullable().optional(),
    text: z.string().trim().min(1, 'Write what it is first.').max(200),
    servings: z.number().int().min(1).max(100).nullable().optional(),
    /** Eating what was cooked before: its ingredients are not bought again. */
    leftover: z.boolean().optional(),
    /** The ingredients were already added to the grocery list. */
    listed: z.boolean().optional()
  })
  .loose();
export const groceryItemSchema = z
  .object({
    name: z.string().trim().min(1, 'Write the item first.').max(120),
    q: z.number().min(0).max(1000000).nullable().optional(),
    u: z.string().max(20).optional(),
    done: z.boolean().optional(),
    /** Ticked items put away with "Clear ticked": kept, not shown. */
    archived: z.boolean().optional(),
    /** Which recipes it is for, as short text. */
    for: z.string().max(300).optional()
  })
  .loose();
export const pantrySchema = z.object({ name: z.string().trim().min(1, 'Write the item first.').max(120) }).loose();

// ---------------------------------------------------------------- the Dressing Room
export const PRODUCT_CATEGORIES = ['face', 'hair', 'body', 'makeup', 'perfume', 'other'] as const;
export const PRODUCT_STATUS = ['owned', 'wish', 'finished'] as const;
/** A product she owns, wants or has used up. Dates and prices are typed by her; nothing is looked up. */
export const productSchema = z
  .object({
    name: z.string().trim().min(1, 'Write a name first.').max(200),
    brand: z.string().max(120).optional(),
    category: z.enum(PRODUCT_CATEGORIES).default('face'),
    /** What it is for, in her words: "cleanser", "serum", "shampoo". Used to notice a wish she already owns. */
    type: z.string().max(60).optional(),
    status: z.enum(PRODUCT_STATUS).default('owned'),
    photo: PHOTO,
    opened: ISO_DATE.nullable().optional(),
    /** The months after opening that the jar symbol says (12M). */
    pao: z.number().int().min(1).max(120).nullable().optional(),
    expires: ISO_DATE.nullable().optional(),
    favourite: z.boolean().optional(),
    stars: z.number().int().min(1).max(5).nullable().optional(),
    notes: z.string().max(5000).optional(),
    /** Perfumes: the notes in the scent. */
    scent: z.string().max(500).optional(),
    link: z.string().max(2000).optional(),
    /** Euros, for the wishlist. */
    price: z.number().min(0).max(100000).nullable().optional(),
    finished_on: ISO_DATE.nullable().optional()
  })
  .loose();

export const ROUTINE_AREAS = ['face', 'hair', 'body', 'other'] as const;
export const ROUTINE_WHEN = ['morning', 'evening', 'anytime'] as const;
export const ROUTINE_ENERGY = ['any', 'low', 'high'] as const;
/** A routine: ordered steps, for some days, for some energy levels. Nothing is counted and nothing is a streak. */
export const routineSchema = z
  .object({
    name: z.string().trim().min(1, 'Write a name first.').max(120),
    area: z.enum(ROUTINE_AREAS).default('face'),
    when: z.enum(ROUTINE_WHEN).default('anytime'),
    energy: z.enum(ROUTINE_ENERGY).default('any'),
    /** Weekdays, Monday is 0. Empty means every day. */
    days: z.array(z.number().int().min(0).max(6)).max(7).default([]),
    steps: z.array(z.object({ text: z.string().trim().min(1).max(200), product: z.string().nullable().optional() }).loose()).max(40).default([])
  })
  .loose();
/** Which steps of a routine were ticked on one day. One record for each routine and day, only when something was ticked. */
export const routinelogSchema = z.object({ routine: z.string(), day: ISO_DATE, done: z.array(z.number().int().min(0).max(39)).max(40).default([]) }).loose();

export const LOOK_KINDS = ['style', 'outfit', 'hair', 'makeup', 'other'] as const;
/** A picture to be inspired by. */
export const lookSchema = z
  .object({
    title: z.string().trim().min(1, 'Write a title first.').max(200),
    kind: z.enum(LOOK_KINDS).default('style'),
    photo: PHOTO,
    note: z.string().max(2000).optional(),
    link: z.string().max(2000).optional()
  })
  .loose();

// ---- the Home room (0.10.0): rooms of the apartment, things in them, projects, inspiration images and chores ----
const CM = z.number().int().min(1).max(10000).nullable().optional();
const EUR = z.number().min(0).max(1000000).nullable().optional();
export const ITEM_STATUSES = ['have', 'want', 'gone'] as const;
export const HOME_PROJECT_KINDS = ['decorate', 'upcycle', 'repair', 'other'] as const;
export const PROJECT_STATUSES = ['idea', 'planned', 'doing', 'done'] as const;
export const INSPO_KINDS = ['layout', 'colour', 'furniture', 'decor', 'lighting', 'plants', 'other'] as const;
export const CHORE_UNITS = ['days', 'weeks', 'months'] as const;
const spaceSchema = z
  .object({
    name: z.string().trim().min(1, 'Write a name first.').max(120),
    photo: PHOTO,
    note: z.string().max(5000).optional(),
    width: CM,
    length: CM,
    height: CM,
    budget: EUR,
    colours: z.array(z.object({ name: z.string().trim().min(1).max(60), hex: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional() }).loose()).max(24).default([]),
    materials: z.string().max(2000).optional()
  })
  .loose();
const homeItemSchema = z
  .object({
    name: z.string().trim().min(1, 'Write a name first.').max(200),
    space: z.string().max(80).nullable().optional(),
    project: z.string().max(80).nullable().optional(),
    status: z.enum(ITEM_STATUSES).default('have'),
    photo: PHOTO,
    price: EUR,
    link: z.string().max(2000).optional(),
    width: CM,
    depth: CM,
    height: CM,
    material: z.string().max(200).optional(),
    colour: z.string().max(100).optional(),
    note: z.string().max(2000).optional(),
    got_on: ISO_DATE.nullable().optional()
  })
  .loose();
const homeprojectSchema = z
  .object({
    title: z.string().trim().min(1, 'Write a title first.').max(200),
    space: z.string().max(80).nullable().optional(),
    kind: z.enum(HOME_PROJECT_KINDS).default('decorate'),
    status: z.enum(PROJECT_STATUSES).default('idea'),
    budget: EUR,
    landlord: z.boolean().optional(),
    note: z.string().max(5000).optional(),
    link: z.string().max(2000).optional(),
    before: PHOTO,
    after: PHOTO,
    done_on: ISO_DATE.nullable().optional()
  })
  .loose();
const inspoSchema = z
  .object({
    photo: z.string().max(200000).regex(/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/, 'An image must be a picture saved inside the record.'),
    caption: z.string().max(500).optional(),
    kind: z.enum(INSPO_KINDS).default('other'),
    space: z.string().max(80).nullable().optional(),
    project: z.string().max(80).nullable().optional(),
    item: z.string().max(80).nullable().optional(),
    link: z.string().max(2000).optional()
  })
  .loose();
const choreSchema = z
  .object({
    title: z.string().trim().min(1, 'Write a title first.').max(200),
    space: z.string().max(80).nullable().optional(),
    every: z.number().int().min(1).max(365).default(1),
    unit: z.enum(CHORE_UNITS).default('weeks'),
    last: ISO_DATE.nullable().optional(),
    note: z.string().max(1000).optional()
  })
  .loose();

// ---- Study part 2: money (0.11.0). Euros as typed (two decimals). Actual money (txn) and expected money (recurring) are different types ----
export const MONEY_KINDS = ['in', 'out'] as const;
export const REPEATS = ['once', 'week', 'month', 'year'] as const;
export const LIMIT_KINDS = ['month', 'project'] as const;
const AMOUNT = z.number().min(0.01, 'Write an amount above zero.').max(10000000);
const txnSchema = z
  .object({
    date: ISO_DATE,
    kind: z.enum(MONEY_KINDS),
    amount: AMOUNT,
    category: z.string().trim().max(60).optional(),
    label: z.string().trim().max(200).optional(),
    note: z.string().max(1000).optional(),
    project: z.string().trim().max(120).optional(),
    /** The expected bill or income this settles, and the date it was due: so it is never counted twice. */
    bill: z.string().max(80).nullable().optional(),
    due: ISO_DATE.nullable().optional()
  })
  .loose();
const recurringSchema = z
  .object({
    label: z.string().trim().min(1, 'Write a name first.').max(200),
    kind: z.enum(MONEY_KINDS),
    amount: AMOUNT,
    every: z.enum(REPEATS).default('month'),
    step: z.number().int().min(1).max(24).optional(),
    start: ISO_DATE,
    end: ISO_DATE.nullable().optional(),
    category: z.string().trim().max(60).optional(),
    essential: z.boolean().optional(),
    sub: z.boolean().optional(),
    paused: z.boolean().optional(),
    skips: z.array(ISO_DATE).max(240).optional(),
    note: z.string().max(1000).optional()
  })
  .loose();
const accountSchema = z
  .object({
    name: z.string().trim().max(120).optional(),
    balance: z.number().min(-10000000).max(10000000),
    as_of: ISO_DATE
  })
  .loose();
const limitSchema = z
  .object({
    kind: z.enum(LIMIT_KINDS).default('month'),
    /** A category for the month, or a project name for the whole project. Empty on a month limit means the whole month. */
    name: z.string().trim().max(120).default(''),
    amount: AMOUNT
  })
  .loose();
const goalSchema = z
  .object({
    name: z.string().trim().min(1, 'Write a name first.').max(200),
    target: AMOUNT,
    saved: z.number().min(0).max(10000000).optional(),
    due: ISO_DATE.nullable().optional(),
    note: z.string().max(1000).optional()
  })
  .loose();
const debtSchema = z
  .object({
    name: z.string().trim().min(1, 'Write a name first.').max(200),
    owed: z.number().min(0).max(10000000),
    original: z.number().min(0).max(10000000).nullable().optional(),
    payment: z.number().min(0).max(10000000).nullable().optional(),
    to: z.string().trim().max(200).optional(),
    note: z.string().max(1000).optional(),
    log: z.array(z.object({ date: ISO_DATE, amount: z.number().min(0).max(10000000) }).loose()).max(200).optional()
  })
  .loose();

/** LEGACY (0.4.4): calendars were removed from the app. The type stays registered so that old data and old backup files still validate and restore; nothing creates or shows these any more. */
export const calendarSchema = z.object({ name: z.string().trim().min(1).max(80), slot: z.number().int().min(0).max(5).default(0), hidden: z.boolean().optional() }).loose();

// ---------------------------------------------------------------- Celestial Room
/** A reading she did with her own physical cards, typed in afterwards. Nothing here is drawn or shown by the app. */
export const readingSchema = z
  .object({
    date: ISO_DATE,
    question: z.string().trim().max(500).optional(),
    spread: z.string().trim().max(80).optional(),
    deck: z.string().trim().max(80).optional(),
    cards: z.array(z.object({ name: z.string().trim().min(1).max(80), pos: z.string().trim().max(80).optional(), reversed: z.boolean().optional() }).loose()).max(40).optional(),
    text: z.string().max(8000).optional(),
    /** Written later: what she noticed afterwards. */
    after: z.string().max(4000).optional()
  })
  .loose();
export const dreamSchema = z
  .object({
    date: ISO_DATE,
    title: z.string().trim().max(120).optional(),
    text: z.string().max(20000).optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(12).optional()
  })
  .loose();
/** A birth chart's inputs. The planets are worked out from these each time, never stored, so a fix to the maths fixes every chart. */
export const chartSchema = z
  .object({
    name: z.string().trim().min(1, 'Write a name first.').max(120),
    /** A record in My People, if this chart is a friend's. */
    person: z.string().max(100).nullable().optional(),
    mine: z.boolean().optional(),
    born: ISO_DATE,
    /** HH:MM, or empty when the birth time is not known. */
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Write the time like 14:30.').nullable().optional(),
    tz: z.string().trim().min(1).max(64).default('Europe/Paris'),
    place: z.string().trim().max(120).optional(),
    lat: z.number().min(-89).max(89).nullable().optional(),
    lon: z.number().min(-180).max(180).nullable().optional(),
    /** Points she typed by hand: they replace a calculated point of the same name. */
    manual: z.array(z.object({ body: z.string().trim().min(1).max(40), lon: z.number().min(0).lt(360) }).loose()).max(30).optional(),
    notes: z.string().max(8000).optional(),
    synastry: z.string().max(8000).optional()
  })
  .loose();

const registry: Record<string, z.ZodType> = {
  task: taskSchema,
  note: noteSchema,
  affirmation: affirmationSchema,
  project: projectSchema,
  chapter: chapterSchema,
  scene: sceneSchema,
  shelf: shelfSchema,
  wordlog: wordlogSchema,
  character: characterSchema,
  thread: threadSchema,
  storyarc: storyarcSchema,
  storyevent: storyeventSchema,
  steptemplate: steptemplateSchema,
  case: caseSchema,
  casenote: casenoteSchema,
  event: eventSchema,
  calendar: calendarSchema,
  journal: journalSchema,
  goodthing: goodthingSchema,
  intention: intentionSchema,
  seed: seedSchema,
  letter: letterSchema,
  closing: closingSchema,
  media: mediaSchema,
  quote: quoteSchema,
  person: personSchema,
  moment: momentSchema,
  gift: giftSchema,
  recipe: recipeSchema,
  meal: mealSchema,
  groceryitem: groceryItemSchema,
  pantry: pantrySchema,
  space: spaceSchema,
  homeitem: homeItemSchema,
  homeproject: homeprojectSchema,
  inspo: inspoSchema,
  chore: choreSchema,
  product: productSchema,
  routine: routineSchema,
  routinelog: routinelogSchema,
  look: lookSchema,
  txn: txnSchema,
  recurring: recurringSchema,
  account: accountSchema,
  limit: limitSchema,
  goal: goalSchema,
  debt: debtSchema,
  reading: readingSchema,
  dream: dreamSchema,
  chart: chartSchema,
  word: wordSchema,
  langnote: langnoteSchema,
  scriptprog: scriptprogSchema,
  medialist: medialistSchema,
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
