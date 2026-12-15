// "Ask Claude": builds a prompt out of the owner's own notes. Nothing here talks to a network. The text is shown, and the owner
// copies it and pastes it into Claude herself, so what she sees is exactly what leaves her device, and only when she pastes it.

export const ASK_KINDS = ['know', 'incharacter', 'avoid', 'fits', 'free'] as const;
export type AskKind = (typeof ASK_KINDS)[number];

export const ASK_KIND_LABEL: Record<AskKind, string> = {
  know: 'Would they know this by now?',
  incharacter: 'Is this in character?',
  avoid: 'What should I avoid?',
  fits: 'Does this fit the timeline?',
  free: 'Something else'
};

/** What the free-text box is for, per kind. `need` false means the question can be left empty. */
export const ASK_FIELD: Record<AskKind, { label: string; hint: string; need: boolean }> = {
  know: { label: 'What would they have to know?', hint: 'e.g. that the letter was never sent', need: true },
  incharacter: { label: 'The line or scene to check', hint: 'Paste it here. It only goes into the prompt below.', need: true },
  avoid: { label: 'Anything specific? (optional)', hint: 'e.g. I am writing an argument with a friend', need: false },
  fits: { label: 'The plot point or scene idea', hint: 'e.g. she meets him again before the festival', need: true },
  free: { label: 'Your question', hint: 'Ask anything the notes below could help answer', need: true }
};

type Item = { t: string; src?: string };
export interface AskPerson {
  id: string;
  name: string;
  kind?: string;
  role?: string;
  basics?: { k: string; v: string }[];
  appearance?: string;
  likes?: Item[];
  dislikes?: Item[];
  voice?: string;
  always?: Item[];
  avoid?: Item[];
  differs?: string;
  notes?: string;
  wiki?: { title?: string; host?: string; url?: string; license?: string; appearance?: string; personality?: string } | null;
}
export interface AskArc { id: string; name: string }
export interface AskEvent { id: string; arc?: string | null; side: 'canon' | 'mine' | string; text: string; note?: string; aware?: string[]; order: number; created_at: string }
export interface AskThread { title: string; kind?: string; status?: string; note?: string; characters?: string[] }

export interface AskInclude {
  facts: boolean; // role and infobox facts
  looks: boolean; // the owner's own appearance notes
  likes: boolean; // likes and dislikes
  rules: boolean; // "Always" and "Avoid"
  voice: boolean;
  differs: boolean; // how the owner's story changes them
  notes: boolean;
  wiki: boolean; // the wiki snapshot text
  timeline: boolean;
  threads: boolean;
}
export const DEFAULT_INCLUDE: AskInclude = { facts: true, looks: true, likes: true, rules: true, voice: true, differs: true, notes: false, wiki: false, timeline: true, threads: false };

export const INCLUDE_LABEL: Record<keyof AskInclude, string> = {
  facts: 'Role and facts',
  looks: 'Appearance (my notes)',
  likes: 'Likes and dislikes',
  rules: '“Always” and “Avoid” lists',
  voice: 'Voice and manner',
  differs: 'How my story changes them',
  notes: 'My notes about them (can be long)',
  wiki: 'Wiki text: appearance and personality (long)',
  timeline: 'Timeline events up to that point',
  threads: 'Open threads about them'
};

export interface AskOptions {
  kind: AskKind;
  /** What the owner typed in the box for this kind of question. */
  text: string;
  person: AskPerson;
  /** Arcs in story order. */
  arcs: AskArc[];
  /** The arc the story has reached; null means no limit (every arc is included). An id that no longer exists counts as no limit. */
  upTo: string | null;
  events: AskEvent[];
  /** Character id → name, for "who is aware". */
  people: Record<string, string>;
  threads?: AskThread[];
  include: AskInclude;
}

export interface AskResult {
  text: string;
  /** Plain-language things the owner should know before pasting. */
  notes: string[];
  counts: { events: number; later: number; unplaced: number; aware: number; threads: number };
  words: number;
}

export const clean = (s: string | undefined | null) => (s ?? '').replace(/\r\n?/g, '\n').trim();
export const lines = (items: Item[] | undefined) => (items ?? []).map((i) => clean(i.t)).filter(Boolean);
export const bullets = (xs: string[]) => xs.map((x) => `- ${x.replace(/\n+/g, ' ')}`).join('\n');
export const block = (title: string, body: string) => (body ? `${title}\n${body}` : '');
export const countWords = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

/** The arcs that count, in order: everything up to and including `upTo`, or all of them when there is no limit. */
export function arcsUpTo(arcs: AskArc[], upTo: string | null): { kept: AskArc[]; later: AskArc[]; limited: boolean } {
  const i = upTo ? arcs.findIndex((a) => a.id === upTo) : -1;
  if (i < 0) return { kept: arcs, later: [], limited: false };
  return { kept: arcs.slice(0, i + 1), later: arcs.slice(i + 1), limited: true };
}

/** The notes about one character, as prompt text. Used for one character and for everyone in a scene. Pushes plain-language notes when something is missing. */
export function personParts(p: AskPerson, inc: Pick<AskInclude, 'facts' | 'looks' | 'likes' | 'rules' | 'voice' | 'differs' | 'notes' | 'wiki'>, name: string, notes: string[]): string[] {
  const parts: string[] = [];
  const head = [`Name: ${name}`, p.kind ? `Kind: ${p.kind === 'canon' ? 'a canon character (from the source work)' : 'my own original character'}` : '', inc.facts && clean(p.role) ? `Role: ${clean(p.role)}` : ''].filter(Boolean);
  parts.push(head.join('\n'));
  if (inc.facts && p.basics?.length) parts.push(block('Facts:', bullets(p.basics.filter((b) => clean(b.v)).map((b) => `${clean(b.k)}: ${clean(b.v)}`))));
  if (inc.looks && clean(p.appearance)) parts.push(block('Appearance (my notes):', clean(p.appearance)));
  if (inc.likes) {
    parts.push(block('Likes:', bullets(lines(p.likes))));
    parts.push(block('Dislikes:', bullets(lines(p.dislikes))));
  }
  if (inc.rules) {
    parts.push(block('Always, true to them:', bullets(lines(p.always))));
    parts.push(block('Avoid, out of character:', bullets(lines(p.avoid))));
    if (!lines(p.avoid).length && !lines(p.always).length) notes.push(`${name} has no “Always” or “Avoid” lines yet, so there is nothing for Claude to check against there.`);
  }
  if (inc.voice && clean(p.voice)) parts.push(block('Voice and manner:', clean(p.voice)));
  if (inc.differs && clean(p.differs)) parts.push(block('How my story changes them:', clean(p.differs)));
  if (inc.notes && clean(p.notes)) parts.push(block('My notes:', clean(p.notes)));
  if (inc.wiki && p.wiki && (clean(p.wiki.appearance) || clean(p.wiki.personality))) {
    const src = [p.wiki.title, p.wiki.host].filter(Boolean).join(' on ');
    const lic = clean(p.wiki.license);
    parts.push(
      block(
        `Wiki text${src ? ` (from ${src}${lic ? `, licence: ${lic}` : ''})` : ''}. This is a public wiki's summary, not my own notes:`,
        [clean(p.wiki.appearance) && `Appearance: ${clean(p.wiki.appearance)}`, clean(p.wiki.personality) && `Personality: ${clean(p.wiki.personality)}`].filter(Boolean).join('\n\n')
      )
    );
  }
  return parts;
}

const TASK: Record<AskKind, (name: string, upTo: string, text: string) => string> = {
  know: (name, upTo, text) =>
    `Would ${name} know the following by ${upTo}?\n\n${text}\n\nWork it out from the timeline below. For each relevant event, say whether ${name} is marked as aware of it, whether someone who could have told ${name} was, and whether anything ${name} would need is missing from my notes. Give a clear answer (yes, no, or can't tell from the notes) and the reasons.`,
  incharacter: (name, _u, text) =>
    `Here is a line or scene I wrote. Is it in character for ${name}?\n\n"""\n${text}\n"""\n\nCheck it against ${name}'s notes below, especially the lists marked "Always" and "Avoid", and the voice. Point out what is out of character and why, quoting the note you relied on. Do not rewrite it unless I ask.`,
  avoid: (name, upTo, text) =>
    `What should I avoid, or be careful about, when writing ${name} at this point (${upTo})?${text ? `\n\nWhat I am writing: ${text}` : ''}\n\nGroup your answer into: things on my own "Avoid" list, things the timeline makes impossible or unlikely at this point, and things my notes say nothing about (say that plainly instead of guessing).`,
  fits: (name, upTo, text) =>
    `Does this fit the timeline as I have recorded it, around ${name}, at ${upTo}?\n\n${text}\n\nCheck it against the events below, both canon and my own story. Name any event it contradicts or depends on, and tell me if it needs something to have happened first.`,
  free: (_n, _u, text) => `${text}`
};

/** Build the prompt. Pure: the same options always give the same text. */
export function buildPrompt(o: AskOptions): AskResult {
  const notes: string[] = [];
  const name = clean(o.person.name) || 'this character';
  const { kept, later, limited } = arcsUpTo(o.arcs, o.upTo);
  const arcName = (id: string) => o.arcs.find((a) => a.id === id)?.name ?? '';
  const upToName = limited ? kept[kept.length - 1].name : '';
  const where = limited ? `the end of the arc “${upToName}”` : 'the end of my story so far';
  const askText = clean(o.text);
  const field = ASK_FIELD[o.kind];
  if (field.need && !askText) notes.push('You have not written your question yet, so the prompt has a placeholder. Fill the box above before you copy it.');

  const task = TASK[o.kind](name, where, askText || (field.need ? '[write your question here]' : ''));

  // ---- the character ----
  const p = o.person;
  const inc = o.include;
  const parts = personParts(p, inc, name, notes);

  // ---- the timeline up to that point ----
  const counts = { events: 0, later: 0, unplaced: 0, aware: 0, threads: 0 };
  let timeline = '';
  if (inc.timeline) {
    const placeIds = new Set(o.arcs.map((a) => a.id));
    const sorted = (xs: AskEvent[]) => xs.slice().sort((a, b) => a.order - b.order || (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
    const mark = (e: AskEvent) => {
      const aware = (e.aware ?? []).includes(p.id);
      if (aware) counts.aware++;
      const others = (e.aware ?? []).filter((id) => id !== p.id).map((id) => o.people[id]).filter((n): n is string => !!n);
      const who = aware ? `${name} is aware` : (e.aware ?? []).length ? `${name} is not marked as aware` : 'nobody is marked as aware';
      return `${clean(e.text).replace(/\n+/g, ' ')} [${who}${others.length ? `; also aware: ${others.join(', ')}` : ''}]${clean(e.note) ? ` (note: ${clean(e.note).replace(/\n+/g, ' ')})` : ''}`;
    };
    const section = (list: AskEvent[], side: 'canon' | 'mine') => sorted(list.filter((e) => e.side === side));
    const out: string[] = [];
    for (const a of kept) {
      const here = o.events.filter((e) => e.arc === a.id);
      if (!here.length) continue;
      const canon = section(here, 'canon');
      const mine = section(here, 'mine');
      counts.events += canon.length + mine.length;
      out.push(
        [`Arc: ${a.name}`, canon.length ? `Canon:\n${bullets(canon.map(mark))}` : '', mine.length ? `My story (the AU):\n${bullets(mine.map(mark))}` : ''].filter(Boolean).join('\n')
      );
    }
    const unplaced = o.events.filter((e) => !e.arc || !placeIds.has(e.arc));
    if (unplaced.length) {
      const canon = section(unplaced, 'canon');
      const mine = section(unplaced, 'mine');
      counts.unplaced = unplaced.length;
      counts.events += unplaced.length;
      out.push(
        [
          'Not placed in an arc (when these happen is unknown, so do not assume they come before or after anything):',
          canon.length ? `Canon:\n${bullets(canon.map(mark))}` : '',
          mine.length ? `My story (the AU):\n${bullets(mine.map(mark))}` : ''
        ].filter(Boolean).join('\n')
      );
    }
    for (const a of later) counts.later += o.events.filter((e) => e.arc === a.id).length;
    if (out.length) timeline = out.join('\n\n');
    if (!o.arcs.length && !o.events.length) notes.push('You have no arcs or events in the Timeline tab yet, so the prompt has no timeline. Add some there if you want Claude to check against it.');
    else if (!counts.events) notes.push(limited ? `No events are recorded up to “${upToName}”, so the timeline section is empty.` : 'No events are recorded yet, so the timeline section is empty.');
    if (counts.events && !o.events.some((e) => (e.aware ?? []).length)) notes.push('None of your events say who is aware of them, so Claude cannot tell what anyone knows. Open an event in the Timeline tab to tick who was aware.');
    if (counts.later) notes.push(`${counts.later} later event${counts.later === 1 ? ' is' : 's are'} left out on purpose, so Claude does not use things that have not happened yet.`);
    if (counts.unplaced) notes.push(`${counts.unplaced} event${counts.unplaced === 1 ? ' is' : 's are'} not placed in an arc. They are included but marked as having unknown timing.`);
  }

  // ---- open threads about them ----
  let threadText = '';
  if (inc.threads) {
    const open = (o.threads ?? []).filter((t) => (t.status ?? 'open') === 'open' && (t.characters ?? []).includes(p.id));
    counts.threads = open.length;
    if (open.length) threadText = bullets(open.map((t) => `${clean(t.title)}${clean(t.note) ? ` (note: ${clean(t.note).replace(/\n+/g, ' ')})` : ''}`));
    else notes.push(`No open threads are marked as being about ${name}.`);
  }

  const rules = [
    'You are helping me with my fiction. My story is an alternate universe (AU) of a source work: "canon" means what happens in the source work, "my story" means what I have changed or added.',
    'Use my notes below as the facts. Do not invent facts about the characters or the timeline.',
    'If my notes do not cover something, say "not in my notes". If you add anything from your own general knowledge of the source work, mark it clearly as general knowledge, say how sure you are, and keep it apart from what comes from my notes.',
    limited ? `Treat the story as being at ${where}. Do not use or mention anything that happens after it, even if you know it.` : 'Do not reveal or assume anything beyond what my notes record.',
    'Keep canon and my AU separate, and tell me when they conflict.',
    'Be concrete and short. Quote the line of my notes you relied on. Do not rewrite my prose unless I ask.'
  ];

  const text = [
    `${bullets(rules)}`,
    block('MY QUESTION', task),
    block(`ABOUT ${name.toUpperCase()}`, parts.filter(Boolean).join('\n\n')),
    timeline && block(limited ? `TIMELINE UP TO ${where.toUpperCase()}` : 'TIMELINE', timeline),
    threadText && block(`OPEN THREADS ABOUT ${name.toUpperCase()} (promises I have made the reader)`, threadText)
  ].filter(Boolean).join('\n\n');

  const words = countWords(text);
  if (words > 6000) notes.push(`This prompt is long (about ${words.toLocaleString('en-GB')} words). Very long prompts can be harder for Claude to use well; turning off the longer sections, or choosing an earlier arc, will shorten it.`);
  return { text, notes, counts, words };
}
