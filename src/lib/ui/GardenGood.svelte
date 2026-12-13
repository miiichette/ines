<script lang="ts">
  import { app } from '../app.svelte';
  import { SPANS, SPAN_LABEL, currentIntentions, earlierIntentions, spanWhen, waitingIntentions, type Span } from '../core/garden';
  import { dayShort } from '../core/planner';

  type Rec = { id: string; created_at: string; data: Record<string, any> };
  const goods = $derived.by(() => { app.tick; return app.store.list('goodthing') as Rec[]; });
  const intentions = $derived.by(() => { app.tick; return app.store.list('intention') as Rec[]; });
  const todays = $derived(goods.filter((x) => x.data.day === app.todayIso));
  const before = $derived(goods.filter((x) => x.data.day !== app.todayIso).sort((a, b) => (a.data.day < b.data.day ? 1 : a.data.day > b.data.day ? -1 : a.created_at < b.created_at ? 1 : -1)));
  const cur = $derived(currentIntentions(intentions as any, app.todayIso) as Record<Span, Rec | null>);
  const earlier = $derived(earlierIntentions(intentions as any, app.todayIso) as Rec[]);
  const waiting = $derived(waitingIntentions(intentions as any, app.todayIso) as Rec[]);

  let line = $state('');
  let lineErr = $state<string | null>(null);
  function addGood(e: SubmitEvent) {
    e.preventDefault();
    const t = line.trim();
    if (!t) { lineErr = 'Write a few words first.'; return; }
    app.store.create('goodthing', { day: app.todayIso, text: t.slice(0, 500) }, { label: 'Add a good thing' });
    line = ''; lineErr = null;
  }
  function removeRec(id: string, what: string) { app.store.remove(id); app.toast(`${what} removed`, true); }

  let words = $state('');
  let span = $state<Span>('day');
  let wordsErr = $state<string | null>(null);
  function setIntention(e: SubmitEvent) {
    e.preventDefault();
    const t = words.trim();
    if (!t) { wordsErr = 'Write a few words first.'; return; }
    app.store.create('intention', { text: t.slice(0, 300), span, from: app.todayIso }, { label: 'Set an intention' });
    words = ''; wordsErr = null;
  }
  function asTask(i: Rec) {
    app.store.create('task', { title: i.data.text, shelf: 'like', tier: 'normal', room: 'garden' }, { label: 'Make a task' });
    app.toast('Added to Today as a task');
  }
  let showGood = $state(false);
</script>

<p class="back"><a href="#garden">← The Garden</a></p>
<div class="two">
  <section class="card stack" aria-labelledby="gg-h">
    <h1 id="gg-h">Good things</h1>
    <p class="muted">One to three lines, as small as you like. Today: <strong>{todays.length}</strong>{todays.length >= 1 ? ', and that is plenty' : ''}.</p>
    {#if todays.length}
      <ul class="lines" data-testid="good-today">
        {#each todays as x (x.id)}<li><span class="t">{x.data.text}</span><button class="linkbtn" aria-label={`Remove: ${x.data.text}`} onclick={() => removeRec(x.id, 'Good thing')}>Remove</button></li>{/each}
      </ul>
    {/if}
    <form onsubmit={addGood} aria-label="Add a good thing">
      <label for="gg-in">Add a good thing</label>
      <input id="gg-in" type="text" maxlength="500" placeholder="Something small" autocomplete="off" bind:value={line} />
      {#if lineErr}<p class="err" role="alert">{lineErr}</p>{/if}
      <div class="row"><button class="btn primary" type="submit">Add</button></div>
    </form>
    <details class="earlier" bind:open={showGood}>
      <summary>{before.length ? `Earlier good things (${before.length})` : 'Earlier good things'}</summary>
      {#if !before.length}<p class="muted">Nothing earlier yet.</p>{:else}
        <ul class="lines">
          {#each before.slice(0, 60) as x (x.id)}<li><span class="t"><span class="muted small">{dayShort(x.data.day)} {x.data.day.slice(0, 4)}</span><br />{x.data.text}</span></li>{/each}
        </ul>
        {#if before.length > 60}<p class="muted small">Showing the latest 60 of {before.length}.</p>{/if}
      {/if}
    </details>
  </section>

  <section class="card stack" aria-labelledby="gi-h">
    <h2 id="gi-h" class="h">Intentions</h2>
    <p class="muted">A few words, not a goal. They sit quietly until the day, week or season is over, then step aside. Nothing is marked as failed.</p>
    <dl class="cur" data-testid="intentions-now">
      {#each SPANS as s}
        <div><dt class="eyebrow">{SPAN_LABEL[s]}</dt>
          <dd>{#if cur[s]}<b>{cur[s]!.data.text}</b>
            <span class="row"><button class="linkbtn" onclick={() => asTask(cur[s]!)}>Make it a task</button><button class="linkbtn" aria-label={`Remove: ${cur[s]!.data.text}`} onclick={() => removeRec(cur[s]!.id, 'Intention')}>Remove</button></span>
            {:else}<span class="muted">None set</span>{/if}</dd></div>
      {/each}
    </dl>
    {#if waiting.length}
      <ul class="lines" aria-label="Waiting for their day" data-testid="intentions-waiting">
        {#each waiting as w (w.id)}<li><span class="t"><span class="muted small">Waiting for {dayShort(w.data.from)}</span><br />{w.data.text}</span><button class="linkbtn" aria-label={`Remove: ${w.data.text}`} onclick={() => removeRec(w.id, 'Intention')}>Remove</button></li>{/each}
      </ul>
    {/if}
    <form onsubmit={setIntention} aria-label="Set an intention">
      <label for="gi-in">A new intention</label>
      <input id="gi-in" type="text" maxlength="300" placeholder="A few words" autocomplete="off" bind:value={words} />
      <div class="row" role="group" aria-label="For how long">
        {#each SPANS as s}<button type="button" class="pill" aria-pressed={span === s} onclick={() => (span = s)}>{SPAN_LABEL[s]}</button>{/each}
      </div>
      {#if wordsErr}<p class="err" role="alert">{wordsErr}</p>{/if}
      <div class="row"><button class="btn primary" type="submit">Set it</button></div>
    </form>
    {#if earlier.length}
      <details class="earlier">
        <summary>Earlier intentions ({earlier.length})</summary>
        <ul class="lines">
          {#each earlier.slice(0, 60) as i (i.id)}<li><span class="t"><span class="muted small">{spanWhen(i as any)}</span><br />{i.data.text}</span></li>{/each}
        </ul>
      </details>
    {/if}
  </section>
</div>

<style>
  .back { margin: 0 0 0.8rem; }
  .two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.2rem; align-items: start; }
  @media (max-width: 860px) { .two { grid-template-columns: 1fr; } }
  .stack { display: grid; gap: 0.8rem; align-content: start; min-width: 0; }
  h1, .h { font-size: 2rem; margin: 0; }
  .lines { list-style: none; padding: 0; margin: 0; display: grid; gap: 0.5rem; }
  .lines li { display: flex; justify-content: space-between; gap: 0.8rem; align-items: center; border-left: 4px solid var(--accent); padding: 0.4rem 0.8rem; background: var(--page); border-radius: 0 0.8rem 0.8rem 0; }
  .t { overflow-wrap: anywhere; min-width: 0; }
  .cur { display: grid; gap: 0.7rem; margin: 0; }
  .cur dd { margin: 0.1rem 0 0; display: grid; gap: 0.2rem; overflow-wrap: anywhere; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .err { margin: 0.3rem 0 0; font-weight: 600; color: var(--link); }
  .earlier summary { cursor: pointer; min-height: 44px; display: flex; align-items: center; font-weight: 600; }
  .earlier summary::-webkit-details-marker { display: none; }
  .earlier summary::before { content: ''; flex: none; width: 0.5rem; height: 0.5rem; margin-right: 0.75rem; border-right: 2px solid currentColor; border-bottom: 2px solid currentColor; transform: rotate(-45deg); transition: transform 0.15s; }
  .earlier[open] > summary::before { transform: rotate(45deg); }
  @media (prefers-reduced-motion: reduce) { .earlier summary::before { transition: none; } }
  form { display: grid; gap: 0.5rem; }
  .small { font-size: 0.9rem; }
</style>
