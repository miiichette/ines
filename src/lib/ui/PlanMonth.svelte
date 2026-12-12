<script lang="ts">
  import { dayLong, dayNum, weekdayShort, type PItem } from '../core/planner';

  let { days, month, map, todayIso, onItem, onDay }: {
    days: string[]; month: string; map: Map<string, PItem[]>; todayIso: string; onItem: (it: PItem) => void; onDay: (day: string) => void;
  } = $props();
  const MAX = 3;
  const label = (i: PItem) => (i.kind === 'task' ? `Task: ${i.title}` : i.kind === 'due' ? `Deadline: ${i.title}` : i.g ? `${i.title}, synced with Google Calendar` : i.title);
  const count = (d: string) => (map.get(d) ?? []).length;
</script>

<div class="wrap">
  <div class="wk" aria-hidden="true">{#each days.slice(0, 7) as d}<span>{weekdayShort(d)}</span>{/each}</div>
  <div class="mg">
    {#each days as d}
      {@const items = map.get(d) ?? []}
      <div class="cell" class:out={d.slice(0, 7) !== month} class:today={d === todayIso}>
        <button class="num" onclick={() => onDay(d)} aria-label={`Open ${dayLong(d)}${count(d) ? `, ${count(d)} ${count(d) === 1 ? 'item' : 'items'}` : ''}`}>{dayNum(d)}</button>
        <ul class="full">
          {#each items.slice(0, MAX) as i (i.key)}
            <li>
              {#if i.kind === 'chip'}
                <a class="it chip" href={i.href}>{i.title}</a>
              {:else}
                <button class="it {i.kind}" class:done={i.done} style:--c={i.kind === 'event' ? `var(--cal-${i.slot})` : 'var(--muted)'} onclick={() => onItem(i)} aria-label={label(i)}>{#if i.g}<span class="gm" title="Synced with Google Calendar" aria-hidden="true">G</span>{/if}{i.title}</button>
              {/if}
            </li>
          {/each}
          {#if items.length > MAX}<li><button class="more" onclick={() => onDay(d)}>+{items.length - MAX} more</button></li>{/if}
        </ul>
        {#if items.length}
          <span class="dots" aria-hidden="true">{#each items.slice(0, 4) as i}<i style:background={i.kind === 'event' ? `var(--cal-${i.slot})` : 'var(--muted)'}></i>{/each}</span>
        {/if}
      </div>
    {/each}
  </div>
</div>

<style>
  .wrap { border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); overflow: hidden; }
  .wk, .mg { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }
  .wk span { padding: 0.45rem 0.3rem; text-align: center; font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); font-weight: 600; border-bottom: 1px solid var(--line); }
  .cell { min-height: 6.6rem; border-right: 1px solid var(--line); border-bottom: 1px solid var(--line); padding: 0.2rem 0.25rem; display: grid; align-content: start; gap: 0.1rem; min-width: 0; }
  .cell:nth-child(7n) { border-right: 0; }
  .cell.out { background: color-mix(in srgb, var(--page) 55%, var(--surface)); }
  .cell.out .num { color: var(--muted); }
  .num { justify-self: start; min-height: 44px; min-width: 44px; background: none; border: 0; font-weight: 600; border-radius: 999px; }
  .cell.today .num { background: var(--accent); color: var(--accent-ink); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.15rem; }
  .it { display: block; width: 100%; text-align: left; border: 0; border-left: 3px solid var(--c, var(--muted)); border-radius: 5px; padding: 0 0.3rem; font-size: 0.8rem; line-height: 1.35; background: color-mix(in srgb, var(--c, var(--muted)) 20%, var(--page)); color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-decoration: none; min-height: 1.4rem; }
  .it.task, .it.due { border-left-style: dashed; background: transparent; outline: 1px dashed var(--line); outline-offset: -1px; }
  .it.chip { border-left-color: var(--muted); background: transparent; display: block; }
  .it.done { text-decoration: line-through; color: var(--muted); }
  .more { background: none; border: 0; color: var(--link); text-decoration: underline; font-size: 0.8rem; min-height: 1.6rem; padding: 0 0.3rem; }
  .dots { display: none; gap: 3px; padding: 0 0.3rem 0.3rem; }
  .dots i { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
  @media (max-width: 640px) {
    .cell { min-height: 4.4rem; padding: 0.1rem; justify-items: center; }
    .full { display: none; }
    .dots { display: flex; }
    .num { min-width: 36px; }
  }
</style>
