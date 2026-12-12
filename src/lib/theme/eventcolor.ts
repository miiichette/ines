/**
 * The one colour events use in the Planner (a lighter violet for dark atmospheres, a darker one for light ones).
 * It is never the only signal: events are also labelled "Event" in words. It is contrast-tested against every built-in
 * atmosphere (tests/theme.test.ts). This is the former default calendar colour, so existing events look the same as before.
 */
export const EVENT_COLOR = { dark: '#c9a0e0', light: '#7a3fa8' };

export const eventColor = (dark: boolean): string => (dark ? EVENT_COLOR.dark : EVENT_COLOR.light);

export function applyEventColor(dark: boolean, root: HTMLElement = document.documentElement): void {
  root.style.setProperty('--event', eventColor(dark));
}
