<script lang="ts">
  import { dayLong, monthGrid, monthTitle, type PItem } from '../core/planner';
  import { monthMarks } from '../core/dayplan';

  let { date, map, todayIso }: { date: string; map: Map<string, PItem[]>; todayIso: string } = $props();
  const cells = $derived(monthGrid(date));
  const month = $derived(date.slice(0, 7));
  const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const marks = (d: string) => monthMarks(map.get(d) ?? []);
  const label = (d: string) => {
    const m = marks(d);
    const bits = [m.dots ? `${m.dots === 3 ? '3 or more' : m.dots} ${m.dots === 1 ? 'thing' : 'things'} to do` : 'nothing to do', m.appointment ? 'an appointment' : '', m.study ? 'a date from the Study' : ''].filter(Boolean);
    return `${dayLong(d)}: ${bits.join(', ')}`;
  };
</script>

<section class="card" aria-label={monthTitle(date)}>
  <h2>{monthTitle(date)}</h2>
  <div class="grid" role="grid" aria-label="Month, one box per day">
    {#each WD as w}<span class="wd" role="columnheader">{w}</span>{/each}
    {#each cells as d (d)}
      {#if d.slice(0, 7) === month}
        {@const m = marks(d)}
        <a class="cell" class:today={d === todayIso} href={`#planner/day/${d}`} role="gridcell" aria-label={label(d)}>
          <b>{Number(d.slice(8, 10))}</b>
          <span class="marks" aria-hidden="true">
            {#each Array(m.dots) as _, n (n)}<i class="dot"></i>{/each}{#if m.appointment}<i class="ring"></i>{/if}{#if m.study}<i class="sq"></i>{/if}
          </span>
        </a>
      {:else}<span class="blank" role="gridcell" aria-hidden="true"></span>{/if}
    {/each}
  </div>
  <p class="key muted small"><span><i class="dot"></i>How many things: up to three dots</span><span><i class="ring"></i>An appointment</span><span><i class="sq"></i>A date from the Study</span></p>
  <p class="muted small">Only dots, never words, so nothing can spill across days. Tap a day to open it.</p>
</section>

<style>
  h2 { font-size: 1.7rem; margin-bottom: 0.5rem; }
  .grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
  .wd { font-size: 0.74rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); text-align: center; padding-bottom: 0.2rem; }
  .cell { display: grid; align-content: space-between; justify-items: center; min-height: 4.2rem; padding: 0.4rem 0.2rem; border: 1px solid var(--line); border-radius: 12px; background: var(--page); text-decoration: none; color: var(--ink); }
  .cell.today { border: 2px solid var(--accent); }
  .cell b { font-weight: 600; font-size: 1.02rem; }
  .blank { min-height: 4.2rem; }
  .marks { display: inline-flex; gap: 3px; align-items: center; min-height: 12px; }
  .dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: var(--accent); }
  .ring { display: inline-block; width: 11px; height: 11px; border-radius: 50%; border: 2px solid var(--event); }
  .sq { display: inline-block; width: 10px; height: 10px; border-radius: 3px; background: var(--muted); }
  .key { display: flex; gap: 0.3rem 1.1rem; flex-wrap: wrap; margin: 0.8rem 0 0.2rem; }
  .key span { display: inline-flex; align-items: center; gap: 0.4rem; }
  .small { font-size: 0.88rem; }
  @media (max-width: 560px) { .cell { min-height: 3.4rem; border-radius: 10px; } .blank { min-height: 3.4rem; } .grid { gap: 4px; } .dot { width: 7px; height: 7px; } .ring { width: 9px; height: 9px; } .sq { width: 8px; height: 8px; } }
</style>
