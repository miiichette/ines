<script lang="ts">
  import { app } from '../app.svelte';
  import { dateFr } from '../core/library';
  import { cardsLine, parseCards, readingLabel } from '../core/stars';
  import { backdropClose } from './dialog';
  import StarsTabs from './StarsTabs.svelte';

  let { adding = false }: { adding?: boolean } = $props();
  type Rec = { id: string; created_at?: string; data: Record<string, any> };
  const all = $derived.by(() => {
    app.tick;
    return (app.store.list('reading') as unknown as Rec[]).slice().sort((a, b) => (a.data.date === b.data.date ? ((b.created_at ?? '') < (a.created_at ?? '') ? -1 : 1) : a.data.date < b.data.date ? 1 : -1));
  });
  let q = $state('');
  const shown = $derived.by(() => {
    const s = q.trim().toLowerCase();
    if (!s) return all;
    return all.filter((r) => [r.data.question, cardsLine(r.data.cards), r.data.text, r.data.after, r.data.spread, r.data.deck].join(' ').toLowerCase().includes(s));
  });

  let dlg = $state<HTMLDialogElement | null>(null);
  let date = $state('');
  let question = $state('');
  let cardsText = $state('');
  let err = $state<string | null>(null);
  $effect(() => {
    if (!dlg) return;
    if (adding && !dlg.open) { date = app.todayIso; dlg.showModal(); setTimeout(() => document.getElementById('rd-q')?.focus(), 40); }
    else if (!adding && dlg.open) dlg.close();
  });
  function onclosed() { err = null; if (adding) location.hash = 'stars'; }
  function add(e: SubmitEvent) {
    e.preventDefault();
    const qn = question.trim();
    const cards = parseCards(cardsText);
    if (!date) { err = 'Choose the day.'; return; }
    if (!qn && cards.length === 0) { err = 'Write a question or the cards first.'; return; }
    try {
      const rec = app.store.create('reading', { date, ...(qn ? { question: qn.slice(0, 500) } : {}), ...(cards.length ? { cards } : {}) }, { label: 'Add a reading' });
      question = ''; cardsText = '';
      location.hash = `stars/reading/${rec.id}/edit`; // the page replaces this window
    } catch (x) { err = x instanceof Error ? x.message : 'This could not be added.'; }
  }
</script>

<header class="head">
  <h1>Celestial Room</h1>
  <button class="btn primary" onclick={() => (location.hash = 'stars/add')}>Add a reading</button>
</header>
<StarsTabs current="readings" />

{#if all.length === 0}
  <p class="muted empty">No readings yet.</p>
{:else}
  {#if all.length > 5}
    <div class="f find"><label class="sr" for="rd-find">Search readings</label><input id="rd-find" type="search" placeholder="Search readings" autocomplete="off" bind:value={q} /></div>
  {/if}
  {#if shown.length === 0}
    <p class="muted">Nothing matches.</p>
  {:else}
    <ul class="list">
      {#each shown as r (r.id)}
        {@const label = readingLabel(r.data)}
        {@const cl = cardsLine(r.data.cards)}
        <li>
          <a href={`#stars/reading/${r.id}`}>
            <time class="muted small" datetime={r.data.date}>{dateFr(r.data.date)}</time>
            <span class="main">{label}</span>
            {#if r.data.question && cl}<span class="muted small cl">{cl}</span>{/if}
            {#if r.data.spread || r.data.deck}<span class="muted small">{[r.data.spread, r.data.deck].filter(Boolean).join(' · ')}</span>{/if}
          </a>
        </li>
      {/each}
    </ul>
  {/if}
{/if}

<dialog bind:this={dlg} aria-labelledby="rd-h" use:backdropClose onclose={onclosed}>
  <form class="dlg" onsubmit={add}>
    <div class="dhead sticky-head"><h2 id="rd-h">Add a reading</h2><button type="button" class="btn" onclick={() => dlg?.close()}>Close</button></div>
    <div class="f"><label for="rd-d">Day</label><input id="rd-d" type="date" bind:value={date} /></div>
    <div class="f"><label for="rd-q">Question</label><input id="rd-q" type="text" maxlength="500" autocomplete="off" bind:value={question} /></div>
    <div class="f"><label for="rd-c">Cards, in order, separated by commas</label><textarea id="rd-c" rows="2" maxlength="2000" autocomplete="off" bind:value={cardsText}></textarea></div>
    {#if err}<p class="err" role="alert">{err}</p>{/if}
    <div><button class="btn primary" type="submit">Add</button></div>
  </form>
</dialog>

<style>
  .dlg { display: grid; gap: 0.8rem; padding: 1.4rem; min-width: 0; }
  .dhead { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
  .dhead h2 { font-size: 1.5rem; margin: 0; }
  .err { margin: 0; font-weight: 600; color: var(--link); overflow-wrap: anywhere; }
  .head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.6rem 1rem; margin-bottom: 0.8rem; }
  .head h1 { margin: 0; }
  .empty { margin-top: 1rem; }
  .find { margin-bottom: 0.8rem; max-width: 26rem; }
  .list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; max-width: 52rem; }
  .list a { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.15rem; padding: 0.7rem 0.9rem; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); color: var(--ink); text-decoration: none; min-height: 44px; }
  .list a:hover { border-color: var(--accent); }
  .list a:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .main { font-weight: 600; overflow-wrap: anywhere; }
  .cl { overflow-wrap: anywhere; }
  .small { font-size: 0.9rem; overflow-wrap: anywhere; }
</style>
