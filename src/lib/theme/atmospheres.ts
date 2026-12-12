import { checkTokens } from './contrast';
import { applyStageColors } from './stages';
import { applyCalendarColors } from './calendars';

export interface Tokens {
  pageBg: string;
  surface: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  accentInk: string;
  soft: string;
  shutBg: string;
  link: string;
  roomInk: string;
  /** Eight room colours, in room order. */
  tints: string[];
}

export interface Atmosphere {
  id: string;
  name: string;
  dark: boolean;
  builtin: boolean;
  tokens: Tokens;
}

const forest: Tokens = { pageBg: '#14201b', surface: '#1c2d26', ink: '#eef0e6', muted: '#b9c6b8', line: '#2f4339', accent: '#d9b45a', accentInk: '#14201b', soft: '#264036', shutBg: '#18271f', link: '#e3c26e', roomInk: '#eef0e6', tints: ['#3a2a35', '#22402f', '#232c4a', '#43292c', '#3b3021', '#3f3b22', '#43263a', '#2b4528'] };
const burgundy: Tokens = { pageBg: '#1d0f14', surface: '#2a141b', ink: '#f4e8de', muted: '#cdb3b0', line: '#4a2630', accent: '#d4ae62', accentInk: '#1d0f14', soft: '#3b1a25', shutBg: '#240f16', link: '#e0bb72', roomInk: '#f4e8de', tints: ['#5a1f2f', '#2f3a2c', '#2c2650', '#5b2c36', '#4a3322', '#4c3f25', '#5a2a44', '#2f4630'] };
const rose: Tokens = { pageBg: '#fbf6f2', surface: '#ffffff', ink: '#3a2530', muted: '#6b5660', line: '#eadcd6', accent: '#8a3350', accentInk: '#ffffff', soft: '#f6e4e6', shutBg: '#f1e8e3', link: '#8a3350', roomInk: '#3a2530', tints: ['#f1d9de', '#e1e8d4', '#dfe0f2', '#f6e1d6', '#ecdcc8', '#f5ebcf', '#f2d6e0', '#d9e6d4'] };
const velvet: Tokens = { pageBg: '#1b1424', surface: '#261c33', ink: '#f1eaf7', muted: '#c8bad6', line: '#3b2d4d', accent: '#e8afc2', accentInk: '#1b1424', soft: '#3a2b4b', shutBg: '#20182c', link: '#f0b9cb', roomInk: '#f1eaf7', tints: ['#47243b', '#2a3542', '#2b2a5c', '#4a2a3a', '#3d2c36', '#40352a', '#4b2a45', '#243d3b'] };

export const BUILTIN: Atmosphere[] = [
  { id: 'forest', name: 'Forest Library', dark: true, builtin: true, tokens: forest },
  { id: 'burgundy', name: 'Burgundy Academia', dark: true, builtin: true, tokens: burgundy },
  { id: 'rose', name: 'Rose Atelier', dark: false, builtin: true, tokens: rose },
  { id: 'velvet', name: 'Moonlit Velvet', dark: true, builtin: true, tokens: velvet }
];
export const DEFAULT_ATMOSPHERE = 'forest';

export const TOKEN_LABELS: [keyof Omit<Tokens, 'tints'>, string][] = [
  ['pageBg', 'Page background'],
  ['surface', 'Cards'],
  ['ink', 'Main text'],
  ['muted', 'Secondary text'],
  ['line', 'Lines and borders'],
  ['accent', 'Accent (buttons, highlights)'],
  ['accentInk', 'Text on accent'],
  ['soft', 'Soft highlight areas'],
  ['link', 'Links'],
  ['shutBg', 'Resting rooms'],
  ['roomInk', 'Text inside rooms']
];

export function isHex(v: string): boolean {
  return /^#[0-9a-f]{6}$/i.test(v);
}

/** Validate a preset that came from a file or a form. Returns a clean Atmosphere or an error message. */
export function parseAtmosphere(raw: unknown): { ok: true; value: Atmosphere } | { ok: false; error: string } {
  const r = raw as Partial<Atmosphere> | null;
  if (!r || typeof r !== 'object' || typeof r.name !== 'string' || !r.tokens) return { ok: false, error: 'This is not an Inès atmosphere file.' };
  const t = r.tokens as Partial<Tokens>;
  for (const [k] of TOKEN_LABELS) if (typeof t[k] !== 'string' || !isHex(t[k] as string)) return { ok: false, error: `The colour "${k}" is missing or not a #rrggbb value.` };
  if (!Array.isArray(t.tints) || t.tints.length !== 8 || !t.tints.every((c) => typeof c === 'string' && isHex(c))) return { ok: false, error: 'The eight room colours are missing or invalid.' };
  return {
    ok: true,
    value: { id: typeof r.id === 'string' ? r.id : '', name: r.name.trim().slice(0, 60) || 'Untitled', dark: !!r.dark, builtin: false, tokens: t as Tokens }
  };
}

export function failingChecks(a: Atmosphere) {
  return checkTokens(a.tokens).filter((c) => !c.ok);
}

/** Apply an atmosphere to the page by setting CSS variables. Only colours change; layout stays put. */
export function applyAtmosphere(a: Atmosphere, root: HTMLElement = document.documentElement): void {
  const t = a.tokens;
  const set = (k: string, v: string) => root.style.setProperty(k, v);
  set('--page', t.pageBg); set('--surface', t.surface); set('--ink', t.ink); set('--muted', t.muted); set('--line', t.line);
  set('--accent', t.accent); set('--accent-ink', t.accentInk); set('--soft', t.soft); set('--shut', t.shutBg); set('--link', t.link); set('--room-ink', t.roomInk);
  t.tints.forEach((c, i) => set(`--tint-${i}`, c));
  applyStageColors(a.dark, root);
  applyCalendarColors(a.dark, root);
  root.style.colorScheme = a.dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.pageBg);
}

export interface Display {
  textScale: 100 | 112 | 125;
  density: 'cozy' | 'compact';
  corners: 'soft' | 'round' | 'sharp';
  motion: 'system' | 'reduce' | 'full';
}
export const DEFAULT_DISPLAY: Display = { textScale: 100, density: 'cozy', corners: 'soft', motion: 'system' };

export function applyDisplay(d: Display, root: HTMLElement = document.documentElement): void {
  root.style.fontSize = `${d.textScale}%`;
  root.dataset.density = d.density;
  root.dataset.corners = d.corners;
  root.dataset.motion = d.motion;
}
