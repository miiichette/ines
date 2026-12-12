import { describe, expect, it } from 'vitest';
import { cameFromGoogle, forgetGoogleLeftovers } from '../src/lib/core/legacy';

function fakeStorage(init: Record<string, string>) {
  const m = new Map(Object.entries(init));
  return { m, get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, removeItem: (k: string) => { m.delete(k); } };
}

describe('forgetGoogleLeftovers', () => {
  it('removes only the old Google flags and sync markers, and says how many', () => {
    const s = fakeStorage({ 'ines.google.connected': '1', 'ines.google.lastsync': '2026-12-12T10:00:00Z', 'ines.gsync.cal1': 'tok5', 'ines.appearance': 'x', 'other': 'y' });
    expect(forgetGoogleLeftovers(s)).toBe(3);
    expect([...s.m.keys()].sort()).toEqual(['ines.appearance', 'other']);
  });
  it('does nothing when there is nothing to remove, and is safe to run twice', () => {
    const s = fakeStorage({ 'ines.appearance': 'x' });
    expect(forgetGoogleLeftovers(s)).toBe(0);
    expect(forgetGoogleLeftovers(s)).toBe(0);
    expect(s.m.size).toBe(1);
  });
});

describe('cameFromGoogle', () => {
  it('finds only events that carry a Google id', () => {
    const rows = [{ id: 'a', data: { title: 'A', g_id: 'abc' } }, { id: 'b', data: { title: 'B' } }, { id: 'c', data: { title: 'C', g_id: '' } }, { id: 'd', data: { title: 'D', g_id: null } }];
    expect(cameFromGoogle(rows).map((r) => r.id)).toEqual(['a']);
  });
});
