<script lang="ts">
  import { onDestroy } from 'svelte';
  import { app } from '../app.svelte';
  import ItemList from './ItemList.svelte';
  import { fetchCharacter, normaliseHost, searchWiki, WikiError, type SearchHit, type WikiCharacter } from '../core/wiki';
  import { safeUrl } from '../core/writing';

  type Row = { id: string; created_at: string; data: Record<string, any> };
  type Item = { t: string; src: 'wiki' | 'mine' };
  let { project, selectId = '' }: { project: Row; selectId?: string } = $props();

  const pid = $derived(project.id);
  const all = $derived.by(() => {
    app.tick;
    return (app.store.list('character') as Row[]).filter((c) => c.data.project === pid).sort((a, b) => a.data.name.localeCompare(b.data.name, undefined, { sensitivity: 'base' }));
  });
  let filter = $state<'all' | 'canon' | 'original'>('all');
  const shown = $derived(all.filter((c) => filter === 'all' || c.data.kind === filter));
  let sel = $state('');
  $effect(() => { if (selectId) sel = selectId; });
  const current = $derived(all.find((c) => c.id === sel) ?? shown[0] ?? null);
  const w = $derived(current?.data.wiki as Record<string, any> | null | undefined);
  const items = (key: string): Item[] => ((current?.data[key] as Item[] | undefined) ?? []);

  // ---- saving edits (debounced, flushed when you leave) ----
  let pend: Record<string, unknown> = {};
  let pendFor = '';
  let timer: ReturnType<typeof setTimeout> | null = null;
  let editErr = $state<string | null>(null);
  function flush() {
    if (timer) { clearTimeout(timer); timer = null; }
    if (!pendFor || !Object.keys(pend).length) return;
    const id = pendFor, p = pend; pend = {}; pendFor = '';
    try { app.store.update(id, p, 'Edit character'); editErr = null; }
    catch { editErr = 'A character needs a name, so that change was not saved.'; }
  }
  function edit(patch: Record<string, unknown>, now = false) {
    if (!current) return;
    if (pendFor && pendFor !== current.id) flush();
    pendFor = current.id; pend = { ...pend, ...patch };
    if (timer) clearTimeout(timer);
    if (now) flush(); else timer = setTimeout(flush, 500);
  }
  onDestroy(flush);
  function choose(id: string) { flush(); sel = id; editErr = null; confirmDelete = false; flow = null; }

  // ---- the add flow ----
  type Step = 'name' | 'searching' | 'results' | 'fetching' | 'review' | 'original';
  let flow = $state<Step | null>(null);
  let nameText = $state('');
  let bulk = $state(false);
  let bulkText = $state('');
  let hostText = $state('');
  let queue = $state<string[]>([]);
  let total = $state(0);
  let host = '';
  let hits = $state<SearchHit[]>([]);
  let found = $state<WikiCharacter | null>(null);
  let choice = $state<Record<number, 'like' | 'dislike' | null>>({});
  let reviewName = $state('');
  let flowErr = $state<string | null>(null);
  let reqId = 0;

  function openAdd(kind: 'canon' | 'original') {
    flush();
    reqId++;
    nameText = ''; bulkText = ''; bulk = false; flowErr = null; found = null; hits = [];
    hostText = (project.data.wiki_host as string | undefined) ?? '';
    flow = kind === 'canon' ? 'name' : 'original';
    confirmDelete = false;
  }
  function closeFlow() { reqId++; flow = null; flowErr = null; found = null; hits = []; queue = []; }

  const namesFromForm = () => {
    const raw = bulk ? bulkText.split('\n') : [nameText];
    const seen = new Set<string>(); const out: string[] = [];
    for (const r of raw) { const n = r.trim().slice(0, 200); if (n && !seen.has(n.toLowerCase())) { seen.add(n.toLowerCase()); out.push(n); } }
    return out.slice(0, 30);
  };
  const errText = (e: unknown) => (e instanceof WikiError ? e.message : 'Something went wrong while asking the wiki. You can still add the character by hand.');

  async function startFind() {
    const names = namesFromForm();
    if (!names.length) { flowErr = bulk ? 'Type at least one name, one per line.' : 'Type a name first.'; return; }
    const h = normaliseHost(hostText);
    if (!h) { flowErr = 'That does not look like a wiki address. Use something like example.fandom.com (https only, no port).'; return; }
    host = h;
    if (h !== project.data.wiki_host) app.store.update(pid, { wiki_host: h }, null);
    queue = names; total = names.length; flowErr = null;
    await runSearch();
  }
  async function runSearch() {
    const name = queue[0];
    if (!name) { closeFlow(); return; }
    const my = ++reqId;
    flow = 'searching'; flowErr = null; hits = [];
    try {
      const r = await searchWiki(host, name);
      if (my !== reqId) return;
      hits = r.slice(0, 6); flow = 'results';
    } catch (e) {
      if (my !== reqId) return;
      flowErr = errText(e); flow = 'results';
    }
  }
  async function pick(h: SearchHit) {
    const my = ++reqId;
    flow = 'fetching'; flowErr = null;
    try {
      const c = await fetchCharacter(host, h.title);
      if (my !== reqId) return;
      found = c; choice = {}; reviewName = c.title.replace(/\s*\(.*\)\s*$/, '').trim() || c.title; flow = 'review';
    } catch (e) {
      if (my !== reqId) return;
      flowErr = errText(e); flow = 'results';
    }
  }
  const existing = $derived(found ? all.find((c) => c.data.wiki?.title === found!.title && c.data.wiki?.host === found!.host) ?? null : null);
  let lastAdded = '';
  function advance() {
    queue = queue.slice(1);
    found = null;
    if (queue.length) { void runSearch(); return; }
    const id = lastAdded;
    closeFlow();
    if (id) { sel = id; filter = 'all'; }
  }
  function addFound() {
    if (!found || existing) return;
    const snap = (k: 'like' | 'dislike'): Item[] => found!.candidates.flatMap((c, i) => (choice[i] === k ? [{ t: c.text, src: 'wiki' as const }] : []));
    const rec = app.store.create('character', {
      project: pid, name: reviewName.trim() || found.title, kind: 'canon', basics: found.basics,
      likes: snap('like'), dislikes: snap('dislike'),
      wiki: { host: found.host, title: found.title, url: found.url, revid: found.revid, fetched: found.fetched, license: found.license, license_url: found.licenseUrl, appearance: found.appearance, personality: found.personality }
    }, { label: 'Add character' });
    lastAdded = rec.id;
    app.toast(`Added ${reviewName.trim() || found.title}`);
    advance();
  }
  const made = (names: string[], kind: 'canon' | 'original') => names.map((n) => app.store.create('character', { project: pid, name: n, kind }, { label: 'Add character' }).id);
  function addOriginal() {
    const n = nameText.trim().slice(0, 200);
    if (!n) { flowErr = 'Type a name first.'; return; }
    const [id] = made([n], 'original');
    app.toast(`Added ${n}`);
    closeFlow(); sel = id!; filter = 'all';
  }
  /** From the first step: skip the wiki and add every typed name as an empty canon character. */
  function addCanonByHand() {
    const names = namesFromForm();
    if (!names.length) { flowErr = bulk ? 'Type at least one name, one per line.' : 'Type a name first.'; return; }
    const ids = made(names, 'canon');
    app.toast(names.length === 1 ? `Added ${names[0]}` : `Added ${names.length} characters`);
    closeFlow(); sel = ids[0]!; filter = 'all';
  }
  /** From the results step: the wiki had nothing usable for this name, so add it empty and carry on with the list. */
  function addQueuedByHand() {
    const n = queue[0];
    if (!n) return;
    [lastAdded] = made([n], 'canon') as [string];
    app.toast(`Added ${n}`);
    advance();
  }
  const skip = () => advance();

  // ---- the snapshot ----
  let busy = $state(false);
  async function refresh() {
    const w = current?.data.wiki;
    if (!current || !w || busy) return;
    flush();
    busy = true;
    try {
      const c = await fetchCharacter(w.host, w.title);
      app.store.update(current.id, { basics: c.basics, wiki: { host: c.host, title: c.title, url: c.url, revid: c.revid, fetched: c.fetched, license: c.license, license_url: c.licenseUrl, appearance: c.appearance, personality: c.personality } }, 'Refresh from wiki');
      app.toast('Snapshot updated. Your own notes were not touched.');
    } catch (e) { app.toast(errText(e)); }
    finally { busy = false; }
  }
  const paras = (s: string) => s.split(/\n{2,}/).filter(Boolean);
  const link = (u: string | null | undefined) => safeUrl(u ?? '');
  const fmtDate = (iso: string) => { const d = new Date(`${iso}T12:00:00`); return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); };

  let confirmDelete = $state(false);
  function remove() {
    if (!current) return;
    const id = current.id;
    pend = {}; pendFor = '';
    sel = '';
    app.store.remove(id);
    app.toast('Character moved to the recycle bin', true);
    confirmDelete = false;
  }
</script>

<div class="top">
  <div class="row" role="group" aria-label="Show">
    {#each [['all', 'All'], ['canon', 'Canon'], ['original', 'Original']] as [k, l]}
      <button class="pill" aria-pressed={filter === k} onclick={() => (filter = k as typeof filter)}>{l}{#if k === 'all'} {all.length}{/if}</button>
    {/each}
  </div>
  <div class="row">
    <button class="btn primary" onclick={() => openAdd('canon')}>Add a canon character</button>
    <button class="btn" onclick={() => openAdd('original')}>Add one of my own</button>
  </div>
</div>

{#if flow}
  <section class="card flow" aria-label="Add a character">
    <div class="fhead">
      <h2>{flow === 'original' ? 'Add one of my own' : 'Add a canon character'}</h2>
      <button class="btn" onclick={closeFlow}>Cancel</button>
    </div>

    {#if flow === 'original'}
      <form class="stack" onsubmit={(e) => { e.preventDefault(); addOriginal(); }}>
        <div><label for="oc-name">Name</label><input id="oc-name" type="text" bind:value={nameText} maxlength="200" autocomplete="off" /></div>
        {#if flowErr}<p class="err" role="alert">{flowErr}</p>{/if}
        <div class="row"><button class="btn primary" type="submit">Add</button></div>
        <p class="muted small">Only the name is needed. Everything else is optional and can be filled in whenever you like.</p>
      </form>

    {:else if flow === 'name'}
      <form class="stack" onsubmit={(e) => { e.preventDefault(); void startFind(); }}>
        {#if bulk}
          <div><label for="cc-bulk">Names, one per line (up to 30)</label><textarea id="cc-bulk" rows="5" bind:value={bulkText}></textarea></div>
        {:else}
          <div><label for="cc-name">Name</label><input id="cc-name" type="text" bind:value={nameText} maxlength="200" autocomplete="off" /></div>
        {/if}
        <button type="button" class="linkbtn start" onclick={() => (bulk = !bulk)}>{bulk ? 'Just one name' : 'Add several at once'}</button>
        <div>
          <label for="cc-host">Wiki address</label>
          <input id="cc-host" type="text" bind:value={hostText} placeholder="e.g. example.fandom.com" autocomplete="off" autocapitalize="off" spellcheck="false" />
          <p class="muted small">Typed once, then remembered for this project.</p>
        </div>
        <p class="notice"><strong>What leaves Inès:</strong> only the name you type, sent from your browser to that wiki, as if you had searched there yourself. The wiki can see your IP address, as any site you visit can. Nothing else about you or your writing is sent. If you would rather not, add the character by hand.</p>
        {#if flowErr}<p class="err" role="alert">{flowErr}</p>{/if}
        <div class="row">
          <button class="btn primary" type="submit">Find on the wiki</button>
          <button class="btn" type="button" onclick={addCanonByHand}>Add by hand instead</button>
        </div>
      </form>

    {:else if flow === 'searching' || flow === 'fetching'}
      <p role="status">{flow === 'searching' ? `Asking the wiki about “${queue[0] ?? ''}”…` : 'Reading the page…'}</p>

    {:else if flow === 'results'}
      {#if total > 1}<p class="muted small">Name {total - queue.length + 1} of {total}: <strong>{queue[0]}</strong></p>{/if}
      {#if flowErr}
        <p class="err" role="alert">{flowErr}</p>
      {:else if hits.length}
        <p>The wiki found these. Which one is {total > 1 ? 'this one' : 'yours'}?</p>
        <ul class="hits">
          {#each hits as h (h.title)}
            <li><button class="hit" onclick={() => pick(h)}><strong>{h.title}</strong><span class="muted small">{h.words.toLocaleString('en-GB')} words on the page</span></button></li>
          {/each}
        </ul>
      {:else}
        <p>The wiki has no page for “{queue[0]}”. Try a different spelling, or add the character by hand.</p>
      {/if}
      <div class="row">
        <button class="btn" onclick={addQueuedByHand}>Add “{queue[0]}” by hand</button>
        {#if queue.length > 1}<button class="btn" onclick={skip}>Skip this one</button>{/if}
        {#if flowErr}<button class="btn" onclick={runSearch}>Try again</button>{/if}
      </div>

    {:else if flow === 'review' && found}
      {#if total > 1}<p class="muted small">Name {total - queue.length + 1} of {total}</p>{/if}
      <p class="muted">This is what the wiki page contains. <strong>Nothing is saved until you press Add.</strong> It is kept as a snapshot, apart from your own notes, so your notes are never overwritten.</p>
      {#if existing}<p class="notice" role="status">You already have this page as <strong>{existing.data.name}</strong>. <button class="linkbtn" onclick={() => { const id = existing!.id; closeFlow(); sel = id; filter = 'all'; }}>Open it</button></p>{/if}
      {#if found.missing.length}<p class="notice" role="status">This page has no {found.missing.join(', no ')}, so those parts will be empty. You can write them yourself.</p>{/if}
      <div><label for="rv-name">Name</label><input id="rv-name" type="text" bind:value={reviewName} maxlength="200" /></div>

      {#if found.basics.length}
        <h3>Basics</h3>
        <dl class="facts">{#each found.basics as b}<div><dt>{b.k}</dt><dd>{b.v}</dd></div>{/each}</dl>
      {/if}
      {#if found.appearance}
        <details><summary>Appearance, from the wiki</summary>{#each paras(found.appearance) as p}<p class="snap">{p}</p>{/each}</details>
      {/if}
      {#if found.personality}
        <details><summary>Personality, from the wiki</summary>{#each paras(found.personality) as p}<p class="snap">{p}</p>{/each}</details>
      {/if}

      <h3>Likes and dislikes: you decide</h3>
      {#if found.candidates.length}
        <p class="muted small">The wiki has no likes or dislikes field, only mentions inside its text. These are the sentences that use words like “likes”, “hates” or “favourite”. It is a keyword match, so it can miss things or include wrong ones. Nothing is kept unless you choose it.</p>
        <ul class="cands">
          {#each found.candidates as c, i}
            <li>
              <p>{c.text}<br /><span class="muted small">from {c.where}</span></p>
              <div class="row" role="group" aria-label={`What to do with: ${c.text.slice(0, 60)}`}>
                {#each [['like', 'Like'], ['dislike', 'Dislike'], [null, 'Skip']] as [v, l]}
                  <button class="pill" aria-pressed={(choice[i] ?? null) === v} onclick={() => (choice[i] = v as 'like' | 'dislike' | null)}>{l}</button>
                {/each}
              </div>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="muted small">No sentences about likes or dislikes were found. You can add your own after.</p>
      {/if}

      <p class="muted small">Saved with a link to the page, the date, and the licence the wiki states for its text ({found.license}). The wiki's images are not copied.</p>
      <div class="row">
        <button class="btn primary" onclick={addFound} disabled={!!existing}>Add to my characters</button>
        {#if queue.length > 1}<button class="btn" onclick={skip}>Skip this one</button>{/if}
        <button class="btn" onclick={() => (flow = 'results')}>Back to the results</button>
      </div>
    {/if}
  </section>
{/if}

{#if !all.length && !flow}
  <p class="card">No characters yet. Add a canon character from the wiki of the world you write in, or one of your own. Only a name is needed.</p>
{:else if all.length}
  <div class="layout">
    <ul class="list" aria-label="Characters">
      {#each shown as c (c.id)}
        <li>
          <button class="cbtn" class:on={current?.id === c.id && !flow} aria-pressed={current?.id === c.id && !flow} style={`--stripe: ${c.data.kind === 'canon' ? 'var(--accent)' : 'var(--stage-done)'}`} onclick={() => choose(c.id)}>
            <span class="nm">{c.data.name}</span>
            <span class="muted small">{c.data.role || (c.data.kind === 'canon' ? 'From the source work' : 'Mine')}</span>
            <span class="badge">{c.data.kind === 'canon' ? 'Canon' : 'Original'}</span>
          </button>
        </li>
      {:else}
        <li class="muted">No {filter} characters yet.</li>
      {/each}
    </ul>

    {#if current && !flow}
      {#key current.id}
        <div class="detail">
          <article class="card head" style={`--stripe: ${current.data.kind === 'canon' ? 'var(--accent)' : 'var(--stage-done)'}`}>
            <div class="row between">
              <div class="grow"><label class="sr" for="c-name">Name</label><input id="c-name" class="big" type="text" value={current.data.name} maxlength="200" oninput={(e) => edit({ name: e.currentTarget.value })} onblur={flush} /></div>
              <span class="badge">{current.data.kind === 'canon' ? 'Canon' : 'Original'}</span>
            </div>
            <label class="sr" for="c-role">One line about them</label>
            <input id="c-role" type="text" value={current.data.role ?? ''} placeholder="One line, e.g. rival, second year" maxlength="500" oninput={(e) => edit({ role: e.currentTarget.value })} onblur={flush} />
            {#if w}
              <p class="muted small">From the wiki: {#if link(w.url)}<a href={link(w.url)} target="_blank" rel="noopener noreferrer">{w.title}</a>{:else}{w.title}{/if} · fetched {fmtDate(w.fetched)} · licence: {#if link(w.license_url)}<a href={link(w.license_url)} target="_blank" rel="noopener noreferrer">{w.license || 'see the wiki'}</a>{:else}{w.license || 'see the wiki'}{/if}</p>
            {/if}
            {#if editErr}<p class="err" role="alert">{editErr}</p>{/if}
          </article>

          <section class="card">
            <h2>Physical description</h2>
            {#if current.data.basics?.length}
              <dl class="facts">{#each current.data.basics as b}<div><dt>{b.k}</dt><dd>{b.v}</dd></div>{/each}</dl>
            {/if}
            {#if w?.appearance}
              <details><summary>The wiki's Appearance section</summary>{#each paras(w.appearance) as p}<p class="snap">{p}</p>{/each}</details>
            {/if}
            <label for="c-app">My notes on how they look</label>
            <textarea id="c-app" rows="4" value={current.data.appearance ?? ''} oninput={(e) => edit({ appearance: e.currentTarget.value })} onblur={flush}></textarea>
          </section>

          <div class="two">
            <section class="card"><h2>Likes</h2><ItemList items={items('likes')} label="Likes" placeholder="Something they like" onchange={(l) => edit({ likes: l }, true)} /></section>
            <section class="card"><h2>Dislikes</h2><ItemList items={items('dislikes')} label="Dislikes" placeholder="Something they dislike" onchange={(l) => edit({ dislikes: l }, true)} /></section>
          </div>

          <div class="two">
            <section class="card"><h2>Always, true to them</h2><ItemList items={items('always')} label="Always" placeholder="e.g. a habit, a way of speaking" onchange={(l) => edit({ always: l }, true)} /></section>
            <section class="card avoid"><h2>Avoid: out of character</h2><ItemList items={items('avoid')} label="Avoid" placeholder="Something they would not do or say" onchange={(l) => edit({ avoid: l }, true)} /></section>
          </div>

          <section class="card">
            <h2>Voice and manner</h2>
            <label class="sr" for="c-voice">Voice and manner</label>
            <textarea id="c-voice" rows="4" value={current.data.voice ?? ''} placeholder="How they speak and carry themselves" oninput={(e) => edit({ voice: e.currentTarget.value })} onblur={flush}></textarea>
            {#if w?.personality}
              <details><summary>The wiki's Personality section</summary>{#each paras(w.personality) as p}<p class="snap">{p}</p>{/each}</details>
            {/if}
          </section>

          <section class="card">
            {#if current.data.kind === 'canon'}
              <h2>How my story changes them</h2>
              <label class="sr" for="c-differs">How my story changes them</label>
              <textarea id="c-differs" rows="4" value={current.data.differs ?? ''} placeholder="Where your version departs from the source work" oninput={(e) => edit({ differs: e.currentTarget.value })} onblur={flush}></textarea>
            {/if}
            <h2>Notes</h2>
            <label class="sr" for="c-notes">Notes</label>
            <textarea id="c-notes" rows="5" value={current.data.notes ?? ''} oninput={(e) => edit({ notes: e.currentTarget.value })} onblur={flush}></textarea>
          </section>

          <div class="row foot">
            {#if w}<button class="btn" onclick={refresh} disabled={busy}>{busy ? 'Asking the wiki…' : 'Refresh the wiki snapshot'}</button>{/if}
            {#if confirmDelete}
              <span>Move this character to the recycle bin?</span>
              <button class="btn danger" onclick={remove}>Yes, move it</button>
              <button class="btn" onclick={() => (confirmDelete = false)}>Keep it</button>
            {:else}
              <button class="btn danger" onclick={() => (confirmDelete = true)}>Delete character…</button>
            {/if}
          </div>
        </div>
      {/key}
    {/if}
  </div>
{/if}

<style>
  .top { display: flex; flex-wrap: wrap; gap: 0.8rem; justify-content: space-between; margin-bottom: 1rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .row.between { justify-content: space-between; flex-wrap: nowrap; }
  .grow { flex: 1; min-width: 0; }
  .small { font-size: 0.85rem; }
  .err { color: var(--link); font-weight: 600; margin: 0.4rem 0; }
  label { display: block; margin-bottom: 0.3rem; }
  h2 { font-size: 1.15rem; margin: 0 0 0.6rem; }
  h3 { font-size: 1rem; margin: 1rem 0 0.4rem; }
  .flow { display: grid; gap: 0.9rem; margin-bottom: 1.2rem; max-width: 52rem; }
  .fhead { display: flex; justify-content: space-between; gap: 0.6rem; align-items: center; flex-wrap: wrap; }
  .fhead h2 { margin: 0; font-size: 1.5rem; }
  .stack { display: grid; gap: 0.8rem; }
  .start { justify-self: start; }
  .notice { background: var(--soft, var(--page)); border: 1px solid var(--line); border-radius: var(--r-ctl); padding: 0.7rem 0.9rem; margin: 0; line-height: 1.5; }
  .hits { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
  .hit { width: 100%; text-align: left; min-height: 56px; padding: 0.6rem 1rem; border-radius: var(--r-ctl); border: 1px solid var(--line); background: var(--page); display: grid; gap: 0.1rem; }
  .cands { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.2rem; }
  .cands li { display: flex; flex-wrap: wrap; gap: 0.5rem; justify-content: space-between; align-items: center; border-top: 1px solid var(--line); padding: 0.5rem 0; }
  .cands p { margin: 0; flex: 1 1 18rem; line-height: 1.45; }
  .facts { display: grid; grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr)); gap: 0.5rem 1rem; margin: 0 0 0.8rem; }
  .facts dt { font-size: 0.8rem; color: var(--muted); }
  .facts dd { margin: 0; overflow-wrap: anywhere; }
  details { margin: 0.4rem 0 0.8rem; }
  summary { min-height: 44px; display: flex; align-items: center; cursor: pointer; font-weight: 500; }
  summary::before { content: ''; flex: none; width: 0.5rem; height: 0.5rem; margin-right: 0.75rem; border-right: 2px solid currentColor; border-bottom: 2px solid currentColor; transform: rotate(-45deg); transition: transform 0.15s; }
  details[open] > summary::before { transform: rotate(45deg); }
  @media (prefers-reduced-motion: reduce) { summary::before { transition: none; } }
  .snap { line-height: 1.55; margin: 0 0 0.7rem; max-width: 46rem; }
  .layout { display: grid; grid-template-columns: minmax(13rem, 18rem) minmax(0, 1fr); gap: 1.4rem; align-items: start; }
  .list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
  .cbtn { width: 100%; text-align: left; display: grid; gap: 0.1rem; min-height: 64px; padding: 0.6rem 0.9rem; border-radius: var(--r-card); border: 1px solid var(--line); border-left: 6px solid var(--stripe); background: var(--surface); position: relative; }
  .cbtn.on { background: var(--page); border-color: var(--accent); border-left-color: var(--stripe); }
  .cbtn .nm { font-family: var(--display); font-size: 1.3rem; line-height: 1.15; overflow-wrap: anywhere; padding-right: 5.2rem; }
  .badge { font-size: 0.75rem; font-weight: 600; padding: 0.15rem 0.6rem; border-radius: 999px; border: 1px solid var(--muted); color: var(--muted); white-space: nowrap; }
  .cbtn .badge { position: absolute; top: 0.6rem; right: 0.7rem; }
  .detail { display: grid; gap: 1rem; min-width: 0; }
  .head { border-left: 8px solid var(--stripe); display: grid; gap: 0.5rem; }
  .big { font-family: var(--display); font-size: 2rem; min-height: 56px; }
  .two { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr)); }
  .avoid { border: 2px solid var(--accent); }
  .foot { margin-top: 0.4rem; }
  @media (max-width: 820px) { .layout { grid-template-columns: 1fr; } .row.between { flex-wrap: wrap; } }
</style>
