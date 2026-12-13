<script lang="ts">
  import { app } from '../app.svelte';
  import {
    DEFAULT_QUERY, FILTERS, FILTER_LABEL, SORTS, SORT_LABEL, VIEWS, VIEW_LABEL, applyQuery, bump, byline, currently, defaultUnit, filterCounts,
    kindLabel, kindOf, kindPlural, kindsInUse, memberIds, normKind, progressFraction, progressText, statusLabel, statusPatch, unitOf, unitSingular,
    type FilterKey, type MediaRec, type SortKey, type Status, type View
  } from '../core/library';
  import LibraryShelf from './LibraryShelf.svelte';
  import LibraryCover from './LibraryCover.svelte';
  import LibraryItem from './LibraryItem.svelte';
  import LibraryLists from './LibraryLists.svelte';
  import LibraryYear from './LibraryYear.svelte';

  let { sub = '' }: { sub?: string } = $props();
  const parts = $derived(sub.split('/'));
  const where = $derived(parts[0] ?? '');

  type Rec = MediaRec & { data: Record<string, any> };
  const items = $derived.by(() => { app.tick; return app.store.list('media') as unknown as Rec[]; });
  const links = $derived.by(() => { app.tick; return app.store.list('link') as any[]; });
  const lists = $derived.by(() => { app.tick; return (app.store.list('medialist') as any[]).sort((a, b) => (a.data.name.toLowerCase() < b.data.name.toLowerCase() ? -1 : 1)); });

  // what she looks at is a preference of this device, like the width of a window
  const ls = {
    get(k: string): string | null { try { return localStorage.getItem(`ines.library.${k}`); } catch { return null; } },
    set(k: string, v: string) { try { localStorage.setItem(`ines.library.${k}`, v); } catch { /* storage may be blocked; the choice then lasts until the page closes */ } }
  };
  const savedView = ls.get('view');
  let view = $state<View>((VIEWS as readonly string[]).includes(savedView ?? '') ? (savedView as View) : 'shelf');
  function setView(v: View) { view = v; ls.set('view', v); }

  let filter = $state<FilterKey>('all');
  let kind = $state('');
  let q = $state('');
  let sort = $state<SortKey>('recent');
  let listId = $state('');

  const present = $derived(kindsInUse(items).filter((k) => items.some((m) => kindOf(m) === k)));
  // a filter that points at something that is gone (a deleted collection, the last item of a kind) must not hide everything
  $effect(() => {
    if (kind && !present.includes(kind)) kind = '';
    if (listId && !lists.some((l) => l.id === listId)) listId = '';
  });
  const counts = $derived(filterCounts(items, { kind, q }));
  const shown = $derived.by(() => {
    let rows = applyQuery(items, { ...DEFAULT_QUERY, filter, kind, q, sort });
    if (listId) { const ids = new Set(memberIds(listId, links)); rows = rows.filter((m) => ids.has(m.id)); }
    return rows;
  });
  const plain = $derived(filter === 'all' && !kind && !q.trim() && !listId);
  const now = $derived(currently(items));
  const live = $derived(items.filter((m) => !m.deleted_at).length);

  // ---- adding something ----
  const savedKind = ls.get('kind');
  let addKind = $state(savedKind ?? 'book');
  let other = $state('');
  let aStatus = $state<Status>('want');
  let title = $state('');
  let creator = $state('');
  let err = $state<string | null>(null);
  let justAdded = $state('');
  let timer: ReturnType<typeof setTimeout> | null = null;
  const kindChoices = $derived(kindsInUse(items));
  const chosenKind = $derived(addKind === '__other' ? normKind(other) : addKind);
  // the form stays out of the way once there is something on the shelf; "Add" opens it, and it stays open for adding several in a row
  let adding = $state(false);
  const showForm = $derived(adding || live === 0 || where === 'add');
  function toggleAdd() {
    if (showForm && where === 'add') { adding = false; location.hash = 'library'; return; }
    adding = !adding;
  }
  $effect(() => {
    if (showForm && live > 0 && where !== 'item') setTimeout(() => document.getElementById('lib-title')?.focus(), 60);
  });

  function add(e: SubmitEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) { err = 'Write the title first.'; return; }
    if (addKind === '__other' && !other.trim()) { err = 'Name the kind first.'; return; }
    const k = chosenKind;
    const unit = defaultUnit(k);
    const data: Record<string, unknown> = { title: t.slice(0, 200), kind: k, status: aStatus, ...statusPatch({ data: { title: t } }, aStatus, app.todayIso) };
    if (creator.trim()) data.creator = creator.trim().slice(0, 200);
    if (unit) data.unit = unit;
    try {
      const rec = app.store.create('media', data, { label: 'Add to the Library' });
      ls.set('kind', addKind === '__other' ? k : addKind);
      title = ''; creator = ''; err = null;
      adding = true; // the form stays for the next one, even when this was the first thing on the shelf
      justAdded = rec.id;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => (justAdded = ''), 2500);
      app.toast(`Added “${t.slice(0, 60)}”`, true);
      document.getElementById('lib-title')?.focus();
    } catch (x) { err = x instanceof Error ? x.message : 'This could not be added.'; }
  }
  $effect(() => () => { if (timer) clearTimeout(timer); });

  // ---- the "currently" strip ----
  function more(m: Rec) {
    const r = bump(m, app.todayIso);
    app.store.update(m.id, r.patch, 'One more');
    app.toast(r.finished ? `Finished “${m.data.title.slice(0, 60)}”` : `${progressText({ data: { ...m.data, ...r.patch } } as any)}`, true);
  }
  function finish(m: Rec) {
    app.store.update(m.id, statusPatch(m, 'done', app.todayIso), 'Finish');
    app.toast(`Finished “${m.data.title.slice(0, 60)}”`, true);
  }
  function pickSort(k: SortKey) { sort = k; }
</script>

{#if where === 'item' && parts[1]}
  {#key parts[1]}<LibraryItem id={parts[1]} />{/key}
{:else if where === 'lists'}
  <LibraryLists />
{:else if where === 'year'}
  <LibraryYear year={parts[1] ?? ''} />
{:else}
  <header class="head">
    <h1>Library</h1>
    <nav class="links" aria-label="Library pages">
      {#if live > 0}<button class="btn primary" aria-expanded={showForm} aria-controls="lib-add" onclick={toggleAdd}>{showForm ? 'Close' : 'Add'}</button>{/if}
      <a href="#library/lists">Collections</a><a href="#library/year">Year in review</a>
    </nav>
  </header>

  {#if showForm}
  <form class="card add" id="lib-add" onsubmit={add} aria-label="Add to the Library">
    <div class="kinds" role="group" aria-label="Kind">
      {#each kindChoices as k (k)}
        <button type="button" class="pill" aria-pressed={addKind === k} onclick={() => (addKind = k)}>{kindLabel(k)}</button>
      {/each}
      <button type="button" class="pill" aria-pressed={addKind === '__other'} onclick={() => (addKind = '__other')}>Other</button>
    </div>
    {#if addKind === '__other'}
      <label class="sr" for="lib-other">Kind</label>
      <input id="lib-other" type="text" maxlength="40" placeholder="Kind, for example podcast" autocomplete="off" bind:value={other} />
    {/if}
    <div class="two">
      <div class="f"><label for="lib-title">Title</label><input id="lib-title" type="text" maxlength="200" autocomplete="off" bind:value={title} /></div>
      <div class="f"><label for="lib-creator">Creator</label><input id="lib-creator" type="text" maxlength="200" autocomplete="off" bind:value={creator} /></div>
    </div>
    <div class="status" role="group" aria-label="Status">
      {#each ['want', 'doing', 'done'] as s (s)}
        <button type="button" class="pill" aria-pressed={aStatus === s} onclick={() => (aStatus = s as Status)}>{statusLabel(chosenKind, s as Status)}</button>
      {/each}
    </div>
    {#if err}<p class="err" role="alert">{err}</p>{/if}
    <div><button class="btn primary" type="submit">Add</button></div>
  </form>
  {/if}

  {#if now.length && plain}
    <section class="card now" aria-labelledby="lib-now">
      <h2 id="lib-now">Currently</h2>
      <ul>
        {#each now as m (m.id)}
          {@const frac = progressFraction(m)}
          {@const u = unitOf(m)}
          <li>
            <a class="nlink" href={`#library/item/${m.id}`}>
              <span class="mini"><LibraryCover data={m.data} variant="mini" /></span>
              <span class="nt"><b>{m.data.title}</b><span class="muted small">{[kindLabel(kindOf(m)), progressText(m)].filter(Boolean).join(' · ')}</span></span>
            </a>
            {#if frac !== null}<span class="bar" aria-hidden="true"><i style="width:{frac * 100}%"></i></span>{/if}
            <span class="nb">
              {#if u}<button class="btn sm" aria-label={`One more ${unitSingular(u)}: ${m.data.title}`} onclick={() => more(m)}>+1</button>{/if}
              <button class="btn sm" aria-label={`Finished: ${m.data.title}`} onclick={() => finish(m)}>Done</button>
            </span>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if live === 0}
    <p class="muted empty">Nothing here yet.</p>
  {:else}
    <div class="controls">
      <div class="f search"><label class="sr" for="lib-q">Search the Library</label><input id="lib-q" type="search" placeholder="Search" autocomplete="off" bind:value={q} /></div>
      <div class="f sel"><label for="lib-view">View</label><select id="lib-view" value={view} onchange={(e) => setView(e.currentTarget.value as View)}>{#each VIEWS as v (v)}<option value={v}>{VIEW_LABEL[v]}</option>{/each}</select></div>
      <div class="f sel"><label for="lib-sort">Sort</label><select id="lib-sort" bind:value={sort}>{#each SORTS as s (s)}<option value={s}>{SORT_LABEL[s]}</option>{/each}</select></div>
      {#if present.length > 1}
        <div class="f sel"><label for="lib-kind">Kind</label><select id="lib-kind" bind:value={kind}><option value="">Every kind</option>{#each present as k (k)}<option value={k}>{kindPlural(k)}</option>{/each}</select></div>
      {/if}
      {#if lists.length}
        <div class="f sel"><label for="lib-list">Collection</label><select id="lib-list" bind:value={listId}><option value="">All</option>{#each lists as l (l.id)}<option value={l.id}>{l.data.name}</option>{/each}</select></div>
      {/if}
    </div>
    <div class="chips" role="group" aria-label="Filter">
      {#each FILTERS as f (f)}
        {#if f === 'all' || counts[f] > 0 || filter === f}
          <button class="pill" aria-pressed={filter === f} onclick={() => (filter = f)}>{FILTER_LABEL[f]} <span class="n">{counts[f]}</span></button>
        {/if}
      {/each}
    </div>

    {#if shown.length}
      <div class="shown" data-testid="library-items"><LibraryShelf items={shown} {view} {sort} onsort={pickSort} highlight={justAdded} /></div>
    {:else}
      <p class="muted empty">Nothing matches.</p>
    {/if}
  {/if}
{/if}

<style>
  .head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.4rem 1.2rem; margin-bottom: 1rem; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.2rem); margin: 0.2rem 0; }
  .links { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 1.2rem; }
  .links a { display: inline-flex; align-items: center; min-height: 44px; }
  .add { display: grid; gap: 0.7rem; max-width: 46rem; margin-bottom: 1.2rem; }
  .kinds, .status, .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.7rem; }
  @media (max-width: 560px) { .two { grid-template-columns: minmax(0, 1fr); } }
  .f { display: grid; gap: 0.25rem; min-width: 0; }
  .err { margin: 0; font-weight: 600; color: var(--link); }
  .now { margin-bottom: 1.2rem; display: grid; gap: 0.6rem; }
  .now h2 { font-size: 1.4rem; margin: 0; }
  .now ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.7rem; }
  .now li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.35rem 0.8rem; align-items: center; }
  .nlink { grid-column: 1; grid-row: 1; display: flex; gap: 0.7rem; align-items: center; min-width: 0; min-height: 44px; color: inherit; text-decoration: none; }
  .nlink:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; border-radius: 0.3rem; }
  .mini { flex: none; display: block; width: 2.6rem; aspect-ratio: 2 / 3; }
  .nt { display: grid; min-width: 0; }
  .nt b { overflow-wrap: anywhere; }
  .bar { grid-column: 1 / -1; grid-row: 2; display: block; height: 0.35rem; border-radius: 1rem; background: var(--line); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--accent); }
  .nb { grid-column: 2; grid-row: 1; display: flex; gap: 0.4rem; }
  @media (max-width: 560px) { .now li { grid-template-columns: minmax(0, 1fr); } .nb { grid-column: 1; grid-row: 3; } }
  .controls { display: grid; grid-template-columns: minmax(0, 2fr) repeat(auto-fit, minmax(7.5rem, 1fr)); gap: 0.7rem; align-items: end; margin-bottom: 0.8rem; }
  @media (max-width: 640px) { .controls { grid-template-columns: repeat(2, minmax(0, 1fr)); } .search { grid-column: 1 / -1; } }
  .chips { margin-bottom: 0.6rem; }
  .n { margin-left: 0.3rem; opacity: 0.85; font-variant-numeric: tabular-nums; }
  .shown { margin-top: 1.1rem; }
  .empty { margin: 1.2rem 0; }
  .small { font-size: 0.9rem; }
</style>
