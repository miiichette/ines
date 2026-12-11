import type { Tokens } from './atmospheres';

/** WCAG 2.x relative luminance and contrast ratio. */
export function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return NaN;
  const n = parseInt(m[1]!, 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}

export function ratio(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (l1 + 0.05) / (l2 + 0.05);
}

export interface ContrastCheck {
  label: string;
  fg: string;
  bg: string;
  ratio: number;
  min: number;
  ok: boolean;
}

/** Every text/background pairing the interface actually uses. All need 4.5:1 (WCAG AA for normal text). */
export function checkTokens(t: Tokens): ContrastCheck[] {
  const pairs: [string, string, string][] = [
    ['Main text on page', t.ink, t.pageBg],
    ['Main text on cards', t.ink, t.surface],
    ['Secondary text on page', t.muted, t.pageBg],
    ['Secondary text on cards', t.muted, t.surface],
    ['Button text on accent', t.accentInk, t.accent],
    ['Main text on highlighted areas', t.ink, t.soft],
    ['Links on cards', t.link, t.surface],
    ['Secondary text on resting rooms', t.muted, t.shutBg],
    ...t.tints.map((c, i): [string, string, string] => [`Text on room colour ${i + 1}`, t.roomInk, c])
  ];
  return pairs.map(([label, fg, bg]) => {
    const r = ratio(fg, bg);
    return { label, fg, bg, ratio: Number.isFinite(r) ? r : 0, min: 4.5, ok: Number.isFinite(r) && r >= 4.5 };
  });
}
