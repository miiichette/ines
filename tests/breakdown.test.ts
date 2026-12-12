import { describe, expect, it } from 'vitest';
import { MAX_STEPS, buildBreakdownPrompt, durationLabel, mergeSteps, parseBreakdown, summarize } from '../src/lib/core/breakdown';
import { validate } from '../src/lib/core/schemas';

describe('breakdown prompt', () => {
  it('names the task, states the format, and has no leftover blank runs', () => {
    const p = buildBreakdownPrompt('Redo the desk', 'it is wood, I rent');
    expect(p).toContain('"Redo the desk"');
    expect(p).toContain('Some context: it is wood, I rent');
    expect(p).toContain('Step | size | energy | type');
    expect(p).not.toMatch(/\n\n\n/);
  });
  it('leaves out the context line when there is none', () => {
    expect(buildBreakdownPrompt('Start a blog')).not.toContain('Some context');
  });
});

describe('parseBreakdown', () => {
  it('reads the asked-for format', () => {
    const r = parseBreakdown('Clear the desk | quick | low | do\nBuy sandpaper | short | low | buy\nLet the varnish dry overnight | long | low | wait');
    expect(r.steps).toEqual([
      { text: 'Clear the desk', done: false, size: 'quick', energy: 'low', kind: 'do' },
      { text: 'Buy sandpaper', done: false, size: 'short', energy: 'low', kind: 'buy' },
      { text: 'Let the varnish dry overnight', done: false, energy: 'low', kind: 'wait' }
    ]);
  });
  it('accepts plain lines, bullets and numbering', () => {
    const r = parseBreakdown('1. Find a name\n- Pick a platform\n* [ ] Write the about page\n2) Choose a theme');
    expect(r.steps.map((s) => s.text)).toEqual(['Find a name', 'Pick a platform', 'Write the about page', 'Choose a theme']);
    expect(r.steps.every((s) => !s.size && !s.kind)).toBe(true);
  });
  it('tolerates swapped order and wording such as "find out" and "low energy"', () => {
    const r = parseBreakdown('Look at colours | find out | medium | high energy');
    expect(r.steps[0]).toMatchObject({ kind: 'find', size: 'medium', energy: 'high' });
  });
  it('reads "medium" as a size first and an energy second, in the asked-for order', () => {
    expect(parseBreakdown('A | medium | medium | do').steps[0]).toMatchObject({ size: 'medium', energy: 'medium', kind: 'do' });
    expect(parseBreakdown('B | quick | medium | do').steps[0]).toMatchObject({ size: 'quick', energy: 'medium' });
    expect(parseBreakdown('C | medium | low | do').steps[0]).toMatchObject({ size: 'medium', energy: 'low' });
    expect(parseBreakdown('D | long | medium energy | do').steps[0]).toMatchObject({ size: 'long', energy: 'medium' });
  });
  it('reads a markdown table and skips its separator and headings', () => {
    const r = parseBreakdown('# Plan\n| Step | size | energy | type |\n|---|---|---|---|\n| Sand the top | medium | medium | do |');
    expect(r.steps.map((s) => s.text)).toEqual(['Step', 'Sand the top']);
    expect(r.ignored).toBe(2);
  });
  it('ignores code fences, bare headings and empty lines', () => {
    const r = parseBreakdown('```\nSteps:\n\nWash the brushes | quick\n```');
    expect(r.steps.map((s) => s.text)).toEqual(['Wash the brushes']);
    expect(r.ignored).toBe(3);
  });
  it('shortens an over-long line and counts it', () => {
    const r = parseBreakdown('x'.repeat(400));
    expect(r.steps[0]!.text.length).toBe(300);
    expect(r.shortened).toBe(1);
  });
  it('stops at the room left and counts the rest', () => {
    const r = parseBreakdown(Array.from({ length: 60 }, (_, i) => `Step ${i}`).join('\n'));
    expect(r.steps).toHaveLength(MAX_STEPS);
    expect(r.overflow).toBe(10);
    expect(parseBreakdown('a\nb\nc', 2).overflow).toBe(1);
  });
  it('never keeps markup as anything but text', () => {
    const r = parseBreakdown('<img src=x onerror=alert(1)> | quick');
    expect(r.steps[0]!.text).toBe('<img src=x onerror=alert(1)>');
  });
  it('does not give a wait step a size', () => {
    expect(parseBreakdown('Wait for delivery | long | low | wait').steps[0]!.size).toBeUndefined();
  });
});

describe('mergeSteps', () => {
  it('skips repeats (any case or spacing) and keeps what is already ticked', () => {
    const existing = [{ text: 'Buy paint', done: true }];
    const m = mergeSteps(existing, [{ text: ' buy  PAINT', done: false }, { text: 'Paint it', done: false }]);
    expect(m.steps).toEqual([{ text: 'Buy paint', done: true }, { text: 'Paint it', done: false }]);
    expect(m.added).toBe(1);
    expect(m.duplicates).toBe(1);
  });
  it('respects the 50-step limit', () => {
    const existing = Array.from({ length: 49 }, (_, i) => ({ text: `s${i}`, done: false }));
    const m = mergeSteps(existing, [{ text: 'a', done: false }, { text: 'b', done: false }]);
    expect(m.steps).toHaveLength(50);
    expect(m.overflow).toBe(1);
  });
});

describe('summarize', () => {
  it('adds up open work by size, leaves waiting out, lists purchases', () => {
    const s = summarize([
      { text: 'a', done: false, size: 'quick' },
      { text: 'b', done: false, size: 'medium', kind: 'buy' },
      { text: 'c', done: true, size: 'long' },
      { text: 'd', done: false, kind: 'wait' },
      { text: 'e', done: false }
    ]);
    expect(s).toEqual({ open: 4, workMin: 55, unsized: 1, waits: 1, buy: ['b'] });
  });
  it('uses learned minutes when given', () => {
    expect(summarize([{ text: 'a', done: false, size: 'quick' }], { quick: 8, short: 25, medium: 45, long: 90 }).workMin).toBe(8);
  });
  it('formats durations', () => {
    expect([durationLabel(25), durationLabel(60), durationLabel(135)]).toEqual(['25 min', '1 h', '2 h 15']);
  });
});

describe('schema', () => {
  it('keeps size, kind and energy on a step, and still accepts old steps', () => {
    const d = validate('task', { title: 'T', steps: [{ text: 'old', done: false }, { text: 'new', done: false, size: 'short', kind: 'buy', energy: 'low' }] }) as { steps: Record<string, unknown>[] };
    expect(d.steps[0]).toEqual({ text: 'old', done: false });
    expect(d.steps[1]).toMatchObject({ size: 'short', kind: 'buy', energy: 'low' });
  });
  it('rejects an unknown size', () => {
    expect(() => validate('task', { title: 'T', steps: [{ text: 'x', done: false, size: 'huge' }] })).toThrow();
  });
  it('validates a step template', () => {
    expect(validate('steptemplate', { title: 'Redo furniture', steps: [{ text: 'Sand', size: 'medium' }] })).toMatchObject({ title: 'Redo furniture' });
    expect(() => validate('steptemplate', { title: '', steps: [] })).toThrow();
  });
});
