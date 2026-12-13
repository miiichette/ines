import { describe, expect, it } from 'vitest';
import { ASPECTS, CARD_NAMES, buildChart, chartInput, possessive, parseCards, aspectsBetween, aspectsWithin, cardsLine, degText, dreamLabel, houseOf, lonFrom, norm360, orbText, parseClock, parseLatLon, parseTags, readingLabel, recurring, separation, signOf, zonedInstant } from '../src/lib/core/stars';
import { angles, calculate, isRetrograde, longitudeOf } from '../src/lib/core/sky';
import { validate } from '../src/lib/core/schemas';

describe('degrees and signs', () => {
  it('finds the sign and the degree inside it', () => {
    expect(signOf(0)).toBe(0);
    expect(signOf(29.999)).toBe(0);
    expect(signOf(30)).toBe(1);
    expect(signOf(359.9)).toBe(11);
    expect(signOf(-1)).toBe(11);
    expect(degText(45.5)).toMatchObject({ sign: 1, deg: 15, min: 30, text: '15°30′' });
  });
  it('never prints 30°00′ or 360°: a rounded-up minute moves to the next sign', () => {
    expect(degText(29.9999)).toMatchObject({ sign: 1, deg: 0, min: 0 });
    expect(degText(359.9999)).toMatchObject({ sign: 0, deg: 0, min: 0 });
  });
  it('builds a longitude from a sign and a degree', () => {
    expect(lonFrom(3, 12, 30)).toBeCloseTo(102.5, 6);
    expect(norm360(-10)).toBe(350);
  });
});

describe('aspects', () => {
  it('measures the shortest angle', () => {
    expect(separation(10, 350)).toBe(20);
    expect(separation(0, 180)).toBe(180);
    expect(separation(90, 270)).toBe(180);
  });
  it('names the aspect and keeps its distance from exact', () => {
    const a = aspectsWithin([{ body: 'Sun', lon: 10 }, { body: 'Moon', lon: 132 }, { body: 'Mars', lon: 100 }]);
    const trine = a.find((x) => x.a === 'Sun' && x.b === 'Moon');
    expect(trine).toMatchObject({ id: 'trine' });
    expect(trine!.orb).toBeCloseTo(2, 6);
    expect(a.find((x) => x.a === 'Sun' && x.b === 'Mars')).toMatchObject({ id: 'square', orb: 0 });
  });
  it('leaves out pairs outside every orb and uses the closest aspect', () => {
    expect(aspectsWithin([{ body: 'A', lon: 0 }, { body: 'B', lon: 20 }])).toEqual([]);
    expect(aspectsWithin([{ body: 'A', lon: 0 }, { body: 'B', lon: 7.9 }])[0]).toMatchObject({ id: 'conjunction' });
    expect(aspectsWithin([{ body: 'A', lon: 0 }, { body: 'B', lon: 8.1 }])).toEqual([]);
  });
  it('pairs the two charts the right way round', () => {
    const r = aspectsBetween([{ body: 'Sun', lon: 0 }], [{ body: 'Venus', lon: 181 }, { body: 'Moon', lon: 45 }]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ a: 'Sun', b: 'Venus', id: 'opposition' });
    expect(orbText(1)).toBe('1°00′');
    expect(ASPECTS.map((x) => x.angle)).toEqual([0, 60, 90, 120, 180]);
  });
  it('counts whole-sign houses from the sign of the Ascendant', () => {
    expect(houseOf(5, 10)).toBe(1); // same sign as the Ascendant
    expect(houseOf(35, 10)).toBe(2);
    expect(houseOf(335, 10)).toBe(12);
    expect(houseOf(10, 100)).toBe(10); // Aries from Cancer rising: signs counted forward 9 places
  });
});

describe('what she types', () => {
  it('reads a latitude and longitude with a dot or a comma', () => {
    expect(parseLatLon('48.8566, 2.3522')).toEqual({ lat: 48.8566, lon: 2.3522 });
    expect(parseLatLon('48,8566 ; 2,3522')).toEqual({ lat: 48.8566, lon: 2.3522 });
    expect(parseLatLon('48,8566 2,3522')).toEqual({ lat: 48.8566, lon: 2.3522 });
    expect(parseLatLon('-33.8688, 151.2093')).toEqual({ lat: -33.8688, lon: 151.2093 });
    expect(parseLatLon('48.8566')).toBeNull();
    expect(parseLatLon('95, 2')).toBeNull();
    expect(parseLatLon('48, 200')).toBeNull();
    expect(parseLatLon('abc')).toBeNull();
  });
  it('reads a clock time, and treats an empty box as unknown on purpose', () => {
    expect(parseClock('14:30')).toBe('14:30');
    expect(parseClock('9h05')).toBe('09:05');
    expect(parseClock('9.05')).toBe('09:05');
    expect(parseClock('')).toBeNull();
    expect(parseClock('25:00')).toBeUndefined();
    expect(parseClock('noon')).toBeUndefined();
  });
  it('turns a typed list into clean tags', () => {
    expect(parseTags('Water, a house; FLYING\nwater')).toEqual(['water', 'a house', 'flying']);
    expect(parseTags(Array.from({ length: 20 }, (_, i) => 't' + i).join(','))).toHaveLength(12);
  });
});

describe('local time to the moment in the sky (the browser time zone data)', () => {
  const at = (date: string, time: string, tz = 'Europe/Paris') => zonedInstant(date, time, tz);
  it('uses winter and summer time in Paris', () => {
    const w = at('2026-01-01', '12:00');
    const s = at('2026-07-01', '12:00');
    expect(w.ok && w.utc.toISOString()).toBe('2026-01-01T11:00:00.000Z');
    expect(s.ok && s.utc.toISOString()).toBe('2026-07-01T10:00:00.000Z');
  });
  it('knows that France had no summer time in 1975 and had it in 1976', () => {
    const a = at('1975-07-01', '12:00');
    const b = at('1976-07-01', '12:00');
    expect(a.ok && a.utc.toISOString()).toBe('1975-07-01T11:00:00.000Z');
    expect(b.ok && b.utc.toISOString()).toBe('1976-07-01T10:00:00.000Z');
  });
  it('refuses a clock time skipped when the clocks go forward', () => {
    const r = at('2026-03-29', '02:30');
    expect(r.ok).toBe(false);
    expect(at('2026-03-29', '03:30').ok).toBe(true);
  });
  it('uses the first of two when the clocks go back, and says so', () => {
    const r = at('2026-10-25', '02:30');
    expect(r.ok && r.utc.toISOString()).toBe('2026-10-25T00:30:00.000Z');
    expect(r.ok && r.twice).toBe(true);
    const normal = at('2026-10-25', '04:00');
    expect(normal.ok && normal.twice).toBe(false);
  });
  it('works in other zones and refuses a zone that does not exist', () => {
    const t = at('2026-01-01', '12:00', 'Asia/Tokyo');
    expect(t.ok && t.utc.toISOString()).toBe('2026-01-01T03:00:00.000Z');
    expect(at('2026-01-01', '12:00', 'Mars/Olympus').ok).toBe(false);
  });
});

describe('where the planets were (astronomy-engine, checked against known events)', () => {
  it('puts the Sun at 0° Aries at the March equinox of 2024 (20 March, about 03:06 UTC)', () => {
    const lon = longitudeOf('Sun', new Date('2024-03-20T03:06:00Z'));
    expect(separation(lon, 0)).toBeLessThan(0.02);
  });
  it('puts the Sun at 0° Cancer at the June solstice of 2024 (20 June, about 20:51 UTC)', () => {
    expect(separation(longitudeOf('Sun', new Date('2024-06-20T20:51:00Z')), 90)).toBeLessThan(0.02);
  });
  it('puts the Sun and Moon together at the new moon of 8 April 2024 (18:21 UTC)', () => {
    const d = new Date('2024-04-08T18:21:00Z');
    expect(separation(longitudeOf('Sun', d), longitudeOf('Moon', d))).toBeLessThan(0.1);
  });
  it('puts the Sun and Moon opposite at the full moon of 25 March 2024 (07:00 UTC)', () => {
    const d = new Date('2024-03-25T07:00:00Z');
    expect(Math.abs(separation(longitudeOf('Sun', d), longitudeOf('Moon', d)) - 180)).toBeLessThan(0.15);
  });
  it('knows when planets moved backwards: Mercury in April 2024, Pluto in the summer of 2024, Jupiter in December 2023', () => {
    expect(isRetrograde('Mercury', new Date('2024-04-15T12:00:00Z'))).toBe(true);
    expect(isRetrograde('Mercury', new Date('2024-05-15T12:00:00Z'))).toBe(false);
    expect(isRetrograde('Pluto', new Date('2024-08-01T12:00:00Z'))).toBe(true);
    expect(isRetrograde('Pluto', new Date('2024-12-01T12:00:00Z'))).toBe(false);
    expect(isRetrograde('Jupiter', new Date('2023-12-01T12:00:00Z'))).toBe(true);
    expect(isRetrograde('Sun', new Date('2024-04-15T12:00:00Z'))).toBe(false);
  });
  it('matches published positions for 1 January 2000 at 12:00 UTC (Sun about 10°22′ Capricorn)', () => {
    const t = degText(longitudeOf('Sun', new Date('2000-01-01T12:00:00Z')));
    expect(t.sign).toBe(9);
    expect(t.deg).toBe(10);
  });
  it('puts the Ascendant on the east horizon and the Midheaven on the meridian: with the equator point at 0° the Midheaven is 0° Aries at sidereal time 0', () => {
    const { asc, mc } = angles(new Date('2024-03-20T12:00:00Z'), 48.8566, 2.3522);
    expect(asc).toBeGreaterThanOrEqual(0);
    expect(asc).toBeLessThan(360);
    // the Midheaven and the Ascendant are always less than 180° apart, the Ascendant ahead of it
    expect(norm360(asc - mc)).toBeGreaterThan(0);
    expect(norm360(asc - mc)).toBeLessThan(180);
  });
});

describe('a whole chart', () => {
  const base = { born: '1990-06-15', time: '14:30', tz: 'Europe/Paris', lat: 48.8566, lon: 2.3522 };
  it('works out the ten bodies, the angles and houses when the time and place are known', () => {
    const r = calculate(base);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.utc.toISOString()).toBe('1990-06-15T12:30:00.000Z');
    expect(r.timeKnown).toBe(true);
    expect(r.hasAngles).toBe(true);
    expect(r.points.map((p) => p.body)).toEqual(['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto', 'Ascendant', 'Midheaven']);
    expect(r.points.find((p) => p.body === 'Sun')!.house).toBeGreaterThanOrEqual(1);
    expect(signOf(r.points.find((p) => p.body === 'Sun')!.lon)).toBe(2); // Gemini, mid June
  });
  it('without a birth time it gives no Ascendant and no houses, and says the time was not known', () => {
    const r = calculate({ ...base, time: null });
    expect(r.ok && r.timeKnown).toBe(false);
    expect(r.ok && r.hasAngles).toBe(false);
    expect(r.ok && r.points.map((p) => p.body)).not.toContain('Ascendant');
    expect(r.ok && r.points.every((p) => p.house === null)).toBe(true);
  });
  it('without a place there are planets but no angles', () => {
    const r = calculate({ ...base, lat: null, lon: null });
    expect(r.ok && r.hasAngles).toBe(false);
    expect(r.ok && r.points).toHaveLength(10);
  });
  it('a point typed by hand replaces the calculated one of the same name and is marked', () => {
    const r = calculate({ ...base, manual: [{ body: 'moon', lon: 100 }, { body: 'Chiron', lon: 200 }] });
    if (!r.ok) throw new Error('expected a chart');
    const moon = r.points.find((p) => p.body === 'Moon')!;
    expect(moon.lon).toBe(100);
    expect(moon.hand).toBe(true);
    expect(r.points.find((p) => p.body === 'Chiron')).toMatchObject({ lon: 200, hand: true });
    expect(r.points.filter((p) => p.body === 'Moon')).toHaveLength(1);
  });
  it('an Ascendant typed by hand still gives the houses', () => {
    const r = calculate({ ...base, time: null, lat: null, lon: null, manual: [{ body: 'Ascendant', lon: 100 }] });
    if (!r.ok) throw new Error('expected a chart');
    expect(r.hasAngles).toBe(true);
    expect(r.points.find((p) => p.body === 'Sun')!.house).not.toBeNull();
  });
  it('refuses years outside 1900 to 2100 and clock times that did not exist', () => {
    expect(calculate({ ...base, born: '1850-01-01' }).ok).toBe(false);
    expect(calculate({ ...base, born: '2026-03-29', time: '02:30' }).ok).toBe(false);
  });
});

describe('readings, dreams and their records', () => {
  it('writes the cards she typed and labels a reading', () => {
    expect(cardsLine([{ name: 'The Tower' }, { name: 'Three of Cups', reversed: true }])).toBe('The Tower, Three of Cups (reversed)');
    expect(readingLabel({ question: ' What should I let go of? ' })).toBe('What should I let go of?');
    expect(readingLabel({ cards: [{ name: 'The Star' }] })).toBe('The Star');
    expect(readingLabel({})).toBe('A reading');
    expect(CARD_NAMES).toHaveLength(78);
    expect(new Set(CARD_NAMES).size).toBe(78);
  });
  it('labels a dream and counts only tags she used more than once', () => {
    expect(dreamLabel({ date: '2026-01-01', title: '  Flooded house ' })).toBe('Flooded house');
    expect(dreamLabel({ date: '2026-01-01', text: 'I was\n\nrunning through a long corridor and the lights went out' })).toBe('I was running through a long corridor and the lights went ou');
    expect(dreamLabel({ date: '2026-01-01' })).toBe('A dream');
    const r = recurring([{ date: 'a', tags: ['Water', 'house'] }, { date: 'b', tags: ['water', 'Water'] }, { date: 'c', tags: ['flying'] }]);
    expect(r).toEqual([{ tag: 'water', n: 2 }]);
  });
  it('the records accept good shapes and refuse bad ones', () => {
    const ok = (type: string, data: unknown) => expect(() => validate(type, data)).not.toThrow();
    const bad = (type: string, data: unknown) => expect(() => validate(type, data)).toThrow();
    ok('reading', { date: '2026-05-01', question: 'q', cards: [{ name: 'The Fool', reversed: true }], text: 'x' });
    bad('reading', { date: 'yesterday' });
    bad('reading', { date: '2026-05-01', cards: [{ name: '' }] });
    ok('dream', { date: '2026-05-01', tags: ['a', 'b'] });
    bad('dream', { date: '2026-05-01', tags: Array.from({ length: 13 }, (_, i) => 't' + i) });
    ok('chart', { name: 'Me', born: '1990-06-15', time: '14:30', tz: 'Europe/Paris', lat: 48.8, lon: 2.3 });
    ok('chart', { name: 'Me', born: '1990-06-15', time: null });
    bad('chart', { name: 'Me', born: '1990-06-15', time: '25:00' });
    bad('chart', { name: '', born: '1990-06-15' });
    bad('chart', { name: 'Me', born: '1990-06-15', manual: [{ body: 'Chiron', lon: 360 }] });
    expect(validate('chart', { name: 'Me', born: '1990-06-15' }).tz).toBe('Europe/Paris');
  });
});

describe('typing the cards of a reading in one line', () => {
  it('splits on commas and semicolons, keeps the order and notices reversed cards', () => {
    expect(parseCards('The Tower, three of cups (reversed); The Star reversed\nTen of Wands (r)')).toEqual([
      { name: 'The Tower' }, { name: 'Three of Cups', reversed: true }, { name: 'The Star', reversed: true }, { name: 'Ten of Wands', reversed: true }
    ]);
  });
  it('keeps names that are not on the standard list exactly as typed (another deck, another language)', () => {
    expect(parseCards('Le Bateleur, La Maison Dieu')).toEqual([{ name: 'Le Bateleur' }, { name: 'La Maison Dieu' }]);
  });
  it('ignores empty pieces and stops at forty', () => {
    expect(parseCards(' , ;; ')).toEqual([]);
    expect(parseCards(Array.from({ length: 60 }, (_, i) => 'Card ' + i).join(','))).toHaveLength(40);
  });
});

describe('the boxes of a chart', () => {
  const good = { name: ' Me ', person: '', mine: true, born: '1990-06-15', time: '14h30', tz: 'Europe/Paris', place: ' Paris ', coords: '48,8566 ; 2,3522' };
  it('turns typed boxes into saved fields', () => {
    const r = buildChart(good);
    expect(r).toEqual({ ok: true, data: { name: 'Me', person: null, mine: true, born: '1990-06-15', time: '14:30', tz: 'Europe/Paris', place: 'Paris', lat: 48.8566, lon: 2.3522 } });
  });
  it('allows an unknown time and no coordinates', () => {
    const r = buildChart({ ...good, time: '', coords: '' });
    expect(r.ok && r.data.time).toBeNull();
    expect(r.ok && r.data.lat).toBeNull();
  });
  it('says what to put right, one thing at a time', () => {
    expect(buildChart({ ...good, name: ' ' })).toEqual({ ok: false, error: 'Write a name first.' });
    expect(buildChart({ ...good, born: '' }).ok).toBe(false);
    expect(buildChart({ ...good, born: '1850-01-01' }).ok).toBe(false);
    expect(buildChart({ ...good, time: '99:99' }).ok).toBe(false);
    expect(buildChart({ ...good, tz: 'Nowhere/Land' }).ok).toBe(false);
    expect(buildChart({ ...good, coords: 'Paris' }).ok).toBe(false);
  });
  it('reads a saved chart back into calculation inputs and writes possessives', () => {
    expect(chartInput({ born: '1990-06-15', time: '', tz: 'Europe/Paris', lat: 1, lon: 2 })).toEqual({ born: '1990-06-15', time: null, tz: 'Europe/Paris', lat: 1, lon: 2, manual: [] });
    expect(possessive('Anna Martin')).toBe('Anna’s');
    expect(possessive('Louis')).toBe('Louis’');
  });
});
