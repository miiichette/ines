/**
 * Calendar colours: six slots, with a lighter set for dark atmospheres and a darker set for light ones.
 * A calendar's colour is never the only signal: its name always appears next to the colour in labels and menus.
 * Every colour is contrast-tested against every built-in atmosphere (tests/theme.test.ts).
 */
export const CAL_SLOTS = 6;
export const CAL_COLORS: { dark: string[]; light: string[] } = {
  dark: ['#7fc9a0', '#e0b85a', '#c9a0e0', '#ee9fb4', '#7fb8e8', '#f09a7a'],
  light: ['#1f7a52', '#8a6200', '#7a3fa8', '#a83a5c', '#1f62a8', '#b3501f']
};
export const CAL_COLOR_NAMES = ['Green', 'Gold', 'Violet', 'Rose', 'Blue', 'Coral'];

export const calendarColors = (dark: boolean): string[] => (dark ? CAL_COLORS.dark : CAL_COLORS.light);

export function applyCalendarColors(dark: boolean, root: HTMLElement = document.documentElement): void {
  calendarColors(dark).forEach((c, i) => root.style.setProperty(`--cal-${i}`, c));
}
