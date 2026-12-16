// Which cards Today shows, and in what order. Only the arrangement is stored: no card's content is ever changed, moved or deleted by
// hiding it, and a card with nothing to show today stays out of the way whether it is hidden or not.

export const TODAY_CARDS = [
  { id: 'tasks', name: 'Today’s list' },
  { id: 'garden', name: 'From your garden' },
  { id: 'events', name: 'Today’s events' },
  { id: 'people', name: 'From My People' },
  { id: 'meals', name: 'Today’s meals' },
  { id: 'care', name: 'Care' },
  { id: 'home', name: 'Home' },
  { id: 'money', name: 'Money' },
  { id: 'study', name: 'From the Study' }
] as const;
export type CardId = (typeof TODAY_CARDS)[number]['id'];
export const CARD_IDS: CardId[] = TODAY_CARDS.map((c) => c.id);
export const CARD_NAME = Object.fromEntries(TODAY_CARDS.map((c) => [c.id, c.name])) as Record<CardId, string>;

export interface TodayPrefs { order: string[]; hidden: string[] }
export const DEFAULT_TODAY_PREFS: TodayPrefs = { order: [], hidden: [] };

const isCard = (id: unknown): id is CardId => typeof id === 'string' && (CARD_IDS as string[]).includes(id);

/** The full order: the ids she arranged first, then any card she has not placed yet in its usual spot. Unknown and repeated ids are ignored,
 *  so a card added in a later version appears without her having to do anything. */
export function layout(p: Partial<TodayPrefs> | null | undefined): { order: CardId[]; hidden: Set<CardId> } {
  const seen = new Set<CardId>();
  const order: CardId[] = [];
  for (const id of Array.isArray(p?.order) ? p!.order! : []) if (isCard(id) && !seen.has(id)) { seen.add(id); order.push(id); }
  for (const id of CARD_IDS) if (!seen.has(id)) order.push(id);
  const hidden = new Set<CardId>((Array.isArray(p?.hidden) ? p!.hidden! : []).filter(isCard));
  return { order, hidden };
}

/** One step up or down. At either end nothing changes. */
export function moveCard(order: CardId[], id: CardId, dir: -1 | 1): CardId[] {
  const i = order.indexOf(id), j = i + dir;
  if (i < 0 || j < 0 || j >= order.length) return order;
  const next = order.slice();
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

export function withHidden(hidden: Set<CardId>, id: CardId, hide: boolean): CardId[] {
  const next = new Set(hidden);
  if (hide) next.add(id); else next.delete(id);
  return CARD_IDS.filter((c) => next.has(c));
}

/** True when nothing differs from the usual order with every card shown. */
export function isUsual(p: Partial<TodayPrefs> | null | undefined): boolean {
  const l = layout(p);
  return l.hidden.size === 0 && l.order.every((id, i) => id === CARD_IDS[i]);
}
