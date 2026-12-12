// Leftovers from features that were removed. Kept tiny and pure so it can be tested.

/** Google Calendar sync was removed in 0.4.4. It left a few small flags and sync markers in this browser's storage; this clears them.
 *  It touches nothing else, and never touches your records. Returns how many entries it removed. */
export function forgetGoogleLeftovers(storage: Pick<Storage, 'length' | 'key' | 'removeItem'>): number {
  const stale: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && (k.startsWith('ines.google.') || k.startsWith('ines.gsync.'))) stale.push(k);
  }
  for (const k of stale) storage.removeItem(k);
  return stale.length;
}

/** Events copied in from Google Calendar before it was removed still carry the `g_id` Google gave them. Nothing else sets it. */
export function cameFromGoogle<T extends { data: Record<string, unknown> }>(events: T[]): T[] {
  return events.filter((e) => typeof e.data.g_id === 'string' && e.data.g_id !== '');
}
