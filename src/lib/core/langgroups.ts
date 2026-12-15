// Groups for the words and the grammar rules, so a long list can be opened one topic at a time.
//
// Words are grouped by the tags they carry (the starter words are tagged by topic). A word with none of those tags,
// such as one she added herself, is in "My words". Rules are grouped by title; a rule she wrote herself is in "My patterns".
// Nothing here is stored: it is worked out each time, so editing a tag moves a word at once.

export interface Group { id: string; name: string }

export const WORD_GROUPS: Group[] = [
  { id: 'mine', name: 'My words' },
  { id: 'phrases', name: 'Phrases and greetings' },
  { id: 'who', name: 'Who, what, where' },
  { id: 'numbers', name: 'Numbers and counting' },
  { id: 'time', name: 'Time' },
  { id: 'people', name: 'Family and people' },
  { id: 'verbs', name: 'Verbs' },
  { id: 'adjectives', name: 'Adjectives' },
  { id: 'food', name: 'Food and drink' },
  { id: 'places', name: 'Places and transport' },
  { id: 'things', name: 'Things and everyday life' },
  { id: 'nature', name: 'Body and nature' },
  { id: 'colours', name: 'Colours and directions' },
  { id: 'small', name: 'Small words' }
];

const has = (tags: string[], ...keys: string[]) => keys.some((k) => tags.includes(k));

/** The group a word belongs to, from its tags. The first match wins, in this order. */
export function wordGroup(tags: string[] | undefined): string {
  const t = (tags ?? []).map((x) => x.trim().toLowerCase());
  if (has(t, 'question', 'pronoun')) return 'who';
  if (has(t, 'greeting', 'phrase')) return 'phrases';
  if (has(t, 'number', 'counter')) return 'numbers';
  if (has(t, 'time')) return 'time';
  if (has(t, 'family', 'person')) return 'people';
  if (has(t, 'adjective', 'i-adjective', 'na-adjective')) return 'adjectives';
  if (has(t, 'verb', 'u-verb', 'ru-verb', 'ha-verb')) return 'verbs';
  if (has(t, 'food')) return 'food';
  if (has(t, 'place', 'transport')) return 'places';
  if (has(t, 'adverb', 'conjunction')) return 'small';
  if (has(t, 'body', 'nature')) return 'nature';
  if (has(t, 'color', 'direction')) return 'colours';
  if (has(t, 'thing', 'school', 'work', 'noun')) return 'things';
  return 'mine';
}

export const NOTE_GROUPS: Group[] = [
  { id: 'mine', name: 'My patterns' },
  { id: 'basics', name: "Sentence basics" },
  { id: 'particles', name: "Particles" },
  { id: 'verbs', name: "Verbs and tenses" },
  { id: 'irregular', name: "Irregular verbs" },
  { id: 'adjectives', name: "Adjectives and describing" },
  { id: 'asking', name: "Asking questions" },
  { id: 'wants', name: "Wants and requests" },
  { id: 'can', name: "Can, may and must" },
  { id: 'joining', name: "Joining sentences" },
  { id: 'numbers', name: "Numbers, time and dates" },
  { id: 'speech', name: "Politeness and speech" },
  { id: 'sounds', name: "Sounds" }
];

const NOTE_OF: Record<string, string> = {
  "X は Y です: X is Y": 'basics',
  "Is not, was, was not: じゃ ありません, でした": 'basics',
  "あります and います: there is": 'basics',
  "Where things are: うえ, した, なか": 'basics',
  "これ, それ, あれ, and この, その, あの": 'basics',
  "Leaving words out": 'basics',
  "Word order": 'basics',
  "이에요 / 예요: to be": 'basics',
  "이, 그, 저: this, that, that over there": 'basics',
  "있어요 and 없어요: to have, to be there": 'basics',
  "이/가 아니에요: is not": 'basics',
  "Word order and leaving words out": 'basics',
  "を: the thing the action is done to": 'particles',
  "に: where to, and when": 'particles',
  "は and が: the topic and the subject": 'particles',
  "も: also": 'particles',
  "の: of, and joining nouns": 'particles',
  "と: and, with": 'particles',
  "で: where it happens, and by what means": 'particles',
  "へ: towards": 'particles',
  "から and まで: from, until": 'particles',
  "Particles at a glance": 'particles',
  "은 / 는: the topic": 'particles',
  "을 / 를: the thing the action is done to": 'particles',
  "에: where to, and when": 'particles',
  "이 / 가: the subject": 'particles',
  "에서: where it happens, and from": 'particles',
  "도: also": 'particles',
  "와/과, 하고, (이)랑: and, with": 'particles',
  "의: of, and 제, 내: my": 'particles',
  "에게, 한테, 께: to a person": 'particles',
  "부터 and 까지: from, until": 'particles',
  "은/는 and 이/가: the topic and the subject": 'particles',
  "Polite verbs: ます": 'verbs',
  "Three kinds of verb": 'verbs',
  "ません, ました, ませんでした": 'verbs',
  "The て-form": 'verbs',
  "て います: doing, and being in a state": 'verbs',
  "The ない-form: the plain negative": 'verbs',
  "The た-form: the plain past": 'verbs',
  "ます-stem + に いきます: going to do": 'verbs',
  "The verb stem, and when to add 으": 'verbs',
  "-아요 / -어요: the polite present": 'verbs',
  "안 and 못: not, cannot": 'verbs',
  "-았어요 / -었어요: the past": 'verbs',
  "-(으)ㄹ 거예요: will, probably": 'verbs',
  "-(으)러 가요: going to do something": 'verbs',
  "하다 verbs": 'verbs',
  "ㅡ verbs: 쓰다 → 써요": 'irregular',
  "ㅂ verbs: 덥다 → 더워요": 'irregular',
  "ㄷ verbs: 듣다 → 들어요": 'irregular',
  "르 verbs: 모르다 → 몰라요": 'irregular',
  "ㄹ verbs: 살다 → 사세요": 'irregular',
  "い-adjectives: how they change": 'adjectives',
  "な-adjectives": 'adjectives',
  "Comparing: より, ほうが, いちばん": 'adjectives',
  "Describing a noun": 'adjectives',
  "Adjectives work like verbs": 'adjectives',
  "Colour adjectives that end in ㅎ": 'adjectives',
  "か: asking a question": 'asking',
  "Question words": 'asking',
  "が すきです: I like it": 'wants',
  "て ください: please do": 'wants',
  "たい: I want to": 'wants',
  "ましょう and ませんか: let’s, and would you like to": 'wants',
  "あげる, くれる, もらう: giving and receiving": 'wants',
  "-고 싶어요: I want to": 'wants',
  "-(으)세요: polite requests and respect": 'wants',
  "-아/어 주세요: please do it for me": 'wants',
  "-(으)ㄹ까요?: shall we, shall I": 'wants',
  "ない で ください and なければ なりません": 'can',
  "Can: ことが できます, and the potential form": 'can',
  "たことが あります: I have done it before": 'can',
  "て も いいです and て は いけません: may, must not": 'can',
  "でしょう and と おもいます: probably, I think": 'can',
  "-(으)ㄹ 수 있어요 / 없어요: can, cannot": 'can',
  "-아/어도 돼요, -(으)면 안 돼요: may, must not": 'can',
  "-아/어야 해요: must, have to": 'can',
  "-죠?: right? isn’t it?": 'can',
  "から and が: because, but": 'joining',
  "-(으)면: if, when": 'joining',
  "-고: and, and then": 'joining',
  "-아서 / -어서: because, and then": 'joining',
  "-(으)니까: because": 'joining',
  "-(으)ㄹ 때: when": 'joining',
  "Telling the time": 'numbers',
  "Days, months and dates": 'numbers',
  "Numbers above ten, and counters": 'numbers',
  "Two sets of numbers": 'numbers',
  "Counting things": 'numbers',
  "Dates and months": 'numbers',
  "ね and よ: at the end of a sentence": 'speech',
  "Plain (casual) speech": 'speech',
  "さん, くん, ちゃん: how to name people": 'speech',
  "お and ご: polite prefixes": 'speech',
  "요: the polite ending": 'speech',
  "-ㅂ니다 / -습니다: the formal ending": 'speech',
  "Casual speech (반말)": 'speech',
  "Honorifics": 'speech',
  "Sounds that change the word": 'sounds',
  "Why 합니다 is read hamnida": 'sounds',
};

/** The group a rule belongs to, from its title. */
export const noteGroup = (title: string): string => NOTE_OF[title.trim()] ?? 'mine';

/** Rows sorted into their groups, in the groups' order, leaving out the empty ones. Each group keeps the rows' own order. */
export function groupRows<T>(rows: T[], groups: Group[], idOf: (row: T) => string): { id: string; name: string; rows: T[] }[] {
  const by = new Map<string, T[]>();
  for (const r of rows) { const id = idOf(r); const list = by.get(id); if (list) list.push(r); else by.set(id, [r]); }
  return groups.filter((g) => by.has(g.id)).map((g) => ({ id: g.id, name: g.name, rows: by.get(g.id)! }));
}
