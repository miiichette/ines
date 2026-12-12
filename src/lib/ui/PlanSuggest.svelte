<script lang="ts">
  import { anotherTime, busyBlocks, duration, hm, minutesOf, proposeDay, type Busy, type Mode, type Proposal } from '../core/dayplan';
  import { CAPACITY } from '../core/dayplan';
  import { dayLong } from '../core/planner';

  type Row = { id: string; data: Record<string, any> };
  let { day, isToday, isPast, nowMin, mode, pool, busy, used, proposals = $bindable([]), onAccept }: {
    day: string; isToday: boolean; isPast: boolean; nowMin: number; mode: Mode; pool: Row[]; busy: Busy[]; used: number;
    proposals: Proposal[]; onAccept: (list: Proposal[]) => void;
  } = $props();

  let skipped = $state<string[]>([]);
  let message = $state('');
  let asked = $state(false);
  const byId = (id: string) => pool.find((t) => t.id === id);
  const info = (id: string) => { const t = byId(id); return { title: String(t?.data.title ?? ''), minutes: minutesOf(t?.data.minutes), assumed: !t?.data.minutes, energy: t?.data.energy as string | undefined }; };

  // A different day starts a fresh question. Suggestions are never kept: they are only a view.
  let forDay = '';
  $effect(() => { if (day !== forDay) { forDay = day; proposals = []; skipped = []; message = ''; asked = false; } });

  function plan() {
    message = ''; asked = true;
    proposals = proposeDay({ busy, pool: pool.map((t) => ({ id: t.id, minutes: minutesOf(t.data.minutes), energy: t.data.energy })), nowMin: isToday ? nowMin : null, capacity: CAPACITY[mode], used, skip: new Set(skipped) });
    if (!proposals.length) message = pool.length ? 'Nothing more fits today without crowding it. That is a fine answer, and nothing was changed.' : 'Nothing is waiting for a day.';
  }
  function another(p: Proposal) {
    const t = anotherTime(busy, proposals, p);
    if (t === null) { message = 'No other gap that day for this one.'; return; }
    message = '';
    proposals = proposals.map((x) => (x.id === p.id ? { ...x, start: t } : x)).sort((a, b) => a.start - b.start);
  }
  function notToday(p: Proposal) { skipped = [...skipped, p.id]; proposals = proposals.filter((x) => x.id !== p.id); message = 'Left out for now. It is still in your list.'; }
  function accept(p: Proposal) { onAccept([p]); proposals = proposals.filter((x) => x.id !== p.id); message = ''; }
  function acceptAll() { onAccept(proposals); proposals = []; message = ''; }
  function close() { proposals = []; message = ''; asked = false; }
  const energyWord = (e?: string) => (e === 'low' ? 'low energy' : e === 'high' ? 'high energy' : e === 'medium' ? 'medium energy' : '');
</script>

<section class="card" aria-labelledby="ps-h">
  <h2 id="ps-h">{proposals.length ? 'A suggestion' : 'Plan my day'}</h2>
  {#if isPast}
    <p class="muted small">This day has passed, so nothing is suggested.</p>
  {:else if !proposals.length}
    <p class="muted small">Suggests where the tasks waiting for a day could go on {isToday ? 'today' : dayLong(day)}. Nothing moves until you accept, and a gap is left between things.</p>
    {#if message}<p class="note" role="status">{message}</p>{/if}
    <button class="btn primary" onclick={plan} disabled={!pool.length} title={pool.length ? '' : 'Nothing is waiting for a day'}>{asked ? 'Suggest again' : 'Plan my day'}</button>
    {#if !pool.length}<p class="muted small">Nothing is waiting for a day.</p>{/if}
  {:else}
    <p class="muted small">Nothing moves until you accept. The trip to an appointment is kept free.</p>
    <ul>
      {#each proposals as p (p.id)}
        {@const i = info(p.id)}
        <li class="sug">
          <b>{hm(p.start)}–{hm(p.start + p.minutes)} · {i.title}</b>
          <span class="muted small">{duration(i.minutes)}{i.assumed ? ' (no length set, so 30 min is assumed)' : ''}{energyWord(i.energy) ? ' · ' + energyWord(i.energy) : ''}</span>
          <span class="acts">
            <button class="btn primary" onclick={() => accept(p)} aria-label={`Accept ${i.title} at ${hm(p.start)}`}>Accept</button>
            <button class="btn" onclick={() => another(p)} aria-label={`Another time for ${i.title}`}>Another time</button>
            <button class="btn" onclick={() => notToday(p)} aria-label={`Not today: ${i.title}`}>Not today</button>
          </span>
        </li>
      {/each}
    </ul>
    {#if message}<p class="note" role="status">{message}</p>{/if}
    <div class="acts">
      <button class="btn primary" onclick={acceptAll}>Accept all</button>
      <button class="btn" onclick={close}>Close</button>
    </div>
  {/if}
</section>

<style>
  h2 { font-size: 1.5rem; }
  .card { display: grid; gap: 0.6rem; align-content: start; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.6rem; }
  .sug { display: grid; gap: 0.25rem; padding: 0.7rem 0.8rem; border: 2px dashed var(--accent); border-radius: 14px; background: var(--page); overflow-wrap: anywhere; }
  .acts { display: flex; gap: 0.4rem; flex-wrap: wrap; }
  .note { margin: 0; padding: 0.5rem 0.8rem; border-left: 3px solid var(--accent); background: var(--soft); border-radius: 0 8px 8px 0; font-size: 0.92rem; }
  .small { font-size: 0.88rem; margin: 0; }
</style>
