<script lang="ts">
  import { app } from '../app.svelte';
  import {
    DEFAULT_QUERY, FILTERS, FILTER_LABEL, SORTS, SORT_LABEL, VIEWS, VIEW_LABEL, applyQuery, bump, canTick, currently, defaultUnit, filterCounts,
    kindLabel, kindOf, kindPlural, kindsInUse, memberIds, normKind, parseCount, progressFraction, progressText, setProgress, statusLabel, statusPatch,
    unitOf, unitSingular, type FilterKey, type MediaRec, type SortKey, type Status, type View
  } from '../core/library';
  import { backdropClose } from './dialog';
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

  // ---- adding something: a window of its own, so the shelves stay the first thing on the page ----
  const savedKind = ls.get('kind');
  let addKind = $state(savedKind ?? 'book');
  let other = $state('');
  let aStatus = $state<Status>('want');
  let title = $state('');
  let creator = $state('');
  let err = $state<string | null>(null);
  let justAdded = $state('');
  let lastAdded = $state<string | null>(null);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let dlg = $state<HTMLDialogElement | null>(null);
  const kindChoices = $derived(kindsInUse(items));
  const chosenKind = $derived(addKind === '__other' ? normKind(other) : addKind);
  // "#library/add" is the window being open, so a link, the search palette and the Add button all lead to the same place
  $effect(() => {
    if (!dlg) return;
    if (where === 'add' && !dlg.open) { dlg.showModal(); setTimeout(() => document.getElementById('lib-title')?.focus(), 40); }
    else if (where !== 'add' && dlg.open) dlg.close();
  });
  function openAdd() { err = null; location.hash = 'library/add'; }
  function closeAdd() { dlg?.close(); }
  function onAddClosed() { lastAdded = null; err = null; if (where === 'add') location.hash = 'library'; }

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
      justAdded = rec.id;
      lastAdded = t.slice(0, 60);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => (justAdded = ''), 2500);
      document.getElementById('lib-title')?.focus();
    } catch (x) { err = x instanceof Error ? x.message : 'This could not be added.'; }
  }
  function undoAdd() { app.undo(); lastAdded = null; }
  $effect(() => () => { if (timer) clearTimeout(timer); });

  // ---- the filters: tucked away, with a number on the button when some are on ----
  let showFilters = $state(false);
  const activeFilters = $derived((filter !== 'all' ? 1 : 0) + (kind ? 1 : 0) + (listId ? 1 : 0));
  function clearFilters() { filter = 'all'; kind = ''; listId = ''; q = ''; }

  // ---- the "currently" strip ----
  function more(m: Rec) {
    const r = bump(m, app.todayIso);
    app.store.update(m.id, r.patch, 'One more');
    app.toast(r.finished ? `Finished “${m.data.title.slice(0, 60)}”` : `${progressText({ data: { ...m.data, ...r.patch } } as any)}`, true);
  }
  function setPage(m: Rec, e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const n = parseCount(el.value, 1000000);
    if (n === null || n === (m.data.current ?? 0)) { el.value = String(m.data.current ?? ''); return; }
    const r = setProgress(m, app.todayIso, n);
    app.store.update(m.id, r.patch, 'Set the page');
    el.value = String(r.patch.current);
    app.toast(r.finished ? `Finished “${m.data.title.slice(0, 60)}”` : `${progressText({ data: { ...m.data, ...r.patch } } as any)}`, true);
  }
  function finish(m: Rec) {
    app.store.update(m.id, statusPatch(m, 'done', app.todayIso), 'Finish');
    app.toast(`Finished “${m.data.title.slice(0, 60)}”`, true);
  }
  function pickSort(k: SortKey) { sort = k; }
</script>

{#if where === 'item' && parts[1]}
  {#key parts[1]}<LibraryItem id={parts[1]} editing={parts[2] === 'edit'} />{/key}
{:else if where === 'lists'}
  <LibraryLists />
{:else if where === 'year'}
  <LibraryYear year={parts[1] ?? ''} />
{:else}
  <header class="head">
    <h1>Library</h1>
    <nav class="links" aria-label="Library pages">
      <button class="btn primary" onclick={openAdd}>Add</button>
      <a href="#library/lists">Collections</a><a href="#library/year">Year in review</a>
    </nav>
  </header>

  {#if live === 0}
    <p class="muted empty">Nothing here yet.</p>
  {:else}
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
                {#if canTick(u)}
                  <button class="btn sm" aria-label={`One more ${unitSingular(u)}: ${m.data.title}`} onclick={() => more(m)}>+1</button>
                {:else if u}
                  <input class="pg" type="text" inputmode="numeric" maxlength="7" aria-label={`Current ${unitSingular(u)}: ${m.data.title}`} value={m.data.current ?? ''} onchange={(e) => setPage(m, e)} />
                {/if}
                <button class="btn sm" aria-label={`Finished: ${m.data.title}`} onclick={() => finish(m)}>Done</button>
              </span>
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    <div class="controls">
      <div class="f search">
        <label class="sr" for="lib-q">Search the Library</label>
        <div class="sg">
          <input id="lib-q" type="search" placeholder="Search" autocomplete="off" bind:value={q} />
          <button class="btn filt" aria-expanded={showFilters} aria-controls="lib-filters" onclick={() => (showFilters = !showFilters)}>Filters{#if activeFilters}{' '}<span class="n">{activeFilters}</span>{/if}</button>
        </div>
      </div>
      <div class="f sel"><label for="lib-view">View</label><select id="lib-view" value={view} onchange={(e) => setView(e.currentTarget.value as View)}>{#each VIEWS as v (v)}<option value={v}>{VIEW_LABEL[v]}</option>{/each}</select></div>
      <div class="f sel"><label for="lib-sort">Sort</label><select id="lib-sort" bind:value={sort}>{#each SORTS as s (s)}<option value={s}>{SORT_LABEL[s]}</option>{/each}</select></div>
    </div>
    {#if showFilters}
      <div class="card filters" id="lib-filters">
        <div class="fsel">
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
      </div>
    {/if}

    {#if shown.length}
      <div class="shown" data-testid="library-items"><LibraryShelf items={shown} {view} {sort} onsort={pickSort} highlight={justAdded} /></div>
    {:else}
      <p class="muted empty">Nothing matches. {#if !plain}<button class="linkbtn" onclick={clearFilters}>Clear</button>{/if}</p>
    {/if}

  {/if}

  <dialog bind:this={dlg} aria-labelledby="lib-add-h" use:backdropClose onclose={onAddClosed}>
    <form class="dlg" onsubmit={add}>
      <div class="dhead sticky-head"><h2 id="lib-add-h">Add to the Library</h2><button type="button" class="btn" onclick={closeAdd}>Done</button></div>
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
      {#if lastAdded}<p class="added" role="status">Added “{lastAdded}” <button type="button" class="linkbtn" onclick={undoAdd}>Undo</button></p>{/if}
      <div><button class="btn primary" type="submit">Add</button></div>
    </form>
  </dialog>
{/if}

<style>
  .head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.4rem 1.2rem; margin-bottom: 1rem; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.2rem); margin: 0.2rem 0; }
  .links { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 1.2rem; }
  .links a { display: inline-flex; align-items: center; min-height: 44px; }
  .dlg { display: grid; gap: 0.8rem; padding: 1.4rem; }
  .dhead { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
  .dhead h2 { font-size: 1.6rem; margin: 0; }
  .kinds, .status, .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.7rem; }
  @media (max-width: 560px) { .two { grid-template-columns: minmax(0, 1fr); } }
  .f { display: grid; gap: 0.25rem; min-width: 0; }
  .err { margin: 0; font-weight: 600; color: var(--link); }
  .added { margin: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem; }
  .now { margin-bottom: 1.4rem; display: grid; gap: 0.6rem; }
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
  .nb { grid-column: 2; grid-row: 1; display: flex; gap: 0.4rem; align-items: center; }
  .pg { width: 5rem; text-align: center; }
  @media (max-width: 560px) { .pg { width: 4rem; } .nb { gap: 0.3rem; } .nlink { gap: 0.55rem; } .now { padding: 0.9rem; } }
  .controls { display: grid; grid-template-columns: minmax(0, 2.4fr) repeat(2, minmax(8rem, 1fr)); gap: 0.7rem; align-items: end; margin-bottom: 0.8rem; }
  @media (max-width: 640px) { .controls { grid-template-columns: repeat(2, minmax(0, 1fr)); } .search { grid-column: 1 / -1; } }
  .sg { display: flex; gap: 0.5rem; align-items: stretch; }
  .sg input { flex: 1 1 auto; min-width: 0; }
  .filt { flex: none; white-space: nowrap; }
  .filters { display: grid; gap: 0.8rem; margin-bottom: 0.8rem; }
  .fsel { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: 0.7rem; }
  .fsel:empty { display: none; }
  .n { margin-left: 0.3rem; opacity: 0.85; font-variant-numeric: tabular-nums; }
  .shown { margin-top: 1.1rem; }
  .empty { margin: 1.2rem 0; }
  .small { font-size: 0.9rem; }
</style>
