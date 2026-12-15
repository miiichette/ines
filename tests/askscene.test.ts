import { describe, expect, it } from 'vitest';
import { DEFAULT_SCENE_INCLUDE, SCENE_KINDS, buildScenePrompt, type SceneAskOptions, type SceneEvent } from '../src/lib/core/askscene';

const people = [
  { id: 'm', name: 'Mira', role: 'A surveyor', avoid: [{ t: 'Never lets anyone see her cry' }], always: [{ t: 'Notices small details' }], voice: 'Dry, short sentences', likes: [{ t: 'Tea' }], notes: 'LONGNOTE' },
  { id: 'j', name: 'Jonas', avoid: [{ t: 'No long speeches' }], voice: 'Warm' }
];
const chapters = Array.from({ length: 6 }, (_, i) => ({ id: `c${i + 1}`, title: `Chapter ${i + 1} title`, status: 'drafted' }));
const ev = (o: Partial<SceneEvent> & { id: string }): SceneEvent => ({ side: 'mine', text: 'An event', order: 1, created_at: '2026-01-01', aware: [], ...o });
const base = (o: Partial<SceneAskOptions> = {}): SceneAskOptions => ({
  kind: 'know', text: 'that the letter was never sent',
  scene: { title: 'The ledger', summary: 'A page is torn out.', pov: 'm', chapter: 'c3', events: [] },
  chapters, people, names: { m: 'Mira', j: 'Jonas', e: 'Edda' },
  arcs: [{ id: 'a1', name: 'First arc' }, { id: 'a2', name: 'Second arc' }], upTo: null,
  events: [], threads: [], include: { ...DEFAULT_SCENE_INCLUDE }, ...o
});

describe('ask about a scene', () => {
  it('puts everyone in the scene into one prompt, with their Avoid lists and voices, and not what is left out on purpose', () => {
    const r = buildScenePrompt(base());
    expect(r.text).toContain('Name: Mira');
    expect(r.text).toContain('Name: Jonas');
    expect(r.text).toContain('Never lets anyone see her cry');
    expect(r.text).toContain('No long speeches');
    expect(r.text).toContain('Dry, short sentences');
    expect(r.text).not.toContain('Tea');
    expect(r.text).not.toContain('LONGNOTE');
    expect(r.counts.people).toBe(2);
  });
  it('states where the story is and the scene itself', () => {
    const r = buildScenePrompt(base());
    expect(r.text).toContain('chapter 3 (“Chapter 3 title”)');
    expect(r.text).toContain('Point of view: Mira');
    expect(r.text).toContain('What happens: A page is torn out.');
    expect(r.text).toContain('Would each person in this scene (Mira, Jonas) know the following');
  });
  it('has a question for every kind, and tells you when the question is still empty', () => {
    for (const k of SCENE_KINDS) {
      const r = buildScenePrompt(base({ kind: k, text: '' }));
      expect(r.text).toContain('MY QUESTION');
    }
    expect(buildScenePrompt(base({ kind: 'know', text: '' })).notes.join(' ')).toContain('not written your question');
    expect(buildScenePrompt(base({ kind: 'avoid', text: '' })).notes.join(' ')).not.toContain('not written your question');
    expect(buildScenePrompt(base({ kind: 'incharacter', text: 'She said hello.' })).text).toContain('She said hello.');
  });
  it('leaves out my own events shown in a later chapter, counts them, and keeps ones with no chapter, marked as unplaced', () => {
    const events = [ev({ id: 'e1', text: 'EARLY', chapter: 'c2', arc: 'a1' }), ev({ id: 'e2', text: 'SAME', chapter: 'c3', arc: 'a1' }), ev({ id: 'e3', text: 'LATER', chapter: 'c5', arc: 'a1' }), ev({ id: 'e4', text: 'FLOATING' })];
    const r = buildScenePrompt(base({ events }));
    expect(r.text).toContain('EARLY');
    expect(r.text).toContain('SAME');
    expect(r.text).not.toContain('LATER');
    expect(r.text).toContain('FLOATING');
    expect(r.text).toContain('Not placed in an arc');
    expect(r.counts.later).toBe(1);
    expect(r.notes.join(' ')).toContain('1 later event is left out on purpose');
  });
  it('keeps an event the scene names even when the book shows it later, and says so', () => {
    const r = buildScenePrompt(base({ scene: { ...base().scene, events: ['e3'] }, events: [ev({ id: 'e3', text: 'LATER', chapter: 'c5', arc: 'a1' })] }));
    expect(r.text).toContain('LATER');
    expect(r.text).toContain('this scene touches it, but my book shows it in chapter 5');
    expect(r.counts.later).toBe(0);
  });
  it('leaves out canon in arcs after the one chosen, and says the story stops there', () => {
    const events = [ev({ id: 'k1', side: 'canon', text: 'CANONONE', arc: 'a1' }), ev({ id: 'k2', side: 'canon', text: 'CANONTWO', arc: 'a2' })];
    const r = buildScenePrompt(base({ events, upTo: 'a1' }));
    expect(r.text).toContain('CANONONE');
    expect(r.text).not.toContain('CANONTWO');
    expect(r.text).toContain('in canon at the end of the arc “First arc”');
    expect(buildScenePrompt(base({ events, upTo: null })).text).toContain('CANONTWO');
  });
  it('says who in the scene is aware of each event and who is not marked', () => {
    const r = buildScenePrompt(base({ events: [ev({ id: 'e1', text: 'THELETTER', chapter: 'c1', aware: ['j', 'e'] })] }));
    expect(r.text).toContain('aware: Jonas');
    expect(r.text).toContain('not marked as aware: Mira');
    expect(r.text).toContain('also aware: Edda');
    expect(buildScenePrompt(base({ events: [ev({ id: 'e1', text: 'X', chapter: 'c1' })] })).text).toContain('nobody is marked as aware');
  });
  it('lists the threads in play at this chapter, not ones paid before it, planted after it or set aside', () => {
    const threads = [
      { id: 't1', title: 'LIVE1', kind: 'foreshadow', status: 'open', plants: ['c1'] },
      { id: 't2', title: 'PAIDBEFORE', status: 'paid', plants: ['c1'], payoff: 'c2' },
      { id: 't3', title: 'PLANTEDAFTER', status: 'open', plants: ['c5'] },
      { id: 't4', title: 'DROPPED', status: 'dropped', plants: ['c1'] },
      { id: 't5', title: 'PAIDLATER', status: 'paid', plants: ['c1'], payoff: 'c5' }
    ];
    const r = buildScenePrompt(base({ threads }));
    expect(r.text).toContain('LIVE1');
    expect(r.text).toContain('PAIDLATER');
    for (const x of ['PAIDBEFORE', 'PLANTEDAFTER', 'DROPPED']) expect(r.text).not.toContain(x);
    expect(r.counts.threads).toBe(2);
  });
  it('leaves a section out when it is switched off', () => {
    const o = base({ events: [ev({ id: 'e1', text: 'AN', chapter: 'c1' })], threads: [{ id: 't', title: 'ATHREAD', status: 'open', plants: ['c1'] }] });
    expect(buildScenePrompt({ ...o, include: { ...o.include, scene: false } }).text).not.toContain('THE SCENE');
    expect(buildScenePrompt({ ...o, include: { ...o.include, people: false } }).text).not.toContain('THE PEOPLE IN IT');
    expect(buildScenePrompt({ ...o, include: { ...o.include, threads: false } }).text).not.toContain('ATHREAD');
    expect(buildScenePrompt({ ...o, include: { ...o.include, timeline: false } }).text).not.toContain('AN [');
  });
  it('tells you about a scene with nobody in it or nothing written, and does not break', () => {
    const r = buildScenePrompt(base({ people: [], scene: { title: 'Empty', chapter: 'c1' } }));
    expect(r.notes.join(' ')).toContain('Nobody is ticked in this scene');
    expect(r.notes.join(' ')).toContain('no “What happens” yet');
    expect(r.text).toContain('the people in it');
    expect(() => buildScenePrompt(base({ scene: { title: 'Gone chapter', chapter: 'nope' } }))).not.toThrow();
    expect(buildScenePrompt(base({ scene: { title: 'Gone chapter', chapter: 'nope' } })).text).toContain('this point in my book');
  });
  it('is the same text every time, and contains only what was given', () => {
    expect(buildScenePrompt(base()).text).toBe(buildScenePrompt(base()).text);
    expect(buildScenePrompt(base()).words).toBeGreaterThan(50);
  });
});
