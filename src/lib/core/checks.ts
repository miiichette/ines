// "To check": quiet, derived lines about the story that are worth a second look.
//
// Nothing here changes the story. Every line is worked out from what the owner already typed (threads, chapters, scenes, timeline
// events), never saved, and worded as "check this", not "this is wrong". A line she marks "Fine as is" is only hidden: its key goes into
// the project's `checks_off` list, and "Set aside" brings it back.
//
// The long-open limit is my own proposal, not a rule of writing: a thread still open more than LONG_OPEN chapters after it was first
// planted, counting only chapters that are no longer just ideas.

export const LONG_OPEN = 8;

export interface ChapterIn { id: string; title: string; status: string; order: number }
export interface ThreadIn { id: string; title: string; status: string; payoff?: string | null; plants?: string[] | null; planted?: string | null }
export interface SceneIn { id: string; title: string; chapter: string; order: number; who: string[]; events?: string[] }
export interface EventIn { id: string; text: string; side: string; chapter?: string | null; aware?: string[] }
export interface PersonIn { id: string; name: string }

export type Group = 'threads' | 'continuity';
export interface Flag {
  /** Stable, so "Fine as is" survives a reload and is in the backup. */
  key: string;
  group: Group;
  text: string;
  /** Where "Open" goes, as a hash route under the project. */
  to: string;
}

const short = (s: string, n = 60) => { const x = s.replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n - 1) + '…' : x; };

export function checks(
  projectId: string,
  chapters: ChapterIn[],
  threads: ThreadIn[],
  scenes: SceneIn[],
  events: EventIn[],
  people: PersonIn[]
): Flag[] {
  const book = chapters.slice().sort((a, b) => a.order - b.order);
  const pos = new Map(book.map((c, i) => [c.id, i]));
  const label = (id: string) => { const i = pos.get(id); return i === undefined ? null : `chapter ${i + 1}`; };
  const reach = book.reduce((m, c, i) => (c.status !== 'idea' ? i : m), -1);
  const out: Flag[] = [];

  // ---- threads ----
  for (const t of threads) {
    if (t.status === 'dropped') continue;
    const plants = (Array.isArray(t.plants) ? t.plants : t.planted ? [t.planted] : []).map((id) => pos.get(id)).filter((i): i is number => i !== undefined);
    const first = plants.length ? Math.min(...plants) : -1;
    const pay = t.payoff ? pos.get(t.payoff) : undefined;
    const to = `writing/${projectId}/thread/${t.id}`;
    const name = `“${short(t.title)}”`;
    if (t.status === 'paid') {
      if (pay === undefined) out.push({ key: `payoff-missing:${t.id}`, group: 'threads', text: `${name} is marked paid off, but no chapter is chosen for the payoff.`, to });
      else if (first >= 0 && pay < first) out.push({ key: `payoff-early:${t.id}`, group: 'threads', text: `${name} pays off in ${label(t.payoff!)}, before the first chapter that plants it.`, to });
    } else {
      if (pay !== undefined) out.push({ key: `open-with-payoff:${t.id}`, group: 'threads', text: `${name} has a payoff chapter (${label(t.payoff!)}) but is still marked open.`, to });
      else if (first >= 0 && reach - first >= LONG_OPEN) out.push({ key: `long-open:${t.id}`, group: 'threads', text: `${name} has been open since ${label(book[first]!.id)}, ${reach - first} chapters ago.`, to });
    }
  }

  // ---- continuity (only for scenes that name the events they touch) ----
  const ev = new Map(events.map((e) => [e.id, e]));
  const person = new Map(people.map((p) => [p.id, p.name]));
  for (const s of scenes) {
    const at = pos.get(s.chapter);
    if (at === undefined) continue;
    for (const id of s.events ?? []) {
      const e = ev.get(id);
      if (!e) continue;
      const to = `writing/${projectId}/${s.chapter}/${s.id}`;
      const sc = `“${short(s.title, 40)}”`, evt = `“${short(e.text, 50)}”`;
      const shown = e.chapter ? pos.get(e.chapter) : undefined;
      if (e.side === 'mine' && shown !== undefined && at < shown) {
        out.push({ key: `early:${s.id}:${id}`, group: 'continuity', text: `${sc} (${label(s.chapter)}) comes before ${evt}, which is shown in ${label(e.chapter!)}.`, to });
      }
      const aware = e.aware ?? [];
      if (aware.length) {
        const missing = s.who.filter((w) => person.has(w) && !aware.includes(w)).sort();
        if (missing.length) {
          out.push({ key: `unaware:${s.id}:${id}:${missing.join(',')}`, group: 'continuity', text: `${sc} touches ${evt}, but ${missing.map((m) => person.get(m)).join(', ')} ${missing.length > 1 ? 'are' : 'is'} not marked aware of it.`, to });
        }
      }
    }
  }
  return out;
}

/** Split into the lines to show and the ones set aside. Keys that no longer match any line are ignored. */
export function sortOut(flags: Flag[], off: string[] | null | undefined): { shown: Flag[]; aside: Flag[] } {
  const hidden = new Set(off ?? []);
  return { shown: flags.filter((f) => !hidden.has(f.key)), aside: flags.filter((f) => hidden.has(f.key)) };
}

/** The new `checks_off` list after setting one line aside, or bringing it back. Keeps the list within what the record accepts. */
export function toggleOff(off: string[] | null | undefined, key: string, hide: boolean): string[] {
  const rest = (off ?? []).filter((k) => k !== key);
  return hide ? [...rest, key].slice(-400) : rest;
}
