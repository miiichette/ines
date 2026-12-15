import { app } from '../app.svelte';
import { LANG_NAME, newStarterNotes, newStarterWords, starterNotes, starterWords, type Lang } from '../core/lang';

type Row = { id: string; data: Record<string, any> };
const wordsOf = (lang: Lang) => (app.store.list('word') as unknown as Row[]).filter((w) => w.data.lang === lang);
const notesOf = (lang: Lang) => (app.store.list('langnote') as unknown as Row[]).filter((n) => n.data.lang === lang);

/** Starter words that came after the set she took, and that she does not have. */
export const newWordsFor = (lang: Lang) => newStarterWords(lang, wordsOf(lang).map((w) => String(w.data.text)), app.langs.offered?.[lang]);
export const newNotesFor = (lang: Lang) => newStarterNotes(lang, notesOf(lang).map((n) => String(n.data.title)), app.langs.offeredNotes?.[lang]);

/** The starter words she does not have yet, added in one step so a single Undo takes them all back. */
export function addStarterWords(lang: Lang, onlyNew = false): number {
  const have = new Set(wordsOf(lang).map((w) => String(w.data.text).trim().toLowerCase()));
  const pick = onlyNew ? newWordsFor(lang) : starterWords(lang).filter((w) => !have.has(w.text.toLowerCase()));
  const create = pick.map((data) => ({ type: 'word', data: data as unknown as Record<string, unknown> }));
  app.setLangs({ offered: { ...app.langs.offered, [lang]: starterWords(lang).length } });
  if (!create.length) return 0;
  app.store.transaction(`Add the ${LANG_NAME[lang]} starter words`, { create });
  app.toast(`${create.length} starter words added`, true);
  return create.length;
}

export function addStarterNotes(lang: Lang, onlyNew = false): number {
  const have = new Set(notesOf(lang).map((n) => String(n.data.title).trim().toLowerCase()));
  const pick = onlyNew ? newNotesFor(lang) : starterNotes(lang).filter((n) => !have.has(n.title.toLowerCase()));
  const create = pick.map((data) => ({ type: 'langnote', data: data as unknown as Record<string, unknown> }));
  app.setLangs({ offeredNotes: { ...app.langs.offeredNotes, [lang]: starterNotes(lang).length } });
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
