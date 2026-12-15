// Plain-words help for reading a birth chart.
//
// These are traditional, widely shared keywords, written for this app as one reasonable set. Astrologers disagree on some of them,
// and none of it is fact or prediction: it is a symbolic vocabulary for reflection. A line is built from three short lists
// (the planet, the sign, the house), so nothing here is a long reading.
import { SIGNS, degText } from './stars';

/** How a planet or point begins a sentence ("Your feelings and need for comfort show up ..."). */
export const BODY_LEAD: Record<string, string> = {
  Sun: 'Your core self shows up',
  Moon: 'Your feelings and need for comfort show up',
  Mercury: 'The way you think and talk shows up',
  Venus: 'What you love and value shows up',
  Mars: 'Your drive and anger show up',
  Jupiter: 'Your growth and optimism show up',
  Saturn: 'Your sense of structure and responsibility shows up',
  Uranus: 'Your need for change and freedom shows up',
  Neptune: 'Your imagination and intuition show up',
  Pluto: 'Deep change and power show up',
  Ascendant: 'How you come across shows up',
  Midheaven: 'Your public side and direction show up'
};

/** The same, short, for the middle of a sentence ("your core self and your feelings get along easily"). */
export const BODY_SHORT: Record<string, string> = {
  Sun: 'your core self',
  Moon: 'your feelings',
  Mercury: 'your thinking',
  Venus: 'your love and values',
  Mars: 'your drive',
  Jupiter: 'your growth',
  Saturn: 'your sense of structure',
  Uranus: 'your need for change',
  Neptune: 'your imagination',
  Pluto: 'your deep change',
  Ascendant: 'how you come across',
  Midheaven: 'your public side'
};

/** What a planet is about, in one line, for the "how to read this" and the long list. */
export const BODY_ABOUT: Record<string, string> = {
  Sun: 'your core self and what you came to express',
  Moon: 'feelings, comfort, what you need to feel safe',
  Mercury: 'thinking, talking and learning',
  Venus: 'love, beauty and what you value',
  Mars: 'drive, desire and anger',
  Jupiter: 'growth, optimism and what you believe in',
  Saturn: 'structure, limits and responsibility',
  Uranus: 'change, surprise and freedom',
  Neptune: 'imagination, dreams and intuition',
  Pluto: 'deep change, power and what is hidden',
  Ascendant: 'the first impression you give, and how you begin things',
  Midheaven: 'your public side, direction and reputation'
};

/** How a sign colours whatever is in it, as a phrase that follows "shows up". */
export const SIGN_HOW: string[] = [
  'boldly and directly',
  'steadily and patiently, with a love of comfort',
  'with curiosity and talk, quickly and changeably',
  'protectively and sensitively',
  'warmly and proudly, wanting to be seen',
  'carefully and practically, noticing detail',
  'gracefully, looking for balance and harmony',
  'intensely and privately, going deep',
  'freely and honestly, searching for meaning',
  'seriously and with discipline, aiming high',
  'independently and originally, thinking of the group',
  'gently and dreamily, soaking up what is around'
];

/** The part of life a house is about, as a phrase that follows the sign ("..., in everyday life and learning"). Index 0 is the 1st house. */
export const HOUSE_WHERE: string[] = [
  'in how you present yourself and start things',
  'in money, belongings and what you value',
  'in everyday life, learning and short trips',
  'at home, with family and your roots',
  'in play, romance and creativity',
  'in daily routines and work habits',
  'in close one-to-one partnerships',
  'in shared resources, intimacy and deep change',
  'in travel, beliefs and big questions',
  'in career, public life and reputation',
  'in friends, groups and hopes for the future',
  'in rest, solitude and what you keep private'
];

export const ASPECT_PHRASE: Record<string, string> = {
  conjunction: 'blend together and act as one',
  sextile: 'support each other when you make an effort',
  square: 'pull against each other, a tension that pushes you to act',
  trine: 'get along easily',
  opposition: 'sit across from each other, a balancing act between two sides'
};

export function ordinal(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const signIndex = (lon: number) => degText(lon).sign;

/** One sentence for a point: what it is about, how its sign colours it, and where in life (if the houses are known). */
export function placementLine(body: string, lon: number, house: number | null): string {
  const how = SIGN_HOW[signIndex(lon)]!;
  const where = house && house >= 1 && house <= 12 ? `, ${HOUSE_WHERE[house - 1]}` : '';
  const lead = BODY_LEAD[body] ?? `${body} shows up`;
  return `${lead} ${how}${where}.`;
}

/** One sentence for an aspect between two points of the same chart. */
export function aspectLine(a: string, b: string, id: string): string {
  const phrase = ASPECT_PHRASE[id];
  if (!phrase) return '';
  const sa = BODY_SHORT[a] ?? a;
  const sb = BODY_SHORT[b] ?? b;
  return `${cap(sa)} and ${sb} ${phrase}.`;
}

type P = { body: string; lon: number; retro: boolean; house: number | null };

/** The Sun, the Moon and the Rising sign, the three to read first. The Rising sign is left out if the Ascendant is not known. */
export function bigThree(points: P[]): { body: string; label: string; sign: string; deg: string; text: string }[] {
  const out: { body: string; label: string; sign: string; deg: string; text: string }[] = [];
  for (const [body, label] of [['Sun', 'Sun'], ['Moon', 'Moon'], ['Ascendant', 'Rising']] as const) {
    const p = points.find((x) => x.body === body);
    if (!p) continue;
    out.push({ body, label, sign: SIGNS[signIndex(p.lon)]!, deg: degText(p.lon).text, text: placementLine(body, p.lon, p.house) });
  }
  return out;
}

type A = { a: string; b: string; name: string; orb: number };

/** A ready-made prompt to paste into Claude. It has the placements only: no name, no date, no time and no place of birth. */
export function chartPrompt(points: P[], aspects: A[], timeKnown: boolean, hasAngles: boolean): string {
  const lines: string[] = [];
  lines.push('I am a complete beginner at reading birth charts. Please explain the chart below in plain, gentle language.');
  lines.push('Treat astrology as a symbolic vocabulary for reflection, not as fact or prediction. Do not tell me what will happen to me.');
  lines.push('Start with the Sun, the Moon and the Rising sign, then the rest. Explain every astrology word you use the first time you use it.');
  lines.push('');
  lines.push(hasAngles ? 'Houses are whole-sign houses.' : 'Houses are not known.');
  if (!timeKnown) lines.push('The birth time is not known, so the Moon is approximate and there is no Rising sign.');
  lines.push('');
  lines.push('Placements:');
  for (const p of points) {
    const t = degText(p.lon);
    lines.push(`- ${p.body}: ${SIGNS[t.sign]} ${t.text}${p.retro ? ' (moving backwards)' : ''}${p.house ? `, ${ordinal(p.house)} house` : ''}`);
  }
  if (aspects.length) {
    lines.push('');
    lines.push('Aspects (the closest first):');
    for (const a of aspects) lines.push(`- ${a.a} ${a.name.toLowerCase()} ${a.b}`);
  }
  lines.push('');
  lines.push('Please tell me: the main themes of this chart, where two parts of it pull against each other and how that might feel in daily life, and one question I could reflect on.');
  return lines.join('\n');
}
