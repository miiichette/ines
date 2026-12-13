// The Celestial Room: pure helpers that need no astronomy library (signs, degrees, aspects, time zones, text rules).
// The calculation of where the planets were lives in sky.ts, which is only loaded when a chart is opened.
// Everything here is plain arithmetic on numbers she typed or that sky.ts worked out. Nothing is a prediction.

export const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'] as const;
/** U+FE0E asks for the plain text drawing, so a phone does not turn a sign into a coloured emoji. */
const TEXT = '︎';
export const SIGN_GLYPH = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'].map((g) => g + TEXT);
export const BODIES = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'] as const;
export type BodyName = (typeof BODIES)[number];
export const BODY_GLYPH: Record<string, string> = {
  Sun: '☉', Moon: '☽', Mercury: '☿', Venus: '♀', Mars: '♂', Jupiter: '♃', Saturn: '♄', Uranus: '♅', Neptune: '♆', Pluto: '♇',
  Ascendant: 'Asc', Midheaven: 'MC'
};
/** True for the ten bodies, which have a one-character glyph; other points are shown by a short name. */
export const hasGlyph = (body: string) => !!BODY_GLYPH[body] && BODY_GLYPH[body]!.length === 1;
export const glyphOf = (body: string) => (BODY_GLYPH[body] && BODY_GLYPH[body].length === 1 ? BODY_GLYPH[body] + TEXT : BODY_GLYPH[body] ?? body.slice(0, 3));

export const norm360 = (x: number) => ((x % 360) + 360) % 360;
export const signOf = (lon: number) => Math.floor(norm360(lon) / 30) % 12;

/** "12°05′": the degree inside the sign. Seconds of arc are rounded to the nearest minute, and 59.5′ rounds up. */
export function degText(lon: number): { sign: number; deg: number; min: number; text: string } {
  const total = Math.round(norm360(lon) * 60) % (360 * 60); // whole arc-minutes, never 360°
  const sign = Math.floor(total / 1800);
  const inSign = total - sign * 1800;
  const deg = Math.floor(inSign / 60);
  const min = inSign % 60;
  return { sign, deg, min, text: `${deg}°${String(min).padStart(2, '0')}′` };
}
export const lonFrom = (sign: number, deg: number, min = 0) => sign * 30 + deg + min / 60;

// ---------------------------------------------------------------- aspects
export const ASPECTS = [
  { id: 'conjunction', name: 'Conjunction', angle: 0, orb: 8 },
  { id: 'sextile', name: 'Sextile', angle: 60, orb: 5 },
  { id: 'square', name: 'Square', angle: 90, orb: 7 },
  { id: 'trine', name: 'Trine', angle: 120, orb: 8 },
  { id: 'opposition', name: 'Opposition', angle: 180, orb: 8 }
] as const;
export type AspectId = (typeof ASPECTS)[number]['id'];
export type LonItem = { body: string; lon: number };
export type Aspect = { a: string; b: string; id: AspectId; name: string; orb: number };

/** The smallest angle between two longitudes, 0 to 180. */
export const separation = (x: number, y: number) => { const d = Math.abs(norm360(x) - norm360(y)); return d > 180 ? 360 - d : d; };

function aspectOf(a: LonItem, b: LonItem): Aspect | null {
  const sep = separation(a.lon, b.lon);
  let best: Aspect | null = null;
  for (const t of ASPECTS) {
    const orb = Math.abs(sep - t.angle);
    if (orb <= t.orb && (!best || orb < best.orb)) best = { a: a.body, b: b.body, id: t.id, name: t.name, orb };
  }
  return best;
}
/** Aspects inside one chart. The points Ascendant and Midheaven are left out of the planet list by the caller if she prefers. */
export function aspectsWithin(items: LonItem[]): Aspect[] {
  const out: Aspect[] = [];
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) { const r = aspectOf(items[i]!, items[j]!); if (r) out.push(r); }
  return out.sort((p, q) => p.orb - q.orb);
}
/** Aspects from one chart's planets to another's. `a` is always from the first chart, `b` from the second. */
export function aspectsBetween(first: LonItem[], second: LonItem[]): Aspect[] {
  const out: Aspect[] = [];
  for (const x of first) for (const y of second) { const r = aspectOf(x, y); if (r) out.push(r); }
  return out.sort((p, q) => p.orb - q.orb);
}
export const orbText = (orb: number) => { const m = Math.round(orb * 60); return `${Math.floor(m / 60)}°${String(m % 60).padStart(2, '0')}′`; };

/** Whole-sign houses: the first house is the whole sign the Ascendant is in. */
export const houseOf = (lon: number, asc: number) => ((signOf(lon) - signOf(asc) + 12) % 12) + 1;

// ---------------------------------------------------------------- what she types
/** "48.8566, 2.3522", "48,8566 ; 2,3522" or "48,8566 2,3522" (latitude, then longitude, east positive). */
export function parseLatLon(s: string): { lat: number; lon: number } | null {
  const m = s.trim().match(/^(-?\d{1,3}(?:[.,]\d+)?)\s*(?:;|,|\s)\s*(-?\d{1,3}(?:[.,]\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]!.replace(',', '.'));
  const lon = Number(m[2]!.replace(',', '.'));
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 89 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}
export const latLonText = (lat: number | null | undefined, lon: number | null | undefined) =>
  lat == null || lon == null ? '' : `${String(Math.round(lat * 10000) / 10000).replace('.', ',')} ; ${String(Math.round(lon * 10000) / 10000).replace('.', ',')}`;

/** "14:30" or "14h30" or "14.30". Empty means the time is not known. */
export function parseClock(s: string): string | null | undefined {
  const t = s.trim();
  if (t === '') return null; // unknown, on purpose
  const m = t.match(/^(\d{1,2})\s*(?::|h|\.)\s*(\d{2})$/i) ?? t.match(/^(\d{1,2})\s*h$/i);
  if (!m) return undefined; // not understood
  const h = Number(m[1]);
  const mi = m[2] ? Number(m[2]) : 0;
  if (h > 23 || mi > 59) return undefined;
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
}

// ---------------------------------------------------------------- local time to the moment in the sky
/** How far ahead of UTC a time zone's clock was at an instant, in milliseconds (the browser's own time zone data). */
function offsetAt(ms: number, tz: string): number {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const p: Record<string, number> = {};
  for (const part of f.formatToParts(new Date(Math.floor(ms / 1000) * 1000))) if (part.type !== 'literal') p[part.type] = Number(part.value);
  const asUtc = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
  return asUtc - Math.floor(ms / 1000) * 1000;
}
export const validZone = (tz: string) => { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; } };

export type Instant = { ok: true; utc: Date; offsetMin: number; twice: boolean } | { ok: false; error: string };
/** The wall-clock time on a date in a zone, as an instant. A clock time that happened twice (clocks going back) uses the first one. */
export function zonedInstant(date: string, time: string, tz: string): Instant {
  const d = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const t = time.match(/^(\d{2}):(\d{2})$/);
  if (!d || !t) return { ok: false, error: 'The date or time is not understood.' };
  if (!validZone(tz)) return { ok: false, error: 'Choose a time zone from the list.' };
  const naive = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(t[1]), Number(t[2]));
  const DAY = 86400000;
  const offsets = [...new Set([offsetAt(naive - DAY, tz), offsetAt(naive + DAY, tz)])];
  const valid = offsets.map((o) => naive - o).filter((u) => offsetAt(u, tz) === naive - u).sort((x, y) => x - y);
  if (valid.length === 0) return { ok: false, error: 'That clock time did not exist in this time zone on that day, because the clocks jumped forward.' };
  const utc = new Date(valid[0]!);
  return { ok: true, utc, offsetMin: Math.round((naive - valid[0]!) / 60000), twice: valid.length > 1 };
}
export const offsetText = (min: number) => `UTC${min < 0 ? '−' : '+'}${Math.floor(Math.abs(min) / 60)}${Math.abs(min) % 60 ? ':' + String(Math.abs(min) % 60).padStart(2, '0') : ''}`;

/** A short list shown first in the time zone box; the browser's full list follows it. */
export const COMMON_ZONES = ['Europe/Paris', 'Europe/London', 'Europe/Brussels', 'Europe/Zurich', 'Europe/Madrid', 'Europe/Berlin', 'Europe/Rome', 'Africa/Algiers', 'Africa/Casablanca', 'Africa/Tunis', 'America/Montreal', 'America/New_York', 'America/Martinique', 'America/Guadeloupe', 'Indian/Reunion', 'Pacific/Tahiti', 'Pacific/Noumea', 'Asia/Tokyo', 'Asia/Seoul'];
export function allZones(): string[] {
  const any = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf;
  const all = typeof any === 'function' ? any('timeZone') : [];
  return [...COMMON_ZONES, ...all.filter((z) => !COMMON_ZONES.includes(z))];
}

// ---------------------------------------------------------------- readings and dreams
export const READING_SPREADS = ['One card', 'Three cards', 'Celtic Cross'] as const;
export type CardLike = { name: string; pos?: string; reversed?: boolean };
/** "The Tower, Three of Cups (reversed)". */
export const cardsLine = (cards: CardLike[] | undefined) => (cards ?? []).map((c) => c.name + (c.reversed ? ' (reversed)' : '')).join(', ');
/** The words shown for a reading in lists and search: the question, else the cards, else nothing. */
export const readingLabel = (d: { question?: string; cards?: CardLike[]; spread?: string }) =>
  (d.question?.trim() || cardsLine(d.cards) || d.spread || 'A reading').slice(0, 140);

/** Names she may want to type faster. This is a list of words for typing, not a deck: nothing is drawn or shown. */
export const CARD_NAMES: string[] = (() => {
  const major = ['The Fool', 'The Magician', 'The High Priestess', 'The Empress', 'The Emperor', 'The Hierophant', 'The Lovers', 'The Chariot', 'Strength', 'The Hermit', 'Wheel of Fortune', 'Justice', 'The Hanged Man', 'Death', 'Temperance', 'The Devil', 'The Tower', 'The Star', 'The Moon', 'The Sun', 'Judgement', 'The World'];
  const ranks = ['Ace', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Page', 'Knight', 'Queen', 'King'];
  const suits = ['Wands', 'Cups', 'Swords', 'Pentacles'];
  return [...major, ...suits.flatMap((s) => ranks.map((r) => `${r} of ${s}`))];
})();

export type DreamLike = { date: string; title?: string; text?: string; tags?: string[] };
export const dreamLabel = (d: DreamLike) => (d.title?.trim() || (d.text ?? '').trim().replace(/\s+/g, ' ').slice(0, 60) || 'A dream');
/** Tags used on at least `min` dreams, most used first. Counted from what she typed, never guessed. */
export function recurring(dreams: DreamLike[], min = 2): { tag: string; n: number }[] {
  const n = new Map<string, number>();
  for (const d of dreams) for (const t of new Set((d.tags ?? []).map((x) => x.trim().toLowerCase()).filter(Boolean))) n.set(t, (n.get(t) ?? 0) + 1);
  return [...n].filter(([, c]) => c >= min).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag, c]) => ({ tag, n: c }));
}
/** "water, a house; flying" into clean tags: lower case words she typed, no repeats, at most 12. */
export function parseTags(s: string): string[] {
  return [...new Set(s.split(/[,;\n]/).map((x) => x.trim().toLowerCase().replace(/\s+/g, ' ')).filter(Boolean).map((x) => x.slice(0, 40)))].slice(0, 12);
}

/** "The Tower, three of cups (reversed); The Star reversed" into cards in order. Names she typed stay as she typed them, except that an exact match of a standard name (any case) takes its usual spelling. */
export function parseCards(line: string): CardLike[] {
  const out: CardLike[] = [];
  for (const raw of line.split(/[,;\n]/)) {
    let s = raw.trim();
    if (!s) continue;
    let reversed = false;
    s = s.replace(/\s*\((?:r|rev|reversed)\)\s*$/i, () => { reversed = true; return ''; });
    s = s.replace(/\s+reversed$/i, () => { reversed = true; return ''; }).trim();
    if (!s) continue;
    const known = CARD_NAMES.find((n) => n.toLowerCase() === s.toLowerCase());
    out.push({ name: (known ?? s).slice(0, 80), ...(reversed ? { reversed: true } : {}) });
    if (out.length >= 40) break;
  }
  return out;
}

// ---------------------------------------------------------------- the boxes of a chart, checked before anything is saved
export type ChartFields = { name: string; person: string; mine: boolean; born: string; time: string; tz: string; place: string; coords: string };
export type ChartData = { name: string; person: string | null; mine: boolean; born: string; time: string | null; tz: string; place: string; lat: number | null; lon: number | null };
/** What she typed into a chart's boxes, turned into the saved fields, or the first thing to put right. */
export function buildChart(f: ChartFields): { ok: true; data: ChartData } | { ok: false; error: string } {
  const name = f.name.trim();
  if (!name) return { ok: false, error: 'Write a name first.' };
  const y = Number(f.born.slice(0, 4));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.born) || !(y >= 1900 && y <= 2100)) return { ok: false, error: 'Choose the birth day, in the years 1900 to 2100.' };
  const time = parseClock(f.time);
  if (time === undefined) return { ok: false, error: 'Write the time like 14:30, or leave it empty if you do not know it.' };
  if (!validZone(f.tz.trim())) return { ok: false, error: 'Choose a time zone from the list.' };
  let lat: number | null = null;
  let lon: number | null = null;
  if (f.coords.trim()) {
    const c = parseLatLon(f.coords);
    if (!c) return { ok: false, error: 'Write the place like 48.8566, 2.3522: latitude, then longitude.' };
    lat = c.lat; lon = c.lon;
  }
  return { ok: true, data: { name: name.slice(0, 120), person: f.person || null, mine: f.mine, born: f.born, time, tz: f.tz.trim(), place: f.place.trim().slice(0, 120), lat, lon } };
}
/** The inputs the calculation needs, taken from a saved chart. */
export const chartInput = (d: Record<string, any>) => ({
  born: String(d.born ?? ''), time: (d.time as string | null | undefined) || null, tz: String(d.tz ?? 'Europe/Paris'),
  lat: typeof d.lat === 'number' ? d.lat : null, lon: typeof d.lon === 'number' ? d.lon : null,
  manual: Array.isArray(d.manual) ? (d.manual as { body: string; lon: number }[]) : []
});
/** "Anna’s" for a name; a name ending in s gets an apostrophe only. First word only. */
export const possessive = (name: string) => { const f = name.trim().split(/\s+/)[0] ?? name; return /s$/i.test(f) ? `${f}’` : `${f}’s`; };
