<script lang="ts">
  import { app } from '../app.svelte';
  import { THREAD_KINDS, THREAD_STATUS } from '../core/schemas';
  import { THREAD_KIND_LABEL, THREAD_STATUS_LABEL, orderThreads, threadTrack } from '../core/writing';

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
    return orderThreads(rows.map((r) => ({ r, planted: (r.data.planted as string | null | undefined) ?? null, created_at: r.created_at })), chapterIds).map((x) => x.r);
  });

  let filter = $state<'all' | (typeof THREAD_STATUS)[number]>('all');
  const count = (s: string) => all.filter((t) => (t.data.status ?? 'open') === s).length;
  const shown = $derived(filter === 'all' ? all : all.filter((t) => (t.data.status ?? 'open') === filter));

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
    const rec = app.store.create('thread', { project: pid, title: title.slice(0, 300), kind: newKind, planted: newPlanted || null }, { label: 'Add thread' });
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
  function lineFor(d: Record<string, any>): string {
    const status = d.status ?? 'open';
    const gone = 'a chapter that was removed';
    const parts: string[] = [d.planted ? `Planted in ${chTitle(d.planted) ?? gone}` : 'Not planted in a chapter yet'];
    if (status === 'paid') parts.push(d.payoff ? `Paid off in ${chTitle(d.payoff) ?? gone}` : 'Paid off');
    else if (status === 'dropped') parts.push('Set aside');
    else if (d.payoff) parts.push(`Meant to pay off in ${chTitle(d.payoff) ?? gone}`);
    return parts.join(' · ');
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
  <button class="btn primary" onclick={() => { adding = !adding; addErr = null; }} aria-expanded={adding}>New thread</button>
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
        {#each threadTrack(chapterIds, { planted: d.planted, payoff: d.payoff, status }) as dot (dot.id)}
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
            <div><label for={`e-pl-${t.id}`}>Planted in</label>
              <select id={`e-pl-${t.id}`} value={d.planted ?? ''} onchange={(e) => save(t.id, { planted: e.currentTarget.value || null })}>
                <option value="">Not planted in a chapter yet</option>
                {#if d.planted && !chTitle(d.planted)}<option value={d.planted}>A chapter that was removed</option>{/if}
                {#each chapters as c (c.id)}<option value={c.id}>{c.data.title}</option>{/each}
              </select></div>
            <div><label for={`e-po-${t.id}`}>Pays off in</label>
              <select id={`e-po-${t.id}`} value={d.payoff ?? ''} onchange={(e) => save(t.id, { payoff: e.currentTarget.value || null })}>
                <option value="">Not decided</option>
                {#if d.payoff && !chTitle(d.payoff)}<option value={d.payoff}>A chapter that was removed</option>{/if}
                {#each chapters as c (c.id)}<option value={c.id}>{c.data.title}</option>{/each}
              </select></div>
          </div>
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
  .dot.planted { width: 16px; height: 16px; background: var(--ink); }
  .dot.payoff { width: 13px; height: 13px; border-radius: 3px; background: var(--accent); transform: rotate(45deg); }
  .line { margin: 0; }
  .note { margin: 0; white-space: pre-line; line-height: 1.55; overflow-wrap: anywhere; }
  .pay, .edit { display: grid; gap: 0.7rem; border-top: 1px solid var(--line); padding-top: 0.8rem; }
  .about { border: 0; padding: 0; margin: 0; }
  .about legend { padding: 0; margin-bottom: 0.4rem; }
  .actions { margin-top: 0.2rem; }
</style>
