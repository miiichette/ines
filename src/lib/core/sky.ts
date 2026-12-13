// Where the planets were, worked out in the browser with the open-source astronomy-engine library (MIT licence).
// Positions are apparent, geocentric and measured along the ecliptic from the true equinox of the date: the usual tropical
// longitudes of Western astrology. Nothing is sent anywhere. This file is loaded only when a chart is opened.
import * as A from 'astronomy-engine';
import { BODIES, aspectsWithin, houseOf, norm360, zonedInstant, type Aspect } from './stars';

const BODY_OF: Record<string, A.Body> = { Sun: A.Body.Sun, Moon: A.Body.Moon, Mercury: A.Body.Mercury, Venus: A.Body.Venus, Mars: A.Body.Mars, Jupiter: A.Body.Jupiter, Saturn: A.Body.Saturn, Uranus: A.Body.Uranus, Neptune: A.Body.Neptune, Pluto: A.Body.Pluto };

const DEG = 180 / Math.PI;
const RAD = Math.PI / 180;

/** Ecliptic longitude of a body on a date, in degrees, 0 to 360. */
export function longitudeOf(name: string, date: Date): number {
  const body = BODY_OF[name];
  if (!body) throw new Error(`Unknown body ${name}`);
  const time = A.MakeTime(date);
  const v = A.GeoVector(body, time, true); // true: aberration on, as in an apparent position
  const ect = A.RotateVector(A.Rotation_EQJ_ECT(time), v);
  return norm360(Math.atan2(ect.y, ect.x) * DEG);
}
/** Moving backwards along the ecliptic over a day. Never true for the Sun or Moon. */
export function isRetrograde(name: string, date: Date): boolean {
  if (name === 'Sun' || name === 'Moon') return false;
  const h = 12 * 3600 * 1000;
  const before = longitudeOf(name, new Date(date.getTime() - h));
  const after = longitudeOf(name, new Date(date.getTime() + h));
  let d = after - before;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d < 0;
}

/** The Ascendant and Midheaven for a moment and a place (latitude north positive, longitude east positive). */
export function angles(date: Date, lat: number, lonEast: number): { asc: number; mc: number } {
  const time = A.MakeTime(date);
  const ramc = norm360(A.SiderealTime(time) * 15 + lonEast) * RAD; // local apparent sidereal time as an angle
  const eps = A.e_tilt(time).tobl * RAD; // true obliquity of the ecliptic
  const mc = norm360(Math.atan2(Math.sin(ramc), Math.cos(ramc) * Math.cos(eps)) * DEG);
  const asc = norm360(Math.atan2(Math.cos(ramc), -(Math.sin(ramc) * Math.cos(eps) + Math.tan(lat * RAD) * Math.sin(eps))) * DEG);
  return { asc, mc };
}

export type Point = { body: string; lon: number; retro: boolean; house: number | null; hand: boolean };
export type ChartInput = {
  born: string; time?: string | null; tz: string; lat?: number | null; lon?: number | null;
  manual?: { body: string; lon: number }[];
};
export type ChartResult =
  | { ok: false; error: string }
  | { ok: true; utc: Date; offsetMin: number; twice: boolean; timeKnown: boolean; hasAngles: boolean; points: Point[]; aspects: Aspect[]; asc: number | null };

export function calculate(input: ChartInput): ChartResult {
  const year = Number(input.born.slice(0, 4));
  if (!(year >= 1900 && year <= 2100)) return { ok: false, error: 'Charts are worked out for birth years from 1900 to 2100.' };
  const timeKnown = !!input.time;
  const inst = zonedInstant(input.born, input.time || '12:00', input.tz); // an unknown time is worked out for noon
  if (!inst.ok) return { ok: false, error: inst.error };
  const hasAngles = timeKnown && input.lat != null && input.lon != null;
  const raw: { body: string; lon: number; retro: boolean; hand: boolean }[] = BODIES.map((b) => ({ body: b, lon: longitudeOf(b, inst.utc), retro: isRetrograde(b, inst.utc), hand: false }));
  let asc: number | null = null;
  if (hasAngles) {
    const a = angles(inst.utc, input.lat!, input.lon!);
    asc = a.asc;
    raw.push({ body: 'Ascendant', lon: a.asc, retro: false, hand: false }, { body: 'Midheaven', lon: a.mc, retro: false, hand: false });
  }
  // what she typed by hand replaces a point of the same name, or is added after the calculated ones
  for (const m of input.manual ?? []) {
    const i = raw.findIndex((r) => r.body.toLowerCase() === m.body.trim().toLowerCase());
    const row = { body: i >= 0 ? raw[i]!.body : m.body.trim(), lon: norm360(m.lon), retro: false, hand: true };
    if (i >= 0) raw[i] = row; else raw.push(row);
  }
  if (asc === null) {
    const typed = raw.find((r) => r.body === 'Ascendant');
    if (typed) asc = typed.lon; // an Ascendant typed by hand still gives the houses
  }
  const points: Point[] = raw.map((r) => ({ ...r, house: asc === null || r.body === 'Ascendant' || r.body === 'Midheaven' ? null : houseOf(r.lon, asc) }));
  const aspects = aspectsWithin(points.map((p) => ({ body: p.body, lon: p.lon })));
  return { ok: true, utc: inst.utc, offsetMin: inst.offsetMin, twice: inst.twice, timeKnown, hasAngles: asc !== null, points, aspects, asc };
}
