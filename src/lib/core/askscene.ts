// "Ask Claude about a scene": one prompt that holds everyone in the scene at once. Like the character prompt, nothing here talks to a
// network. The text is shown, and the owner copies it and pastes it into Claude herself.
//
// What goes in is worked out from what she already typed: the scene, the notes on each person in it (Always, Avoid, voice), the threads
// in play at its chapter, and the timeline up to that point. Events shown in a LATER chapter are left out on purpose, so Claude does not
// lean on something that has not happened yet; an event the scene names itself is always kept.

import { THREAD_KIND_LABEL, plantedOf, threadTrack } from './writing';
import { arcsUpTo, block, bullets, clean, countWords, personParts, type AskArc, type AskEvent, type AskPerson } from './ask';

export const SCENE_KINDS = ['know', 'incharacter', 'avoid', 'fits'] as const;
export type SceneKind = (typeof SCENE_KINDS)[number];
export const SCENE_KIND_LABEL: Record<SceneKind, string> = {
  know: 'Would they know this by now?',
  incharacter: 'Is it in character?',
  avoid: 'What should I avoid?',
  fits: 'Does it fit the timeline?'
};
export const SCENE_FIELD: Record<SceneKind, { label: string; hint: string; need: boolean }> = {
  know: { label: 'What would they have to know?', hint: 'e.g. that the letter was never sent', need: true },
  incharacter: { label: 'The scene or line to check', hint: 'Paste it here', need: true },
  avoid: { label: 'Anything specific?', hint: 'e.g. I am writing an argument', need: false },
  fits: { label: 'Anything specific?', hint: 'e.g. she learns this a chapter too early', need: false }
};

export interface SceneInclude { scene: boolean; people: boolean; threads: boolean; timeline: boolean }
export const DEFAULT_SCENE_INCLUDE: SceneInclude = { scene: true, people: true, threads: true, timeline: true };
export const SCENE_INCLUDE_LABEL: Record<keyof SceneInclude, string> = {
  scene: 'The scene and what happens',
  people: 'Everyone in the scene, with their Avoid lists and voices',
  threads: 'Threads in play',
  timeline: 'The timeline up to this chapter'
};

export type SceneEvent = AskEvent & { chapter?: string | null };
export interface SceneThread { id: string; title: string; kind?: string; status?: string; payoff?: string | null; plants?: string[] | null; planted?: string | null; note?: string }

export interface SceneAskOptions {
  kind: SceneKind;
  text: string;
  scene: { title: string; summary?: string; pov?: string | null; chapter: string; events?: string[] };
  /** The scene's chapters in book order. */
  chapters: { id: string; title: string; status?: string }[];
  /** Everyone ticked in the scene. */
  people: AskPerson[];
  /** Character id → name, for "who else is aware" and the point of view. */
  names: Record<string, string>;
  arcs: AskArc[];
  /** Canon arcs after this one are left out; null means no limit. */
  upTo: string | null;
  events: SceneEvent[];
  threads: SceneThread[];
  include: SceneInclude;
}

export interface SceneAskResult {
  text: string;
  notes: string[];
  counts: { people: number; events: number; later: number; threads: number };
  words: number;
}

const PERSON_INC = { facts: true, looks: false, likes: false, rules: true, voice: true, differs: true, notes: false, wiki: false } as const;

/** Build the prompt. Pure: the same options always give the same text. */
export function buildScenePrompt(o: SceneAskOptions): SceneAskResult {
  const notes: string[] = [];
  const counts = { people: o.people.length, events: 0, later: 0, threads: 0 };
  const sceneIdx = o.chapters.findIndex((c) => c.id === o.scene.chapter);
  const chapterNo = sceneIdx + 1;
  const chapterName = (id: string) => { const i = o.chapters.findIndex((c) => c.id === id); return i < 0 ? '' : `chapter ${i + 1}`; };
  const where = sceneIdx >= 0 ? `chapter ${chapterNo} (“${clean(o.chapters[sceneIdx]!.title)}”)` : 'this point in my book';
  const title = clean(o.scene.title) || 'this scene';
  const askText = clean(o.text);
  const field = SCENE_FIELD[o.kind];
  if (field.need && !askText) notes.push('You have not written your question yet, so the prompt has a placeholder. Fill the box above before you copy it.');
  const who = o.people.map((p) => clean(p.name)).filter(Boolean);
  const everyone = who.length ? who.join(', ') : 'the people in it';

  const task: Record<SceneKind, string> = {
    know: `Would each person in this scene (${everyone}) know the following at ${where}?\n\n${askText || '[write your question here]'}\n\nWork it out from the timeline below. For each relevant event, say whether the person is marked as aware of it, whether someone who could have told them was, and whether they could have found out another way by this point.`,
    incharacter: `Here is a scene or line I wrote. Is it in character for each person in it (${everyone})?\n\n"""\n${askText || '[paste the scene here]'}\n"""\n\nCheck it against each person's notes below, especially the lists marked "Always" and "Avoid", and the voice. Point out what is out of character and why, person by person.`,
    avoid: `What should I avoid, or be careful about, when writing the scene “${title}” at ${where}?${askText ? `\n\nWhat I am writing: ${askText}` : ''}\n\nGroup your answer into: things on a person's own "Avoid" list, things the timeline makes impossible or premature, and threads I should not accidentally resolve or contradict.`,
    fits: `Does the scene “${title}” fit the timeline as I have recorded it, at ${where}?${askText ? `\n\n${askText}` : ''}\n\nCheck it against the events and threads below, both canon and my own story. Name any event it contradicts or depends on, and tell me if it needs something that has not happened yet.`
  };

  // ---- the scene ----
  let scene = '';
  if (o.include.scene) {
    const lines = [`Title: ${title}${sceneIdx >= 0 ? ` (${where})` : ''}`];
    if (o.scene.pov && o.names[o.scene.pov]) lines.push(`Point of view: ${o.names[o.scene.pov]}`);
    if (who.length) lines.push(`Who is in it: ${who.join(', ')}`);
    if (clean(o.scene.summary)) lines.push(`What happens: ${clean(o.scene.summary).replace(/\n+/g, ' ')}`);
    else notes.push('This scene has no “What happens” yet, so Claude only has its title.');
    scene = lines.join('\n');
  }

  // ---- the people ----
  let people = '';
  if (o.include.people) {
    if (!o.people.length) notes.push('Nobody is ticked in this scene, so there are no character notes. Tick who is in it in the scene window.');
    people = o.people.map((p) => personParts(p, PERSON_INC, clean(p.name) || 'this character', notes).filter(Boolean).join('\n')).join('\n\n');
  }

  // ---- threads in play at this chapter ----
  let threadText = '';
  if (o.include.threads && sceneIdx >= 0) {
    const ids = o.chapters.map((c) => c.id);
    const live = o.threads.filter((t) => t.status !== 'dropped' && ['planted', 'span', 'trail'].includes(threadTrack(ids, t)[sceneIdx]?.kind ?? ''));
    counts.threads = live.length;
    if (live.length) {
      threadText = bullets(live.map((t) => {
        const at = plantedOf(t).map(chapterName).filter(Boolean);
        const kind = t.kind && THREAD_KIND_LABEL[t.kind] ? `${THREAD_KIND_LABEL[t.kind]}, ` : '';
        return `${clean(t.title)} (${kind}${at.length ? `planted in ${at.join(' and ')}` : 'not planted in a chapter'}; not paid off yet)${clean(t.note) ? ` (note: ${clean(t.note).replace(/\n+/g, ' ')})` : ''}`;
      }));
    } else notes.push('No threads are in play at this chapter, so that section is left out.');
  }

  // ---- the timeline up to this point ----
  let timeline = '';
  if (o.include.timeline) {
    const { kept, later } = arcsUpTo(o.arcs, o.upTo);
    const keptIds = new Set(kept.map((a) => a.id));
    const laterIds = new Set(later.map((a) => a.id));
    const touched = new Set(o.scene.events ?? []);
    const inScene = new Set(o.people.map((p) => p.id));
    const shownAt = (e: SceneEvent) => (e.side === 'mine' && e.chapter ? o.chapters.findIndex((c) => c.id === e.chapter) : -1);
    const tooLate = (e: SceneEvent) => !touched.has(e.id) && ((e.arc && laterIds.has(e.arc)) || (sceneIdx >= 0 && shownAt(e) > sceneIdx));
    const usable = o.events.filter((e) => !tooLate(e));
    counts.later = o.events.length - usable.length;
    const mark = (e: SceneEvent) => {
      const aware = e.aware ?? [];
      const yes = o.people.filter((p) => aware.includes(p.id)).map((p) => clean(p.name));
      const no = o.people.filter((p) => !aware.includes(p.id)).map((p) => clean(p.name));
      const others = aware.filter((id) => !inScene.has(id)).map((id) => o.names[id]).filter((n): n is string => !!n);
      const state = aware.length
        ? [yes.length ? `aware: ${yes.join(', ')}` : '', no.length && who.length ? `not marked as aware: ${no.join(', ')}` : '', others.length ? `also aware: ${others.join(', ')}` : ''].filter(Boolean).join('; ')
        : 'nobody is marked as aware';
      const late = touched.has(e.id) && shownAt(e) > sceneIdx && sceneIdx >= 0 ? `; this scene touches it, but my book shows it in ${chapterName(e.chapter!)}` : touched.has(e.id) ? '; this scene touches it' : '';
      return `${clean(e.text).replace(/\n+/g, ' ')} [${state}${late}]${clean(e.note) ? ` (note: ${clean(e.note).replace(/\n+/g, ' ')})` : ''}`;
    };
    const sorted = (xs: SceneEvent[]) => xs.slice().sort((a, b) => a.order - b.order || (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
    const side = (xs: SceneEvent[], s: string) => sorted(xs.filter((e) => e.side === s));
    const section = (xs: SceneEvent[]) => [side(xs, 'canon').length ? `Canon:\n${bullets(side(xs, 'canon').map(mark))}` : '', side(xs, 'mine').length ? `My story (the AU):\n${bullets(side(xs, 'mine').map(mark))}` : ''].filter(Boolean).join('\n');
    const out: string[] = [];
    for (const a of kept) {
      const here = usable.filter((e) => e.arc === a.id);
      if (here.length) out.push(`Arc: ${a.name}\n${section(here)}`);
    }
    const unplaced = usable.filter((e) => !e.arc || (!keptIds.has(e.arc) && !laterIds.has(e.arc)));
    if (unplaced.length) out.push(`Not placed in an arc (when these happen is unknown, so do not assume they come before or after anything):\n${section(unplaced)}`);
    counts.events = usable.length;
    timeline = out.join('\n\n');
    if (!o.arcs.length && !o.events.length) notes.push('You have no arcs or events in the Timeline tab yet, so the prompt has no timeline.');
    else if (!counts.events) notes.push('No events are recorded up to this point, so the timeline section is empty.');
    if (counts.events && !usable.some((e) => (e.aware ?? []).length)) notes.push('None of these events say who is aware of them, so Claude cannot tell what anyone knows. Open an event in the Timeline tab to tick who was aware.');
    if (counts.later) notes.push(`${counts.later} later event${counts.later === 1 ? ' is' : 's are'} left out on purpose, so Claude does not use things that have not happened yet.`);
  }

  const arcLimit = o.include.timeline ? arcsUpTo(o.arcs, o.upTo) : { limited: false, kept: [] as AskArc[] };
  const rules = [
    'You are helping me with my fiction. My story is an alternate universe (AU) of a source work: "canon" means what happens in the source work, "my story" means what I have changed or added.',
    'Use my notes below as the facts. Do not invent facts about the characters or the timeline.',
    'If my notes do not cover something, say "not in my notes". If you add anything from your own general knowledge of the source work, mark it clearly as general knowledge, say how sure you are, and keep it apart from what comes from my notes.',
    `Treat the story as being at ${where}${arcLimit.limited ? `, and in canon at the end of the arc “${arcLimit.kept[arcLimit.kept.length - 1]!.name}”` : ''}. Do not use or mention anything that happens after it, even if you know it.`,
    'Keep canon and my AU separate, and tell me when they conflict.',
    'Be concrete and short. Quote the line of my notes you relied on. Do not rewrite my prose unless I ask.'
  ];
  const text = [
    bullets(rules),
    block('MY QUESTION', task[o.kind]),
    scene && block('THE SCENE', scene),
    people && block('THE PEOPLE IN IT', people),
    threadText && block('THREADS IN PLAY (promises I have made the reader, not paid off yet)', threadText),
    timeline && block(`TIMELINE UP TO ${where.toUpperCase()}`, timeline)
  ].filter(Boolean).join('\n\n');
  const words = countWords(text);
  if (words > 6000) notes.push(`This prompt is long (about ${words.toLocaleString('en-GB')} words). Turning off a section, or choosing an earlier arc, will shorten it.`);
  return { text, notes, counts, words };
}
