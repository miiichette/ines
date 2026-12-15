import { describe, expect, it } from 'vitest';
import { ASPECTS, BODIES, SIGNS, lonFrom } from '../src/lib/core/stars';
import {
  ASPECT_PHRASE, BODY_ABOUT, BODY_LEAD, BODY_SHORT, HOUSE_WHERE, SIGN_HOW, aspectLine, bigThree, chartPrompt, ordinal, placementLine
} from '../src/lib/core/astrology';

const P = (body: string, sign: number, deg: number, house: number | null, retro = false) => ({ body, lon: lonFrom(sign, deg), retro, house });

describe('the word lists', () => {
  it('cover every planet, every sign, every house and every aspect', () => {
    for (const b of [...BODIES, 'Ascendant', 'Midheaven']) { expect(BODY_LEAD[b], b).toBeTruthy(); expect(BODY_SHORT[b], b).toBeTruthy(); expect(BODY_ABOUT[b], b).toBeTruthy(); }
    expect(SIGN_HOW).toHaveLength(12);
    expect(HOUSE_WHERE).toHaveLength(12);
    for (const a of ASPECTS) expect(ASPECT_PHRASE[a.id], a.id).toBeTruthy();
  });
  it('are short, plain and distinct', () => {
    for (const s of [...SIGN_HOW, ...HOUSE_WHERE, ...Object.values(BODY_LEAD), ...Object.values(BODY_SHORT), ...Object.values(BODY_ABOUT), ...Object.values(ASPECT_PHRASE)]) {
      expect(s.length).toBeGreaterThan(5);
      expect(s.length).toBeLessThan(90);
      expect(s).toBe(s.trim());
      expect(/[.!?]$/.test(s), s).toBe(false);
    }
    expect(new Set(SIGN_HOW).size).toBe(12);
    expect(new Set(HOUSE_WHERE).size).toBe(12);
  });
  it('makes no prediction: no "will", no "you are going to"', () => {
    for (const s of [...SIGN_HOW, ...HOUSE_WHERE, ...Object.values(BODY_LEAD), ...Object.values(ASPECT_PHRASE)]) expect(/\b(will|going to|destiny|fate)\b/i.test(s), s).toBe(false);
  });
});

describe('ordinal', () => {
  it('writes 1st to 12th', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th']);
  });
});

describe('placementLine', () => {
  it('builds a sentence from the planet, the sign and the house', () => {
    expect(placementLine('Moon', lonFrom(2, 10), 3)).toBe('Your feelings and need for comfort show up with curiosity and talk, quickly and changeably, in everyday life, learning and short trips.');
  });
  it('leaves the house out when the houses are not known', () => {
    expect(placementLine('Sun', lonFrom(0, 5), null)).toBe('Your core self shows up boldly and directly.');
  });
  it('uses the sign the degree is in, also at the edges', () => {
    expect(placementLine('Sun', lonFrom(0, 29, 59.9), null)).toContain('steadily') // 29°59.9′ rounds up to 30°00′, which is the next sign;
    expect(placementLine('Sun', 359.99, null)).toContain('gently and dreamily');
    expect(placementLine('Sun', 0, null)).toContain('boldly');
  });
  it('still says something for a point typed by hand', () => {
    expect(placementLine('Chiron', lonFrom(5, 1), 12)).toBe('Chiron shows up carefully and practically, noticing detail, in rest, solitude and what you keep private.');
  });
  it('always makes a whole sentence for every planet, sign and house', () => {
    for (const b of [...BODIES, 'Ascendant', 'Midheaven']) for (let s = 0; s < 12; s++) for (const h of [null, ...Array.from({ length: 12 }, (_, i) => i + 1)]) {
      const t = placementLine(b, lonFrom(s, 10), h);
      expect(t.endsWith('.'), t).toBe(true);
      expect(t.includes('undefined'), t).toBe(false);
      expect(t.length).toBeLessThan(260);
    }
  });
});

describe('aspectLine', () => {
  it('explains an aspect in plain words', () => {
    expect(aspectLine('Sun', 'Moon', 'trine')).toBe('Your core self and your feelings get along easily.');
    expect(aspectLine('Mars', 'Saturn', 'square')).toBe('Your drive and your sense of structure pull against each other, a tension that pushes you to act.');
  });
  it('says nothing for an aspect it does not know, and copes with a typed point', () => {
    expect(aspectLine('Sun', 'Moon', 'quincunx')).toBe('');
    expect(aspectLine('Chiron', 'Sun', 'conjunction')).toBe('Chiron and your core self blend together and act as one.');
  });
});

describe('bigThree', () => {
  it('gives the Sun, the Moon and the Rising sign, in that order', () => {
    const out = bigThree([P('Moon', 11, 15, 6), P('Sun', 2, 24, 9), P('Ascendant', 6, 3, null), P('Mars', 0, 1, 7)]);
    expect(out.map((x) => `${x.label} ${x.sign}`)).toEqual(['Sun Gemini', 'Moon Pisces', 'Rising Libra']);
    expect(out[0]!.text).toContain('in travel, beliefs and big questions');
    expect(out[1]!.deg).toBe('15°00′');
  });
  it('leaves the Rising sign out when there is no Ascendant', () => {
    expect(bigThree([P('Sun', 2, 24, null), P('Moon', 11, 15, null)]).map((x) => x.label)).toEqual(['Sun', 'Moon']);
  });
});

describe('chartPrompt', () => {
  const pts = [P('Sun', 2, 24, 9), P('Moon', 11, 15, 6), P('Saturn', 0, 24, 7, true), P('Ascendant', 6, 3, null)];
  const asp = [{ a: 'Sun', b: 'Moon', name: 'Sextile', orb: 0.5 }];
  const text = chartPrompt(pts, asp, true, true);
  it('has every placement with its sign, degree and house, and the aspects', () => {
    expect(text).toContain('- Sun: Gemini 24°00′, 9th house');
    expect(text).toContain('- Saturn: Aries 24°00′ (moving backwards), 7th house');
    expect(text).toContain('- Ascendant: Libra 3°00′');
    expect(text).toContain('- Sun sextile Moon');
    expect(text).toContain('whole-sign houses');
  });
  it('asks for a gentle, symbolic reading and not a prediction', () => {
    expect(text).toContain('not as fact or prediction');
    expect(text).toContain('complete beginner');
  });
  it('carries no name, date, time or place, because it is only given the placements', () => {
    expect(text).not.toMatch(/\b(19|20)\d\d\b/);
    expect(text).not.toMatch(/Paris|born|birthplace/i);
  });
  it('says so when the birth time is not known', () => {
    expect(chartPrompt([P('Sun', 2, 24, null)], [], false, false)).toContain('birth time is not known');
  });
});

it('has twelve signs, as the lists assume', () => { expect(SIGNS).toHaveLength(12); });
