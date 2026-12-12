<script lang="ts">
  import { clock, dayDiff, dayLong, dayNum, weekdayShort, type PItem } from '../core/planner';

  let { days, month, map, todayIso, onItem, onDay, onNew }: {
    days: string[]; month: string; map: Map<string, PItem[]>; todayIso: string; onItem: (it: PItem) => void; onDay: (day: string) => void; onNew: (day: string) => void;
  } = $props();

  // A month is a map, not a list: each day shows only how much is in it (coloured dots). Pick a day to read it below.
  // Nothing is drawn across the cells, so long events can never overlap their neighbours.
  const DOTS = 4;
  const count = (d: string) => (map.get(d) ?? []).length;
  const inMonth = (d: string) => d.slice(0, 7) === month;
  let picked = $state<string | null>(null);
  const selected = $derived(picked && days.includes(picked) ? picked : days.includes(todayIso) && inMonth(todayIso) ? todayIso : (days.find(inMonth) ?? days[0] ?? ''));
  const items = $derived(map.get(selected) ?? []);

  const kindLabel = (i: PItem) => (i.kind === 'task' ? 'Task' : i.kind === 'due' ? 'Deadline' : i.kind === 'chip' ? i.room ?? '' : 'Event');
  const when = (i: PItem) => {
    if (i.kind === 'event' && i.startDate && i.endDate && i.endDate > i.startDate) return `Day ${dayDiff(i.startDate, selected) + 1} of ${dayDiff(i.startDate, i.endDate) + 1}`;
    return i.allDay ? 'All day' : `${clock(i.start ?? 0)}–${clock(i.end ?? 0)}`;
  };
  const dot = (i: PItem) => (i.kind === 'event' ? `var(--cal-${i.slot})` : 'var(--muted)');
  const cellLabel = (d: string) => `${dayLong(d)}${count(d) ? `, ${count(d)} ${count(d) === 1 ? 'item' : 'items'}` : ', nothing planned'}`;
</script>

<div class="wrap">
  <div class="wk" aria-hidden="true">{#each days.slice(0, 7) as d}<span>{weekdayShort(d)}</span>{/each}</div>
  <div class="mg" role="group" aria-label="Pick a day to see what is on it">
    {#each days as d}
      {@const its = map.get(d) ?? []}
      <button class="cell" class:out={!inMonth(d)} class:today={d === todayIso} class:sel={d === selected} aria-pressed={d === selected} aria-label={cellLabel(d)} onclick={() => (picked = d)}>
        <span class="num">{dayNum(d)}</span>
        {#if its.length}
          <span class="dots" aria-hidden="true">
            {#each its.slice(0, DOTS) as i}<i class={i.kind === 'task' || i.kind === 'due' ? 'ring' : ''} style:--c={dot(i)}></i>{/each}
            {#if its.length > DOTS}<b>+{its.length - DOTS}</b>{/if}
          </span>
        {/if}
      </button>
    {/each}
  </div>
</div>

{#if selected}
  <section class="card day" aria-label={dayLong(selected)}>
    <div class="head">
      <h2>{dayLong(selected)}{#if selected === todayIso} <span class="tag">Today</span>{/if}</h2>
      <div class="acts">
        <button class="btn" onclick={() => onNew(selected)}>New event</button>
        <button class="btn" onclick={() => onDay(selected)}>Open this day</button>
      </div>
    </div>
    {#if items.length}
      <ul>
        {#each items as i (i.key)}
          <li>
            <span class="meta"><span class="tm">{when(i)}</span> <span class="muted small kind">{kindLabel(i)}{i.where ? ` · ${i.where}` : ''}</span></span>
            <span class="sw" style:background={dot(i)} class:ring={i.kind === 'task' || i.kind === 'due'} aria-hidden="true"></span>
            {#if i.kind === 'chip'}
              <a href={i.href}>{i.title}</a>
            {:else}
              <button class="lnk" class:done={i.done} onclick={() => onItem(i)}>{#if i.g}<span class="gm" title="Synced with Google Calendar" aria-hidden="true">G</span>{/if}{i.title}</button>
            {/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="muted">Nothing is planned for this day. A calm day is allowed.</p>
    {/if}
  </section>
{/if}

<style>
  .wrap { border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); overflow: hidden; }
  .wk, .mg { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }
  .wk span { padding: 0.45rem 0.3rem; text-align: center; font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); font-weight: 600; border-bottom: 1px solid var(--line); }
  .cell { min-height: 4.4rem; border: 0; border-right: 1px solid var(--line); border-bottom: 1px solid var(--line); border-radius: 0; background: none; padding: 0.3rem 0.2rem; display: grid; align-content: start; justify-items: center; gap: 0.25rem; min-width: 0; cursor: pointer; }
  .cell:nth-child(7n) { border-right: 0; }
  .cell.out { background: color-mix(in srgb, var(--page) 55%, var(--surface)); }
  .cell.out .num { color: var(--muted); }
  .num { min-width: 2rem; min-height: 2rem; display: inline-grid; place-items: center; border-radius: 999px; font-weight: 600; }
  .cell.today .num { background: var(--accent); color: var(--accent-ink); }
  .cell.sel { outline: 2px solid var(--link); outline-offset: -2px; background: color-mix(in srgb, var(--link) 10%, var(--surface)); }
  .dots { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 3px 4px; max-width: 100%; }
  .dots i { width: 9px; height: 9px; border-radius: 50%; background: var(--c); display: inline-block; }
  .dots i.ring { background: transparent; border: 2px solid var(--c); box-sizing: border-box; }
  .dots b { font-size: 0.72rem; font-weight: 600; color: var(--muted); }
  .day { margin-top: 0.8rem; }
  .head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1rem; }
  h2 { font-size: 1.4rem; overflow-wrap: anywhere; }
  .tag { font-size: 0.8rem; font-weight: 600; padding: 0.1rem 0.5rem; border: 1px solid var(--line); border-radius: 999px; vertical-align: middle; }
  .acts { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  ul { list-style: none; margin: 0.5rem 0 0; padding: 0; display: grid; gap: 0.2rem; }
  li { display: grid; grid-template-columns: 7.5rem auto minmax(0, 1fr); gap: 0.2rem 0.6rem; align-items: baseline; padding: 0.3rem 0; border-top: 1px solid var(--line); }
  li:first-child { border-top: 0; }
  .meta { display: contents; }
  .tm { grid-column: 1; grid-row: 1; font-variant-numeric: tabular-nums; color: var(--muted); font-size: 0.9rem; }
  .sw { grid-column: 2; grid-row: 1; }
  .lnk, li a { grid-column: 3; grid-row: 1; }
  .sw { width: 0.7rem; height: 0.7rem; border-radius: 50%; display: inline-block; align-self: center; }
  .sw.ring { background: transparent !important; border: 2px solid var(--muted); box-sizing: border-box; }
  .lnk { background: none; border: 0; padding: 0; min-height: 44px; text-align: left; color: var(--link); text-decoration: underline; font: inherit; overflow-wrap: anywhere; }
  .lnk.done { text-decoration: line-through; color: var(--muted); }
  li a { color: var(--link); overflow-wrap: anywhere; }
  .kind { grid-column: 2 / 4; grid-row: 2; margin-top: -0.4rem; }
  .small { font-size: 0.86rem; }
  .kind, .tm { overflow-wrap: anywhere; min-width: 0; }
  .meta { min-width: 0; }
  @media (max-width: 640px) {
    li { grid-template-columns: auto minmax(0, 1fr); }
    .meta { display: block; grid-column: 2; grid-row: 2; margin-top: -0.4rem; }
    .tm, .kind { grid-column: auto; grid-row: auto; margin: 0; }
    .kind::before { content: '· '; }
    .sw { grid-column: 1; }
    .lnk, li a { grid-column: 2; }
    .cell { min-height: 3.8rem; padding: 0.2rem 0.1rem; }
  }
</style>
