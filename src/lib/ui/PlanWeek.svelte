<script lang="ts">
  import { dayNum, dayLong, monthName, weekdayShort, type PItem } from '../core/planner';
  import { LOAD_WORD, hm, loadLevel, spoken } from '../core/dayplan';

  type Row = { id: string; data: Record<string, any> };
  let { days, map, todayIso, waiting, onItem, onMove }: {
    days: string[]; map: Map<string, PItem[]>; todayIso: string; waiting: Row[];
    onItem: (i: PItem) => void; onMove: (id: string, day: string) => void;
  } = $props();
  let openDay = $state<string | null>(null);
  const things = (d: string) => (map.get(d) ?? []).filter((i) => i.kind !== 'chip');
  const chips = (d: string) => (map.get(d) ?? []).filter((i) => i.kind === 'chip');
  const when = (i: PItem) => (i.allDay || i.start == null ? '' : ` ${hm(i.start)}`);
  function pick(id: string, d: string) { onMove(id, d); openDay = null; }
</script>

<div class="week" role="list" aria-label="This week">
  {#each days as d (d)}
    {@const level = loadLevel(map.get(d) ?? [])}
    <section class="d" class:today={d === todayIso} role="listitem" aria-label={dayLong(d)}>
      <a class="date" href={`#planner/day/${d}`} aria-label={`Open ${dayLong(d)}`}>
        <b>{weekdayShort(d)}</b><span>{dayNum(d)} {monthName(d).slice(0, 3)}{d === todayIso ? ' · today' : ''}</span>
      </a>
      <div class="lines">
        {#each things(d) as i (i.key)}
          <button class="line" class:fixed={i.kind === 'event'} class:done={i.done} onclick={() => onItem(i)} aria-label={spoken(i)}>
            {#if i.kind === 'event'}<span class="chip">Fixed</span>{/if}{#if i.kind === 'due'}<span class="chip">Deadline</span>{/if}<span class="t">{i.title}{when(i)}</span>
          </button>
        {/each}
        {#each chips(d) as i (i.key)}<a class="line chiplink" href={i.href}><span class="chip">{i.room}</span><span class="t">{i.title}</span></a>{/each}
        {#if !things(d).length && !chips(d).length}<span class="muted">Nothing planned</span>{/if}
        {#if openDay === d}
          <div class="move">
            {#if waiting.length}
              <label for={`mv-${d}`}>Which task?</label>
              <select id={`mv-${d}`} onchange={(e) => { const v = e.currentTarget.value; if (v) pick(v, d); }}>
                <option value="">Choose…</option>
                {#each waiting as t (t.id)}<option value={t.id}>{t.data.title}</option>{/each}
              </select>
            {:else}<span class="muted small">Nothing is waiting for a day.</span>{/if}
            <button class="btn" onclick={() => (openDay = null)}>Close</button>
          </div>
        {:else if d >= todayIso}
          <button class="btn mvb" onclick={() => (openDay = d)}>Move something here…</button>
        {/if}
      </div>
      <span class="load" title={`${LOAD_WORD[level]}: a rough picture of the time planned`}>
        <span class="dots" aria-hidden="true">{#each [1, 2, 3, 4] as n}<i class:on={n <= level}></i>{/each}</span>
        <span class="muted small">{LOAD_WORD[level]}</span>
      </span>
    </section>
  {/each}
</div>

<style>
  .week { border: 1px solid var(--line); border-radius: 16px; background: var(--page); overflow: hidden; }
  .d { display: grid; grid-template-columns: 6.5rem minmax(0, 1fr) auto; gap: 0.4rem 1rem; padding: 0.7rem 1rem; border-bottom: 1px solid var(--line); align-items: start; }
  .d:last-child { border-bottom: 0; }
  .d.today { background: var(--soft); }
  .date { display: grid; text-decoration: none; color: var(--ink); min-height: 44px; align-content: center; }
  .date b { font-family: var(--display); font-size: 1.4rem; font-weight: 400; }
  .date span { font-size: 0.84rem; color: var(--muted); }
  .lines { display: grid; gap: 0.1rem; min-width: 0; }
  .line { display: flex; gap: 0.5rem; align-items: baseline; min-height: 40px; background: none; border: 0; text-align: left; padding: 0.2rem 0; color: var(--ink); font-size: 0.98rem; text-decoration: none; }
  .line .t { overflow-wrap: anywhere; min-width: 0; }
  .line.done .t { text-decoration: line-through; color: var(--muted); }
  .chiplink .t { text-decoration: underline; color: var(--link); }
  .chip { border: 1px solid var(--line); border-radius: 999px; padding: 0 0.55rem; font-size: 0.78rem; white-space: nowrap; }
  .fixed .chip { border-color: var(--event); }
  .mvb { justify-self: start; margin-top: 0.2rem; }
  .move { display: flex; gap: 0.5rem; flex-wrap: wrap; align-items: center; margin-top: 0.3rem; }
  .move select { max-width: 100%; min-width: 0; }
  .load { display: grid; justify-items: end; gap: 0.1rem; }
  .dots { display: inline-flex; gap: 4px; }
  .dots i { width: 11px; height: 11px; border-radius: 50%; border: 2px solid var(--muted); }
  .dots i.on { background: var(--accent); border-color: var(--accent); }
  .small { font-size: 0.82rem; }
  @media (max-width: 640px) {
    .d { grid-template-columns: 4.6rem minmax(0, 1fr); padding: 0.6rem 0.7rem; }
    .load { grid-column: 2; justify-items: start; grid-auto-flow: column; gap: 0.5rem; align-items: center; }
  }
</style>
