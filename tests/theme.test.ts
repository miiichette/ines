import { describe, expect, it } from 'vitest';
import { BUILTIN, parseAtmosphere, failingChecks } from '../src/lib/theme/atmospheres';
import { checkTokens, ratio } from '../src/lib/theme/contrast';

describe('contrast', () => {
  it('computes known WCAG ratios', () => {
    expect(ratio('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(ratio('#777777', '#ffffff')).toBeCloseTo(4.48, 1);
  });

  for (const a of BUILTIN) {
    it(`${a.name}: every text pairing meets 4.5:1`, () => {
      const bad = checkTokens(a.tokens).filter((c) => !c.ok).map((c) => `${c.label} ${c.ratio.toFixed(2)}`);
      expect(bad).toEqual([]);
    });
  }

  it('flags a low-contrast custom preset', () => {
    const base = BUILTIN[0]!;
    const bad = { ...base, tokens: { ...base.tokens, muted: '#2f4339' } };
    expect(failingChecks(bad).length).toBeGreaterThan(0);
  });

  it('parses valid presets and rejects broken ones with a reason', () => {
    const ok = parseAtmosphere(JSON.parse(JSON.stringify(BUILTIN[1])));
    expect(ok.ok).toBe(true);
    expect(parseAtmosphere({ name: 'x', tokens: { ...BUILTIN[0]!.tokens, ink: 'red' } })).toMatchObject({ ok: false });
    expect(parseAtmosphere(null)).toMatchObject({ ok: false });
  });
});

import { STAGES, stageColors } from '../src/lib/theme/stages';

/** The same blend the stylesheet uses for a tinted control: `amount` of the stage colour over a background. */
function mix(fg: string, bg: string, amount: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [a, b] = [p(fg), p(bg)];
  return '#' + a.map((v, i) => Math.round(v * amount + b[i]! * (1 - amount)).toString(16).padStart(2, '0')).join('');
}

describe('chapter stage colours', () => {
  for (const a of BUILTIN) {
    it(`${a.name}: every stage colour is clearly visible (3:1) on the page and on cards`, () => {
      const c = stageColors(a.dark);
      const bad = STAGES.flatMap((s) => [['page', a.tokens.pageBg], ['card', a.tokens.surface]].map(([n, bg]) => ({ s, n, r: ratio(c[s], bg!) }))).filter((x) => x.r < 3);
      expect(bad).toEqual([]);
    });
    it(`${a.name}: text stays readable (4.5:1) on a control tinted with each stage colour`, () => {
      const c = stageColors(a.dark);
      const bad = STAGES.map((s) => ({ s, r: ratio(a.tokens.ink, mix(c[s], a.tokens.pageBg, 0.16)) })).filter((x) => x.r < 4.5);
      expect(bad).toEqual([]);
    });
  }
  it('the five stage colours are distinct from each other', () => {
    for (const dark of [true, false]) expect(new Set(Object.values(stageColors(dark))).size).toBe(STAGES.length);
  });
});

import { eventColor } from '../src/lib/theme/eventcolor';

describe('event colour', () => {
  for (const a of BUILTIN) {
    it(`${a.name}: the event colour is clearly visible (3:1) on the page and on cards`, () => {
      const col = eventColor(a.dark);
      expect(ratio(col, a.tokens.pageBg)).toBeGreaterThanOrEqual(3);
      expect(ratio(col, a.tokens.surface)).toBeGreaterThanOrEqual(3);
    });
    it(`${a.name}: text stays readable (4.5:1) on a block tinted with the event colour`, () => {
      expect(ratio(a.tokens.ink, mix(eventColor(a.dark), a.tokens.pageBg, 0.2))).toBeGreaterThanOrEqual(4.5);
    });
  }
});
