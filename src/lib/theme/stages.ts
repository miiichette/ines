/**
 * Chapter stage colours. Two sets: lighter tones for dark atmospheres, darker tones for light ones, so each stays
 * clearly visible against the page. Colour is never the only signal: every stage also has a name and a progress
 * circle that fills up (see `fraction`). The contrast of every colour is tested for every built-in atmosphere.
 */
export const STAGES = ['idea', 'drafting', 'drafted', 'revising', 'done'] as const;
export type Stage = (typeof STAGES)[number];

/** How "full" the progress circle is for each stage. */
export const STAGE_FRACTION: Record<Stage, number> = { idea: 0, drafting: 0.25, drafted: 0.5, revising: 0.75, done: 1 };

export const STAGE_COLORS: { dark: Record<Stage, string>; light: Record<Stage, string> } = {
  dark: { idea: '#9fa9b5', drafting: '#f0a45c', drafted: '#6ab0f0', revising: '#c995e8', done: '#6fd08c' },
  light: { idea: '#5f6b78', drafting: '#a85400', drafted: '#1f68b3', revising: '#8a3fb0', done: '#237340' }
};

export function stageColors(dark: boolean): Record<Stage, string> {
  return dark ? STAGE_COLORS.dark : STAGE_COLORS.light;
}

export function applyStageColors(dark: boolean, root: HTMLElement = document.documentElement): void {
  const c = stageColors(dark);
  for (const s of STAGES) root.style.setProperty(`--stage-${s}`, c[s]);
}
