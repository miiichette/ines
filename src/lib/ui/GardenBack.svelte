<script lang="ts">
  import { app } from '../app.svelte';
  import { dayShort } from '../core/planner';
  import { STAGE_LABEL, isMonth, lookBack, monthName, monthOf, monthWord, shiftMonth, spanWhen, stageOf, type BackData } from '../core/garden';

  let { month = '' }: { month?: string } = $props();

  const data = $derived.by((): BackData => {
    app.tick;
    return {
      goods: app.store.list('goodthing') as any,
      intentions: app.store.list('intention') as any,
      seeds: app.store.list('seed') as any,
      pages: app.store.list('journal') as any
    };
  });
  const thisMonth = $derived(monthOf(app.todayIso));
  const lastMonth = $derived(shiftMonth(thisMonth, -1));
  // by default the month that just ended, or this one when that was quiet
  const ym = $derived(isMonth(month) && month <= thisMonth ? month : !lookBack(lastMonth, app.todayIso, data).empty ? lastMonth : thisMonth);
  const b = $derived(lookBack(ym, app.todayIso, data));
  const prev = $derived(shiftMonth(ym, -1));
  const next = $derived(ym < thisMonth ? shiftMonth(ym, 1) : null);
  const CAP = 8;
  let showAll = $state(false);
  const goodShown = $derived(showAll ? b.goods : b.goods.slice(0, CAP));
  const g = $derived(app.garden);
</script>

<p class="back"><a href="#garden">← The Garden</a></p>
<header class="head">
  <p class="eyebrow">Looking back</p>
  <h1>{monthName(ym)}</h1>
  <p class="muted lead">Your own words, put side by side. Written for you to read when you feel like it. Nothing here is a score, and nothing is compared with another month.</p>
</header>

<nav class="row mnav" aria-label="Other months">
  <a href={`#garden/back/${prev}`}>← {monthWord(prev)}</a>
  {#if next}<a href={`#garden/back/${next}`}>{monthWord(next)} →</a>{/if}
  <label class="sw"><input type="checkbox" checked={g.backNumbers} onchange={(e) => app.setGarden({ backNumbers: e.currentTarget.checked })} /> Show a few numbers</label>
</nav>

{#if g.backNumbers}
  <p class="note" data-testid="back-numbers">{b.numbers.pages} {b.numbers.pages === 1 ? 'page' : 'pages'} written · {b.numbers.goods} good {b.numbers.goods === 1 ? 'thing' : 'things'} · {b.numbers.seeds} {b.numbers.seeds === 1 ? 'seed' : 'seeds'} moved. Numbers are off by default, and they are never turned into a score.</p>
{/if}

{#if b.empty}
  <p class="card muted" data-testid="back-empty">Nothing from this month yet, and that is fine. Good things, intentions and seeds you add here will gather on this page.</p>
{/if}

<div class="two">
  {#if b.goods.length}
    <section class="card stack" aria-labelledby="bk-g">
      <h2 id="bk-g">Good things you noticed</h2>
      <ul class="lines">
        {#each goodShown as x (x.id)}<li><span class="muted small">{dayShort(x.data.day)}</span><span class="t">{x.data.text}</span></li>{/each}
      </ul>
      <p class="muted small">Showing {goodShown.length} of {b.goods.length}.{#if b.goods.length > CAP && !showAll} <button class="linkbtn" onclick={() => (showAll = true)}>Show all {b.goods.length}</button>{/if}</p>
    </section>
  {/if}

  {#if b.intentions.length || b.seeds.length}
    <section class="card stack" aria-labelledby="bk-i">
      {#if b.intentions.length}
        <h2 id="bk-i">Intentions that passed</h2>
        <ul class="lines">
          {#each b.intentions as i (i.id)}<li><span class="t">{i.data.text}</span><span class="muted small">{spanWhen(i)}</span></li>{/each}
        </ul>
      {/if}
      {#if b.seeds.length}
        <h2 class="h2b">Seeds that moved</h2>
        <ul class="lines" data-testid="back-seeds">
          {#each b.seeds as s (s.id)}<li><span class="t">{s.data.title}</span><span class="muted small">{stageOf(s) === 'seed' ? 'planted' : STAGE_LABEL[stageOf(s)].toLowerCase()}</span></li>{/each}
        </ul>
      {/if}
    </section>
  {/if}
</div>

<section class="card stack" aria-labelledby="bk-l">
  <h2 id="bk-l">A line from a page you starred</h2>
  {#if b.line}
    <p class="quote" data-testid="back-line">“{b.line.text}”</p>
    <p class="muted small">From your page of {dayShort(b.line.day)}. <a href={`#garden/page/${b.line.day}`}>Open the page</a></p>
  {:else}
    <p class="muted">None yet. Star a page and one line of it can appear here. Pages you do not star are never shown on this page, even ones you allowed in search.</p>
  {/if}
</section>

<section class="card stack" aria-labelledby="bk-w">
  <h2 id="bk-w">If you want to write about it</h2>
  <p>What do you want to carry into {monthWord(shiftMonth(ym, 1))}? What would you like to leave in {monthWord(ym)}?</p>
  <div class="row"><a class="btn primary" href="#garden/page">Open today’s page</a></div>
</section>

<style>
  .back { margin: 0 0 0.8rem; }
  .head { margin-bottom: 0.6rem; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.2rem); margin: 0.2rem 0; }
  h2 { font-size: 1.5rem; margin: 0; }
  .h2b { margin-top: 0.6rem; }
  .lead { max-width: 44rem; margin: 0; }
  nav.mnav { margin: 0.6rem 0 1rem; display: flex; flex-wrap: wrap; gap: 0.2rem 1.6rem; align-items: center; }
  .mnav a { min-height: 44px; display: inline-flex; align-items: center; }
  .sw { display: flex; gap: 0.7rem; align-items: center; min-height: 44px; cursor: pointer; }
  .sw input { width: 1.25rem; height: 1.25rem; accent-color: var(--accent); }
  .note { margin: 0 0 1rem; color: var(--muted); }
  .two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.2rem; align-items: start; margin-bottom: 1.2rem; }
  @media (max-width: 860px) { .two { grid-template-columns: 1fr; } }
  .stack { display: grid; gap: 0.7rem; align-content: start; min-width: 0; margin-bottom: 1.2rem; }
  .two .stack { margin-bottom: 0; }
  .lines { list-style: none; padding: 0; margin: 0; display: grid; gap: 0.5rem; }
  .lines li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.1rem 0.8rem; align-items: baseline; border-left: 4px solid var(--accent); padding: 0.4rem 0.8rem; background: var(--page); border-radius: 0 0.8rem 0.8rem 0; }
  .t { overflow-wrap: anywhere; min-width: 0; }
  .lines li .small { white-space: nowrap; }
  .quote { font-family: var(--display); font-size: 1.4rem; line-height: 1.5; margin: 0; overflow-wrap: anywhere; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .small { font-size: 0.9rem; margin: 0; }
  p { margin: 0; }
</style>
