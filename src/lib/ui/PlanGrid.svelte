<script lang="ts">
  import { clock, dayLong, dayNum, dayRange, layoutDay, weekdayShort, type PItem } from '../core/planner';

  let { days, map, todayIso, nowMin, compact = false, onItem, onDropTask, onDay }: {
    days: string[]; map: Map<string, PItem[]>; todayIso: string; nowMin: number; compact?: boolean;
    onItem: (it: PItem) => void; onDropTask: (taskId: string, day: string, start: number) => void; onDay?: (day: string) => void;
  } = $props();

  const HOUR = 46; // pixels per hour
  const timed = (d: string) => (map.get(d) ?? []).filter((i) => !i.allDay);
  const allDay = (d: string) => (map.get(d) ?? []).filter((i) => i.allDay);
  const range = $derived(dayRange(days.flatMap(timed)));
  const hours = $derived(Array.from({ length: range.to - range.from + 1 }, (_, k) => range.from + k));
  const height = $derived((range.to - range.from) * HOUR);
  const topOf = (m: number) => ((m - range.from * 60) / 60) * HOUR;
  const laid = (d: string) => layoutDay(timed(d));
  let over = $state('');
  let scroller: HTMLDivElement;
  /** In the week view on a narrow screen the grid scrolls sideways inside its own box: start at today. */
  $effect(() => {
    days.length;
    if (compact || days.length < 2 || !scroller) return;
    const col = scroller.querySelector<HTMLElement>('.head.today') ?? scroller.querySelector<HTMLElement>('.head + .head, .head');
    if (col && scroller.scrollWidth > scroller.clientWidth) scroller.scrollLeft = Math.max(0, col.offsetLeft - 3.2 * 16 - 4);
  });

  function drop(e: DragEvent, day: string) {
    e.preventDefault();
    over = '';
    const raw = e.dataTransfer?.getData('text/plain') ?? '';
    if (!raw.startsWith('ines-task:')) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const minutes = range.from * 60 + ((e.clientY - rect.top) / HOUR) * 60;
    const snapped = Math.max(range.from * 60, Math.min(range.to * 60 - 15, Math.round(minutes / 15) * 15));
    onDropTask(raw.slice('ines-task:'.length), day, snapped);
  }
  const label = (i: PItem) => (i.kind === 'task' ? `Task: ${i.title}` : i.kind === 'due' ? `Deadline: ${i.title}` : i.g ? `${i.title}, synced with Google Calendar` : i.title);
  const when = (i: PItem) => (i.start == null ? '' : `${clock(i.start)}${i.end != null ? '–' + clock(i.end) : ''}`);
</script>

<div class="scroller" class:compact bind:this={scroller} role="group" aria-label={days.length === 1 ? dayLong(days[0]!) : 'The week'}>
  <div class="grid" style:--cols={days.length} style:--h="{height}px">
    <div class="corner"></div>
    {#each days as d}
      <div class="head" class:today={d === todayIso}>
        {#if onDay}
          <button class="dn" onclick={() => onDay(d)} aria-label={`Open ${dayLong(d)}`}><span class="wd">{weekdayShort(d)}</span> <span class="num">{dayNum(d)}</span></button>
        {:else}
          <span class="dn"><span class="wd">{weekdayShort(d)}</span> <span class="num">{dayNum(d)}</span></span>
        {/if}
        <div class="ad">
          {#each allDay(d) as i (i.key)}
            {#if i.kind === 'chip'}
              <a class="blk chip" href={i.href} title={i.room}><span class="k">{i.room}</span> {i.title}</a>
            {:else}
              <button class="blk {i.kind}" class:done={i.done} style:--c={i.kind === 'event' ? `var(--cal-${i.slot})` : 'var(--muted)'} onclick={() => onItem(i)} aria-label={label(i) + ', all day'}>
                {#if i.kind === 'due'}<span class="k">Deadline</span> {:else if i.kind === 'task'}<span class="k">Task</span> {/if}{#if i.g}<span class="gm" title="Synced with Google Calendar" aria-hidden="true">G</span>{/if}{i.title}
              </button>
            {/if}
          {/each}
        </div>
      </div>
    {/each}

    <div class="hours" style:height="{height}px" aria-hidden="true">
      {#each hours as h}<span style:top="{(h - range.from) * HOUR}px">{String(h).padStart(2, '0')}{compact ? '' : ':00'}</span>{/each}
    </div>
    {#each days as d}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="col" class:over={over === d} style:height="{height}px"
        ondragover={(e) => { if (e.dataTransfer?.types.includes('text/plain')) { e.preventDefault(); over = d; } }}
        ondragleave={() => { if (over === d) over = ''; }}
        ondrop={(e) => drop(e, d)}>
        {#each hours as h}<i class="ln" style:top="{(h - range.from) * HOUR}px"></i>{/each}
        {#each laid(d) as l (l.item.key)}
          {@const i = l.item}
          <button class="blk {i.kind} t" class:multi={l.lanes > 1} class:done={i.done} class:short={topOf(i.end ?? (i.start ?? 0)) - topOf(i.start ?? 0) < 36}
            style:top="{topOf(i.start ?? 0)}px" style:height="{Math.max(22, topOf(i.end ?? (i.start ?? 0)) - topOf(i.start ?? 0))}px"
            style:left="calc({(l.lane / l.lanes) * 100}% + 2px)" style:width="calc({100 / l.lanes}% - 4px)"
            style:--c={i.kind === 'event' ? `var(--cal-${i.slot})` : 'var(--muted)'}
            onclick={() => onItem(i)} aria-label={`${label(i)}, ${when(i)}`}>
            {#if !compact}<span class="tm">{clock(i.start ?? 0)}</span> {/if}{#if i.g}<span class="gm" title="Synced with Google Calendar" aria-hidden="true">G</span>{/if}{i.title}{#if i.where} <span class="wh">· {i.where}</span>{/if}
          </button>
        {/each}
        {#if d === todayIso && nowMin >= range.from * 60 && nowMin <= range.to * 60}
          <div class="now" style:top="{topOf(nowMin)}px"><span>{clock(nowMin)}</span></div>
        {/if}
      </div>
    {/each}
  </div>
</div>

<style>
  .scroller { overscroll-behavior: contain; overflow-x: auto; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); }
  .grid { display: grid; grid-template-columns: 3.2rem repeat(var(--cols), minmax(0, 1fr)); min-width: calc(3.2rem + var(--cols) * 5.5rem); }
  .grid:has(.dn:not(button)) { min-width: 0; }
  .corner, .head { border-bottom: 1px solid var(--line); }
  .head { padding: 0.4rem 0.3rem; display: grid; gap: 0.25rem; align-content: start; border-left: 1px solid var(--line); min-width: 0; }
  .head.today .num { background: var(--accent); color: var(--accent-ink); border-radius: 999px; padding: 0 0.5rem; }
  .dn { font-weight: 600; background: none; border: 0; text-align: left; min-height: 44px; padding: 0 0.3rem; display: inline-flex; gap: 0.35rem; align-items: center; }
  button.dn:hover { text-decoration: underline; }
  .wd { color: var(--muted); font-weight: 500; text-transform: uppercase; font-size: 0.78rem; letter-spacing: 0.08em; }
  .ad { display: grid; gap: 0.2rem; }
  .hours { position: relative; }
  .hours span { position: absolute; right: 0.4rem; transform: translateY(-0.55em); font-size: 0.78rem; color: var(--muted); }
  .col { position: relative; border-left: 1px solid var(--line); min-width: 0; }
  .col.over { background: color-mix(in srgb, var(--accent) 12%, transparent); }
  .ln { position: absolute; left: 0; right: 0; border-top: 1px solid var(--line); opacity: 0.6; pointer-events: none; }
  .blk { display: block; text-align: left; border: 1px solid var(--line); border-left: 4px solid var(--c, var(--muted)); border-radius: 8px; padding: 0.12rem 0.4rem; background: color-mix(in srgb, var(--c, var(--muted)) 20%, var(--page)); color: var(--ink); font-size: 0.86rem; line-height: 1.25; overflow: hidden; text-decoration: none; min-height: 1.6rem; width: 100%; }
  .blk.task, .blk.due { border: 1px dashed var(--muted); background: transparent; }
  .blk.chip { border-left-color: var(--muted); background: transparent; border-style: dotted; color: var(--ink); }
  .blk.t { position: absolute; width: auto; }
  .blk.done { text-decoration: line-through; color: var(--muted); }
  .blk.short { white-space: nowrap; text-overflow: ellipsis; padding-top: 0; padding-bottom: 0; }
  .k { margin-right: 0.35rem; font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); font-weight: 600; }
  .tm { font-weight: 600; }
  .wh { color: var(--muted); }
    /* A phone: all seven days share the width, so nothing scrolls inside the page. Text is small, so the list under the grid carries the details. */
  .scroller.compact { overflow: hidden; overscroll-behavior: none; }
  .compact .grid { grid-template-columns: 1.9rem repeat(var(--cols), minmax(0, 1fr)); min-width: 0; }
  .compact .head { padding: 0.2rem 0; justify-items: center; border-left: 1px solid var(--line); }
  .compact .dn { padding: 0; flex-direction: column; gap: 0; justify-content: center; text-align: center; min-width: 0; width: 100%; }
  .compact .wd { font-size: 0.62rem; letter-spacing: 0.02em; }
  .compact .num { font-size: 0.95rem; }
  .compact .hours span { font-size: 0.66rem; right: 0.2rem; }
  .compact .blk { font-size: 0.64rem; padding: 0 0.1rem; border-left-width: 3px; line-height: 1.2; overflow-wrap: break-word; word-break: normal; }
  /* Side by side, a block is too narrow for words: keep the colour block (tap to open) and let the list below carry the text. */
  .compact .blk.multi { font-size: 0; }
  .compact .blk.t { white-space: normal; }
  .compact .ad .blk { white-space: nowrap; text-overflow: ellipsis; }
  .compact .k { display: none; }
  .now { position: absolute; left: 0; right: 0; border-top: 2px solid var(--link); pointer-events: none; }
  .now span { position: absolute; right: 2px; top: -1.25rem; font-size: 0.72rem; background: var(--surface); padding: 0 0.25rem; border-radius: 4px; color: var(--ink); }
</style>
