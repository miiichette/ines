// Breaking a big task into small steps. Two halves:
//  1. a prompt the owner copies and pastes into Claude herself (nothing is sent from here), and
//  2. a tolerant reader for whatever she pastes back.
// Sizes are only starting guesses; the owner's own usual times replace them later.

import { SIZES, STEP_KINDS, ENERGIES } from './schemas';

export type Size = (typeof SIZES)[number];
export type StepKind = (typeof STEP_KINDS)[number];
export type Energy = (typeof ENERGIES)[number];

export interface Step {
  text: string;
  done: boolean;
  size?: Size | null;
  kind?: StepKind | null;
  energy?: Energy | null;
  /** Minutes it really took with the focus timer (kept for learned minutes later). */
  took?: number | null;
}

/** Starting guesses, in minutes. Shown to the owner as guesses. */
export const SIZE_MIN: Record<Size, number> = { quick: 10, short: 25, medium: 45, long: 90 };
export const SIZE_LABEL: Record<Size, string> = { quick: 'Quick', short: 'Short', medium: 'Medium', long: 'Long' };
export const KIND_LABEL: Record<StepKind, string> = { do: 'Do', buy: 'Buy', find: 'Find out', wait: 'Wait' };
export const MAX_STEPS = 50;
export const MAX_TEXT = 300;

export function buildBreakdownPrompt(title: string, context = ''): string {
  const t = title.trim() || '[the task]';
  const c = context.trim();
  return [
    `I have a task I find hard to start: "${t}".`,
    c ? `Some context: ${c}` : '',
    '',
    'Break it into small, concrete steps I can do one at a time. Write each step as one line in exactly this format:',
    'Step | size | energy | type',
    '',
    `- size: quick (about ${SIZE_MIN.quick} minutes), short (about ${SIZE_MIN.short}), medium (about ${SIZE_MIN.medium}) or long (about ${SIZE_MIN.long}). Split anything bigger than long.`,
    '- energy: low, medium or high.',
    '- type: do, buy, find out or wait.',
    '- Give every purchase its own "buy" line, one item per line.',
    '- For anything I have to wait for (drying, delivery, a reply), use a "wait" line and say how long in the step itself.',
    '- Put the easiest first step first.',
    '- Reply with the lines only: no headings, no numbering, no commentary.'
  ].filter((l, i, a) => l !== '' || (i > 0 && a[i - 1] !== '')).join('\n');
}

const SIZE_WORDS: Record<string, Size> = {
  quick: 'quick', tiny: 'quick', small: 'quick',
  short: 'short',
  medium: 'medium', mid: 'medium',
  long: 'long', big: 'long', large: 'long'
};
const ENERGY_WORDS: Record<string, Energy> = {
  low: 'low', 'low energy': 'low', medium: 'medium', mid: 'medium', 'medium energy': 'medium', high: 'high', 'high energy': 'high'
};
const KIND_WORDS: Record<string, StepKind> = {
  do: 'do', action: 'do',
  buy: 'buy', purchase: 'buy', shop: 'buy', shopping: 'buy',
  find: 'find', 'find out': 'find', research: 'find', 'look up': 'find', decide: 'find',
  wait: 'wait', waiting: 'wait'
};

/** Normalise one label to a size, energy or kind. "medium" is ambiguous: the position it was found in decides. */
export function sizeOf(s: string): Size | null { return SIZE_WORDS[s.trim().toLowerCase().replace(/[.()]/g, '')] ?? null; }
export function energyOf(s: string): Energy | null { return ENERGY_WORDS[s.trim().toLowerCase().replace(/[.()]/g, '')] ?? null; }
export function kindOf(s: string): StepKind | null { return KIND_WORDS[s.trim().toLowerCase().replace(/[.()]/g, '')] ?? null; }

export interface ParseResult {
  steps: Step[];
  /** Lines ignored because they looked like headings, code fences or were empty after cleaning. */
  ignored: number;
  /** Lines whose text was longer than the limit and was shortened. */
  shortened: number;
  /** Lines beyond the room left in the step list. */
  overflow: number;
}

/** Turn pasted text into steps. Lines in the asked-for format get sizes and kinds; plain lines become plain steps. */
export function parseBreakdown(input: string, room = MAX_STEPS): ParseResult {
  const out: Step[] = [];
  let ignored = 0, shortened = 0, overflow = 0;
  for (const raw of input.replace(/\r/g, '').split('\n')) {
    let line = raw.trim();
    if (!line) continue;
    if (/^(```|#{1,6}\s|---+$|===+$)/.test(line) || /^\|?\s*-{2,}[-|\s:]*$/.test(line)) { ignored++; continue; }
    line = line.replace(/^\s*(?:[-*•–]|\d+[.)])\s+/, '').replace(/^\[\s?[xX ]?\s?\]\s+/, '').replace(/^\*\*(.+)\*\*$/, '$1').trim();
    // a markdown table row: | a | b | c |
    if (line.startsWith('|')) line = line.replace(/^\|/, '').replace(/\|\s*$/, '').trim();
    if (!line) { ignored++; continue; }
    const parts = line.split('|').map((p) => p.trim());
    let text = parts[0] ?? '';
    let size: Size | null = null, energy: Energy | null = null, kind: StepKind | null = null;
    const rest = parts.slice(1).filter(Boolean);
    if (rest.length) {
      // Words that mean only one thing go first (quick, low, buy ...). "medium" can be a size or an energy, so it takes whichever
      // slot is still empty, and by position when both are: first part = size, second = energy (the asked-for order).
      const ambiguous: number[] = [];
      rest.forEach((r, i) => {
        const k = kindOf(r); if (k) { if (!kind) kind = k; return; }
        const w = r.trim().toLowerCase().replace(/[.()]/g, '');
        if (w === 'medium' || w === 'mid' || w === 'medium energy') { if (w === 'medium energy') { if (!energy) energy = 'medium'; } else ambiguous.push(i); return; }
        const e = energyOf(r); if (e) { if (!energy) energy = e; return; }
        const s = sizeOf(r); if (s) { if (!size) size = s; }
      });
      for (const i of ambiguous) {
        if (!size && (i === 0 || energy)) size = 'medium';
        else if (!energy) energy = 'medium';
        else if (!size) size = 'medium';
      }
    }
    if (/^[A-Za-z ]+:$/.test(text) && !rest.length) { ignored++; continue; }
    text = text.replace(/\s+/g, ' ').trim();
    if (!text) { ignored++; continue; }
    if (text.length > MAX_TEXT) { text = text.slice(0, MAX_TEXT - 1).trimEnd() + '…'; shortened++; }
    if (out.length >= room) { overflow++; continue; }
    const step: Step = { text, done: false };
    if (size && kind !== 'wait') step.size = size;
    if (energy) step.energy = energy;
    if (kind) step.kind = kind;
    out.push(step);
  }
  return { steps: out, ignored, shortened, overflow };
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/** Add new steps to an existing list without repeating a step that is already there. */
export function mergeSteps(existing: Step[], incoming: Step[]): { steps: Step[]; added: number; duplicates: number; overflow: number } {
  const seen = new Set(existing.map((s) => norm(s.text)));
  const steps = [...existing];
  let added = 0, duplicates = 0, overflow = 0;
  for (const s of incoming) {
    if (seen.has(norm(s.text))) { duplicates++; continue; }
    if (steps.length >= MAX_STEPS) { overflow++; continue; }
    seen.add(norm(s.text));
    const { took: _t, ...rest } = s; // how long a step took belongs to that one step, never to a copy
    steps.push({ ...rest, done: false });
    added++;
  }
  return { steps, added, duplicates, overflow };
}

export interface Summary {
  /** Steps not ticked off yet. */
  open: number;
  /** Minutes of work left, from the sizes given. Waiting is not work. */
  workMin: number;
  /** Open work steps with no size yet (not counted in workMin). */
  unsized: number;
  waits: number;
  buy: string[];
}

/** What is left. `minutes` lets learned times replace the starting guesses. */
export function summarize(steps: Step[], minutes: Record<Size, number> = SIZE_MIN): Summary {
  const s: Summary = { open: 0, workMin: 0, unsized: 0, waits: 0, buy: [] };
  for (const st of steps) {
    if (st.done) continue;
    s.open++;
    if (st.kind === 'wait') { s.waits++; continue; }
    if (st.kind === 'buy') s.buy.push(st.text);
    if (st.size) s.workMin += minutes[st.size]; else s.unsized++;
  }
  return s;
}

/** "about 2 h 15", "45 min". */
export function durationLabel(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}
