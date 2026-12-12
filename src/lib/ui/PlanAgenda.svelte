<script lang="ts">
  import { app } from '../app.svelte';
  import { clock, dayLong, type PItem } from '../core/planner';

  type Row = { id: string; data: Record<string, any> };
  let { days, map, todayIso, passed, resting, onItem, onMove }: {
    days: string[]; map: Map<string, PItem[]>; todayIso: string; passed: Row[]; resting: number;
    onItem: (it: PItem) => void; onMove: (id: string, day: string) => void;
  } = $props();
  const nonEmpty = $derived(days.filter((d) => (map.get(d) ?? []).length));
  const label = (i: PItem) => (i.kind === 'task' ? 'Task' : i.kind === 'due' ? 'Deadline' : i.kind === 'chip' ? i.room ?? '' : 'Event');
  const tomorrow = $derived(new Date(`${todayIso}T12:00:00Z`).getTime() + 86400000);
  const tomorrowIso = $derived(new Date(tomorrow).toISOString().slice(0, 10));
  const shown = (r: Row) => r.data.plan_day ?? r.data.due;
  /** The same spoken name the week grid gives a block, so a screen reader hears one consistent thing in both. */
  const spoken = (i: PItem) => {
    const name = i.kind === 'task' ? `Task: ${i.title}` : i.kind === 'due' ? `Deadline: ${i.title}` : i.g ? `${i.title}, synced with Google Calendar` : i.title;
    const when = i.allDay || i.start == null ? 'all day' : `${clock(i.start)}${i.end != null ? '–' + clock(i.end) : ''}`;
    return `${name}, ${when}`;
  };
</script>

{#if passed.length}
  <section class="card passed" aria-labelledby="pass-h">
    <h2 id="pass-h">Dates that have passed</h2>
    <p class="muted small">Nothing here has been changed. Move each one when you want to, or leave it.</p>
    <ul>
      {#each passed as r (r.id)}
        <li>
          <span class="w"><button class="lnk" onclick={() => (app.openRecordId = r.id)}>{r.data.title}</button><span class="muted why">· {r.data.plan_day ? 'planned' : 'deadline'} {dayLong(shown(r))}</span></span>
          <span class="acts">
            <button class="btn" onclick={() => onMove(r.id, todayIso)}>Today</button>
            <button class="btn" onclick={() => onMove(r.id, tomorrowIso)}>Tomorrow</button>
          </span>
        </li>
      {/each}
    </ul>
  </section>
{/if}

{#if !nonEmpty.length}
  <p class="card muted empty">Nothing is planned for {days.length === 1 ? 'this day' : 'these days'}. A calm stretch is allowed.</p>
{/if}
{#each nonEmpty as d (d)}
  <section class="day" aria-label={dayLong(d)}>
    <h3>{dayLong(d)}{#if d === todayIso} <span class="tag">Today</span>{/if}</h3>
    <ul>
      {#each map.get(d) ?? [] as i (i.key)}
        <li>
          <span class="tm">{i.allDay ? 'All day' : `${clock(i.start ?? 0)}–${clock(i.end ?? 0)}`}</span>
          {#if i.kind === 'chip'}
            <a href={i.href}>{i.title}</a>
          {:else}
            <button class="lnk" class:done={i.done} onclick={() => onItem(i)} aria-label={spoken(i)}>{#if i.g}<span class="gm" title="Synced with Google Calendar" aria-hidden="true">G</span>{/if}{i.title}</button>
          {/if}
          <span class="muted small">{label(i)}{i.where ? ` · ${i.where}` : ''}</span>
        </li>
      {/each}
    </ul>
  </section>
{/each}
{#if resting > 0}<p class="muted small rest">{resting} planned {resting === 1 ? 'task is' : 'tasks are'} resting today. Nothing was moved or changed.</p>{/if}

<style>
  .passed { margin-bottom: 1rem; display: grid; gap: 0.5rem; }
  h2 { font-size: 1.5rem; }
  h3 { font-size: 1.25rem; margin-bottom: 0.3rem; font-family: var(--display); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.2rem; }
  li { display: flex; flex-wrap: wrap; gap: 0.2rem 0.8rem; align-items: center; min-height: 44px; border-bottom: 1px solid var(--line); }
  .w { flex: 1 1 14rem; overflow-wrap: anywhere; }
  .why { margin-left: 0.4rem; }
  .acts { display: flex; gap: 0.4rem; }
  li > * { min-width: 0; max-width: 100%; overflow-wrap: anywhere; }
  .w { min-width: 0; }
  .tm { min-width: 6.5rem; font-variant-numeric: tabular-nums; font-weight: 600; }
  .lnk { background: none; border: 0; padding: 0.3rem 0; text-align: left; text-decoration: underline; color: var(--link); min-height: 44px; overflow-wrap: anywhere; }
  .lnk.done { text-decoration: line-through; color: var(--muted); }
  .day { margin-bottom: 1rem; }
  .tag { margin-left: 0.5rem; font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.08em; background: var(--accent); color: var(--accent-ink); border-radius: 999px; padding: 0.05rem 0.6rem; font-family: var(--body); }
  .empty { padding: 1.4rem; }
  .small { font-size: 0.88rem; }
  .rest { margin-top: 0.6rem; }
</style>
