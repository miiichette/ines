<script lang="ts">
  import { backdropClose } from './dialog';
  import { onDestroy } from 'svelte';
  import { app } from '../app.svelte';
  import { EVENT_SIDES } from '../core/schemas';
  import { eventsIn, laterArcs, nextOrder, swapOrder } from '../core/writing';

  type Row = { id: string; created_at: string; data: Record<string, any> };
  let { project, selectId = '' }: { project: Row; selectId?: string } = $props();

  const pid = $derived(project.id);
  const arcs = $derived.by(() => {
    app.tick;
    return (app.store.list('storyarc') as Row[]).filter((a) => a.data.project === pid).sort((a, b) => a.data.order - b.data.order);
  });
  const arcIds = $derived(arcs.map((a) => a.id));
  const events = $derived.by(() => {
    app.tick;
    return (app.store.list('storyevent') as Row[]).filter((e) => e.data.project === pid);
  });
  // eventsIn works on flat objects; keep the record beside the fields it needs.
  const flat = $derived(events.map((r) => ({ r, id: r.id, arc: (r.data.arc as string | null | undefined) ?? null, side: r.data.side as string, order: r.data.order as number, aware: (r.data.aware as string[] | undefined) ?? [], created_at: r.created_at })));
  const people = $derived.by(() => {
    app.tick;
    return (app.store.list('character') as Row[]).filter((c) => c.data.project === pid).sort((a, b) => a.data.name.localeCompare(b.data.name, undefined, { sensitivity: 'base' }));
  });
  const chapters = $derived.by(() => {
    app.tick;
    return (app.store.list('chapter') as Row[]).filter((c) => c.data.project === pid).sort((a, b) => a.data.order - b.data.order);
  });
  const personName = (id: string) => people.find((p) => p.id === id)?.data.name ?? null;
  const chTitle = (id: string | null | undefined) => (id ? chapters.find((c) => c.id === id)?.data.title ?? null : null);

  let person = $state('all');
  const reached = $derived((project.data.story_at as string | null | undefined) ?? null);
  const later = $derived(laterArcs(arcIds, reached));
  const list = (arcId: string | null, side: 'canon' | 'mine') => eventsIn(flat, arcId, side, arcIds, person).map((x) => x.r);
  const unplaced = $derived([...list(null, 'canon'), ...list(null, 'mine')]);

  function setReached(id: string) { app.store.update(pid, { story_at: reached === id ? null : id }, null); }

  // ---- arcs ----
  let managing = $state(false);
  let arcText = $state('');
  let arcErr = $state<string | null>(null);
  let confirmArc = $state('');
  $effect(() => { if (!arcs.length) managing = true; });
  function addArcs(e: SubmitEvent) {
    e.preventDefault();
    const names = arcText.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 100);
    if (!names.length) { arcErr = 'Type at least one arc name, one per line.'; return; }
    let order = nextOrder(arcs.map((a) => a.data.order));
    for (const name of names) app.store.create('storyarc', { project: pid, name: name.slice(0, 200), order: order++ }, { label: 'Add arcs' });
    app.toast(`Added ${names.length} arc${names.length === 1 ? '' : 's'}`, true);
    arcText = ''; arcErr = null;
  }
  function renameArc(id: string, name: string) {
    try { app.store.update(id, { name }, 'Rename arc'); arcErr = null; } catch { arcErr = 'An arc needs a name, so that change was not saved.'; }
  }
  function moveArc(id: string, dir: -1 | 1) {
    const changes = swapOrder(arcs.map((a) => ({ id: a.id, order: a.data.order as number })), id, dir);
    if (changes) for (const c of changes) app.store.update(c.id, { order: c.order }, 'Reorder arcs');
  }
  function removeArc(id: string) {
    if (reached === id) app.store.update(pid, { story_at: null }, null);
    app.store.remove(id);
    app.toast('Arc moved to the recycle bin. Its events stay, under “Not placed in an arc”.', true);
    confirmArc = '';
  }

  // ---- adding an event: only the words are needed ----
  let addingKey = $state('');
  let addText = $state('');
  let addErr = $state<string | null>(null);
  const keyOf = (arc: string | null, side: string) => `${arc ?? 'none'}:${side}`;
  function startAdd(arc: string | null, side: string) { addingKey = keyOf(arc, side); addText = ''; addErr = null; }
  function addEvent(e: SubmitEvent, arc: string | null, side: 'canon' | 'mine') {
    e.preventDefault();
    const text = addText.trim();
    if (!text) { addErr = 'Write what happens first, even a few words.'; return; }
    const order = nextOrder(flat.filter((x) => x.side === side && (arc === null ? !x.arc || !arcIds.includes(x.arc) : x.arc === arc)).map((x) => x.order));
    app.store.create('storyevent', { project: pid, arc, side, text: text.slice(0, 500), order, aware: [] }, { label: 'Add event' });
    addText = ''; addErr = null; addingKey = '';
  }

  // ---- one event, in a window ----
  let openId = $state('');
  let dlg: HTMLDialogElement | undefined = $state();
  let evErr = $state<string | null>(null);
  let confirmEv = $state(false);
  const current = $derived(events.find((e) => e.id === openId) ?? null);
  $effect(() => { if (selectId && events.some((e) => e.id === selectId)) openId = selectId; });
  $effect(() => {
    if (!dlg) return;
    if (current && !dlg.open) { evErr = null; confirmEv = false; dlg.showModal(); }
    if (!current && dlg.open) dlg.close();
  });
  function closeEvent() {
    openId = '';
    if (selectId) location.hash = `writing/${pid}`;
  }
  function saveEvent(patch: Record<string, unknown>) {
    if (!current) return;
    try { app.store.update(current.id, patch, 'Edit event'); evErr = null; } catch { evErr = 'An event needs some words, so that change was not saved.'; }
  }
  /** Moving to another arc or side puts the event at the end of its new list. */
  function relocate(arc: string | null, side: string) {
    if (!current) return;
    const order = nextOrder(flat.filter((x) => x.side === side && (arc === null ? !x.arc || !arcIds.includes(x.arc) : x.arc === arc) && x.id !== current!.id).map((x) => x.order));
    saveEvent({ arc, side, order, ...(side === 'canon' ? { chapter: null } : {}) });
  }
  function nudge(dir: -1 | 1) {
    if (!current) return;
    const arc = (current.data.arc as string | null | undefined) ?? null;
    const sibs = eventsIn(flat, arc && arcIds.includes(arc) ? arc : null, current.data.side, arcIds).map((x) => ({ id: x.id, order: x.order }));
    const changes = swapOrder(sibs, current.id, dir);
    if (changes) for (const c of changes) app.store.update(c.id, { order: c.order }, 'Reorder events');
  }
  function toggleAware(who: string) {
    const list = ((current?.data.aware as string[] | undefined) ?? []);
    saveEvent({ aware: list.includes(who) ? list.filter((x) => x !== who) : [...list, who] });
  }
  function deleteEvent() {
    if (!current) return;
    app.store.remove(current.id);
    app.toast('Event moved to the recycle bin', true);
    closeEvent();
  }
  onDestroy(() => { if (dlg?.open) dlg.close(); });

  /** Names in the same (alphabetical) order as the character list, however they were ticked. */
  const awareNames = (e: Row) => { const ids = (e.data.aware as string[] | undefined) ?? []; return people.filter((p) => ids.includes(p.id)).map((p) => p.data.name as string); };
  const arcName = (id: string | null | undefined) => (id ? arcs.find((a) => a.id === id)?.data.name ?? null : null);
</script>

{#snippet column(arc: string | null, side: 'canon' | 'mine', label: string, title: string)}
  {@const items = list(arc, side)}
  <div class={`col ${side}`} role="group" aria-label={`${label}, ${title}`}>
    <p class="colh">{label}</p>
    {#if items.length}
      <ul class="evs">
        {#each items as e (e.id)}
          {@const names = awareNames(e)}
          <li>
            <button class="ev" onclick={() => (openId = e.id)}>
              <span class="etext">{e.data.text}</span>
              {#if side === 'mine' && chTitle(e.data.chapter)}<span class="elabel">In {chTitle(e.data.chapter)}</span>{/if}
              {#if names.length}<span class="elabel">Aware: {names.join(', ')}</span>{/if}
            </button>
          </li>
        {/each}
      </ul>
    {:else if person !== 'all'}
      <p class="muted small">Nothing here that {personName(person) ?? 'they'} is aware of.</p>
    {/if}
    {#if addingKey === keyOf(arc, side)}
      <form class="addev" onsubmit={(e) => addEvent(e, arc, side)} aria-label={`Add to ${label.toLowerCase()}, ${title}`}>
        <label class="sr" for={`ae-${keyOf(arc, side)}`}>What happens</label>
        <input id={`ae-${keyOf(arc, side)}`} type="text" bind:value={addText} maxlength="500" autocomplete="off" placeholder="What happens" />
        {#if addErr}<p class="err" role="alert">{addErr}</p>{/if}
        <div class="row"><button class="btn primary" type="submit">Add</button><button class="btn" type="button" onclick={() => (addingKey = '')}>Cancel</button></div>
      </form>
    {:else}
      <button class="btn small-btn" onclick={() => startAdd(arc, side)} aria-label={`Add an event: ${label.toLowerCase()}, ${title}`}>Add</button>
    {/if}
  </div>
{/snippet}

<section class="card where" aria-labelledby="tl-where">
  <h2 id="tl-where">My story is currently at canon arc</h2>
  {#if arcs.length}
    <div class="row" role="group" aria-label="Arc my story has reached">
      {#each arcs as a (a.id)}
        <button class="pill" aria-pressed={reached === a.id} onclick={() => setReached(a.id)}>{a.data.name}</button>
      {/each}
    </div>
    <p class="muted small">Later arcs get a dashed outline, so you can see them without losing them. Press the chosen arc again to clear it.</p>
  {:else}
    <p class="muted">Add the arcs of the source work first, in story order.</p>
  {/if}
  {#if people.length}
    <div class="row" role="group" aria-label="Show events for">
      <button class="pill" aria-pressed={person === 'all'} onclick={() => (person = 'all')}>Everyone</button>
      {#each people as p (p.id)}<button class="pill" aria-pressed={person === p.id} onclick={() => (person = p.id)}>{p.data.name}</button>{/each}
    </div>
  {/if}
  <div class="row"><button class="btn" aria-expanded={managing} onclick={() => (managing = !managing)}>{managing ? 'Hide arcs' : 'Arcs'}</button></div>
</section>

{#if managing}
  <section class="card manage" aria-labelledby="tl-arcs">
    <h2 id="tl-arcs">The arcs, in story order</h2>
    <p class="muted small">You type these yourself, so they match the way you think of the source work. Rename or reorder them any time; events stay attached.</p>
    {#if arcs.length}
      <ol class="arclist">
        {#each arcs as a, i (a.id)}
          <li>
            <label class="sr" for={`arc-${a.id}`}>Arc {i + 1} name</label>
            <input id={`arc-${a.id}`} type="text" value={a.data.name} maxlength="200" onchange={(e) => renameArc(a.id, e.currentTarget.value)} />
            <button class="btn icon" aria-label={`Move ${a.data.name} earlier`} disabled={i === 0} onclick={() => moveArc(a.id, -1)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg>
            </button>
            <button class="btn icon" aria-label={`Move ${a.data.name} later`} disabled={i === arcs.length - 1} onclick={() => moveArc(a.id, 1)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
            </button>
            {#if confirmArc === a.id}
              <button class="btn danger" onclick={() => removeArc(a.id)}>Yes, remove {a.data.name}</button>
              <button class="btn" onclick={() => (confirmArc = '')}>Keep it</button>
            {:else}
              <button class="btn danger" aria-label={`Remove ${a.data.name}`} onclick={() => (confirmArc = a.id)}>Remove…</button>
            {/if}
          </li>
        {/each}
      </ol>
    {/if}
    <form class="addarcs" onsubmit={addArcs}>
      <label for="tl-add">{arcs.length ? 'Add more arcs' : 'Add arcs'}, one per line</label>
      <textarea id="tl-add" rows="3" bind:value={arcText} placeholder={'One arc per line, in story order'}></textarea>
      {#if arcErr}<p class="err" role="alert">{arcErr}</p>{/if}
      <div class="row"><button class="btn primary" type="submit">Add arcs</button></div>
    </form>
  </section>
{/if}

{#if arcs.length}
  <ol class="arcs" aria-label="Arcs">
    {#each arcs as a (a.id)}
      <li class="arc" class:later={later.has(a.id)}>
        <h3>{a.data.name}{#if later.has(a.id)}<span class="later-tag">Later in canon</span>{/if}</h3>
        <div class="cols">
          {@render column(a.id, 'canon', 'What happens in canon', a.data.name)}
          {@render column(a.id, 'mine', 'What happens in my story', a.data.name)}
        </div>
      </li>
    {/each}
  </ol>
{/if}

{#if unplaced.length}
  <section class="arc unplaced" aria-labelledby="tl-unplaced">
    <h3 id="tl-unplaced">Not placed in an arc</h3>
    <p class="muted small">These have no arc, or their arc was removed. Open one to choose an arc.</p>
    <div class="cols">
      {@render column(null, 'canon', 'In canon', 'not placed')}
      {@render column(null, 'mine', 'In my story', 'not placed')}
    </div>
  </section>
{/if}

<p class="muted foot">This page is <strong>story time</strong>. Because your story is an AU from the start, there is no divergence marker: each arc shows canon beside what happens in your version. When you wrote each chapter lives in the Words tab.</p>

<dialog bind:this={dlg} aria-labelledby="ev-h" use:backdropClose onclose={() => { if (openId) closeEvent(); }}>
  {#if current}
    {@const d = current.data}
    <div class="dlg">
      <div class="dhead sticky-head"><h2 id="ev-h">Event</h2><button class="btn" onclick={closeEvent}>Close</button></div>
      <div><label for="ev-text">What happens</label>
        <textarea id="ev-text" rows="2" value={d.text} maxlength="500" onchange={(e) => saveEvent({ text: e.currentTarget.value })}></textarea></div>
      <div class="grid">
        <div><label for="ev-side">Where it happens</label>
          <select id="ev-side" value={d.side} onchange={(e) => relocate(((d.arc as string | null | undefined) && arcIds.includes(d.arc)) ? d.arc : null, e.currentTarget.value)}>
            {#each EVENT_SIDES as s}<option value={s}>{s === 'canon' ? 'In canon' : 'In my story'}</option>{/each}
          </select></div>
        <div><label for="ev-arc">In which arc</label>
          <select id="ev-arc" value={(d.arc && arcIds.includes(d.arc)) ? d.arc : ''} onchange={(e) => relocate(e.currentTarget.value || null, d.side)}>
            <option value="">Not placed in an arc</option>
            {#each arcs as a (a.id)}<option value={a.id}>{a.data.name}</option>{/each}
          </select></div>
        {#if d.side === 'mine'}
          <div><label for="ev-ch">Shown in chapter (optional)</label>
            <select id="ev-ch" value={d.chapter ?? ''} onchange={(e) => saveEvent({ chapter: e.currentTarget.value || null })}>
              <option value="">No chapter yet</option>
              {#if d.chapter && !chTitle(d.chapter)}<option value={d.chapter}>A chapter that was removed</option>{/if}
              {#each chapters as c (c.id)}<option value={c.id}>{c.data.title}</option>{/each}
            </select></div>
        {/if}
      </div>
      <fieldset class="about">
        <legend>Who is aware of it</legend>
        {#if people.length}
          <div class="row">
            {#each people as p (p.id)}
              <button type="button" class="pill" aria-pressed={((d.aware as string[] | undefined) ?? []).includes(p.id)} onclick={() => toggleAware(p.id)}>{p.data.name}</button>
            {/each}
          </div>
        {:else}
          <p class="muted small">Add characters in the Characters tab, then you can say who is aware of each event.</p>
        {/if}
      </fieldset>
      <div><label for="ev-note">Note</label>
        <textarea id="ev-note" rows="3" value={d.note ?? ''} placeholder="Where it comes from, or anything to remember" onchange={(e) => saveEvent({ note: e.currentTarget.value })}></textarea></div>
      {#if evErr}<p class="err" role="alert">{evErr}</p>{/if}
      <div class="row">
        <button class="btn" onclick={() => nudge(-1)}>Move earlier</button>
        <button class="btn" onclick={() => nudge(1)}>Move later</button>
      </div>
      <p class="muted small">Changes save by themselves.</p>
      <div class="row">
        {#if confirmEv}
          <span>Move this event to the recycle bin?</span>
          <button class="btn danger" onclick={deleteEvent}>Yes, move it</button>
          <button class="btn" onclick={() => (confirmEv = false)}>Keep it</button>
        {:else}
          <button class="btn danger" onclick={() => (confirmEv = true)}>Delete event…</button>
        {/if}
      </div>
    </div>
  {/if}
</dialog>

<style>
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .small { font-size: 0.85rem; }
  .err { color: var(--link); font-weight: 600; margin: 0.3rem 0; }
  label { display: block; margin-bottom: 0.3rem; }
  h2 { font-size: 1.15rem; margin: 0; }
  .where { display: grid; gap: 0.8rem; margin-bottom: 1rem; }
  .manage { display: grid; gap: 0.8rem; margin-bottom: 1rem; max-width: 52rem; }
  .arclist { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
  .arclist li { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
  .arclist input { flex: 1 1 14rem; min-width: 0; }
  .icon { min-width: 44px; padding: 0; display: inline-flex; align-items: center; justify-content: center; }
  .addarcs { display: grid; gap: 0.5rem; }
  .arcs { list-style: none; margin: 0; padding: 0; display: grid; gap: 1.1rem; }
  .arc { border: 1px solid var(--line); background: var(--surface); border-radius: var(--r-card); padding: var(--pad); min-width: 0; }
  .arc.later { border: 2px dashed var(--muted); background: transparent; }
  .arc h3 { margin: 0 0 0.8rem; font-family: var(--display); font-weight: 400; font-size: 1.5rem; line-height: 1.15; overflow-wrap: anywhere; display: flex; flex-wrap: wrap; gap: 0.4rem 0.8rem; align-items: baseline; }
  .later-tag { font-family: var(--body, inherit); font-size: 0.75rem; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); }
  .unplaced { margin-top: 1.1rem; border-style: dashed; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 1.2rem 2rem; position: relative; }
  .cols::before { content: ''; position: absolute; left: 50%; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: var(--line); }
  .col { display: grid; gap: 0.6rem; align-content: start; min-width: 0; }
  .colh { margin: 0; font-size: 0.78rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
  .col.canon .colh { color: var(--link); }
  .evs { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
  .ev { width: 100%; text-align: left; min-height: 44px; display: grid; gap: 0.15rem; padding: 0.65rem 0.9rem; border-radius: 14px; border: 1px solid var(--line); background: var(--page); line-height: 1.4; }
  .col.mine .ev { border-left: 4px solid var(--accent); }
  .col.canon .ev { border-left: 4px solid var(--muted); }
  .etext { overflow-wrap: anywhere; }
  .elabel { font-size: 0.8rem; color: var(--muted); overflow-wrap: anywhere; }
  .small-btn { justify-self: start; min-height: 44px; }
  .addev { display: grid; gap: 0.5rem; }
  .foot { max-width: 52rem; margin-top: 1.2rem; line-height: 1.55; }
  .dlg { display: grid; gap: 1rem; padding: 1.4rem; }
  .dhead { display: flex; justify-content: space-between; gap: 0.6rem; align-items: center; }
  .grid { display: grid; gap: 0.8rem; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); }
  .about { border: 0; padding: 0; margin: 0; }
  .about legend { padding: 0; margin-bottom: 0.4rem; font-weight: 500; }
  @media (max-width: 720px) {
    .cols { grid-template-columns: 1fr; }
    .cols::before { display: none; }
  }
</style>
