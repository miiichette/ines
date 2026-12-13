<script lang="ts">
  import { untrack } from 'svelte';
  import { app } from '../app.svelte';
  import { addDaysIso, dayLong } from '../core/planner';
  import { appendClosing, closingLines, pageOfDay } from '../core/garden';

  type Rec = { id: string; created_at: string; data: Record<string, any> };
  // the day being closed is fixed when the page opens, so closing near midnight cannot land on the wrong day
  const day = untrack(() => app.todayIso);
  const tomorrow = addDaysIso(day, 1);

  const openTasks = $derived.by(() => {
    app.tick;
    return (app.store.list('task') as Rec[]).filter((t) => !t.data.done_at && (t.data.plan_day === day || (t.data.due && t.data.due <= day)) && !(t.data.parked_until && t.data.parked_until > day)).length;
  });
  const alreadyClosed = $derived.by(() => { app.tick; return (app.store.list('closing') as Rec[]).some((c) => c.data.day === day); });

  let takeOpen = $state(false);
  let takeGood = $state(false);
  let takeTomorrow = $state(false);
  let good = $state(untrack(() => ((app.store.list('goodthing') as Rec[]).find((x) => x.data.day === day)?.data.text as string | undefined) ?? ''));
  let tomorrowText = $state('');
  let finished = $state<number | null>(null);
  let err = $state<string | null>(null);

  const lines = $derived(closingLines({ openTasks, good, tomorrow: tomorrowText, take: { open: takeOpen, good: takeGood, tomorrow: takeTomorrow } }));
  const anyTicked = $derived(takeOpen || takeGood || takeTomorrow);

  function close() {
    const create: { type: string; data: Record<string, unknown> }[] = [];
    const update: { id: string; patch: Record<string, unknown> }[] = [];
    if (lines.length) {
      const page = pageOfDay(app.store.list('journal') as any, day) as Rec | null;
      const text = appendClosing((page?.data.text as string | undefined) ?? '', lines);
      if (page) update.push({ id: page.id, patch: { text } });
      else create.push({ type: 'journal', data: { day, text, hide_search: true } });
    }
    const g = good.trim();
    if (takeGood && g && !(app.store.list('goodthing') as Rec[]).some((x) => x.data.day === day && x.data.text === g)) create.push({ type: 'goodthing', data: { day, text: g.slice(0, 500) } });
    const tm = tomorrowText.trim();
    if (takeTomorrow && tm) create.push({ type: 'intention', data: { text: tm.slice(0, 300), span: 'day', from: tomorrow } });
    if (!alreadyClosed) create.push({ type: 'closing', data: { day } });
    try {
      if (create.length || update.length) app.store.transaction('Close the day', { create, update });
      finished = lines.length; err = null;
    } catch (e) {
      err = e instanceof Error ? e.message : 'Could not close the day.';
    }
  }
</script>

<p class="back"><a href="#garden">← The Garden</a></p>
<div class="page">
  <header>
    <p class="eyebrow">{dayLong(day)}</p>
    <h1>Closing the day</h1>
  </header>

  {#if finished !== null}
    <section class="card stack" role="status" aria-live="polite" data-testid="closed">
      <h2>The day is closed.</h2>
      <p class="muted">{finished ? `${finished} ${finished === 1 ? 'line was' : 'lines were'} written on today’s page, under what you already wrote.` : 'Nothing was written. Your tasks were not changed.'} Good night.</p>
      <div class="row"><a class="btn primary" href="#garden">Back to the Garden</a>{#if finished}<a class="btn" href={`#garden/page/${day}`}>See today’s page</a>{/if}</div>
    </section>
  {:else}
    <section class="card stack" aria-label="Closing the day">
      <p class="muted">Three small things, all optional. Take one, all or none. It only writes the lines you choose, and it never changes your tasks.{#if alreadyClosed} You already closed today once. Closing again just adds more lines.{/if}</p>

      <div class="item">
        <label class="chk"><input type="checkbox" bind:checked={takeOpen} /><span><strong>Set down what is still open</strong> <span class="opt">optional</span></span></label>
        <p class="muted small">{openTasks === 0 ? 'Nothing is waiting for today.' : `${openTasks} ${openTasks === 1 ? 'task' : 'tasks'} planned or due today ${openTasks === 1 ? 'stays' : 'stay'} where ${openTasks === 1 ? 'it is' : 'they are'}. Nothing is moved or deleted.`}</p>
      </div>

      <div class="item">
        <label class="chk"><input type="checkbox" bind:checked={takeGood} /><span><strong>One good thing from today</strong> <span class="opt">optional</span></span></label>
        <label class="sr" for="cl-g">One good thing from today</label>
        <input id="cl-g" type="text" maxlength="500" placeholder="Something small" autocomplete="off" bind:value={good} oninput={() => { if (good.trim()) takeGood = true; }} />
      </div>

      <div class="item">
        <label class="chk"><input type="checkbox" bind:checked={takeTomorrow} /><span><strong>Tomorrow’s first small thing</strong> <span class="opt">optional</span></span></label>
        <label class="sr" for="cl-t">Tomorrow’s first small thing</label>
        <input id="cl-t" type="text" maxlength="300" placeholder="For example: open the window" autocomplete="off" bind:value={tomorrowText} oninput={() => { if (tomorrowText.trim()) takeTomorrow = true; }} />
        <p class="muted small">It becomes tomorrow’s intention. It does not become a task.</p>
      </div>

      {#if err}<p class="err" role="alert">{err}</p>{/if}
      <div class="row">
        <button class="btn primary" onclick={close}>{anyTicked ? 'Close the day' : 'Close the day, as it is'}</button>
        <a class="btn" href="#garden">Not tonight</a>
      </div>
    </section>
  {/if}
</div>

<style>
  .back { margin: 0 0 0.8rem; }
  .page { max-width: 40rem; margin: 0 auto; display: grid; gap: 1rem; }
  h1 { font-size: clamp(2rem, 5vw, 2.8rem); margin: 0.1rem 0 0; }
  h2 { margin: 0; font-size: 1.6rem; }
  .stack { display: grid; gap: 0.9rem; }
  .item { display: grid; gap: 0.4rem; padding-bottom: 0.6rem; border-bottom: 1px solid var(--line); }
  .item:last-of-type { border-bottom: 0; }
  .chk { display: flex; gap: 0.7rem; align-items: flex-start; min-height: 44px; cursor: pointer; }
  .chk input { width: 1.25rem; height: 1.25rem; margin-top: 0.2rem; flex: none; accent-color: var(--accent); }
  .opt { font-size: 0.8rem; color: var(--muted); margin-left: 0.4rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .err { margin: 0; font-weight: 600; color: var(--link); }
  .small { font-size: 0.9rem; margin: 0; }
  p { margin: 0; }
</style>
