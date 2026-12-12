<script lang="ts">
  import { focus } from './focusState.svelte';
  import { app } from '../app.svelte';
  import { dayLong, monthName, weekdayLong, type PItem } from '../core/planner';
  import { CAPACITY, capacity, duration, hm, lanes, leaveBy, minutesOf, segments, spoken, untilNext, type Mode, type Proposal } from '../core/dayplan';

  type Row = { id: string; data: Record<string, any> };
  let { date, items, todayIso, nowMin, mode, passed, suggestions, titleOf, onItem, onTick, onMove }: {
    date: string; items: PItem[]; todayIso: string; nowMin: number; mode: Mode; passed: Row[];
    suggestions: Proposal[]; titleOf: (id: string) => string;
    onItem: (i: PItem) => void; onTick: (id: string) => void; onMove: (id: string, day: string) => void;
  } = $props();

  const isToday = $derived(date === todayIso);
  const l = $derived(lanes(items, isToday ? nowMin : null));
  const until = $derived(isToday ? untilNext(items, nowMin) : null);
  const cap = $derived(capacity(items, mode));
  const MODE_NAME: Record<Mode, string> = { recovery: 'Recovery', normal: 'Normal', high: 'High-energy' };
  const allDay = $derived(items.filter((i) => i.allDay && (i.kind === 'event' || i.kind === 'due')));
  const fixedCount = $derived(items.filter((i) => i.kind === 'event' && !i.allDay).length);
  const segs = $derived(segments(items));

  // ---- the time strip: 08:00 to 21:00, wider only when something falls outside
  const range = $derived.by(() => {
    let from = 8 * 60, to = 21 * 60;
    for (const s of [...segs, ...suggestions.map((p) => ({ start: p.start, end: p.start + p.minutes }))]) { from = Math.min(from, Math.floor(s.start / 60) * 60); to = Math.max(to, Math.ceil(s.end / 60) * 60); }
    return { from, to };
  });
  const pct = (m: number) => Math.max(0, Math.min(100, ((m - range.from) / (range.to - range.from)) * 100));
  const ticks = $derived.by(() => { const out: number[] = []; for (let h = Math.ceil(range.from / 120) * 2; h * 60 <= range.to; h += 2) out.push(h * 60); return out; });
  const desc = $derived(
    `Your day from ${hm(range.from)} to ${hm(range.to)}.${isToday ? ` It is ${hm(nowMin)}.` : ''} ` +
    (segs.filter((s) => s.kind !== 'travel').map((s) => `${s.title} ${hm(s.start)} to ${hm(s.end)}`).join('. ') || 'Nothing is placed yet.')
  );

  const untilText = $derived.by(() => {
    if (!isToday) return fixedCount ? `${fixedCount} fixed ${fixedCount === 1 ? 'appointment' : 'appointments'} this day.` : 'Nothing fixed this day.';
    if (!until) return 'No more appointments today.';
    const name = until.item.title;
    if (until.minutesToLeave === null) return `${duration(until.minutes)} until ${name}.`;
    if (until.minutesToLeave <= 0) return `Time to leave for ${name}. You wanted to leave by ${hm(until.leave!)}.`;
    return `${duration(until.minutes)} until ${name}. Leave by ${hm(until.leave!)}, in ${duration(until.minutesToLeave)}.`;
  });

  const kindWord = (i: PItem) => (i.kind === 'event' ? 'Fixed' : '');
  const tomorrowIso = $derived(new Date(new Date(`${todayIso}T12:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10));
  const shownDate = (r: Row) => r.data.plan_day ?? r.data.due;
  let showLater = $state(false);
  let showEarlier = $state(false);
</script>

{#snippet row(i: PItem, isNow: boolean)}
  <li class="item" class:nowitem={isNow} class:fixed={i.kind === 'event'}>
    <span class="tm">{i.start != null ? hm(i.start) : ''}</span>
    <span class="body">
      <button class="ttl" class:done={i.done} onclick={() => onItem(i)} aria-label={spoken(i)}>{i.title}</button>
      <span class="meta">
        {#if i.kind === 'event'}
          <span class="chip">{kindWord(i)}</span>
          {#if i.end != null}<span>until {hm(i.end)}</span>{/if}
          {#if i.where}<span>· {i.where}</span>{/if}
          {#if leaveBy(i) != null}<span class="leave">· leave by <b>{hm(leaveBy(i)!)}</b> ({i.travel} min travel)</span>{/if}
        {:else}
          <span class="chip">{i.minutes ? duration(i.minutes) : `about ${duration(minutesOf(null))}`}</span>
          {#if !i.minutes}<span class="muted">no length set</span>{/if}
          {#if i.energy === 'low'}<span>low energy</span>{:else if i.energy === 'high'}<span>high energy</span>{/if}
        {/if}
      </span>
    </span>
    {#if i.kind === 'task'}
      <span class="act">
        {#if !i.done}<button class="btn start" aria-label={`Start a timer for ${i.title}`} onclick={() => focus.beginTask(i.id)}>Start</button>{/if}
        <label class="tick"><input type="checkbox" checked={!!i.done} onchange={() => onTick(i.id)} /><span class="sr">Mark {i.title} done</span><span aria-hidden="true">Done</span></label>
      </span>
    {/if}
  </li>
{/snippet}

<section class="card top" aria-label={dayLong(date)}>
  <div class="deskrow">
    <div class="desk" aria-hidden="true">
      <span class="mon">{monthName(date)}</span>
      <span class="num">{Number(date.slice(8, 10))}</span>
      <span class="wd">{weekdayLong(date)}</span>
    </div>
    <div class="until">
      <p class="big">{untilText}</p>
      <p class="muted small">{isToday ? `Today, Paris time. It is ${hm(nowMin)}.` : dayLong(date)}</p>
    </div>
  </div>
  <div class="strip" role="img" aria-label={desc}>
    {#each segs as s, n (n)}
      <span class="seg {s.kind}" class:done={s.done} style="left:{pct(s.start)}%;width:{Math.max(1.2, pct(s.end) - pct(s.start))}%" title={`${s.title} ${hm(s.start)}–${hm(s.end)}`}>{#if s.kind !== 'travel'}<i>{s.title}</i>{/if}</span>
    {/each}
    {#each suggestions as p (p.id)}
      <span class="seg task suggest" style="left:{pct(p.start)}%;width:{Math.max(1.2, pct(p.start + p.minutes) - pct(p.start))}%" title={`Suggested: ${titleOf(p.id)} ${hm(p.start)}–${hm(p.start + p.minutes)}`}></span>
    {/each}
    {#if isToday && nowMin >= range.from && nowMin <= range.to}<span class="now" style="left:{pct(nowMin)}%"></span>{/if}
  </div>
  <div class="ticks" aria-hidden="true">{#each ticks as t}<span style="left:{pct(t)}%">{String(t / 60).padStart(2, '0')}</span>{/each}</div>
  <p class="key muted small" aria-hidden="true"><span><i class="k know"></i>Now</span><span><i class="k appt"></i>Appointment</span><span><i class="k travel"></i>Travel there</span><span><i class="k task"></i>A task, as long as its estimate</span>{#if suggestions.length}<span><i class="k suggest"></i>Suggested</span>{/if}</p>
</section>

{#if passed.length && isToday}
  <section class="card passed" aria-labelledby="pass-h">
    <h2 id="pass-h">Dates that have passed</h2>
    <p class="muted small">Nothing here has been changed. Move each one when you want to, or leave it.</p>
    <ul>
      {#each passed as r (r.id)}
        <li>
          <span class="w"><button class="lnk" onclick={() => (app.openRecordId = r.id)}>{r.data.title}</button><span class="muted why">· {r.data.plan_day ? 'planned' : 'deadline'} {dayLong(shownDate(r))}</span></span>
          <span class="acts">
            <button class="btn" onclick={() => onMove(r.id, todayIso)}>Today</button>
            <button class="btn" onclick={() => onMove(r.id, tomorrowIso)}>Tomorrow</button>
          </span>
        </li>
      {/each}
    </ul>
  </section>
{/if}

<section class="card lanes" aria-label="What is planned">
  {#if allDay.length}
    <h3>All day</h3>
    <ul>{#each allDay as i (i.key)}<li class="plain"><button class="ttl" onclick={() => onItem(i)} aria-label={spoken(i)}>{i.title}</button><span class="muted small">{i.kind === 'due' ? 'Deadline' : 'Event'}{i.where ? ` · ${i.where}` : ''}</span></li>{/each}</ul>
  {/if}

  {#if isToday}
    {#if l.earlier.length}
      <h3>Earlier today <span>{l.earlier.length} {l.earlier.length === 1 ? 'thing' : 'things'}, done or over</span></h3>
      {#if showEarlier}
        <ul>{#each l.earlier as i (i.key)}{@render row(i, false)}{/each}</ul>
        <button class="btn" onclick={() => (showEarlier = false)}>Hide them again</button>
      {:else}
        <button class="btn" onclick={() => (showEarlier = true)}>Show what was earlier today</button>
      {/if}
    {/if}
    <h3>Now <span>one thing at a time</span></h3>
    {#if l.now}<ul>{@render row(l.now, true)}</ul>{:else}<p class="note">Nothing is due right now. A breather is allowed.</p>{/if}
    <h3>Next <span>what is coming up</span></h3>
    {#if l.next.length}<ul>{#each l.next as i (i.key)}{@render row(i, false)}{/each}</ul>{:else}<p class="muted small">Nothing else is placed yet.</p>{/if}
    {#if l.later.length}
      <h3>Later today <span>{l.later.length} more</span></h3>
      {#if showLater}
        <ul>{#each l.later as i (i.key)}{@render row(i, false)}{/each}</ul>
        <button class="btn" onclick={() => (showLater = false)}>Hide them again</button>
      {:else}
        <button class="btn" onclick={() => (showLater = true)}>Show the {l.later.length} later {l.later.length === 1 ? 'item' : 'items'}</button>
      {/if}
    {/if}
  {:else if l.next.length}
    <h3>Planned <span>in order</span></h3>
    <ul>{#each l.next as i (i.key)}{@render row(i, false)}{/each}</ul>
  {:else if !allDay.length && !l.sometime.length}
    <p class="muted">Nothing is planned for this day. A calm stretch is allowed.</p>
  {/if}

  {#if l.sometime.length}
    <h3>Any time that day <span>no set time</span></h3>
    <ul>{#each l.sometime as i (i.key)}{@render row(i, false)}{/each}</ul>
  {/if}

  <div class="cap">
    <p class="small">About <b>{duration(CAPACITY[mode])}</b> of focus fits on a {MODE_NAME[mode]} day, as a starting guess. You have <b>{duration(cap.used)}</b> planned.</p>
    <div class="bar" role="img" aria-label={`${duration(cap.used)} planned of about ${duration(cap.cap)}`}><i style="width:{cap.share * 100}%"></i></div>
    {#if cap.over}<p class="note">That is more than a {MODE_NAME[mode]} day usually holds. Nothing was changed. Move something when you like.</p>{/if}
  </div>
</section>

<style>
  .card { padding: 1.1rem 1.2rem; }
  .top { display: grid; gap: 0.7rem; margin-bottom: 1rem; }
  .deskrow { display: flex; gap: 1.1rem; align-items: center; flex-wrap: wrap; }
  .desk { display: grid; justify-items: center; min-width: 6.4rem; padding: 0.35rem 1rem 0.5rem; border: 1px solid var(--line); border-top: 6px solid var(--accent); border-radius: 12px; background: var(--page); line-height: 1.1; }
  .mon { font-size: 0.74rem; letter-spacing: 0.14em; text-transform: uppercase; color: var(--muted); margin-top: 0.3rem; }
  .num { font-family: var(--display); font-size: 3rem; line-height: 1.05; }
  .wd { font-size: 0.9rem; color: var(--muted); }
  .until { flex: 1 1 16rem; min-width: 0; }
  .big { font-family: var(--display); font-size: clamp(1.25rem, 3.4vw, 1.7rem); line-height: 1.25; margin: 0 0 0.2rem; overflow-wrap: anywhere; }
  .strip { position: relative; height: 3.2rem; border: 1px solid var(--line); border-radius: 10px; background: var(--page); overflow: hidden; }
  .seg { position: absolute; top: 5px; bottom: 5px; border-radius: 7px; min-width: 6px; overflow: hidden; }
  .seg i { font-style: normal; font-size: 0.72rem; font-weight: 600; padding: 0 0.3rem; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; display: block; line-height: 2.6rem; }
  .seg.appt { background: var(--event); color: var(--page); }
  .seg.travel { background: repeating-linear-gradient(135deg, transparent 0 4px, color-mix(in srgb, var(--event) 55%, transparent) 4px 6px); border: 1px dashed var(--event); }
  .seg.task { border: 2px solid var(--accent); background: color-mix(in srgb, var(--accent) 22%, transparent); color: var(--ink); }
  .seg.task.done { opacity: 0.55; }
  .seg.suggest { border-style: dotted; background: transparent; }
  .strip > .now { position: absolute; top: 0; bottom: 0; width: 3px; background: var(--ink); border-radius: 2px; margin-left: -1px; }
  .ticks { position: relative; height: 1.1rem; font-size: 0.78rem; color: var(--muted); font-variant-numeric: tabular-nums; }
  .ticks span { position: absolute; transform: translateX(-50%); }
  .key { display: flex; gap: 0.3rem 1rem; flex-wrap: wrap; margin: 0; }
  .key span { display: inline-flex; align-items: center; gap: 0.35rem; }
  .k { display: inline-block; width: 14px; height: 14px; border-radius: 4px; border: 2px solid var(--accent); }
  .k.know { width: 4px; height: 14px; border: 0; background: var(--ink); }
  .k.appt { background: var(--event); border-color: var(--event); }
  .k.travel { border: 1px dashed var(--event); }
  .k.suggest { border-style: dotted; }
  .lanes { display: grid; gap: 0.45rem; align-content: start; }
  h2 { font-size: 1.5rem; }
  h3 { font-family: var(--display); font-size: 1.3rem; margin: 0.6rem 0 0.1rem; display: flex; gap: 0.6rem; align-items: baseline; flex-wrap: wrap; }
  h3 span { font-family: var(--body); font-size: 0.86rem; color: var(--muted); font-weight: 400; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
  .item { display: grid; grid-template-columns: 3.4rem minmax(0, 1fr) auto; gap: 0.2rem 0.7rem; align-items: start; padding: 0.55rem 0.7rem; border: 1px solid var(--line); border-radius: 12px; background: var(--page); }
  .item.fixed { border-left: 6px solid var(--event); }
  .item.nowitem { border: 2px solid var(--accent); }
  .tm { font-variant-numeric: tabular-nums; font-weight: 700; padding-top: 0.55rem; }
  .body { display: grid; grid-template-columns: minmax(0, 1fr); min-width: 0; }
  .ttl { background: none; border: 0; text-align: left; padding: 0.35rem 0; min-height: 44px; font-size: 1.02rem; color: var(--ink); overflow-wrap: anywhere; text-decoration: underline; text-decoration-color: var(--line); text-underline-offset: 3px; }
  .ttl.done { text-decoration: line-through; color: var(--muted); }
  .meta { display: flex; gap: 0.2rem 0.6rem; flex-wrap: wrap; font-size: 0.88rem; align-items: center; min-width: 0; overflow-wrap: anywhere; }
  .meta > span { min-width: 0; }
  .chip { border: 1px solid var(--line); border-radius: 999px; padding: 0.02rem 0.6rem; font-size: 0.82rem; }
  .leave b { color: var(--ink); }
  .act { padding-top: 0.2rem; display: flex; gap: 0.4rem; align-items: center; flex-wrap: wrap; }
  .tick { display: inline-flex; gap: 0.4rem; align-items: center; min-height: 44px; padding: 0 0.3rem; cursor: pointer; }
  .tick input { width: 1.3rem; height: 1.3rem; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .plain { display: flex; gap: 0.2rem 0.8rem; align-items: center; flex-wrap: wrap; border-bottom: 1px solid var(--line); min-height: 44px; }
  .note { margin: 0.2rem 0; padding: 0.5rem 0.8rem; border-left: 3px solid var(--accent); background: var(--soft); border-radius: 0 8px 8px 0; font-size: 0.92rem; }
  .cap { margin-top: 0.8rem; display: grid; gap: 0.35rem; }
  .cap p { margin: 0; }
  .bar { height: 10px; border-radius: 6px; background: var(--soft); border: 1px solid var(--line); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--accent); }
  .passed { margin-bottom: 1rem; display: grid; gap: 0.5rem; }
  .passed ul { gap: 0.2rem; }
  .passed li { display: flex; flex-wrap: wrap; gap: 0.2rem 0.8rem; align-items: center; min-height: 44px; border-bottom: 1px solid var(--line); }
  .w { flex: 1 1 14rem; overflow-wrap: anywhere; min-width: 0; }
  .why { margin-left: 0.4rem; }
  .acts { display: flex; gap: 0.4rem; }
  .lnk { background: none; border: 0; padding: 0.3rem 0; text-align: left; text-decoration: underline; color: var(--link); min-height: 44px; overflow-wrap: anywhere; }
  .small { font-size: 0.88rem; }
  @media (max-width: 640px) {
    .item { grid-template-columns: 3rem minmax(0, 1fr); }
    .act { grid-column: 1 / -1; }
    .start { flex: 1 1 6rem; }
    .tick { flex: 2 1 8rem; justify-content: flex-start; border: 1px solid var(--line); border-radius: 999px; }
    .num { font-size: 2.6rem; }
  }
</style>
