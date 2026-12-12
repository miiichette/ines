// The minutes each size means right now: her own usual time where there is one, the starting guess otherwise.
// Read inside a $derived (it reads app.tick), so every screen that shows minutes follows a new timing at once.

import { app } from '../app.svelte';
import { sizeTimes, timingsOf, type SizeTimes, type Timing } from '../core/learned';

export function currentTimings(): Timing[] {
  app.tick;
  return timingsOf(app.store.list('task') as any);
}
export function currentTimes(): SizeTimes {
  return sizeTimes(currentTimings());
}
