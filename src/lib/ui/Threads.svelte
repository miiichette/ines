<script lang="ts">
  import { app } from '../app.svelte';
  import { THREAD_KINDS, THREAD_STATUS } from '../core/schemas';
  import { THREAD_KIND_LABEL, THREAD_STATUS_LABEL, inPlay, orderThreads, plantedOf, threadTrack } from '../core/writing';

  type Row = { id: string; created_at: string; data: Record<string, any> };
  let { project, selectId = '' }: { project: Row; selectId?: string } = $props();

  const pid = $derived(project.id);
  const chapters = $derived.by(() => {
    app.tick;
    return (app.store.list('chapter') as Row[]).filter((c) => c.data.project === pid).sort((a, b) => a.data.order - b.data.order);
  });
  const chapterIds = $derived(chapters.map((c) => c.id));
  const people = $derived.by(() => {
    app.tick;
    return (app.store.list('character') as Row[]).filter((c) => c.data.project === pid).sort((a, b) => a.data.name.localeCompare(b.data.name, undefined, { sensitivity: 'base' }));
  });
  const chTitle = (id: string | null | undefined) => (id ? chapters.find((c) => c.id === id)?.data.title ?? null : null);
  const personName = (id: string) => people.find((c) => c.id === id)?.data.name ?? null;

  const all = $derived.by(() => {
    app.tick;
    const rows = (app.store.list('thread') as Row[]).filter((t) => t.data.project === pid);
    return orderThreads(rows.map((r) => ({ r, plants: plantedOf(r.data), created_at: r.created_at })), chapterIds).map((x) => x.r);
  });

  let filter = $state<'all' | (typeof THREAD_STATUS)[number]>('all');
  // List or timeline: remembered on this device only.
  const VIEW_KEY = 'ines.threadview';
  let view = $state<'list' | 'timeline'>((() => { try { return localStorage.getItem(VIEW_KEY) === 'timeline' ? 'timeline' : 'list'; } catch { return 'list'; } })());
  function setView(v: 'list' | 'timeline') { view = v; try { localStorage.setItem(VIEW_KEY, v); } catch { /* private mode: it just will not be remembered */ } }
  const count = (s: string) => all.filter((t) => (t.data.status ?? 'open') === s).length;
  const shown = $derived(filter === 'all' ? all : all.filter((t) => (t.data.status ?? 'open') === filter));
  const tracks = $derived(shown.map((t) => threadTrack(chapterIds, { plants: plantedOf(t.data), payoff: t.data.payoff, status: (t.data.status ?? 'open') as string })));
  const play = $derived(inPlay(tracks, chapterIds.length));
  /** Spoken version of a cell, for screen readers; nothing is said for an empty cell. */
  const KIND_TEXT: Record<string, string> = { planted: 'Planted here', payoff: 'Paid off here', span: 'Still running', trail: 'Still open', plain: '' };
  function openInList(id: string) { setView('list'); scrollTo = id; }

  // ---- adding: a title is enough ----
  let adding = $state(false);
  let newTitle = $state('');
  let newKind = $state<(typeof THREAD_KINDS)[number]>('foreshadow');
  let newPlanted = $state('');
  let addErr = $state<string | null>(null);
  function add(e: SubmitEvent) {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) { addErr = 'Write what it is first, even a few words. You can add the rest later.'; return; }
    const rec = app.store.create('thread', { project: pid, title: title.slice(0, 300), kind: newKind, plants: newPlanted ? [newPlanted] : [], planted: newPlanted || null }, { label: 'Add thread' });
    newTitle = ''; newPlanted = ''; addErr = null; adding = false;
    filter = 'all';
    app.toast('Thread added');
    editingId = '';
    scrollTo = rec.id;
  }

  // ---- changing one ----
  let editingId = $state('');
  let confirmId = $state('');
  let payingId = $state('');
  let payTo = $state('');
  let editErr = $state<string | null>(null);
  function save(id: string, patch: Record<string, unknown>) {
    try { app.store.update(id, patch, 'Edit thread'); editErr = null; }
    catch { editErr = 'A thread needs a title, so that change was not saved.'; }
  }
  function startPaying(id: string, current: string | null | undefined) { payingId = id; payTo = current ?? ''; editingId = ''; confirmId = ''; }
  function pay(id: string) { save(id, { status: 'paid', payoff: payTo || null }); payingId = ''; }
  const reopen = (id: string) => save(id, { status: 'open' });
  function toggleAbout(id: string, list: string[], who: string) { save(id, { characters: list.includes(who) ? list.filter((x) => x !== who) : [...list, who] }); }
  function remove(id: string) {
    app.store.remove(id);
    app.toast('Thread moved to the recycle bin', true);
    confirmId = ''; editingId = '';
  }

  // ---- text ----
  /** "Chapter 1", "Chapter 1 and Chapter 3", "A, B and C"; chapters that are no longer in the book are counted in one phrase. */
  function chapterList(ids: string[]): string {
    const names = ids.map((id) => chTitle(id)).filter((n): n is string => !!n);
    const gone = ids.length - names.length;
    if (gone) names.push(gone === 1 ? 'a chapter that was removed' : `${gone} chapters that were removed`);
    return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  }
  function lineFor(d: Record<string, any>): string {
    const status = d.status ?? 'open';
    const plants = plantedOf(d);
    const parts: string[] = [plants.length ? `Planted in ${chapterList(plants)}` : 'Not planted in a chapter yet'];
    if (status === 'paid') parts.push(d.payoff ? `Paid off in ${chapterList([d.payoff])}` : 'Paid off');
    else if (status === 'dropped') parts.push('Set aside');
    else if (d.payoff) parts.push(`Meant to pay off in ${chapterList([d.payoff])}`);
    return parts.join(' · ');
  }
  /** Changing where a thread is planted: kept in book order, no doubles. `planted` stays the first one. */
  function setPlants(id: string, ids: string[]) {
    const sorted = [...new Set(ids)].sort((a, b) => { const i = chapterIds.indexOf(a), j = chapterIds.indexOf(b); return (i < 0 ? 1e9 : i) - (j < 0 ? 1e9 : j); });
    save(id, { plants: sorted, planted: sorted[0] ?? null });
  }
  const about = (d: Record<string, any>) => ((d.characters as string[] | undefined) ?? []).map(personName).filter((n): n is string => !!n);

  // Opening a thread from a link or from search: scroll to it.
  let scrollTo = $state('');
  $effect(() => { if (selectId) scrollTo = selectId; });
  $effect(() => {
    if (!scrollTo) return;
    const id = scrollTo;
    queueMicrotask(() => { document.getElementById(`th-${id}`)?.scrollIntoView({ block: 'center' }); scrollTo = ''; });
  });
</script>

<div class="top">
  <div class="row" role="group" aria-label="Show">
    <button class="pill" aria-pressed={filter === 'all'} onclick={() => (filter = 'all')}>All{' '}<span class="n">{all.length}</span></button>
    {#each THREAD_STATUS as s}
      <button class="pill" aria-pressed={filter === s} onclick={() => (filter = s)}>{THREAD_STATUS_LABEL[s]}{' '}<span class="n">{count(s)}</span></button>
    {/each}
  </div>
  <div class="row">
    <div class="row" role="group" aria-label="View">
      <button class="pill" aria-pressed={view === 'list'} onclick={() => setView('list')}>List</button>
      <button class="pill" aria-pressed={view === 'timeline'} onclick={() => setView('timeline')}>Chapter timeline</button>
    </div>
    <button class="btn primary" onclick={() => { adding = !adding; addErr = null; }} aria-expanded={adding}>New thread</button>
  </div>
</div>

{#if adding}
  <form class="card addform" onsubmit={add} aria-label="New thread">
    <p class="muted small">One field is enough to start. Say what you planted, or what is still unanswered.</p>
    <div>
      <label for="nt-title">Thread title</label>
      <input id="nt-title" type="text" bind:value={newTitle} maxlength="300" placeholder="e.g. the red thread on her wrist" autocomplete="off" />
    </div>
    <div class="grid">
      <div>
        <label for="nt-kind">What kind</label>
        <select id="nt-kind" bind:value={newKind}>{#each THREAD_KINDS as k}<option value={k}>{THREAD_KIND_LABEL[k]}</option>{/each}</select>
      </div>
      <div>
        <label for="nt-pl">Planted in (optional)</label>
        <select id="nt-pl" bind:value={newPlanted}>
          <option value="">Not planted in a chapter yet</option>
          {#each chapters as c (c.id)}<option value={c.id}>{c.data.title}</option>{/each}
        </select>
      </div>
    </div>
    {#if addErr}<p class="err" role="alert">{addErr}</p>{/if}
    <div class="row"><button class="btn primary" type="submit">Add thread</button><button class="btn" type="button" onclick={() => (adding = false)}>Cancel</button></div>
  </form>
{/if}

{#if !all.length && !adding}
  <section class="card empty">
    <h2>Nothing promised yet</h2>
    <p>A thread is anything the reader has been given and might expect back: a hint you mean to pay off, a plot thread, or a question that is still open. Start with a few words. You can say later where it was planted and where it landed.</p>
    <p class="muted small">It is also fine to leave this empty. Nothing here is required.</p>
  </section>
{:else if !shown.length && all.length}
  <p class="muted">Nothing here: no thread is marked “{THREAD_STATUS_LABEL[filter as string] ?? filter}”.</p>
{/if}

{#if view === 'timeline' && shown.length}
  {#if !chapters.length}
    <p class="muted">Add some chapters first. The timeline lays your threads out across them.</p>
  {:else}
    <p class="muted small legend" aria-hidden="true">
      <span><i class="k planted"></i> planted</span>
      <span><i class="k payoff"></i> paid off</span>
      <span><i class="k span"></i> running</span>
      <span><i class="k trail"></i> still open</span>
    </p>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex : a sideways-scrolling region has to be focusable so a keyboard can scroll it -->
    <div class="tl" role="region" aria-label="Threads across the chapters, scrolls sideways" tabindex="0">
      <table>
        <caption class="sr">Each row is a thread, each column a chapter in book order.</caption>
        <thead>
          <tr>
            <th scope="col" class="first"><span class="sr">Thread</span></th>
            {#each chapters as c (c.id)}
              <th scope="col" class="ch" title={c.data.title}><span class="vert">{c.data.title}</span></th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each shown as t, i (t.id)}
            <tr class:quiet={(t.data.status ?? 'open') !== 'open'}>
              <th scope="row" class="first">
                <button type="button" class="link" onclick={() => openInList(t.id)} title="Open this thread in the list">{t.data.title}</button>
              </th>
              {#each tracks[i] ?? [] as dot (dot.id)}
                <td class={`cell ${dot.kind}`}>
                  <span class="mark" aria-hidden="true"></span>
                  {#if KIND_TEXT[dot.kind]}<span class="sr">{KIND_TEXT[dot.kind]}</span>{/if}
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" class="first">In play</th>
            {#each play as n, j (chapters[j]?.id ?? j)}<td class="count">{n}</td>{/each}
          </tr>
        </tfoot>
      </table>
    </div>
    <p class="muted small">“In play” counts the threads planted, running or still open in each chapter. The chapter that pays one off no longer counts it. A set-aside thread stops at the last chapter it was planted in.</p>
  {/if}
{/if}

{#if !(view === 'timeline' && shown.length)}
<ul class="threads" aria-label="Threads">
  {#each shown as t (t.id)}
    {@const d = t.data}
    {@const status = (d.status ?? 'open') as string}
    {@const who = about(d)}
    <li id={`th-${t.id}`} class="card thread" class:quiet={status !== 'open'}>
      <div class="head">
        <span class="kind">{THREAD_KIND_LABEL[d.kind] ?? d.kind}</span>
        <h2 class="title">{d.title}</h2>
        <span class="status" data-status={status}>{THREAD_STATUS_LABEL[status] ?? status}</span>
      </div>

      <div class="track" role="img" aria-label={`${lineFor(d)}. ${chapters.length} chapter${chapters.length === 1 ? '' : 's'} in the book.`}>
        {#each threadTrack(chapterIds, { plants: plantedOf(d), payoff: d.payoff, status }) as dot (dot.id)}
          <span class={`dot ${dot.kind}`} title={chTitle(dot.id) ?? ''}></span>
        {:else}
          <span class="muted small">No chapters yet.</span>
        {/each}
      </div>

      <p class="muted line">{lineFor(d)}</p>
      {#if who.length}<p class="small">About: {who.join(', ')}</p>{/if}
      {#if d.note && editingId !== t.id}<p class="note">{d.note}</p>{/if}

      {#if payingId === t.id}
        <div class="pay" role="group" aria-label={`Pay off: ${d.title}`}>
          <label for={`pay-${t.id}`}>Which chapter pays it off?</label>
          <select id={`pay-${t.id}`} bind:value={payTo}>
            <option value="">Not sure, or not in a chapter</option>
            {#each chapters as c (c.id)}<option value={c.id}>{c.data.title}</option>{/each}
          </select>
          <div class="row"><button class="btn primary" onclick={() => pay(t.id)}>Mark as paid off</button><button class="btn" onclick={() => (payingId = '')}>Cancel</button></div>
        </div>
      {/if}

      {#if editingId === t.id}
        <div class="edit">
          <div><label for={`e-title-${t.id}`}>Thread title</label><input id={`e-title-${t.id}`} type="text" value={d.title} maxlength="300" onchange={(e) => save(t.id, { title: e.currentTarget.value })} /></div>
          <div class="grid">
            <div><label for={`e-kind-${t.id}`}>What kind</label>
              <select id={`e-kind-${t.id}`} value={d.kind} onchange={(e) => save(t.id, { kind: e.currentTarget.value })}>{#each THREAD_KINDS as k}<option value={k}>{THREAD_KIND_LABEL[k]}</option>{/each}</select></div>
            <div><label for={`e-st-${t.id}`}>Where it stands</label>
              <select id={`e-st-${t.id}`} value={status} onchange={(e) => save(t.id, { status: e.currentTarget.value })}>{#each THREAD_STATUS as s}<option value={s}>{THREAD_STATUS_LABEL[s]}</option>{/each}</select></div>
            <div><label for={`e-po-${t.id}`}>Pays off in</label>
              <select id={`e-po-${t.id}`} value={d.payoff ?? ''} onchange={(e) => save(t.id, { payoff: e.currentTarget.value || null })}>
                <option value="">Not decided</option>
                {#if d.payoff && !chTitle(d.payoff)}<option value={d.payoff}>A chapter that was removed</option>{/if}
                {#each chapters as c (c.id)}<option value={c.id}>{c.data.title}</option>{/each}
              </select></div>
          </div>
          <fieldset class="about">
            <legend>Planted in</legend>
            <div class="row chips">
              {#each plantedOf(d) as cid (cid)}
                <span class="chip">{chTitle(cid) ?? 'A chapter that was removed'}
                  <button type="button" class="chipx" aria-label={`Remove ${chTitle(cid) ?? 'a removed chapter'} from planted in`} onclick={() => setPlants(t.id, plantedOf(d).filter((x) => x !== cid))}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                  </button>
                </span>
              {:else}
                <span class="muted small">Not planted in a chapter yet</span>
              {/each}
            </div>
            <label for={`e-addpl-${t.id}`} class="addlbl">Add a chapter where it is planted</label>
            <select id={`e-addpl-${t.id}`} onchange={(e) => { const v = e.currentTarget.value; if (v) setPlants(t.id, [...plantedOf(d), v]); e.currentTarget.value = ''; }}>
              <option value="">Choose a chapter…</option>
              {#each chapters.filter((c) => !plantedOf(d).includes(c.id)) as c (c.id)}<option value={c.id}>{c.data.title}</option>{/each}
            </select>
          </fieldset>
          <div><label for={`e-note-${t.id}`}>Note</label><textarea id={`e-note-${t.id}`} rows="3" value={d.note ?? ''} placeholder="Anything you want to remember about it" onchange={(e) => save(t.id, { note: e.currentTarget.value })}></textarea></div>
          {#if people.length}
            <fieldset class="about">
              <legend>About which characters (optional)</legend>
              <div class="row">
                {#each people as p (p.id)}
                  <button type="button" class="pill" aria-pressed={((d.characters as string[] | undefined) ?? []).includes(p.id)} onclick={() => toggleAbout(t.id, (d.characters as string[] | undefined) ?? [], p.id)}>{p.data.name}</button>
                {/each}
              </div>
            </fieldset>
          {/if}
          {#if editErr}<p class="err" role="alert">{editErr}</p>{/if}
        </div>
      {/if}

      <div class="row actions">
        {#if status === 'open' && payingId !== t.id}<button class="btn" onclick={() => startPaying(t.id, d.payoff)}>Mark as paid off…</button>{/if}
        {#if status !== 'open'}<button class="btn" onclick={() => reopen(t.id)}>Reopen</button>{/if}
        {#if editingId === t.id}
          <button class="btn primary" onclick={() => { editingId = ''; editErr = null; confirmId = ''; }}>Done</button>
          {#if confirmId === t.id}
            <span>Move this thread to the recycle bin?</span>
            <button class="btn danger" onclick={() => remove(t.id)}>Yes, move it</button>
            <button class="btn" onclick={() => (confirmId = '')}>Keep it</button>
          {:else}
            <button class="btn danger" onclick={() => (confirmId = t.id)}>Delete thread…</button>
          {/if}
        {:else}
          <button class="btn" onclick={() => { editingId = t.id; payingId = ''; editErr = null; }} aria-label={`Edit: ${d.title}`}>Edit</button>
        {/if}
      </div>
    </li>
  {/each}
</ul>
{/if}

<style>
  .top { display: flex; flex-wrap: wrap; gap: 0.8rem; justify-content: space-between; margin-bottom: 1rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .n { font-variant-numeric: tabular-nums; opacity: 0.85; }
  .small { font-size: 0.85rem; }
  .err { color: var(--link); font-weight: 600; margin: 0.4rem 0; }
  label { display: block; margin-bottom: 0.3rem; }
  .grid { display: grid; gap: 0.8rem; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); }
  .addform { display: grid; gap: 0.8rem; max-width: 46rem; margin-bottom: 1.2rem; }
  .empty { max-width: 46rem; }
  .empty h2 { margin: 0 0 0.5rem; }
  .threads { list-style: none; margin: 0; padding: 0; display: grid; gap: 1rem; max-width: 56rem; }
  .thread { display: grid; gap: 0.7rem; min-width: 0; scroll-margin-top: 5rem; }
  .thread.quiet { opacity: 0.88; }
  .head { display: flex; flex-wrap: wrap; gap: 0.5rem 0.8rem; align-items: center; }
  .kind { font-size: 0.75rem; font-weight: 600; padding: 0.15rem 0.6rem; border-radius: 999px; border: 1px solid var(--muted); color: var(--muted); white-space: nowrap; }
  .title { flex: 1 1 14rem; margin: 0; font-family: var(--display); font-size: 1.5rem; font-weight: 400; line-height: 1.15; overflow-wrap: anywhere; }
  .status { font-size: 0.85rem; font-weight: 600; }
  .status[data-status='paid'] { color: var(--accent); }
  .status[data-status='dropped'] { color: var(--muted); }
  .track { display: flex; flex-wrap: wrap; gap: 0.35rem 0.4rem; align-items: center; min-height: 20px; }
  .dot { display: block; flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--line); }
  .dot.span { background: var(--muted); }
  .dot.trail { background: transparent; border: 1.5px dashed var(--muted); width: 9px; height: 9px; }
  .dot.planted { width: 16px; height: 16px; background: var(--ink); }
  .dot.payoff { width: 13px; height: 13px; border-radius: 3px; background: var(--accent); transform: rotate(45deg); }
  .line { margin: 0; }
  .note { margin: 0; white-space: pre-line; line-height: 1.55; overflow-wrap: anywhere; }
  .pay, .edit { display: grid; gap: 0.7rem; border-top: 1px solid var(--line); padding-top: 0.8rem; }
  .about { border: 0; padding: 0; margin: 0; }
  .about legend { padding: 0; margin-bottom: 0.4rem; }
  .actions { margin-top: 0.2rem; }
  .chips { margin-bottom: 0.6rem; }
  .chip { display: inline-flex; align-items: center; gap: 0.2rem; border: 1px solid var(--line); border-radius: 999px; padding: 0.1rem 0.2rem 0.1rem 0.7rem; background: var(--surface); color: var(--ink); overflow-wrap: anywhere; }
  .chipx { display: inline-grid; place-items: center; min-width: 44px; min-height: 44px; margin: -0.6rem 0; border: 0; background: transparent; color: var(--muted); cursor: pointer; border-radius: 999px; }
  .chipx:hover { color: var(--ink); }
  .addlbl { margin-top: 0.2rem; }

  /* ---- timeline: chapters across, one row per thread ---- */
  .legend { display: flex; flex-wrap: wrap; gap: 0.4rem 1.2rem; margin: 0 0 0.6rem; align-items: center; }
  .legend span { display: inline-flex; align-items: center; gap: 0.4rem; }
  .k { display: inline-block; width: 12px; height: 12px; border-radius: 50%; background: var(--ink); }
  .k.payoff { background: var(--accent); border-radius: 3px; transform: rotate(45deg); }
  .k.span { height: 4px; width: 18px; border-radius: 2px; background: var(--muted); }
  .k.trail { height: 0; width: 18px; border-radius: 0; background: transparent; border-top: 2px dashed var(--muted); }
  .tl { overflow-x: auto; max-width: 100%; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); margin-bottom: 0.8rem; overscroll-behavior-x: contain; scrollbar-width: thin; }
  .tl:focus-visible { outline: var(--focus); outline-offset: 2px; }
  table { border-collapse: separate; border-spacing: 0; min-width: 100%; }
  .first { position: sticky; left: 0; z-index: 1; background: var(--surface); text-align: left; font-weight: 600; width: 12rem; min-width: 9.5rem; max-width: 14rem; padding: 0.4rem 0.8rem; border-right: 1px solid var(--line); vertical-align: middle; }
  thead th { border-bottom: 1px solid var(--line); vertical-align: bottom; }
  .ch { min-width: 2.75rem; padding: 0.5rem 0; text-align: center; font-weight: 400; font-size: 0.8rem; color: var(--muted); }
  .vert { display: block; writing-mode: vertical-rl; transform: rotate(180deg); max-height: 7.5rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin: 0 auto; }
  tbody tr.quiet .link { color: var(--muted); }
  .link { background: none; border: 0; padding: 0.4rem 0; margin: 0; font: inherit; color: var(--ink); text-align: left; cursor: pointer; min-height: 44px; overflow-wrap: anywhere; text-decoration: underline; text-decoration-color: var(--line); text-underline-offset: 3px; }
  .link:hover { text-decoration-color: currentColor; }
  .cell { height: 44px; padding: 0; text-align: center; position: relative; border-top: 1px solid var(--line); }
  .mark { position: absolute; inset: 0; display: grid; place-items: center; }
  .cell.planted .mark::before { content: ''; width: 16px; height: 16px; border-radius: 50%; background: var(--ink); }
  .cell.payoff .mark::before { content: ''; width: 13px; height: 13px; border-radius: 3px; background: var(--accent); transform: rotate(45deg); }
  .cell.span .mark::before { content: ''; width: 100%; height: 4px; background: var(--muted); }
  .cell.trail .mark::before { content: ''; width: 100%; height: 0; border-top: 2px dashed var(--muted); }
  tfoot th, tfoot td { border-top: 2px solid var(--line); }
  @media (max-width: 600px) { .first { width: 7.5rem; min-width: 6.5rem; max-width: 8rem; padding: 0.3rem 0.6rem; font-size: 0.9rem; } }
  .count { text-align: center; font-variant-numeric: tabular-nums; padding: 0.4rem 0; color: var(--muted); font-size: 0.85rem; }
</style>
