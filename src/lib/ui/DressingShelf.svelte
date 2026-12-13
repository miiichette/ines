<script lang="ts">
  import { app } from '../app.svelte';
  import { CATEGORIES, CATEGORY_LABEL, categoryOf, dueState, dueText, notInRoutine, replaceSoon, statusOf, type Category, type ProductLike, type RoutineLike } from '../core/beauty';
  import DressingTabs from './DressingTabs.svelte';
  import ProductAdd from './ProductAdd.svelte';

  let { adding = false }: { adding?: boolean } = $props();
  type Row<T> = { id: string; created_at?: string; data: T & Record<string, any> };
  const all = $derived.by(() => { app.tick; return app.store.list('product') as unknown as Row<ProductLike>[]; });
  const routines = $derived.by(() => { app.tick; return app.store.list('routine') as unknown as Row<RoutineLike>[]; });
  const owned = $derived(all.filter((p) => statusOf(p.data) === 'owned'));
  const finished = $derived(all.filter((p) => statusOf(p.data) === 'finished'));
  const soon = $derived(replaceSoon(owned, app.todayIso));
  const unused = $derived(new Set(notInRoutine(owned, routines).map((p) => p.id)));

  let q = $state('');
  let cat = $state<Category | 'all'>('all');
  let onlyUnused = $state(false);
  let showFinished = $state(false);
  const rows = $derived.by(() => {
    const s = q.trim().toLowerCase();
    return owned
      .filter((p) => (cat === 'all' || categoryOf(p.data) === cat) && (!onlyUnused || unused.has(p.id)) && (!s || `${p.data.name} ${p.data.brand ?? ''} ${p.data.type ?? ''} ${p.data.scent ?? ''}`.toLowerCase().includes(s)))
      .sort((a, b) => a.data.name.localeCompare(b.data.name));
  });
  const present = $derived(CATEGORIES.filter((c) => owned.some((p) => categoryOf(p.data) === c)));
  const clear = () => { q = ''; cat = 'all'; onlyUnused = false; };
  const sub = (p: Row<ProductLike>) => [p.data.brand, p.data.type].filter(Boolean).join(' · ');
  function buyAgain(p: Row<ProductLike>) {
    try { app.store.update(p.id, { status: 'wish', opened: null, finished_on: null }, 'Buy again'); app.toast(`${p.data.name} is on the wishlist`, true); } catch { /* gone */ }
  }
</script>

<header class="head">
  <h1>Dressing Room</h1>
  <button class="btn primary" onclick={() => (location.hash = 'dressing/shelf/add')}>Add a product</button>
</header>
<DressingTabs current="shelf" />

{#if soon.length}
  <section class="card soon" aria-labelledby="sh-soon-h" data-testid="replace-soon">
    <h2 id="sh-soon-h">Replace soon</h2>
    <ul>{#each soon.slice(0, 6) as { rec, due } (rec.id)}<li><a href={`#dressing/product/${rec.id}`}><span class="tx">{rec.data.name}</span><span class="muted small">{dueText(due)}</span></a></li>{/each}</ul>
    {#if soon.length > 6}<p class="muted small">and {soon.length - 6} more</p>{/if}
  </section>
{/if}

{#if owned.length === 0 && finished.length === 0}
  <p class="muted empty">Nothing on the shelf yet.</p>
{:else}
  {#if owned.length}
    <div class="controls">
      <div class="f"><label class="sr" for="sh-q">Search the shelf</label><input id="sh-q" type="search" placeholder="Search" autocomplete="off" bind:value={q} /></div>
      <div class="chips" role="group" aria-label="Category">
        <button class="pill" aria-pressed={cat === 'all'} onclick={() => (cat = 'all')}>All</button>
        {#each present as c (c)}<button class="pill" aria-pressed={cat === c} onclick={() => (cat = c)}>{CATEGORY_LABEL[c]}</button>{/each}
        <button class="pill" aria-pressed={onlyUnused} onclick={() => (onlyUnused = !onlyUnused)}>Not in a routine</button>
      </div>
    </div>
    {#if rows.length}
      <ul class="grid" data-testid="shelf-list">
        {#each rows as p (p.id)}
          {@const due = dueState(p.data, app.todayIso)}
          <li>
            <a class="pcard" href={`#dressing/product/${p.id}`}>
              <span class="ph">{#if p.data.photo}<img src={p.data.photo} alt="" />{:else}<span class="blank" aria-hidden="true">{Array.from(p.data.name)[0]?.toUpperCase()}</span>{/if}</span>
              <span class="pt">
                <b>{p.data.name}{#if p.data.favourite}<span class="fav" aria-hidden="true"> ★</span><span class="sr"> Favourite</span>{/if}</b>
                {#if sub(p)}<span class="muted small">{sub(p)}</span>{/if}
                {#if due && due.state !== 'later'}<span class="due small">{dueText(due)}</span>{/if}
              </span>
            </a>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="muted empty">Nothing matches. <button class="linkbtn" onclick={clear}>Clear</button></p>
    {/if}
  {/if}

  {#if finished.length}
    <div class="fin">
      <button class="linkbtn" aria-expanded={showFinished} onclick={() => (showFinished = !showFinished)}>{showFinished ? 'Hide' : 'Show'} what you have used up ({finished.length})</button>
      {#if showFinished}
        <ul class="flist" data-testid="finished-list">
          {#each finished as p (p.id)}
            <li><a href={`#dressing/product/${p.id}`}><span class="tx">{p.data.name}</span></a><button class="btn sm" aria-label={`Buy ${p.data.name} again`} onclick={() => buyAgain(p)}>Buy again</button></li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}
{/if}

<ProductAdd open={adding} status="owned" back="dressing/shelf" />

<style>
  .head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.4rem 1.2rem; margin-bottom: 0.8rem; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.2rem); margin: 0.2rem 0; }
  .empty { margin: 1.2rem 0; }
  .soon { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.4rem; margin-bottom: 1rem; }
  .soon h2 { font-size: 1.3rem; margin: 0; }
  .soon ul, .flist { list-style: none; margin: 0; padding: 0; display: grid; min-width: 0; }
  .soon a { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.6rem; align-items: center; min-height: 48px; color: inherit; text-decoration: none; border-bottom: 1px solid var(--line); }
  .soon a:hover .tx { text-decoration: underline; }
  .soon p { margin: 0; }
  @media (max-width: 560px) { .soon a { grid-template-columns: minmax(0, 1fr); gap: 0.05rem; padding: 0.4rem 0; } }
  .tx { min-width: 0; overflow-wrap: anywhere; }
  .controls { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.7rem; margin-bottom: 0.8rem; }
  .f { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.25rem; min-width: 0; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .grid { list-style: none; margin: 1rem 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 10.5rem), 1fr)); gap: 0.8rem; }
  .grid li { display: grid; }
  .pcard { box-sizing: border-box; display: grid; grid-template-rows: auto 1fr; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); color: inherit; text-decoration: none; overflow: hidden; }
  .pcard:hover { border-color: var(--accent); }
  .pcard:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .ph { display: block; aspect-ratio: 1 / 1; background: var(--soft); overflow: hidden; }
  .ph img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .blank { display: grid; place-items: center; height: 100%; font-family: var(--display); font-size: 3rem; color: var(--muted); }
  .pt { display: grid; gap: 0.15rem; padding: 0.7rem 0.8rem 0.9rem; min-width: 0; align-content: start; overflow-wrap: anywhere; }
  .fav { color: var(--accent); }
  .due { color: var(--link); font-weight: 600; }
  .small { font-size: 0.9rem; }
  .fin { margin-top: 1.2rem; }
  .flist li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0.6rem; min-height: 48px; border-bottom: 1px solid var(--line); }
  .flist a { display: inline-flex; align-items: center; min-height: 44px; }
</style>
