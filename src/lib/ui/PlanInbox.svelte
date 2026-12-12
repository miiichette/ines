<script lang="ts">
  import { app } from '../app.svelte';
  import { clock, dayShort, freeSlot, type PItem } from '../core/planner';

  type Row = { id: string; data: Record<string, any> };
  let { tasks, filter, resting, todayIso, tomorrowIso, nowMin, busy, onFilter, onSchedule, onTick }: {
    tasks: Row[]; filter: 'all' | 'low' | 'quick'; resting: number; todayIso: string; tomorrowIso: string; nowMin: number;
    busy: (day: string) => PItem[]; onFilter: (f: 'all' | 'low' | 'quick') => void;
    onSchedule: (id: string, day: string, start: number | null) => void; onTick: (id: string) => void;
  } = $props();

  let openId = $state<string | null>(null);
  let day = $state('');
  let time = $state('');
  let err = $state<string | null>(null);
  const FILTERS: ['all' | 'low' | 'quick', string][] = [['all', 'All'], ['low', 'Low energy'], ['quick', '10 min or less']];

  const metaOf = (t: Row) => [t.data.minutes ? `${t.data.minutes} min` : '', t.data.energy === 'low' ? 'low energy' : t.data.energy === 'high' ? 'high energy' : ''].filter(Boolean).join(' · ');
  const slotToday = (t: Row) => freeSlot(busy(todayIso), t.data.minutes ?? 30, nowMin);
  const slotTomorrow = (t: Row) => freeSlot(busy(tomorrowIso), t.data.minutes ?? 30, null);
  function openFor(t: Row) { openId = openId === t.id ? null : t.id; day = todayIso; time = ''; err = null; }
  function manual(t: Row) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) { err = 'Choose a day first.'; return; }
    const m = /^(\d{2}):(\d{2})$/.exec(time);
    onSchedule(t.id, day, m ? Number(m[1]) * 60 + Number(m[2]) : null);
    openId = null;
  }
  function pick(t: Row, d: string, start: number | null) { onSchedule(t.id, d, start); openId = null; }
</script>

<section class="card inbox" aria-labelledby="inb-h">
  <h2 id="inb-h">Waiting for a day</h2>
  <p class="muted small">Tasks without a day yet. They are never lost. Choose “Give a time” to place one.</p>
  <div class="row" role="group" aria-label="Filter the unscheduled tasks">
    {#each FILTERS as [id, name]}<button class="pill" aria-pressed={filter === id} onclick={() => onFilter(id)}>{name}</button>{/each}
  </div>
  {#if !tasks.length}
    <p class="muted empty">{filter === 'all' ? 'Every open task has a day, or there are none. Add one with Capture.' : 'No task matches. Energy and length are only what you entered yourself.'}</p>
  {/if}
  <ul>
    {#each tasks as t (t.id)}
      {@const meta = metaOf(t)}
      <li>
        <div class="line">
          <input type="checkbox" aria-label={`Mark ${t.data.title} done`} onchange={() => onTick(t.id)} />
          <span class="what">
            <button class="ttl" onclick={() => (app.openRecordId = t.id)}>{t.data.title}</button>
            {#if meta}<span class="meta muted">{meta}</span>{/if}
          </span>
          <button class="btn give" aria-expanded={openId === t.id} onclick={() => openFor(t)}>Give a time…</button>
        </div>
        {#if openId === t.id}
          {@const st = slotToday(t)}
          {@const sm = slotTomorrow(t)}
          <div class="pop" role="group" aria-label={`Choose a time for ${t.data.title}`}>
            {#if st != null}
              <button class="btn" onclick={() => pick(t, todayIso, st)}>Today at {clock(st)}</button>
            {:else}<span class="muted small">No free gap left today.</span>{/if}
            {#if sm != null}
              <button class="btn" onclick={() => pick(t, tomorrowIso, sm)}>Tomorrow at {clock(sm)}</button>
            {/if}
            <button class="btn" onclick={() => pick(t, todayIso, null)}>Today, no set time</button>
            <div class="manual">
              <label for={`pd-${t.id}`}>Another day</label>
              <input id={`pd-${t.id}`} type="date" bind:value={day} />
              <label for={`pt-${t.id}`}>Time (optional)</label>
              <input id={`pt-${t.id}`} type="time" bind:value={time} />
              <button class="btn primary" onclick={() => manual(t)}>Set</button>
            </div>
            {#if err}<p class="err" role="alert">{err}</p>{/if}
          </div>
        {/if}
      </li>
    {/each}
  </ul>
  {#if resting > 0}<p class="muted small">{resting} more {resting === 1 ? 'task is' : 'tasks are'} resting today. Nothing was moved or changed.</p>{/if}
</section>

<style>
  .inbox { display: grid; gap: 0.6rem; align-content: start; }
  h2 { font-size: 1.5rem; }
  .row { display: grid; grid-template-columns: repeat(3, auto); justify-content: start; gap: 0.35rem; }
  .row :global(.pill) { padding-left: 0.8rem; padding-right: 0.8rem; font-size: 0.92rem; white-space: nowrap; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.3rem; }
  li { border: 1px solid var(--line); border-radius: 12px; padding: 0.3rem 0.6rem; }
  /* the title gets the whole width; details and the button share the line under it */
  .line { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; column-gap: 0.6rem; }
  .line input { grid-column: 1; grid-row: 1 / span 2; align-self: start; margin-top: 0.7rem; }
  .what { display: contents; }
  .ttl { grid-column: 2 / 4; grid-row: 1; justify-self: stretch; }
  .meta { grid-column: 2; grid-row: 2; align-self: center; }
  .line input[type='checkbox'] { width: 1.3rem; height: 1.3rem; accent-color: var(--accent); }
  .ttl { background: none; border: 0; text-align: left; min-height: 0; overflow-wrap: anywhere; padding: 0.3rem 0 0.2rem; color: var(--ink); }
  .ttl:hover { text-decoration: underline; }
  .meta { font-size: 0.84rem; padding-bottom: 0.3rem; }
  /* still a 44 px touch target, but it adds no height to the row */
  .give { grid-column: 3; grid-row: 2; justify-self: end; white-space: nowrap; background: none; border: 0; color: var(--link); text-decoration: underline; text-underline-offset: 3px; font-size: 0.92rem; padding: 0 0.1rem 0 0.6rem; margin: -4px 0; min-height: 44px; }
  .give:hover { text-decoration-thickness: 2px; }
  .pop { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; padding: 0.4rem 0 0.6rem; }
  .manual { display: flex; flex-wrap: wrap; gap: 0.4rem 0.6rem; align-items: end; }
  .manual label { font-size: 0.85rem; }
  .manual input { min-height: 44px; }
  .small { font-size: 0.88rem; }
  .err { color: var(--link); width: 100%; }
  .empty { padding: 0.4rem 0; }
</style>
