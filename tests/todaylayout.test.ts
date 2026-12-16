import { describe, expect, it } from 'vitest';
import { CARD_IDS, TODAY_CARDS, isUsual, layout, moveCard, withHidden } from '../src/lib/core/todaylayout';

describe('today layout', () => {
  it('starts with every card, in the usual order, none hidden', () => {
    const l = layout(undefined);
    expect(l.order).toEqual(CARD_IDS);
    expect(l.hidden.size).toBe(0);
    expect(isUsual(undefined)).toBe(true);
    expect(isUsual({})).toBe(true);
    expect(TODAY_CARDS.length).toBe(9);
  });
  it('keeps her order first and puts cards she has not placed at the end in their usual order', () => {
    const l = layout({ order: ['study', 'tasks'] });
    expect(l.order.slice(0, 2)).toEqual(['study', 'tasks']);
    expect(l.order.slice(2)).toEqual(CARD_IDS.filter((c) => c !== 'study' && c !== 'tasks'));
    expect(l.order).toHaveLength(CARD_IDS.length);
  });
  it('ignores unknown, repeated and non-text entries, and a broken preference', () => {
    const l = layout({ order: ['nope', 'care', 'care', 7 as never, 'tasks'], hidden: ['x', 'money', 'money', 3 as never] });
    expect(l.order.slice(0, 2)).toEqual(['care', 'tasks']);
    expect(new Set(l.order).size).toBe(CARD_IDS.length);
    expect([...l.hidden]).toEqual(['money']);
    expect(layout({ order: 'bad' as never, hidden: null as never }).order).toEqual(CARD_IDS);
  });
  it('moves one step, and not past either end', () => {
    expect(moveCard(CARD_IDS, 'events', -1).slice(0, 3)).toEqual(['tasks', 'events', 'garden']);
    expect(moveCard(CARD_IDS, 'events', 1).slice(2, 5)).toEqual(['people', 'events', 'meals']);
    expect(moveCard(CARD_IDS, 'tasks', -1)).toEqual(CARD_IDS);
    expect(moveCard(CARD_IDS, 'study', 1)).toEqual(CARD_IDS);
    expect(moveCard(CARD_IDS, 'nope' as never, 1)).toEqual(CARD_IDS);
  });
  it('does not change the list it was given', () => {
    const o = CARD_IDS.slice();
    moveCard(o, 'care', -1);
    expect(o).toEqual(CARD_IDS);
  });
  it('hides and shows without duplicates, always in a fixed order', () => {
    const h = withHidden(new Set(), 'study', true);
    expect(h).toEqual(['study']);
    expect(withHidden(new Set(h), 'care', true)).toEqual(['care', 'study']);
    expect(withHidden(new Set(h), 'study', true)).toEqual(['study']);
    expect(withHidden(new Set(h), 'study', false)).toEqual([]);
  });
  it('knows when it is back to the usual order', () => {
    expect(isUsual({ order: ['events', 'tasks'] })).toBe(false);
    expect(isUsual({ hidden: ['care'] })).toBe(false);
    expect(isUsual({ order: CARD_IDS.slice(), hidden: [] })).toBe(true);
    expect(isUsual({ order: ['tasks', 'garden'] })).toBe(true);
  });
});
