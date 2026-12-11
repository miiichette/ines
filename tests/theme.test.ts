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
