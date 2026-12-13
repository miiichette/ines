import { describe, expect, it } from 'vitest';
import { isMonth, lookBack, monthName, monthOf, shiftMonth, type BackData } from '../src/lib/core/garden';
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

// ---- letters and closing the day (0.5.2) ----
import { appendClosing, closingLines, letterGroups, letterStatus, sealProblem, waitingIntentions, earlierIntentions as earlierI, pastIntentions as pastI } from '../src/lib/core/garden';
import { letterSchema, closingSchema } from '../src/lib/core/schemas';

describe('letters', () => {
  const L = (id: string, state: string | undefined, openOn: string | null | undefined, extra: Record<string, unknown> = {}) => ({ id, created_at: `2026-01-0${id.length}`, data: { state, open_on: openOn, ...extra } });
  const today = '2026-12-13';

  it('a sealed letter is hidden until its day, ready on the day and after, and anything odd counts as a draft', () => {
    expect(letterStatus(L('a', 'sealed', '2027-03-14'), today)).toBe('sealed');
    expect(letterStatus(L('b', 'sealed', today), today)).toBe('ready');
    expect(letterStatus(L('c', 'sealed', '2026-01-01'), today)).toBe('ready');
    expect(letterStatus(L('d', 'sealed', null), today)).toBe('draft'); // sealed with no date is never hidden by mistake
    expect(letterStatus(L('e', 'opened', '2027-01-01'), today)).toBe('opened');
    expect(letterStatus(L('f', undefined, '2027-01-01'), today)).toBe('draft');
    expect(letterStatus(L('g', 'weird', '2027-01-01'), today)).toBe('draft');
  });

  it('can only be sealed with words and a day after today', () => {
    expect(sealProblem('   ', '2027-01-01', today)).toMatch(/Write something/);
    expect(sealProblem('Dear me', '', today)).toMatch(/Choose the day/);
    expect(sealProblem('Dear me', null, today)).toMatch(/Choose the day/);
    expect(sealProblem('Dear me', today, today)).toMatch(/after today/);
    expect(sealProblem('Dear me', '2026-12-12', today)).toMatch(/after today/);
    expect(sealProblem('Dear me', '2026-12-14', today)).toBeNull();
  });

  it('groups letters: soonest first for sealed and ready, newest first for opened and drafts', () => {
    const g = letterGroups([L('a', 'sealed', '2027-05-01'), L('bb', 'sealed', '2027-02-01'), L('ccc', 'sealed', '2026-12-01'), L('dddd', 'opened', null, { opened_on: '2026-06-01' }), L('eeeee', 'opened', null, { opened_on: '2026-09-01' }), L('f', 'draft', null)], today);
    expect(g.sealed.map((l) => l.id)).toEqual(['bb', 'a']);
    expect(g.ready.map((l) => l.id)).toEqual(['ccc']);
    expect(g.opened.map((l) => l.id)).toEqual(['eeeee', 'dddd']);
    expect(g.drafts.map((l) => l.id)).toEqual(['f']);
  });

  it('validates a letter and a closing record, keeping unknown fields', () => {
    expect(letterSchema.safeParse({ title: ' ', written: '2026-12-13' }).success).toBe(false);
    expect(letterSchema.safeParse({ title: 'x', written: 'yesterday' }).success).toBe(false);
    expect(letterSchema.safeParse({ title: 'x', written: '2026-12-13', state: 'lost' }).success).toBe(false);
    const ok = letterSchema.parse({ title: ' Hello ', written: '2026-12-13', extra: 1 }) as Record<string, unknown>;
    expect(ok.title).toBe('Hello');
    expect(ok.state).toBe('draft');
    expect(ok.body).toBe('');
    expect(ok.extra).toBe(1);
    expect(closingSchema.safeParse({ day: '2026-12-13' }).success).toBe(true);
    expect(closingSchema.safeParse({}).success).toBe(false);
  });
});

describe('closing the day', () => {
  const none = { open: false, good: false, tomorrow: false };

  it('writes only what she ticked, and nothing for an empty box', () => {
    expect(closingLines({ openTasks: 2, good: 'Tea', tomorrow: 'Open the window', take: none })).toEqual([]);
    expect(closingLines({ openTasks: 2, good: 'Tea', tomorrow: '', take: { open: true, good: true, tomorrow: true } })).toEqual(['Set down for tonight: 2 open tasks, left where they are.', 'One good thing: Tea']);
    expect(closingLines({ openTasks: 1, good: '', tomorrow: '  Open the window ', take: { open: true, good: true, tomorrow: true } })).toEqual(['Set down for tonight: 1 open task, left where it is.', 'Tomorrow, first: Open the window']);
    expect(closingLines({ openTasks: 0, good: '', tomorrow: '', take: { ...none, open: true } })).toEqual(['Nothing is waiting for today.']);
  });

  it('adds the lines under what she already wrote and never changes it', () => {
    expect(appendClosing('My page.   \n\n', ['One good thing: Tea'])).toBe('My page.\n\nClosing the day\nOne good thing: Tea');
    expect(appendClosing('', ['A', 'B'])).toBe('Closing the day\nA\nB');
    expect(appendClosing('Unchanged', [])).toBe('Unchanged');
  });

  it('an intention set for tomorrow waits for its day and is not listed as earlier or past today', () => {
    const I = (id: string, from: string, span: 'day' | 'week' | 'season' = 'day') => ({ id, created_at: `2026-12-1${id.length}`, data: { text: id, span, from } });
    const list = [I('next', '2026-12-14'), I('now', '2026-12-13'), I('old', '2026-12-10')];
    expect(waitingIntentions(list, '2026-12-13').map((i) => i.id)).toEqual(['next']);
    expect(earlierI(list, '2026-12-13').map((i) => i.id)).toEqual(['old']);
    expect(pastI(list, '2026-12-13').map((i) => i.id)).toEqual(['old']);
    // and on the next day it is simply current
    expect(waitingIntentions(list, '2026-12-14')).toEqual([]);
  });
});


describe('looking back', () => {
  const G = (id: string, day: string, text = id) => ({ id, created_at: `${day}T10:00:00Z`, data: { day, text } });
  const I = (id: string, from: string, span: 'day' | 'week' | 'season' = 'day') => ({ id, created_at: `${from}T08:00:00Z`, data: { text: id, span, from } });
  const S = (id: string, moved?: string, stage = 'growing') => ({ id, created_at: '2026-01-01T00:00:00Z', data: { title: id, stage, moved } });
  const P = (day: string, text: string, starred?: boolean, mood?: string | null) => ({ id: `p-${day}`, created_at: `${day}T20:00:00Z`, data: { day, text, starred, mood } });
  const none: BackData = { goods: [], intentions: [], seeds: [], pages: [] };

  it('knows a month string and moves between months across years', () => {
    expect(isMonth('2026-11')).toBe(true);
    for (const bad of ['2026-13', '2026-00', '2026-1', '26-11', '2026-11-01', '', 'x']) expect(isMonth(bad)).toBe(false);
    expect(monthOf('2026-11-30')).toBe('2026-11');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-03', -14)).toBe('2025-01');
    expect(shiftMonth('2026-03', 0)).toBe('2026-03');
    expect(monthName('2026-11')).toBe('November 2026');
  });

  it('is empty for a month with nothing in it', () => {
    const b = lookBack('2026-11', '2026-12-13', none);
    expect(b.empty).toBe(true);
    expect(b.line).toBeNull();
    expect(b.numbers).toEqual({ pages: 0, goods: 0, seeds: 0 });
  });

  it('keeps only that month, oldest good thing first', () => {
    const b = lookBack('2026-11', '2026-12-13', { ...none, goods: [G('late', '2026-11-20'), G('dec', '2026-12-01'), G('early', '2026-11-02'), G('oct', '2026-10-31')] });
    expect(b.goods.map((g) => g.id)).toEqual(['early', 'late']);
    expect(b.empty).toBe(false);
  });

  it('lists intentions that passed, not the ones still current or still to come', () => {
    const d = { ...none, intentions: [I('passed', '2026-11-03'), I('autumn', '2026-11-05', 'season'), I('winter', '2026-12-02', 'season'), I('later', '2026-12-20'), I('oct', '2026-10-05')] };
    // on 13 December an autumn season intention (set in November) has passed, and the day one too
    expect(lookBack('2026-11', '2026-12-13', d).intentions.map((i) => i.id)).toEqual(['passed', 'autumn']);
    // a winter season set on 2 December is still current, and one starting on the 20th has not begun
    expect(lookBack('2026-12', '2026-12-13', d).intentions).toEqual([]);
    // a month later, the winter one is still current and the 20 December day one has passed
    expect(lookBack('2026-12', '2027-01-05', d).intentions.map((i) => i.id)).toEqual(['later']);
  });

  it('lists seeds by the month they last moved, and never one that did not move', () => {
    const d = { ...none, seeds: [S('moved', '2026-11-09'), S('never'), S('other', '2026-10-09')] };
    const b = lookBack('2026-11', '2026-12-13', d);
    expect(b.seeds.map((s) => s.id)).toEqual(['moved']);
    expect(b.numbers.seeds).toBe(1);
  });

  it('only a starred page can lend a line, and it lends the first non-empty line of one page', () => {
    const pages = [P('2026-11-02', 'private words that must never show'), P('2026-11-05', '\n\n  A starred first line  \nSecond line stays home', true)];
    const b = lookBack('2026-11', '2026-12-13', { ...none, pages });
    expect(b.line).toEqual({ day: '2026-11-05', text: 'A starred first line' });
    const all = JSON.stringify(b);
    expect(all).not.toContain('private words');
    expect(all).not.toContain('Second line');
  });

  it('with no starred page there is no line, whatever else was written', () => {
    const b = lookBack('2026-11', '2026-12-13', { ...none, pages: [P('2026-11-02', 'plain words'), P('2026-11-03', 'also plain', false)] });
    expect(b.line).toBeNull();
    expect(JSON.stringify(b)).not.toContain('plain words');
    expect(b.numbers.pages).toBe(2);
    expect(b.empty).toBe(true);
  });

  it('a starred page that is empty lends nothing, and a mood-only page counts as written', () => {
    const b = lookBack('2026-11', '2026-12-13', { ...none, pages: [P('2026-11-02', '   ', true), P('2026-11-04', '', undefined, 'good')] });
    expect(b.line).toBeNull();
    expect(b.numbers.pages).toBe(1);
  });

  it('chooses the same starred page every time, and a starred page of another month never leaks in', () => {
    const pages = ['02', '09', '16', '23'].map((d) => P(`2026-11-${d}`, `line ${d}`, true)).concat([P('2026-10-30', 'october line', true)]);
    const a = lookBack('2026-11', '2026-12-13', { ...none, pages });
    const b = lookBack('2026-11', '2026-12-13', { ...none, pages: [...pages].reverse() });
    expect(a.line).toEqual(b.line);
    expect(a.line?.text).toMatch(/^line /);
    expect(lookBack('2026-10', '2026-12-13', { ...none, pages }).line?.text).toBe('october line');
  });

  it('cuts a very long first line', () => {
    const b = lookBack('2026-11', '2026-12-13', { ...none, pages: [P('2026-11-02', 'x'.repeat(900), true)] });
    expect(b.line!.text.length).toBeLessThanOrEqual(221);
  });
});
