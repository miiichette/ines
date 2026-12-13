import { describe, expect, it } from 'vitest';
import { DEFAULT_GARDEN_PREFS, currentIntentions, earlierIntentions, isCurrent, pageOfDay, pageSearchable, pastIntentions, periodKey, sameDayEarlier, seasonOf, snippet, weekStart } from '../src/lib/core/garden';
import { validate, ValidationError } from '../src/lib/core/schemas';

const it_ = (id: string, text: string, span: 'day' | 'week' | 'season', from: string, created = from + 'T08:00:00Z') => ({ id, created_at: created, data: { text, span, from } });

describe('weeks and seasons', () => {
  it('weeks start on Monday', () => {
    expect(weekStart('2026-12-12')).toBe('2026-12-07'); // a Saturday
    expect(weekStart('2026-12-07')).toBe('2026-12-07'); // the Monday itself
    expect(weekStart('2026-12-13')).toBe('2026-12-07'); // Sunday still belongs to that week
    expect(weekStart('2026-12-14')).toBe('2026-12-14');
    expect(weekStart('2027-01-01')).toBe('2026-12-28'); // across the new year
    expect(weekStart('2024-03-01')).toBe('2024-02-26'); // across a leap day
  });
  it('winter runs from December to February and belongs to the year it starts in', () => {
    expect(seasonOf('2026-12-12')).toEqual({ key: '2026-0', name: 'winter 2026–27' });
    expect(seasonOf('2027-01-15').name).toBe('winter 2026–27');
    expect(seasonOf('2027-02-28').key).toBe('2026-0');
    expect(seasonOf('2027-03-01')).toEqual({ key: '2027-1', name: 'spring 2027' });
    expect(seasonOf('2027-06-10').name).toBe('summer 2027');
    expect(seasonOf('2027-10-10').name).toBe('autumn 2027');
    expect(seasonOf('2099-12-31').name).toBe('winter 2099–00');
  });
  it('gives the same period key to every day in a period, and a different one outside it', () => {
    expect(periodKey('day', '2026-12-12')).toBe('2026-12-12');
    expect(periodKey('week', '2026-12-08')).toBe(periodKey('week', '2026-12-13'));
    expect(periodKey('week', '2026-12-13')).not.toBe(periodKey('week', '2026-12-14'));
    expect(periodKey('season', '2026-12-01')).toBe(periodKey('season', '2027-02-28'));
    expect(periodKey('season', '2027-02-28')).not.toBe(periodKey('season', '2027-03-01'));
  });
});

describe('which intentions are current', () => {
  const today = '2026-12-12';
  const list = [
    it_('d1', 'Today one', 'day', '2026-12-12'),
    it_('d0', 'Yesterday', 'day', '2026-12-11'),
    it_('w1', 'This week', 'week', '2026-12-09'),
    it_('w0', 'Last week', 'week', '2026-12-02'),
    it_('s1', 'This winter', 'season', '2026-11-30'), // set the day before winter began: autumn
    it_('s2', 'Rest and read', 'season', '2026-12-03')
  ];
  it('an intention is current only inside its own day, week or season', () => {
    expect(isCurrent(list[0]!, today)).toBe(true);
    expect(isCurrent(list[1]!, today)).toBe(false);
    expect(isCurrent(list[2]!, today)).toBe(true);
    expect(isCurrent(list[3]!, today)).toBe(false);
    expect(isCurrent(list[4]!, today)).toBe(false); // autumn, not winter
    expect(isCurrent(list[5]!, today)).toBe(true);
    expect(isCurrent(list[5]!, '2027-03-01')).toBe(false); // spring has begun
  });
  it('picks the newest current one for each span, and nothing when there is none', () => {
    const cur = currentIntentions(list, today);
    expect(cur.day?.id).toBe('d1');
    expect(cur.week?.id).toBe('w1');
    expect(cur.season?.id).toBe('s2');
    expect(currentIntentions([], today)).toEqual({ day: null, week: null, season: null });
    expect(currentIntentions(list, '2027-04-01').season).toBeNull();
  });
  it('when two are set for the same period the later one wins, and the earlier one stays listed as past only after its period ends', () => {
    const twice = [it_('a', 'First', 'day', today, '2026-12-12T07:00:00Z'), it_('b', 'Second', 'day', today, '2026-12-12T09:00:00Z')];
    expect(currentIntentions(twice, today).day?.id).toBe('b');
    expect(pastIntentions(twice, today)).toEqual([]);
  });
  it('past intentions are the ones whose time is over, newest first, and none is lost', () => {
    const past = pastIntentions(list, today);
    expect(past.map((p) => p.id)).toEqual(['d0', 'w0', 's1']); // by the day each was set, newest first: 11 Dec, 2 Dec... then 30 Nov
    const current = Object.values(currentIntentions(list, today)).map((c) => c!.id);
    expect([...past.map((x) => x.id), ...current].sort()).toEqual(list.map((x) => x.id).sort()); // nothing is lost: each is either past or current
  });
});

describe('earlier intentions', () => {
  it('lists every intention that is not the one shown, so a replaced one is still findable', () => {
    const today = '2026-12-12';
    const l = [it_('a', 'First', 'day', today, '2026-12-12T07:00:00Z'), it_('b', 'Second', 'day', today, '2026-12-12T09:00:00Z'), it_('c', 'Old', 'week', '2026-11-02')];
    expect(earlierIntentions(l, today).map((x) => x.id)).toEqual(['a', 'c']);
    expect(earlierIntentions([], today)).toEqual([]);
  });
});

describe('older pages', () => {
  const pages = [
    { created_at: '2025-12-12T10:00:00Z', data: { day: '2025-12-12' } },
    { created_at: '2024-12-12T10:00:00Z', data: { day: '2024-12-12' } },
    { created_at: '2025-12-13T10:00:00Z', data: { day: '2025-12-13' } },
    { created_at: '2026-12-12T10:00:00Z', data: { day: '2026-12-12' } }
  ];
  it('finds pages from the same date in earlier years, newest first, never today’s own', () => {
    expect(sameDayEarlier(pages, '2026-12-12').map((p) => p.data.day)).toEqual(['2025-12-12', '2024-12-12']);
    expect(sameDayEarlier(pages, '2026-12-14')).toEqual([]);
  });
  it('the page of a day is the newest written on it', () => {
    const two = [{ created_at: '2026-12-12T06:00:00Z', data: { day: '2026-12-12' }, n: 1 }, { created_at: '2026-12-12T20:00:00Z', data: { day: '2026-12-12' }, n: 2 }];
    expect(pageOfDay(two, '2026-12-12')?.n).toBe(2);
    expect(pageOfDay(two, '2026-12-13')).toBeNull();
  });
  it('a snippet is plain, short and never cuts a word badly', () => {
    expect(snippet('  Slow   morning.\n\nThe light was nice.  ')).toBe('Slow morning. The light was nice.');
    const long = snippet('word '.repeat(60), 40);
    expect(long.length).toBeLessThanOrEqual(40);
    expect(long.endsWith('…')).toBe(true);
    expect(snippet('')).toBe('');
  });
});

describe('what may appear in search', () => {
  it('a page is kept out unless she allowed everything or switched it off for that page', () => {
    expect(pageSearchable(true, DEFAULT_GARDEN_PREFS)).toBe(false);
    expect(pageSearchable(undefined, DEFAULT_GARDEN_PREFS)).toBe(false); // no value yet: kept out
    expect(pageSearchable(false, DEFAULT_GARDEN_PREFS)).toBe(true);
    expect(pageSearchable(true, { ...DEFAULT_GARDEN_PREFS, search: true })).toBe(true);
  });
});

describe('the three record types', () => {
  it('a journal page keeps its text exactly, hides from search by default, and needs a real day', () => {
    const j = validate('journal', { day: '2026-12-12', text: '  Slow morning.\n\n  Indented.  ' });
    expect(j.text).toBe('  Slow morning.\n\n  Indented.  '); // never trimmed
    expect(j.hide_search).toBe(true);
    expect(validate('journal', { day: '2026-12-12' }).text).toBe('');
    expect(() => validate('journal', { day: 'yesterday', text: 'x' })).toThrow(ValidationError);
    expect(validate('journal', { day: '2026-12-12', text: 'x', mood: 'good', extra: 1 })).toMatchObject({ mood: 'good', extra: 1 }); // unknown fields survive
    expect(() => validate('journal', { day: '2026-12-12', mood: 'ecstatic' })).toThrow(ValidationError);
  });
  it('a good thing and an intention need words and a day, and are tidied', () => {
    expect(validate('goodthing', { day: '2026-12-12', text: '  The tea was right.  ' }).text).toBe('The tea was right.');
    expect(() => validate('goodthing', { day: '2026-12-12', text: '   ' })).toThrow(ValidationError);
    expect(validate('intention', { text: 'Go gently', from: '2026-12-12' }).span).toBe('day');
    expect(() => validate('intention', { text: 'x', from: '2026-12-12', span: 'year' })).toThrow(ValidationError);
    expect(() => validate('intention', { text: '', from: '2026-12-12' })).toThrow(ValidationError);
  });
});

// ---- seeds (0.5.1) ----
import { NEXT_STAGE, STAGES, linkedSteps, seedsByStage, stageOf } from '../src/lib/core/garden';
import { seedSchema } from '../src/lib/core/schemas';

describe('seeds', () => {
  const seed = (id: string, stage: string | undefined, at: string) => ({ id, created_at: at, data: { stage } });

  it('groups seeds by stage, newest first, and keeps an unknown stage as a plain seed', () => {
    const g = seedsByStage([seed('a', 'seed', '2026-01-01'), seed('b', 'seed', '2026-03-01'), seed('c', 'bloom', '2026-02-01'), seed('d', 'nonsense', '2026-04-01'), seed('e', undefined, '2026-05-01')]);
    expect(g.seed.map((s) => s.id)).toEqual(['e', 'd', 'b', 'a']);
    expect(g.bloom.map((s) => s.id)).toEqual(['c']);
    expect(g.sprouting).toEqual([]);
    expect(stageOf({ data: { stage: 'resting' } })).toBe('resting');
  });

  it('every stage has a gentle next move, and resting can wake up again', () => {
    for (const s of STAGES) expect(STAGES).toContain(NEXT_STAGE[s].to);
    expect(NEXT_STAGE.resting.to).toBe('seed');
    expect(NEXT_STAGE.seed.to).toBe('sprouting');
  });

  it('lists the first steps of a seed oldest first and skips deleted or missing tasks', () => {
    const tasks: Record<string, { id: string; deleted_at?: string | null }> = { t1: { id: 't1' }, t2: { id: 't2', deleted_at: '2026-01-01' }, t3: { id: 't3' } };
    const links = [
      { created_at: '2026-02-02', data: { from: 's1', to: 't3', rel: 'seed-step' } },
      { created_at: '2026-02-01', data: { from: 's1', to: 't1', rel: 'seed-step' } },
      { created_at: '2026-02-03', data: { from: 's1', to: 't2', rel: 'seed-step' } },
      { created_at: '2026-02-04', data: { from: 's1', to: 'gone', rel: 'seed-step' } },
      { created_at: '2026-02-05', data: { from: 's1', to: 't1', rel: 'seed-step' } },
      { created_at: '2026-02-06', data: { from: 's2', to: 't1', rel: 'seed-step' } },
      { created_at: '2026-02-07', data: { from: 's1', to: 't3', rel: 'other' } }
    ];
    expect(linkedSteps('s1', links, (id) => tasks[id]).map((t) => t.id)).toEqual(['t1', 't3']);
    expect(linkedSteps('nope', links, (id) => tasks[id])).toEqual([]);
  });

  it('validates a seed: a name is required, the stage defaults to seed, unknown fields are kept', () => {
    expect(seedSchema.safeParse({ title: '   ' }).success).toBe(false);
    expect(seedSchema.safeParse({ title: 'x'.repeat(201) }).success).toBe(false);
    const ok = seedSchema.parse({ title: ' A reading corner ', extra: 1 }) as Record<string, unknown>;
    expect(ok.title).toBe('A reading corner');
    expect(ok.stage).toBe('seed');
    expect(ok.why).toBe('');
    expect(ok.extra).toBe(1);
    expect(seedSchema.safeParse({ title: 'x', stage: 'wilted' }).success).toBe(false);
  });
});
