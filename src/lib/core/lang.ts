// Japanese and Korean: the scripts, a plain review schedule, and a small starter set.
//
// Pure helpers. Nothing here reads a clock (callers pass "today") and nothing is sent anywhere.
// The scripts are written as plain facts. Katakana is derived from hiragana by code point, and Hangul
// syllables are composed from their letters, so there is no long table typed by hand to get wrong.
import { addDaysIso } from './planner';
import { buildJa } from './starter_ja';
import { buildKo } from './starter_ko';

export type Lang = 'ja' | 'ko';
export type ScriptId = 'hiragana' | 'katakana' | 'hangul';
export const LANGS: Lang[] = ['ja', 'ko'];
export const LANG_NAME: Record<Lang, string> = { ja: 'Japanese', ko: 'Korean' };
export const LANG_TAG: Record<Lang, string> = { ja: 'ja-JP', ko: 'ko-KR' };
export const LANG_SCRIPTS: Record<Lang, ScriptId[]> = { ja: ['hiragana', 'katakana'], ko: ['hangul'] };
export const SCRIPT_NAME: Record<ScriptId, string> = { hiragana: 'Hiragana', katakana: 'Katakana', hangul: 'Hangul' };

export const isLang = (s: unknown): s is Lang => s === 'ja' || s === 'ko';
export const isScript = (s: unknown): s is ScriptId => s === 'hiragana' || s === 'katakana' || s === 'hangul';

/** How many starter words and patterns she has been offered per language, so only later additions show as new. */
export type Offered = Partial<Record<Lang, number>>;
export interface LangPrefs { last: Lang; size: number; newMax: number; offered?: Offered; offeredNotes?: Offered }
export const DEFAULT_LANG_PREFS: LangPrefs = { last: 'ja', size: 10, newMax: 5 };
export const SIZE_CHOICES = [5, 10, 20] as const;
export const NEW_CHOICES = [0, 3, 5, 10] as const;

// ---------------------------------------------------------------- scripts

export interface Glyph { c: string; r: string }
export interface ScriptGroup { id: string; title: string; cols: number; rows: (Glyph | null)[][]; open: boolean }
export interface ScriptInfo { id: ScriptId; name: string; lang: Lang; note: string; groups: ScriptGroup[] }

const BASIC: [string, string][] = [
  ['あいうえお', 'a i u e o'],
  ['かきくけこ', 'ka ki ku ke ko'],
  ['さしすせそ', 'sa shi su se so'],
  ['たちつてと', 'ta chi tsu te to'],
  ['なにぬねの', 'na ni nu ne no'],
  ['はひふへほ', 'ha hi fu he ho'],
  ['まみむめも', 'ma mi mu me mo'],
  ['や_ゆ_よ', 'ya _ yu _ yo'],
  ['らりるれろ', 'ra ri ru re ro'],
  ['わ___を', 'wa _ _ _ o'],
  ['ん____', 'n _ _ _ _']
];
const VOICED: [string, string][] = [
  ['がぎぐげご', 'ga gi gu ge go'],
  ['ざじずぜぞ', 'za ji zu ze zo'],
  ['だぢづでど', 'da ji zu de do'],
  ['ばびぶべぼ', 'ba bi bu be bo'],
  ['ぱぴぷぺぽ', 'pa pi pu pe po']
];
const COMBO: [string, string][] = [
  ['きゃきゅきょ', 'kya kyu kyo'],
  ['しゃしゅしょ', 'sha shu sho'],
  ['ちゃちゅちょ', 'cha chu cho'],
  ['にゃにゅにょ', 'nya nyu nyo'],
  ['ひゃひゅひょ', 'hya hyu hyo'],
  ['みゃみゅみょ', 'mya myu myo'],
  ['りゃりゅりょ', 'rya ryu ryo'],
  ['ぎゃぎゅぎょ', 'gya gyu gyo'],
  ['じゃじゅじょ', 'ja ju jo'],
  ['びゃびゅびょ', 'bya byu byo'],
  ['ぴゃぴゅぴょ', 'pya pyu pyo']
];

/** Hiragana to katakana: the two blocks sit exactly 0x60 apart. */
export const toKatakana = (s: string) => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
export const toHiragana = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

function row(chars: string, romaji: string, size: number, kata: boolean): (Glyph | null)[] {
  const cs: string[] = [];
  for (let i = 0; i < chars.length; i += size) cs.push(chars.slice(i, i + size));
  const rs = romaji.split(' ');
  return cs.map((c, i) => (c === '_' ? null : { c: kata ? toKatakana(c) : c, r: rs[i]! }));
}

function kanaGroups(kata: boolean): ScriptGroup[] {
  return [
    { id: 'basic', title: 'The 46 basic sounds', cols: 5, rows: BASIC.map(([c, r]) => row(c, r, 1, kata)), open: true },
    { id: 'marks', title: 'With the small marks', cols: 5, rows: VOICED.map(([c, r]) => row(c, r, 1, kata)), open: false },
    { id: 'combined', title: 'Combined sounds', cols: 3, rows: COMBO.map(([c, r]) => row(c, r, 2, kata)), open: false }
  ];
}

// Hangul. The letters are in the standard dictionary order; the syllable block is built from the Unicode formula.
const LEAD = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const VOWEL = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
/** How a letter sounds at the start of a syllable (Revised Romanization). */
const LEAD_R: Record<string, string> = { ㄱ: 'g', ㄲ: 'kk', ㄴ: 'n', ㄷ: 'd', ㄸ: 'tt', ㄹ: 'r', ㅁ: 'm', ㅂ: 'b', ㅃ: 'pp', ㅅ: 's', ㅆ: 'ss', ㅇ: '', ㅈ: 'j', ㅉ: 'jj', ㅊ: 'ch', ㅋ: 'k', ㅌ: 't', ㅍ: 'p', ㅎ: 'h' };
const VOWEL_R: Record<string, string> = { ㅏ: 'a', ㅐ: 'ae', ㅑ: 'ya', ㅒ: 'yae', ㅓ: 'eo', ㅔ: 'e', ㅕ: 'yeo', ㅖ: 'ye', ㅗ: 'o', ㅘ: 'wa', ㅙ: 'wae', ㅚ: 'oe', ㅛ: 'yo', ㅜ: 'u', ㅝ: 'wo', ㅞ: 'we', ㅟ: 'wi', ㅠ: 'yu', ㅡ: 'eu', ㅢ: 'ui', ㅣ: 'i' };
const BASIC_CONS: [string, string][] = [['ㄱ', 'g / k'], ['ㄴ', 'n'], ['ㄷ', 'd / t'], ['ㄹ', 'r / l'], ['ㅁ', 'm'], ['ㅂ', 'b / p'], ['ㅅ', 's'], ['ㅇ', '– / ng'], ['ㅈ', 'j'], ['ㅊ', 'ch'], ['ㅋ', 'k'], ['ㅌ', 't'], ['ㅍ', 'p'], ['ㅎ', 'h']];
const DOUBLE_CONS: [string, string][] = [['ㄲ', 'kk'], ['ㄸ', 'tt'], ['ㅃ', 'pp'], ['ㅆ', 'ss'], ['ㅉ', 'jj']];
const BASIC_VOW = ['ㅏ', 'ㅑ', 'ㅓ', 'ㅕ', 'ㅗ', 'ㅛ', 'ㅜ', 'ㅠ', 'ㅡ', 'ㅣ'];
const COMPOUND_VOW = ['ㅐ', 'ㅒ', 'ㅔ', 'ㅖ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅢ'];

/** A syllable from a starting consonant and a vowel: 0xAC00 + (lead x 21 + vowel) x 28. */
export function composeSyllable(lead: string, vowel: string): string {
  const l = LEAD.indexOf(lead), v = VOWEL.indexOf(vowel);
  if (l < 0 || v < 0) throw new Error(`Not a Hangul pair: ${lead} ${vowel}`);
  return String.fromCharCode(0xac00 + (l * 21 + v) * 28);
}
export const syllableRomaji = (lead: string, vowel: string) => (LEAD_R[lead] ?? '') + (VOWEL_R[vowel] ?? '');

function chunk(gs: Glyph[], cols: number): (Glyph | null)[][] {
  const out: (Glyph | null)[][] = [];
  for (let i = 0; i < gs.length; i += cols) {
    const r: (Glyph | null)[] = gs.slice(i, i + cols);
    while (r.length < cols) r.push(null);
    out.push(r);
  }
  return out;
}

function hangulGroups(): ScriptGroup[] {
  const cons = chunk(BASIC_CONS.map(([c, r]) => ({ c, r })), 5);
  const vow = chunk(BASIC_VOW.map((c) => ({ c, r: VOWEL_R[c]! })), 5);
  const more = chunk([...DOUBLE_CONS.map(([c, r]) => ({ c, r })), ...COMPOUND_VOW.map((c) => ({ c, r: VOWEL_R[c]! }))], 5);
  const groups: ScriptGroup[] = [
    { id: 'consonants', title: 'The 14 basic consonants', cols: 5, rows: cons, open: true },
    { id: 'vowels', title: 'The 10 basic vowels', cols: 5, rows: vow, open: true },
    { id: 'more', title: 'Double consonants and compound vowels', cols: 5, rows: more, open: false }
  ];
  for (const [c] of BASIC_CONS) {
    groups.push({ id: `syl-${c}`, title: `Syllables with ${c}`, cols: 5, rows: chunk(BASIC_VOW.map((v) => ({ c: composeSyllable(c, v), r: syllableRomaji(c, v) })), 5), open: false });
  }
  return groups;
}

const NOTES: Record<ScriptId, string> = {
  hiragana: 'は is read wa and を is read o when they are particles. A small っ doubles the next sound: きって kitte. Two small marks change a sound: か ka becomes が ga, and は ha becomes ぱ pa.',
  katakana: 'Katakana is mostly used for foreign words, names and sound effects. A dash ー makes the vowel long: コーヒー kōhī.',
  hangul: 'Spellings follow the official Revised Romanization. Some letters sound a little different at the end of a syllable, shown as g / k, d / t and so on.'
};

const cache = new Map<ScriptId, ScriptInfo>();
export function scriptInfo(id: ScriptId): ScriptInfo {
  let s = cache.get(id);
  if (!s) {
    s = id === 'hangul'
      ? { id, name: SCRIPT_NAME[id], lang: 'ko', note: NOTES[id], groups: hangulGroups() }
      : { id, name: SCRIPT_NAME[id], lang: 'ja', note: NOTES[id], groups: kanaGroups(id === 'katakana') };
    cache.set(id, s);
  }
  return s;
}
export const glyphsOf = (g: ScriptGroup): Glyph[] => g.rows.flat().filter((x): x is Glyph => x !== null);
export const allGlyphs = (id: ScriptId): Glyph[] => {
  const seen = new Set<string>();
  const out: Glyph[] = [];
  for (const g of scriptInfo(id).groups) for (const x of glyphsOf(g)) if (!seen.has(x.c)) { seen.add(x.c); out.push(x); }
  return out;
};

/** Pick `n` items without repeats, shaky ones three times as likely. `rand` returns a number in [0, 1). */
export function drawQueue<T>(pool: T[], weight: (x: T) => number, n: number, rand: () => number): T[] {
  const left = pool.map((x) => ({ x, w: Math.max(0, weight(x)) }));
  const out: T[] = [];
  while (out.length < n && left.length) {
    const total = left.reduce((a, b) => a + b.w, 0);
    let k = 0;
    if (total > 0) {
      let r = rand() * total;
      for (; k < left.length; k++) { r -= left[k]!.w; if (r < 0) break; }
      if (k >= left.length) k = left.length - 1;
    }
    out.push(left[k]!.x);
    left.splice(k, 1);
  }
  return out;
}

// ---------------------------------------------------------------- kana to romaji (Hepburn, long vowels with macrons)

const SINGLE = new Map<string, string>();
const COMBO_MAP = new Map<string, string>();
for (const [cs, rs] of [...BASIC, ...VOICED]) {
  const r = rs.split(' ');
  [...cs].forEach((c, i) => { if (c !== '_' && c !== 'ん') SINGLE.set(c, r[i]!); });
}
for (const [cs, rs] of COMBO) {
  const r = rs.split(' ');
  for (let i = 0; i < 3; i++) COMBO_MAP.set(cs.slice(i * 2, i * 2 + 2), r[i]!);
}
const MACRON: Record<string, string> = { a: 'ā', i: 'ī', u: 'ū', e: 'ē', o: 'ō' };

export function kanaRomaji(input: string): string {
  const s = toHiragana(input);
  let out = '';
  let double = false;
  for (let i = 0; i < s.length;) {
    const ch = s[i]!;
    if (ch === 'っ') { double = true; i++; continue; }
    if (ch === 'ー') { const last = out.slice(-1); if (MACRON[last]) out = out.slice(0, -1) + MACRON[last]; i++; continue; }
    let r: string | undefined;
    const two = s.slice(i, i + 2);
    if (COMBO_MAP.has(two)) { r = COMBO_MAP.get(two); i += 2; }
    else if (ch === 'ん') { i++; r = /[あいうえおやゆよ]/.test(s.slice(i, i + 1)) ? "n'" : 'n'; }
    else if (SINGLE.has(ch)) { r = SINGLE.get(ch); i++; }
    else { out += ch; i++; double = false; continue; }
    if (double) { r = r!.startsWith('ch') ? 't' + r : r![0]! + r!; double = false; }
    out += r;
  }
  return out.replace(/ou|oo/g, 'ō').replace(/uu/g, 'ū').replace(/aa/g, 'ā').replace(/ee/g, 'ē');
}

// ---------------------------------------------------------------- the review

/** Days until a word is ready again, for each step. Step 0 is "not yet", step 5 is "known well". */
export const INTERVALS = [1, 3, 7, 14, 30, 60] as const;
export type Grade = 'knew' | 'almost' | 'not';

export interface WordData {
  lang: Lang; text: string; reading?: string; alt?: string; meaning: string; example?: string; example_meaning?: string;
  tags?: string[]; source?: string | null; note?: string; starter?: boolean; n?: number;
  box?: number | null; due?: string | null; last?: string | null; seen?: number; paused?: boolean;
}
export interface WordRow { id: string; created_at?: string; data: WordData }

/** What the review stores after an answer. A new word that she already knew starts at 3 days; "not yet" always comes back tomorrow. */
export function nextState(box: number | null | undefined, grade: Grade, today: string): { box: number; due: string } {
  const b = box === null || box === undefined ? null : Math.max(0, Math.min(5, box));
  if (grade === 'not') return { box: 0, due: addDaysIso(today, 1) };
  if (grade === 'knew') { const nb = b === null ? 1 : Math.min(5, b + 1); return { box: nb, due: addDaysIso(today, INTERVALS[nb]!) }; }
  const nb = b ?? 0;
  return { box: nb, due: addDaysIso(today, Math.max(1, Math.round(INTERVALS[nb]! / 2))) };
}
export function answerPatch(w: WordData, grade: Grade, today: string): Partial<WordData> {
  return { ...nextState(w.box, grade, today), last: today, seen: (w.seen ?? 0) + 1 };
}

export const isNew = (w: WordData) => w.box === null || w.box === undefined;
export const isReady = (w: WordData, today: string) => !w.paused && (isNew(w) || !w.due || w.due <= today);

const byCreated = (a: WordRow, b: WordRow) =>
  (a.created_at ?? '') < (b.created_at ?? '') ? -1 : (a.created_at ?? '') > (b.created_at ?? '') ? 1 : (a.data.n ?? 0) - (b.data.n ?? 0) || (a.id < b.id ? -1 : 1);

export function readyCounts(words: WordRow[], today: string): { due: number; fresh: number; total: number } {
  let due = 0, fresh = 0;
  for (const w of words) { if (!isReady(w.data, today)) continue; if (isNew(w.data)) fresh++; else due++; }
  return { due, fresh, total: words.length };
}

/** The words for one session: those that are ready again first (oldest first), then a few new ones. */
export function buildSession(words: WordRow[], today: string, size: number, newMax: number): string[] {
  const due = words.filter((w) => isReady(w.data, today) && !isNew(w.data)).sort((a, b) => ((a.data.due ?? '') < (b.data.due ?? '') ? -1 : (a.data.due ?? '') > (b.data.due ?? '') ? 1 : byCreated(a, b)));
  const fresh = words.filter((w) => isReady(w.data, today) && isNew(w.data)).sort(byCreated);
  const ids = due.slice(0, size).map((w) => w.id);
  const room = Math.max(0, Math.min(newMax, size - ids.length));
  return [...ids, ...fresh.slice(0, room).map((w) => w.id)];
}

/** Which language a Library item probably belongs to: anime and manga are Japanese, Korean tags point to Korean, otherwise the one she used last. */
export function guessLang(kind: string, tags: string[] | undefined, fallback: Lang): Lang {
  const k = kind.toLowerCase();
  const tg = (tags ?? []).map((x) => x.toLowerCase());
  if (tg.some((x) => /korea|k-?drama|k-?pop|manhwa/.test(x))) return 'ko';
  if (k === 'anime' || k === 'manga' || tg.some((x) => /japan|j-?drama|anime|manga/.test(x))) return 'ja';
  return fallback;
}

export const wordKey = (lang: Lang, text: string) => `${lang}:${text.trim().toLowerCase()}`;
export function findWord(words: WordRow[], lang: Lang, text: string): WordRow | undefined {
  const k = wordKey(lang, text);
  return words.find((w) => wordKey(w.data.lang, w.data.text) === k);
}

export const wordMatches = (w: WordData, q: string) => {
  const s = q.trim().toLowerCase();
  return !s || [w.text, w.reading, w.alt, w.meaning, ...(w.tags ?? [])].some((x) => (x ?? '').toLowerCase().includes(s));
};

/** Best voice the device offers for a language, or null. A phone may list none. */
export function pickVoice<T extends { lang: string; localService?: boolean }>(voices: T[], lang: Lang): T | null {
  const m = voices.filter((v) => { const l = v.lang.toLowerCase().replace('_', '-'); return l === lang || l.startsWith(lang + '-'); });
  return m.find((v) => v.localService) ?? m[0] ?? null;
}

// ---------------------------------------------------------------- the starter set
// Written for this app. A few dozen everyday words and patterns, each marked "starter" so they can be removed again.
// Japanese readings use Hepburn with macrons; Korean uses the Revised Romanization. Check them against a teacher or a dictionary you trust.

export interface StarterWord { text: string; reading: string; meaning: string; alt?: string; example?: string; example_meaning?: string; tags: string[]; note?: string }
export interface StarterNote { title: string; rule: string; examples: string; }

const J = (text: string, reading: string, meaning: string, tags: string[], more: Partial<StarterWord> = {}): StarterWord => ({ text, reading, meaning, tags, ...more });

const JA_WORDS: StarterWord[] = [
  J('こんにちは', 'konnichiwa', 'hello, good afternoon', ['greeting']),
  J('おはよう', 'ohayō', 'good morning (casual)', ['greeting']),
  J('おはようございます', 'ohayō gozaimasu', 'good morning (polite)', ['greeting']),
  J('こんばんは', 'konbanwa', 'good evening', ['greeting']),
  J('おやすみなさい', 'oyasumi nasai', 'good night', ['greeting']),
  J('さようなら', 'sayōnara', 'goodbye', ['greeting']),
  J('ありがとう', 'arigatō', 'thank you (casual)', ['greeting']),
  J('ありがとうございます', 'arigatō gozaimasu', 'thank you (polite)', ['greeting']),
  J('どういたしまして', 'dō itashimashite', 'you are welcome', ['greeting']),
  J('すみません', 'sumimasen', 'excuse me, sorry', ['greeting']),
  J('ごめんなさい', 'gomennasai', 'I am sorry', ['greeting']),
  J('おねがいします', 'onegaishimasu', 'please (when asking for something)', ['greeting'], { alt: 'お願いします' }),
  J('はじめまして', 'hajimemashite', 'nice to meet you (the first time)', ['greeting']),
  J('よろしくおねがいします', 'yoroshiku onegaishimasu', 'please treat me well (said when meeting)', ['greeting']),
  J('はい', 'hai', 'yes', ['phrase']),
  J('いいえ', 'iie', 'no', ['phrase']),
  J('わかりました', 'wakarimashita', 'I understand', ['phrase'], { alt: '分かりました' }),
  J('わかりません', 'wakarimasen', 'I do not understand', ['phrase'], { alt: '分かりません' }),
  J('いち', 'ichi', 'one', ['number'], { alt: '一' }),
  J('に', 'ni', 'two', ['number'], { alt: '二' }),
  J('さん', 'san', 'three', ['number'], { alt: '三' }),
  J('よん', 'yon', 'four (also し, shi)', ['number'], { alt: '四' }),
  J('ご', 'go', 'five', ['number'], { alt: '五' }),
  J('ろく', 'roku', 'six', ['number'], { alt: '六' }),
  J('なな', 'nana', 'seven (also しち, shichi)', ['number'], { alt: '七' }),
  J('はち', 'hachi', 'eight', ['number'], { alt: '八' }),
  J('きゅう', 'kyū', 'nine', ['number'], { alt: '九' }),
  J('じゅう', 'jū', 'ten', ['number'], { alt: '十' }),
  J('わたし', 'watashi', 'I, me', ['pronoun'], { alt: '私' }),
  J('あなた', 'anata', 'you', ['pronoun']),
  J('これ', 'kore', 'this', ['pronoun']),
  J('それ', 'sore', 'that', ['pronoun']),
  J('あれ', 'are', 'that over there', ['pronoun']),
  J('みず', 'mizu', 'water', ['noun'], { alt: '水', example: 'みずを のみます。\nMizu o nomimasu.', example_meaning: 'I drink water.' }),
  J('ほん', 'hon', 'book', ['noun'], { alt: '本', example: 'これは ほんです。\nKore wa hon desu.', example_meaning: 'This is a book.' }),
  J('ねこ', 'neko', 'cat', ['noun'], { alt: '猫', example: 'ねこが すきです。\nNeko ga suki desu.', example_meaning: 'I like cats.' }),
  J('いぬ', 'inu', 'dog', ['noun'], { alt: '犬' }),
  J('ともだち', 'tomodachi', 'friend', ['noun'], { alt: '友達' }),
  J('せんせい', 'sensei', 'teacher', ['noun'], { alt: '先生' }),
  J('にほんご', 'nihongo', 'the Japanese language', ['noun'], { alt: '日本語' }),
  J('たべる', 'taberu', 'to eat', ['verb'], { alt: '食べる', example: 'パンを たべます。\nPan o tabemasu.', example_meaning: 'I eat bread.' }),
  J('のむ', 'nomu', 'to drink', ['verb'], { alt: '飲む' }),
  J('いく', 'iku', 'to go', ['verb'], { alt: '行く', example: 'がっこうに いきます。\nGakkō ni ikimasu.', example_meaning: 'I go to school.' }),
  J('くる', 'kuru', 'to come', ['verb'], { alt: '来る' }),
  J('みる', 'miru', 'to see, to watch', ['verb'], { alt: '見る' }),
  J('おいしい', 'oishii', 'delicious', ['adjective'], { alt: '美味しい', example: 'このパンは おいしいです。\nKono pan wa oishii desu.', example_meaning: 'This bread is delicious.' }),
  J('かわいい', 'kawaii', 'cute', ['adjective'], { alt: '可愛い' })
];

const KO_WORDS: StarterWord[] = [
  J('안녕하세요', 'annyeonghaseyo', 'hello', ['greeting']),
  J('안녕히 가세요', 'annyeonghi gaseyo', 'goodbye (to someone who is leaving)', ['greeting']),
  J('안녕히 계세요', 'annyeonghi gyeseyo', 'goodbye (to someone who is staying)', ['greeting']),
  J('감사합니다', 'gamsahamnida', 'thank you (formal)', ['greeting']),
  J('고맙습니다', 'gomapseumnida', 'thank you (formal)', ['greeting']),
  J('죄송합니다', 'joesonghamnida', 'I am sorry (formal)', ['greeting']),
  J('미안해요', 'mianhaeyo', 'I am sorry (polite)', ['greeting']),
  J('실례합니다', 'sillyehamnida', 'excuse me (formal)', ['greeting']),
  J('처음 뵙겠습니다', 'cheoeum boepgetseumnida', 'nice to meet you (the first time, formal)', ['greeting']),
  J('네', 'ne', 'yes', ['phrase']),
  J('아니요', 'aniyo', 'no', ['phrase']),
  J('괜찮아요', 'gwaenchanayo', 'it is okay, I am fine', ['phrase']),
  J('알겠습니다', 'algetseumnida', 'I understand, got it', ['phrase']),
  J('모르겠어요', 'moreugesseoyo', 'I do not know, I do not understand', ['phrase']),
  J('일', 'il', 'one (Sino-Korean)', ['number'], { note: 'Sino-Korean numbers are used for dates, money, phone numbers and minutes.' }),
  J('이', 'i', 'two (Sino-Korean)', ['number']),
  J('삼', 'sam', 'three (Sino-Korean)', ['number']),
  J('사', 'sa', 'four (Sino-Korean)', ['number']),
  J('오', 'o', 'five (Sino-Korean)', ['number']),
  J('육', 'yuk', 'six (Sino-Korean)', ['number']),
  J('칠', 'chil', 'seven (Sino-Korean)', ['number']),
  J('팔', 'pal', 'eight (Sino-Korean)', ['number']),
  J('구', 'gu', 'nine (Sino-Korean)', ['number']),
  J('십', 'sip', 'ten (Sino-Korean)', ['number']),
  J('저', 'jeo', 'I, me (polite)', ['pronoun']),
  J('나', 'na', 'I, me (casual)', ['pronoun']),
  J('너', 'neo', 'you (casual)', ['pronoun']),
  J('이것', 'igeot', 'this', ['pronoun']),
  J('그것', 'geugeot', 'that', ['pronoun']),
  J('물', 'mul', 'water', ['noun'], { example: '물을 마셔요.\nMureul masyeoyo.', example_meaning: 'I drink water.' }),
  J('밥', 'bap', 'cooked rice, a meal', ['noun']),
  J('책', 'chaek', 'book', ['noun'], { example: '이것은 책이에요.\nIgeoseun chaegieyo.', example_meaning: 'This is a book.' }),
  J('고양이', 'goyangi', 'cat', ['noun'], { example: '고양이가 좋아요.\nGoyangiga joayo.', example_meaning: 'I like cats.' }),
  J('개', 'gae', 'dog', ['noun']),
  J('친구', 'chingu', 'friend', ['noun']),
  J('선생님', 'seonsaengnim', 'teacher', ['noun']),
  J('한국어', 'hangugeo', 'the Korean language', ['noun']),
  J('사랑', 'sarang', 'love', ['noun']),
  J('사랑해요', 'saranghaeyo', 'I love you (polite)', ['phrase']),
  J('먹다', 'meokda', 'to eat', ['verb'], { example: '밥을 먹어요.\nBabeul meogeoyo.', example_meaning: 'I eat a meal.' }),
  J('마시다', 'masida', 'to drink', ['verb']),
  J('가다', 'gada', 'to go', ['verb'], { example: '학교에 가요.\nHakgyoe gayo.', example_meaning: 'I go to school.' }),
  J('오다', 'oda', 'to come', ['verb']),
  J('보다', 'boda', 'to see, to watch', ['verb']),
  J('맛있다', 'masitda', 'to be delicious', ['adjective'], { example: '이 음식은 맛있어요.\nI eumsigeun masisseoyo.', example_meaning: 'This food is delicious.' }),
  J('예쁘다', 'yeppeuda', 'to be pretty', ['adjective'])
];

const JA_NOTES: StarterNote[] = [
  { title: 'X は Y です: X is Y', rule: 'は (read wa) marks what you are talking about. です ends a polite sentence. Adding か at the end makes it a question.', examples: 'わたしは がくせいです。\nWatashi wa gakusei desu. I am a student.\n\nこれは ほんですか。\nKore wa hon desu ka. Is this a book?' },
  { title: 'を: the thing the action is done to', rule: 'を (read o) comes right after the thing that is eaten, drunk, seen and so on.', examples: 'みずを のみます。\nMizu o nomimasu. I drink water.\n\nパンを たべます。\nPan o tabemasu. I eat bread.' },
  { title: 'Polite verbs: ます', rule: 'A polite verb ends in ます. たべる becomes たべます, のむ becomes のみます, いく becomes いきます, みる becomes みます, and くる becomes きます.', examples: 'ごはんを たべます。\nGohan o tabemasu. I eat a meal.' },
  { title: 'に: where to, and when', rule: 'に marks a place you go to, or a point in time.', examples: 'がっこうに いきます。\nGakkō ni ikimasu. I go to school.' },
  { title: 'が すきです: I like it', rule: 'X が すきです means that you like X.', examples: 'ねこが すきです。\nNeko ga suki desu. I like cats.' }
];
const KO_NOTES: StarterNote[] = [
  { title: '은 / 는: the topic', rule: '는 follows a word that ends in a vowel, and 은 follows one that ends in a consonant. It marks what you are talking about.', examples: '저는 학생이에요.\nJeoneun haksaengieyo. I am a student.' },
  { title: '이에요 / 예요: to be', rule: '이에요 follows a word that ends in a consonant, and 예요 follows one that ends in a vowel.', examples: '책이에요.\nChaegieyo. It is a book.\n\n친구예요.\nChinguyeyo. It is a friend.' },
  { title: '을 / 를: the thing the action is done to', rule: '를 follows a word that ends in a vowel, and 을 follows one that ends in a consonant.', examples: '물을 마셔요.\nMureul masyeoyo. I drink water.\n\n커피를 마셔요.\nKeopireul masyeoyo. I drink coffee.' },
  { title: '요: the polite ending', rule: 'Everyday polite speech ends in 요: 가요 (gayo), 먹어요 (meogeoyo), 좋아요 (joayo).', examples: '학교에 가요.\nHakgyoe gayo. I go to school.' },
  { title: '-ㅂ니다 / -습니다: the formal ending', rule: 'After a vowel the verb takes ㅂ니다: 갑니다 (gamnida), go. After a consonant it takes 습니다: 먹습니다 (meokseumnida), eat. It is used in news, at work and in set phrases such as 감사합니다.', examples: '감사합니다.\nGamsahamnida. Thank you.' },
  { title: '에: where to, and when', rule: '에 follows a place you go to, or a time.', examples: '학교에 가요.\nHakgyoe gayo. I go to school.' },
  { title: '이 / 가: the subject', rule: '가 follows a word that ends in a vowel, and 이 follows one that ends in a consonant. With 좋아요 it says what you like.', examples: '고양이가 좋아요.\nGoyangiga joayo. I like cats.' }
];

const starterCache = new Map<Lang, { words: (WordData & { starter: true; n: number })[]; notes: { lang: Lang; title: string; rule: string; examples: string; starter: true; n: number }[] }>();
function starter(lang: Lang) {
  let s = starterCache.get(lang);
  if (!s) {
    const more = lang === 'ja' ? buildJa(kanaRomaji) : buildKo();
    const words = [...(lang === 'ja' ? JA_WORDS : KO_WORDS), ...more.words].map((w, n) => ({
      lang, text: w.text, reading: w.reading, meaning: w.meaning, tags: w.tags, starter: true as const, n,
      ...(w.alt ? { alt: w.alt } : {}), ...(w.example ? { example: w.example } : {}), ...(w.example_meaning ? { example_meaning: w.example_meaning } : {}), ...(w.note ? { note: w.note } : {})
    }));
    const notes = [...(lang === 'ja' ? JA_NOTES : KO_NOTES), ...more.notes].map((x, n) => ({ lang, ...x, starter: true as const, n }));
    s = { words, notes };
    starterCache.set(lang, s);
  }
  return s;
}
export const starterWords = (lang: Lang) => starter(lang).words;
export const starterNotes = (lang: Lang) => starter(lang).notes;

/** What the first release held. Those may have been left out on purpose, so they are never offered again as new. */
export const BASE_COUNTS: Record<Lang, { words: number; notes: number }> = {
  ja: { words: JA_WORDS.length, notes: JA_NOTES.length },
  ko: { words: KO_WORDS.length, notes: KO_NOTES.length }
};
const lc = (s: string) => s.trim().toLowerCase();

/** Starter words added after she last took the starter set, and that she does not have yet.
 *  `offered` is how many she was offered; unknown means the first release, if she has any of its words. */
export function newStarterWords(lang: Lang, haveTexts: string[], offered: number | undefined) {
  const have = new Set(haveTexts.map(lc));
  const all = starterWords(lang);
  let from = offered;
  if (from === undefined) {
    if (!all.slice(0, BASE_COUNTS[lang].words).some((w) => have.has(lc(w.text)))) return [];
    from = BASE_COUNTS[lang].words;
  }
  return all.filter((w) => w.n >= from && !have.has(lc(w.text)));
}

export function newStarterNotes(lang: Lang, haveTitles: string[], offered: number | undefined) {
  const have = new Set(haveTitles.map(lc));
  const all = starterNotes(lang);
  let from = offered;
  if (from === undefined) {
    if (!all.slice(0, BASE_COUNTS[lang].notes).some((n) => have.has(lc(n.title)))) return [];
    from = BASE_COUNTS[lang].notes;
  }
  return all.filter((n) => n.n >= from && !have.has(lc(n.title)));
}
