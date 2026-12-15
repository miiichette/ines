import { describe, expect, it } from 'vitest';
import {
  INTERVALS, allGlyphs, answerPatch, buildSession, composeSyllable, drawQueue, findWord, glyphsOf, guessLang, isReady, kanaRomaji, nextState,
  BASE_COUNTS, newStarterNotes, newStarterWords, pickVoice, readyCounts, scriptInfo, starterNotes, starterWords, syllableRomaji, toKatakana, wordMatches, type WordRow
} from '../src/lib/core/lang';
import { validate } from '../src/lib/core/schemas';
import { NOTE_GROUPS, WORD_GROUPS, groupRows, noteGroup, wordGroup } from '../src/lib/core/langgroups';

const count = (id: 'hiragana' | 'katakana' | 'hangul', g: string) => glyphsOf(scriptInfo(id).groups.find((x) => x.id === g)!).length;

describe('the kana charts', () => {
  it('have the right number of characters in each part', () => {
    for (const id of ['hiragana', 'katakana'] as const) {
      expect(count(id, 'basic')).toBe(46);
      expect(count(id, 'marks')).toBe(25);
      expect(count(id, 'combined')).toBe(33);
    }
  });
  it('derive katakana from hiragana by code point', () => {
    expect(toKatakana('あしんをゃぢ')).toBe('アシンヲャヂ');
    const h = glyphsOf(scriptInfo('hiragana').groups[0]!);
    const k = glyphsOf(scriptInfo('katakana').groups[0]!);
    expect(k.map((x) => x.r)).toEqual(h.map((x) => x.r));
    expect(k.map((x) => x.c).join('')).toBe(toKatakana(h.map((x) => x.c).join('')));
    expect(k[0]!.c).toBe('ア');
    expect(k.at(-1)!.c).toBe('ン');
  });
  it('spell the basic sounds the way Hepburn does', () => {
    const r = Object.fromEntries(glyphsOf(scriptInfo('hiragana').groups[0]!).map((g) => [g.c, g.r]));
    expect(r['し']).toBe('shi'); expect(r['ち']).toBe('chi'); expect(r['つ']).toBe('tsu'); expect(r['ふ']).toBe('fu'); expect(r['を']).toBe('o'); expect(r['ん']).toBe('n');
    // を and お are both spelled "o", so 46 characters have 45 different spellings
    expect(new Set(Object.values(r)).size).toBe(45);
  });
  it('keep the blank cells where a sound does not exist, so columns line up', () => {
    const rows = scriptInfo('hiragana').groups[0]!.rows;
    expect(rows.every((x) => x.length === 5)).toBe(true);
    expect(rows[7]!.map((g) => g?.c ?? null)).toEqual(['や', null, 'ゆ', null, 'よ']);
    expect(rows[9]!.map((g) => g?.c ?? null)).toEqual(['わ', null, null, null, 'を']);
  });
  it('list each character once in allGlyphs', () => {
    const a = allGlyphs('hiragana');
    expect(new Set(a.map((g) => g.c)).size).toBe(a.length);
    expect(a.length).toBe(46 + 25 + 33);
  });
});

describe('the Hangul chart', () => {
  it('has 14 consonants, 10 vowels and 140 plain syllables', () => {
    expect(count('hangul', 'consonants')).toBe(14);
    expect(count('hangul', 'vowels')).toBe(10);
    expect(count('hangul', 'more')).toBe(5 + 11);
    const syl = scriptInfo('hangul').groups.filter((g) => g.id.startsWith('syl-'));
    expect(syl.length).toBe(14);
    expect(syl.reduce((n, g) => n + glyphsOf(g).length, 0)).toBe(140);
  });
  it('composes every syllable exactly as Unicode does from the two letters', () => {
    const lead = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
    const vowel = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
    lead.forEach((l, i) => vowel.forEach((v, j) => {
      const viaJamo = String.fromCharCode(0x1100 + i, 0x1161 + j).normalize('NFC');
      expect(composeSyllable(l, v), `${l}${v}`).toBe(viaJamo);
    }));
  });
  it('knows a few syllables and how they are spelled', () => {
    expect(composeSyllable('ㄱ', 'ㅏ')).toBe('가');
    expect(composeSyllable('ㅎ', 'ㅣ')).toBe('히');
    expect(composeSyllable('ㅇ', 'ㅡ')).toBe('으');
    expect(composeSyllable('ㅅ', 'ㅓ')).toBe('서');
    expect(syllableRomaji('ㅅ', 'ㅓ')).toBe('seo');
    expect(syllableRomaji('ㅅ', 'ㅣ')).toBe('si');
    expect(syllableRomaji('ㅊ', 'ㅣ')).toBe('chi');
    expect(syllableRomaji('ㅇ', 'ㅡ')).toBe('eu');
    expect(syllableRomaji('ㅇ', 'ㅏ')).toBe('a');
    expect(() => composeSyllable('a', 'ㅏ')).toThrow();
  });
});

describe('kana to romaji', () => {
  it('reads plain words, doubled sounds, combined sounds and long vowels', () => {
    expect(kanaRomaji('さくら')).toBe('sakura');
    expect(kanaRomaji('きって')).toBe('kitte');
    expect(kanaRomaji('まっちゃ')).toBe('matcha');
    expect(kanaRomaji('きょう')).toBe('kyō');
    expect(kanaRomaji('とうきょう')).toBe('tōkyō');
    expect(kanaRomaji('コーヒー')).toBe('kōhī');
    expect(kanaRomaji('ありがとう')).toBe('arigatō');
    expect(kanaRomaji('しんぶん')).toBe('shinbun');
    expect(kanaRomaji('ほんや')).toBe("hon'ya");
    expect(kanaRomaji('おいしい')).toBe('oishii');
  });
  it('is the same for hiragana and katakana', () => {
    expect(kanaRomaji('テレビ')).toBe(kanaRomaji('てれび'));
  });
});

describe('the starter set', () => {
  const ja = starterWords('ja');
  const ko = starterWords('ko');
  it('has a few dozen of each, without repeats', () => {
    expect(ja.length).toBeGreaterThanOrEqual(40);
    expect(ko.length).toBeGreaterThanOrEqual(40);
    expect(new Set(ja.map((w) => w.text)).size).toBe(ja.length);
    expect(new Set(ko.map((w) => w.text)).size).toBe(ko.length);
  });
  it('is valid data that the app will accept, marked as starter and in order', () => {
    for (const w of [...ja, ...ko]) { expect(() => validate('word', w), w.text).not.toThrow(); expect(w.starter).toBe(true); }
    expect(ja.map((w) => w.n)).toEqual(ja.map((_, i) => i));
    for (const l of ['ja', 'ko'] as const) for (const n of starterNotes(l)) expect(() => validate('langnote', n), n.title).not.toThrow();
  });
  it('gives every Japanese reading as the romaji of its own kana', () => {
    // は, へ and を are read wa, e and o when they are particles; a long vowel can also be two words (いちど おねがい)
    const fold = (s: string) => s.replace(/[\s']/g, '').replace(/ā/g, 'aa').replace(/ī/g, 'ii').replace(/ū/g, 'uu').replace(/ē/g, 'ee').replace(/ō/g, 'oo');
    const particles = (s: string) => s.replace(/は/g, 'わ').replace(/へ/g, 'え').replace(/を/g, 'お');
    const bad: string[] = [];
    for (const w of ja) {
      const got = fold(w.reading!);
      if (got !== fold(kanaRomaji(w.text)) && got !== fold(kanaRomaji(particles(w.text)))) bad.push(`${w.text}: ${w.reading}`);
    }
    expect(bad).toEqual([]);
    expect(ja.find((w) => w.text === 'こんにちは')!.reading).toBe('konnichiwa');
    expect(ja.find((w) => w.text === 'こんばんは')!.reading).toBe('konbanwa');
  });
  it('keeps the first words in their old places and adds the new ones after them', () => {
    expect(ja.slice(0, 2).map((w) => w.text)).toEqual(['こんにちは', 'おはよう']);
    expect(ko[0].text).toBe('안녕하세요');
    expect(ja.map((w) => w.n)).toEqual(ja.map((_, i) => i));
    expect(ko.map((w) => w.n)).toEqual(ko.map((_, i) => i));
    expect(ja.length).toBeGreaterThan(300);
    expect(ko.length).toBeGreaterThan(300);
  });
  it('is a real beginner course: more than 40 rules in each language, with sentences to read', () => {
    for (const l of ['ja', 'ko'] as const) {
      const notes = starterNotes(l);
      expect(notes.length, l).toBeGreaterThanOrEqual(40);
      expect(new Set(notes.map((n) => n.title)).size, l).toBe(notes.length);
      expect(notes.map((n) => n.n)).toEqual(notes.map((_, i) => i));
    }
  });
  it('keeps every field inside what the app accepts', () => {
    for (const w of [...ja, ...ko]) {
      expect(w.text.length, w.text).toBeLessThanOrEqual(200);
      expect(w.meaning.length, w.text).toBeLessThanOrEqual(500);
      expect((w.example ?? '').length, w.text).toBeLessThanOrEqual(500);
      expect((w.note ?? '').length, w.text).toBeLessThanOrEqual(2000);
      expect((w.tags ?? []).length, w.text).toBeLessThanOrEqual(12);
      for (const t of w.tags ?? []) expect(t.length, w.text).toBeLessThanOrEqual(40);
      expect(w.text.trim(), w.text).toBe(w.text);
      expect(w.meaning.trim().length, w.text).toBeGreaterThan(0);
    }
    for (const l of ['ja', 'ko'] as const) for (const n of starterNotes(l)) {
      expect(n.rule.length, n.title).toBeLessThanOrEqual(3000);
      expect(n.examples.length, n.title).toBeLessThanOrEqual(4000);
      expect(n.title.length, n.title).toBeLessThanOrEqual(200);
    }
  });
  it('gives every example sentence a reading and a meaning', () => {
    for (const w of [...ja, ...ko]) {
      if (!w.example) continue;
      expect(w.example.includes('\n'), w.text).toBe(true);
      expect((w.example_meaning ?? '').length, w.text).toBeGreaterThan(0);
    }
  });
  it('writes the Japanese words in kana and keeps the kanji in its own field', () => {
    for (const w of ja) expect(/[一-鿿]/.test(w.text), w.text).toBe(false);
    expect(ja.find((w) => w.text === 'みず')!.alt).toBe('水');
  });
  it('writes the Korean words in Hangul with a Latin reading', () => {
    for (const w of ko) {
      expect(/^[가-힣 ]+$/.test(w.text), w.text).toBe(true);
      expect(/^[a-z ]+$/.test(w.reading!), w.reading).toBe(true);
    }
  });
  it('has grammar notes with examples', () => {
    expect(starterNotes('ja').length).toBeGreaterThanOrEqual(5);
    expect(starterNotes('ko').length).toBeGreaterThanOrEqual(5);
    for (const l of ['ja', 'ko'] as const) for (const n of starterNotes(l)) { expect(n.rule.length).toBeGreaterThan(10); expect(n.examples.length).toBeGreaterThan(10); }
  });
});

describe('the review schedule', () => {
  const today = '2026-12-15';
  it('moves a word along when it was known and back to the start when it was not', () => {
    expect(nextState(null, 'knew', today)).toEqual({ box: 1, due: '2026-12-18' });
    expect(nextState(1, 'knew', today)).toEqual({ box: 2, due: '2026-12-22' });
    expect(nextState(4, 'knew', today)).toEqual({ box: 5, due: '2027-02-13' });
    expect(nextState(5, 'knew', today)).toEqual({ box: 5, due: '2027-02-13' });
    expect(nextState(4, 'not', today)).toEqual({ box: 0, due: '2026-12-16' });
    expect(nextState(null, 'not', today)).toEqual({ box: 0, due: '2026-12-16' });
  });
  it('keeps the step on "almost" and brings the word back sooner', () => {
    expect(nextState(0, 'almost', today)).toEqual({ box: 0, due: '2026-12-16' });
    expect(nextState(2, 'almost', today)).toEqual({ box: 2, due: '2026-12-19' });
    expect(nextState(3, 'almost', today)).toEqual({ box: 3, due: '2026-12-22' });
    expect(nextState(null, 'almost', today)).toEqual({ box: 0, due: '2026-12-16' });
  });
  it('never gives an interval shorter than a day', () => {
    for (const b of [null, 0, 1, 2, 3, 4, 5]) for (const g of ['knew', 'almost', 'not'] as const) expect(nextState(b, g, today).due > today).toBe(true);
    expect(INTERVALS).toEqual([1, 3, 7, 14, 30, 60]);
  });
  it('counts what was seen and when', () => {
    const w: WordRow['data'] = { lang: 'ja', text: 'あ', meaning: 'x', seen: 2 };
    expect(answerPatch(w, 'knew', today)).toEqual({ box: 1, due: '2026-12-18', last: today, seen: 3 });
    expect(answerPatch({ ...w, seen: undefined }, 'not', today).seen).toBe(1);
  });
  const row = (id: string, o: Partial<WordRow['data']> = {}, created = '2026-01-01T00:00:00.000Z'): WordRow => ({ id, created_at: created, data: { lang: 'ja', text: id, meaning: id, ...o } });
  it('says what is ready: new words, and words whose day has come, never paused ones', () => {
    expect(isReady(row('a').data, today)).toBe(true);
    expect(isReady(row('a', { box: 2, due: '2026-12-15' }).data, today)).toBe(true);
    expect(isReady(row('a', { box: 2, due: '2026-12-16' }).data, today)).toBe(false);
    expect(isReady(row('a', { box: 2, due: '2026-01-01' }).data, today)).toBe(true);
    expect(isReady(row('a', { paused: true }).data, today)).toBe(false);
    const words = [row('n1'), row('n2'), row('d1', { box: 1, due: '2026-12-10' }), row('x', { box: 1, due: '2027-01-01' }), row('p', { paused: true })];
    expect(readyCounts(words, today)).toEqual({ due: 1, fresh: 2, total: 5 });
  });
  it('builds a session: ready words first, oldest day first, then a few new ones', () => {
    const words = [
      row('new1', {}, '2026-01-01T00:00:01.000Z'), row('new2', {}, '2026-01-01T00:00:02.000Z'), row('new3', {}, '2026-01-01T00:00:03.000Z'),
      row('late', { box: 1, due: '2026-12-01' }), row('early', { box: 2, due: '2026-11-01' }), row('wait', { box: 1, due: '2027-01-01' })
    ];
    expect(buildSession(words, today, 10, 2)).toEqual(['early', 'late', 'new1', 'new2']);
    expect(buildSession(words, today, 10, 0)).toEqual(['early', 'late']);
    expect(buildSession(words, today, 3, 5)).toEqual(['early', 'late', 'new1']);
    expect(buildSession(words, today, 1, 5)).toEqual(['early']);
  });
  it('keeps the starter order for new words made in the same instant', () => {
    const same = '2026-01-01T00:00:00.000Z';
    const words = [row('c', { n: 2 }, same), row('a', { n: 0 }, same), row('b', { n: 1 }, same)];
    expect(buildSession(words, today, 10, 5)).toEqual(['a', 'b', 'c']);
  });
});

describe('finding and matching words', () => {
  const w: WordRow = { id: '1', data: { lang: 'ko', text: '물', reading: 'mul', meaning: 'water', tags: ['noun'] } };
  it('finds a word that is already there, in the same language only', () => {
    expect(findWord([w], 'ko', ' 물 ')?.id).toBe('1');
    expect(findWord([w], 'ja', '물')).toBeUndefined();
  });
  it('matches the word, its reading, its meaning and its tags', () => {
    expect(wordMatches(w.data, '')).toBe(true);
    expect(wordMatches(w.data, 'MUL')).toBe(true);
    expect(wordMatches(w.data, 'wat')).toBe(true);
    expect(wordMatches(w.data, 'noun')).toBe(true);
    expect(wordMatches(w.data, 'cat')).toBe(false);
  });
});

describe('practice order and voices', () => {
  it('draws without repeats and never more than there are', () => {
    let s = 7;
    const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const pool = ['a', 'b', 'c', 'd', 'e'];
    const q = drawQueue(pool, () => 1, 10, rand);
    expect(q.length).toBe(5);
    expect(new Set(q).size).toBe(5);
    expect(drawQueue(pool, () => 1, 3, rand).length).toBe(3);
    expect(drawQueue([], () => 1, 3, rand)).toEqual([]);
  });
  it('puts shaky characters first more often', () => {
    let s = 11;
    const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const pool = Array.from({ length: 20 }, (_, i) => i);
    let firstShaky = 0;
    for (let i = 0; i < 600; i++) if (drawQueue(pool, (x) => (x === 0 ? 3 : 1), 1, rand)[0] === 0) firstShaky++;
    // 3 / 22 is about 13.6 percent; a plain draw would give 5 percent
    expect(firstShaky).toBeGreaterThan(600 * 0.09);
    expect(firstShaky).toBeLessThan(600 * 0.2);
  });
  it('picks a voice for the language, preferring one on the device, or none', () => {
    const v = [{ lang: 'en-US' }, { lang: 'ja-JP', localService: false, name: 'online' }, { lang: 'ja_JP', localService: true, name: 'local' }, { lang: 'ko-KR' }];
    expect((pickVoice(v, 'ja') as any).name).toBe('local');
    expect(pickVoice(v, 'ko')?.lang).toBe('ko-KR');
    expect(pickVoice([{ lang: 'en-US' }], 'ja')).toBeNull();
    expect(pickVoice([], 'ko')).toBeNull();
  });
});

describe('guessing the language of a Library item', () => {
  it('uses the kind and the tags, and otherwise the language she used last', () => {
    expect(guessLang('anime', [], 'ko')).toBe('ja');
    expect(guessLang('manga', undefined, 'ko')).toBe('ja');
    expect(guessLang('series', ['K-Drama'], 'ja')).toBe('ko');
    expect(guessLang('book', ['korean'], 'ja')).toBe('ko');
    expect(guessLang('book', [], 'ko')).toBe('ko');
    expect(guessLang('film', ['japanese'], 'ko')).toBe('ja');
  });
});

describe('new starter content for someone who has the first set', () => {
  it('offers only what came after, never what she may have left out', () => {
    const base = BASE_COUNTS.ja;
    const all = starterWords('ja');
    // she took the first set and deleted one word on purpose
    const have = all.slice(1, base.words).map((w) => w.text);
    const fresh = newStarterWords('ja', have, undefined);
    expect(fresh.length).toBe(all.length - base.words);
    expect(fresh.every((w) => w.n >= base.words)).toBe(true);
    expect(fresh.some((w) => w.text === all[0].text)).toBe(false);
  });
  it('offers nothing to someone who never took the starter set', () => {
    expect(newStarterWords('ko', ['my own word'], undefined)).toEqual([]);
    expect(newStarterNotes('ko', [], undefined)).toEqual([]);
  });
  it('offers nothing once she has been offered the whole current set', () => {
    expect(newStarterWords('ja', [], starterWords('ja').length)).toEqual([]);
    expect(newStarterNotes('ko', [], starterNotes('ko').length)).toEqual([]);
  });
  it('does not offer a word she already has, however she typed it', () => {
    const w = starterWords('ko')[BASE_COUNTS.ko.words + 3];
    const fresh = newStarterWords('ko', [starterWords('ko')[0].text, ` ${w.text.toUpperCase()} `], BASE_COUNTS.ko.words);
    expect(fresh.some((x) => x.text === w.text)).toBe(false);
  });
  it('offers new patterns the same way', () => {
    const have = starterNotes('ja').slice(0, BASE_COUNTS.ja.notes).map((n) => n.title);
    expect(newStarterNotes('ja', have, undefined).length).toBe(starterNotes('ja').length - BASE_COUNTS.ja.notes);
  });
});

describe('the groups', () => {
  it('puts every starter word and rule in a topic, never in "mine"', () => {
    for (const l of ['ja', 'ko'] as const) {
      for (const w of starterWords(l)) expect(wordGroup(w.tags), `${l} ${w.text}`).not.toBe('mine');
      for (const n of starterNotes(l)) expect(noteGroup(n.title), `${l} ${n.title}`).not.toBe('mine');
    }
  });
  it('only uses groups that exist, and fills every group in at least one language', () => {
    const wordIds = new Set(WORD_GROUPS.map((g) => g.id));
    const noteIds = new Set(NOTE_GROUPS.map((g) => g.id));
    const usedW = new Set<string>(); const usedN = new Set<string>();
    for (const l of ['ja', 'ko'] as const) {
      for (const w of starterWords(l)) { expect(wordIds.has(wordGroup(w.tags)), w.text).toBe(true); usedW.add(wordGroup(w.tags)); }
      for (const n of starterNotes(l)) { expect(noteIds.has(noteGroup(n.title)), n.title).toBe(true); usedN.add(noteGroup(n.title)); }
    }
    for (const g of WORD_GROUPS) if (g.id !== 'mine') expect(usedW.has(g.id), g.name).toBe(true);
    for (const g of NOTE_GROUPS) if (g.id !== 'mine') expect(usedN.has(g.id), g.name).toBe(true);
  });
  it('keeps a word she wrote herself in "My words" unless a tag says otherwise', () => {
    expect(wordGroup(undefined)).toBe('mine');
    expect(wordGroup([])).toBe('mine');
    expect(wordGroup(['anime', 'favourite'])).toBe('mine');
    expect(wordGroup(['Verb'])).toBe('verbs');
    expect(noteGroup('Something I wrote')).toBe('mine');
  });
  it('sorts rows into groups in the groups’ order, keeping each group’s own order and leaving out empty ones', () => {
    const rows = [{ id: 'a', g: 'verbs' }, { id: 'b', g: 'phrases' }, { id: 'c', g: 'verbs' }, { id: 'd', g: 'mine' }];
    const out = groupRows(rows, WORD_GROUPS, (r) => r.g);
    expect(out.map((g) => g.id)).toEqual(['mine', 'phrases', 'verbs']);
    expect(out[2].rows.map((r) => r.id)).toEqual(['a', 'c']);
  });
  it('gives every group a few rows rather than one big group', () => {
    const counts = new Map<string, number>();
    for (const w of starterWords('ja')) counts.set(wordGroup(w.tags), (counts.get(wordGroup(w.tags)) ?? 0) + 1);
    expect(Math.max(...counts.values())).toBeLessThan(160);
  });
});
