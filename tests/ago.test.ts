import { describe, expect, it } from 'vitest';
import { ago } from '../src/lib/core/ago';

const NOW = new Date('2026-12-12T11:30:00Z'); // 12:30 in Paris
const at = (s: string) => ago(s, NOW);

describe('ago', () => {
  it('says just now for the last minute, or a clock slightly ahead', () => {
    expect(at('2026-12-12T11:29:30Z')).toBe('just now');
    expect(at('2026-12-12T11:31:00Z')).toBe('just now');
  });
  it('counts minutes up to an hour', () => {
    expect(at('2026-12-12T11:29:00Z')).toBe('1 minute ago');
    expect(at('2026-12-12T11:00:00Z')).toBe('30 minutes ago');
  });
  it('uses a time of day for earlier today, in Paris time', () => {
    expect(at('2026-12-12T08:05:00Z')).toBe('today at 09:05');
  });
  it('counts Paris days, not 24-hour blocks', () => {
    expect(at('2026-12-11T23:30:00Z')).toBe('today at 00:30'); // 00:30 on the 12th in Paris
    expect(at('2026-12-11T22:30:00Z')).toBe('yesterday');     // 23:30 on the 11th in Paris
    expect(at('2026-12-09T10:00:00Z')).toBe('3 days ago');
  });
  it('is empty for nothing or nonsense, instead of printing NaN', () => {
    expect(ago(null)).toBe(''); expect(ago(undefined)).toBe(''); expect(at('not a date')).toBe('');
  });
});
