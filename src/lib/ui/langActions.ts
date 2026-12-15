import { app } from '../app.svelte';
import { LANG_NAME, starterNotes, starterWords, type Lang } from '../core/lang';

type Row = { id: string; data: Record<string, any> };
const wordsOf = (lang: Lang) => (app.store.list('word') as unknown as Row[]).filter((w) => w.data.lang === lang);

/** The starter words she does not have yet, added in one step so a single Undo takes them all back. */
export function addStarterWords(lang: Lang): number {
  const have = new Set(wordsOf(lang).map((w) => String(w.data.text).trim().toLowerCase()));
  const create = starterWords(lang).filter((w) => !have.has(w.text.toLowerCase())).map((data) => ({ type: 'word', data: data as unknown as Record<string, unknown> }));
  if (!create.length) return 0;
  app.store.transaction(`Add the ${LANG_NAME[lang]} starter words`, { create });
  app.toast(`${create.length} starter words added`, true);
  return create.length;
}

export function addStarterNotes(lang: Lang): number {
  const have = new Set((app.store.list('langnote') as unknown as Row[]).filter((n) => n.data.lang === lang).map((n) => String(n.data.title).trim().toLowerCase()));
  const create = starterNotes(lang).filter((n) => !have.has(n.title.toLowerCase())).map((data) => ({ type: 'langnote', data: data as unknown as Record<string, unknown> }));
  if (!create.length) return 0;
  app.store.transaction(`Add the ${LANG_NAME[lang]} starter patterns`, { create });
  app.toast(`${create.length} starter patterns added`, true);
  return create.length;
}

/** Starter words nothing has been done with: not edited (that clears the mark) and never reviewed. */
export const removableStarter = (lang: Lang): Row[] => wordsOf(lang).filter((w) => w.data.starter === true && !(Number(w.data.seen) > 0));

export function removeStarterWords(lang: Lang): number {
  const rows = removableStarter(lang);
  for (const r of rows) app.store.remove(r.id);
  if (rows.length) app.toast(`${rows.length} starter words moved to the recycle bin`);
  return rows.length;
}
