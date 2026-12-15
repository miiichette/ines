// Scenes: small, pure helpers. A scene lives in one chapter; words are typed by hand.
// Everything about who appears where is worked out from the scenes, so nothing is typed twice.

export interface SceneData { chapter: string; order: number; who?: string[] | null; words?: number | null }
export interface SceneRow<D extends SceneData = SceneData> { id: string; created_at: string; data: D }

/** One chapter's scenes, in the order she put them in. */
export function scenesIn<D extends SceneData>(rows: SceneRow<D>[], chapterId: string): SceneRow<D>[] {
  return rows
    .filter((r) => r.data.chapter === chapterId)
    .sort((a, b) => a.data.order - b.data.order || (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
}

export interface ChapterWords {
  /** The number to show and to add into the project's total, or null when nothing is known. */
  value: number | null;
  /** Where it comes from: the scenes' counts, the number typed on the chapter, or nowhere. */
  from: 'scenes' | 'chapter' | 'none';
  /** How many of the chapter's scenes have a count, and how many scenes there are. */
  counted: number;
  of: number;
}

/**
 * The words in a chapter. If any of its scenes has a count, the chapter is the sum of those counts
 * (a scene without a count adds nothing, and the numbers say so). Otherwise the number typed on the chapter itself is used.
 */
export function chapterWords(typed: number | null | undefined, scenes: { words?: number | null }[]): ChapterWords {
  const nums = scenes.map((s) => s.words).filter((n): n is number => typeof n === 'number');
  if (nums.length) return { value: nums.reduce((a, n) => a + n, 0), from: 'scenes', counted: nums.length, of: scenes.length };
  if (typeof typed === 'number') return { value: typed, from: 'chapter', counted: 0, of: scenes.length };
  return { value: null, from: 'none', counted: 0, of: scenes.length };
}

/** Who is in a chapter's scenes, with how many scenes each is in. Most scenes first; ties keep the order they first appear. */
export function castOf(scenes: { data: { who?: string[] | null } }[]): { id: string; n: number }[] {
  const first = new Map<string, number>();
  const n = new Map<string, number>();
  scenes.forEach((s, i) => {
    for (const id of new Set(s.data.who ?? [])) {
      if (!first.has(id)) first.set(id, i);
      n.set(id, (n.get(id) ?? 0) + 1);
    }
  });
  return [...n.entries()].map(([id, c]) => ({ id, n: c })).sort((a, b) => b.n - a.n || first.get(a.id)! - first.get(b.id)!);
}

export interface Appearances {
  scenes: number;
  /** Chapters in book order, each with how many of its scenes the character is in. */
  chapters: { id: string; n: number }[];
  first: string | null;
  last: string | null;
}

/** Where a character appears. Scenes in chapters that are not in `chapterIds` (for example in the recycle bin) are left out. */
export function appearances(scenes: { data: { chapter: string; who?: string[] | null } }[], chapterIds: string[], characterId: string): Appearances {
  const per = new Map<string, number>();
  for (const s of scenes) if ((s.data.who ?? []).includes(characterId) && chapterIds.includes(s.data.chapter)) per.set(s.data.chapter, (per.get(s.data.chapter) ?? 0) + 1);
  const chapters = chapterIds.filter((id) => per.has(id)).map((id) => ({ id, n: per.get(id)! }));
  return { scenes: chapters.reduce((a, c) => a + c.n, 0), chapters, first: chapters[0]?.id ?? null, last: chapters[chapters.length - 1]?.id ?? null };
}

/** Words typed in a box: empty is "no count", a whole number of zero or more is the count, anything else is undefined (not understood). Spaces and commas inside the number are ignored. */
export function parseWords(s: string): number | null | undefined {
  const t = s.trim();
  if (t === '') return null;
  if (!/^\d[\d\s,]*$/.test(t)) return undefined;
  const n = Number(t.replace(/[\s,]/g, ''));
  return Number.isInteger(n) && n >= 0 && n <= 10_000_000 ? n : undefined;
}
