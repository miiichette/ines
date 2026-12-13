<script lang="ts">
  import { app } from '../app.svelte';
  import { CATEGORIES, EFFORT_LABEL, agoText, effortOf, lastPlanned, minutesText, pantryMatch, pantrySet, totalMinutes, type MealLike, type RecipeLike } from '../core/kitchen';
  import { backdropClose } from './dialog';
  import KitchenTabs from './KitchenTabs.svelte';
  import KitchenWeek from './KitchenWeek.svelte';
  import KitchenGroceries from './KitchenGroceries.svelte';
  import KitchenPantry from './KitchenPantry.svelte';
  import RecipePage from './RecipePage.svelte';

  let { sub = '' }: { sub?: string } = $props();
  const parts = $derived(sub.split('/'));
  const where = $derived(parts[0] ?? '');

  type Row<T> = { id: string; created_at?: string; data: T & Record<string, any> };
  const recipes = $derived.by(() => { app.tick; return app.store.list('recipe') as unknown as Row<RecipeLike>[]; });
  const meals = $derived.by(() => { app.tick; return app.store.list('meal') as unknown as Row<MealLike>[]; });
  const pantry = $derived.by(() => { app.tick; return app.store.list('pantry') as any[]; });

  type Sort = 'title' | 'recent' | 'quick' | 'pantry';
  const SORTS: [Sort, string][] = [['title', 'A to Z'], ['recent', 'Recently made'], ['quick', 'Quickest'], ['pantry', 'What I have']];
  let q = $state('');
  let sort = $state<Sort>('title');
  let filter = $state<'all' | 'fav' | 'easy'>('all');
  let cat = $state('');
  let showFilters = $state(false);

  const cats = $derived([...new Set(recipes.map((r) => (r.data.category ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)));
  const keys = $derived(pantrySet(pantry));
  const rows = $derived.by(() => {
    const s = q.trim().toLowerCase();
    let list = recipes.filter((r) => {
      if (filter === 'fav' && !r.data.favourite) return false;
      if (filter === 'easy' && effortOf(r.data) !== 'easy') return false;
      if (cat && (r.data.category ?? '') !== cat) return false;
      if (!s) return true;
      return `${r.data.title} ${r.data.category ?? ''} ${(r.data.ingredients ?? []).map((i) => i.n).join(' ')}`.toLowerCase().includes(s);
    }).map((r) => ({ r, m: pantryMatch(r.data, keys), last: lastPlanned(r.id, meals, app.todayIso), mins: totalMinutes(r.data) }));
    if (sort === 'title') list.sort((a, b) => a.r.data.title.localeCompare(b.r.data.title));
    else if (sort === 'recent') list.sort((a, b) => (a.last && b.last ? (a.last < b.last ? 1 : -1) : a.last ? -1 : b.last ? 1 : a.r.data.title.localeCompare(b.r.data.title)));
    else if (sort === 'quick') list.sort((a, b) => (a.mins ?? 1e9) - (b.mins ?? 1e9) || a.r.data.title.localeCompare(b.r.data.title));
    else { list = list.filter((x) => x.m.total > 0); list.sort((a, b) => a.m.missing.length - b.m.missing.length || a.m.total - b.m.total || a.r.data.title.localeCompare(b.r.data.title)); }
    return list;
  });
  const activeFilters = $derived((filter !== 'all' ? 1 : 0) + (cat ? 1 : 0));
  function clear() { q = ''; filter = 'all'; cat = ''; }

  // ---- adding a recipe: a small window, then the page to fill in ----
  let dlg = $state<HTMLDialogElement | null>(null);
  let title = $state('');
  let err = $state<string | null>(null);
  $effect(() => {
    if (!dlg) return;
    if (where === 'add' && !dlg.open) { dlg.showModal(); setTimeout(() => document.getElementById('rc-title')?.focus(), 40); }
    else if (where !== 'add' && dlg.open) dlg.close();
  });
  function onAddClosed() { err = null; title = ''; if (where === 'add') location.hash = 'kitchen'; }
  function add(e: SubmitEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) { err = 'Write a title first.'; return; }
    try {
      const rec = app.store.create('recipe', { title: t.slice(0, 200) }, { label: 'Add a recipe' });
      title = '';
      location.hash = `kitchen/${rec.id}/edit`;
    } catch (x) { err = x instanceof Error ? x.message : 'This could not be added.'; }
  }
  const RESERVED = ['', 'add', 'week', 'list', 'pantry'];
</script>

{#if where === 'week'}
  <KitchenWeek monday={parts[1] ?? ''} />
{:else if where === 'list'}
  <KitchenGroceries />
{:else if where === 'pantry'}
  <KitchenPantry />
{:else if !RESERVED.includes(where)}
  {#key where}<RecipePage id={where} editing={parts[1] === 'edit'} />{/key}
{:else}
  <header class="head">
    <h1>Kitchen</h1>
    <button class="btn primary" onclick={() => (location.hash = 'kitchen/add')}>Add a recipe</button>
  </header>
  <KitchenTabs current="recipes" />

  {#if recipes.length === 0}
    <p class="muted empty">No recipes yet.</p>
  {:else}
    <div class="controls">
      <div class="f search">
        <label class="sr" for="rc-q">Search the recipes</label>
        <div class="sg">
          <input id="rc-q" type="search" placeholder="Search" autocomplete="off" bind:value={q} />
          <button class="btn filt" aria-expanded={showFilters} aria-controls="rc-filters" onclick={() => (showFilters = !showFilters)}>Filters{#if activeFilters}{' '}<span class="n">{activeFilters}</span>{/if}</button>
        </div>
      </div>
      <div class="f sel"><label for="rc-sort">Sort</label><select id="rc-sort" bind:value={sort}>{#each SORTS as [k, name] (k)}<option value={k}>{name}</option>{/each}</select></div>
    </div>
    {#if showFilters}
      <div class="card filters" id="rc-filters">
        <div class="chips" role="group" aria-label="Filter">
          <button class="pill" aria-pressed={filter === 'all'} onclick={() => (filter = 'all')}>All</button>
          <button class="pill" aria-pressed={filter === 'fav'} onclick={() => (filter = 'fav')}>Favourites</button>
          <button class="pill" aria-pressed={filter === 'easy'} onclick={() => (filter = 'easy')}>Low energy</button>
        </div>
        {#if cats.length}
          <div class="f sel"><label for="rc-cat">Category</label><select id="rc-cat" bind:value={cat}><option value="">Every category</option>{#each cats as c (c)}<option value={c}>{c}</option>{/each}</select></div>
        {/if}
      </div>
    {/if}

    {#if rows.length}
      <ul class="grid" data-testid="recipe-list">
        {#each rows as { r, m, last, mins } (r.id)}
          <li>
            <a class="rcard" href={`#kitchen/${r.id}`}>
              <span class="ph">{#if r.data.photo}<img src={r.data.photo} alt="" />{:else}<span class="blank" aria-hidden="true">{Array.from(r.data.title)[0]?.toUpperCase()}</span>{/if}</span>
              <span class="rt">
                <b>{r.data.title}{#if r.data.favourite}<span class="fav" aria-hidden="true"> ★</span><span class="sr"> Favourite</span>{/if}</b>
                <span class="muted small">{[r.data.category, minutesText(mins), r.data.effort ? EFFORT_LABEL[effortOf(r.data)] : ''].filter(Boolean).join(' · ')}</span>
                {#if sort === 'pantry'}<span class="muted small">You have {m.have} of {m.total}</span>
                {:else if sort === 'recent'}<span class="muted small">{agoText(last, app.todayIso)}</span>{/if}
              </span>
            </a>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="muted empty">{sort === 'pantry' ? 'Nothing to match yet. Add what you have in the Pantry.' : 'Nothing matches.'} {#if activeFilters || q}<button class="linkbtn" onclick={clear}>Clear</button>{/if}</p>
    {/if}
  {/if}

  <dialog bind:this={dlg} aria-labelledby="rc-add-h" use:backdropClose onclose={onAddClosed}>
    <form class="dlg" onsubmit={add}>
      <div class="dhead sticky-head"><h2 id="rc-add-h">Add a recipe</h2><button type="button" class="btn" onclick={() => dlg?.close()}>Close</button></div>
      <div class="f"><label for="rc-title">Title</label><input id="rc-title" type="text" maxlength="200" autocomplete="off" bind:value={title} /></div>
      {#if err}<p class="err" role="alert">{err}</p>{/if}
      <div><button class="btn primary" type="submit">Add</button></div>
    </form>
  </dialog>
{/if}

<style>
  .head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.4rem 1.2rem; margin-bottom: 0.8rem; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.2rem); margin: 0.2rem 0; }
  .empty { margin: 1.2rem 0; }
  .controls { display: grid; grid-template-columns: minmax(0, 2.4fr) minmax(8rem, 1fr); gap: 0.7rem; align-items: end; margin-bottom: 0.8rem; }
  @media (max-width: 560px) { .controls { grid-template-columns: minmax(0, 1fr); } }
  .f { display: grid; gap: 0.25rem; min-width: 0; }
  .sg { display: flex; gap: 0.5rem; align-items: stretch; }
  .sg input { flex: 1 1 auto; min-width: 0; }
  .filt { flex: none; white-space: nowrap; }
  .n { margin-left: 0.3rem; opacity: 0.85; font-variant-numeric: tabular-nums; }
  .filters { display: grid; gap: 0.8rem; margin-bottom: 0.8rem; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .grid { list-style: none; margin: 1rem 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 10.5rem), 1fr)); gap: 0.8rem; }
  .grid li { display: grid; }
  .rcard { box-sizing: border-box; display: grid; grid-template-rows: auto 1fr; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); color: inherit; text-decoration: none; overflow: hidden; }
  .rcard:hover { border-color: var(--accent); }
  .rcard:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .ph { display: block; aspect-ratio: 5 / 4; background: var(--soft); overflow: hidden; }
  .ph img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .blank { display: grid; place-items: center; height: 100%; font-family: var(--display); font-size: 3rem; color: var(--muted); }
  .rt { display: grid; gap: 0.15rem; padding: 0.7rem 0.8rem 0.9rem; min-width: 0; align-content: start; overflow-wrap: anywhere; }
  .fav { color: var(--accent); }
  .small { font-size: 0.9rem; }
  .dlg { display: grid; gap: 0.8rem; padding: 1.4rem; }
  .dhead { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
  .dhead h2 { font-size: 1.6rem; margin: 0; }
  .err { margin: 0; font-weight: 600; color: var(--link); }
</style>
