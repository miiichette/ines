<script lang="ts">
  import { app } from '../app.svelte';
  import { addDaysIso, dayLong } from '../core/planner';
  import { letterGroups, sealProblem } from '../core/garden';

  type Rec = { id: string; created_at: string; data: Record<string, any> };
  const letters = $derived.by(() => { app.tick; return app.store.list('letter') as Rec[]; });
  const g = $derived(letterGroups(letters as any, app.todayIso) as { ready: Rec[]; sealed: Rec[]; drafts: Rec[]; opened: Rec[] });
  const tomorrow = $derived(addDaysIso(app.todayIso, 1));
  const when = (iso: string) => `${dayLong(iso)} ${iso.slice(0, 4)}`;

  // The editor always works on a draft record, so an unfinished letter survives a reload and shows on her other devices.
  let editId = $state<string | null>(null);
  let title = $state('');
  let body = $state('');
  let openOn = $state('');
  let saveState = $state<'idle' | 'saving' | 'saved' | 'error'>('idle');
  let saveErr = $state<string | null>(null);
  let sealErr = $state<string | null>(null);
  let dirty = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function save(): boolean {
    clearTimeout(timer); timer = undefined;
    if (!dirty) return true;
    if (!editId && !title.trim() && !body.trim() && !openOn) { dirty = false; saveState = 'idle'; return true; } // an empty letter is never made
    try {
      const patch = { title: (title.trim() || 'A letter to myself').slice(0, 200), body: body.slice(0, 200000), open_on: openOn || null };
      if (editId) app.store.update(editId, patch, null);
      else editId = app.store.create('letter', { ...patch, written: app.todayIso, state: 'draft' }, { undoable: false, label: 'Start a letter' }).id;
      dirty = false; saveState = 'saved'; saveErr = null;
      return true;
    } catch (e) {
      saveState = 'error'; saveErr = e instanceof Error ? e.message : 'Could not save the letter.';
      return false;
    }
  }
  function changed() { dirty = true; saveState = 'saving'; sealErr = null; clearTimeout(timer); timer = setTimeout(save, 600); }
  function clearEditor() { editId = null; title = ''; body = ''; openOn = ''; dirty = false; saveState = 'idle'; saveErr = null; sealErr = null; }
  function newLetter() { if (save()) clearEditor(); }
  function continueDraft(l: Rec) {
    if (!save()) return;
    editId = l.id; title = l.data.title ?? ''; body = l.data.body ?? ''; openOn = l.data.open_on ?? '';
    dirty = false; saveState = 'idle'; sealErr = null;
    queueMicrotask(() => document.getElementById('ln-b')?.focus());
  }
  function seal() {
    const p = sealProblem(body, openOn, app.todayIso);
    if (p) { sealErr = p; return; }
    if (!save() || !editId) return;
    app.store.update(editId, { state: 'sealed', open_on: openOn, opened_on: null }, 'Seal a letter');
    app.toast(`Sealed until ${when(openOn)}`, true);
    clearEditor();
  }
  let confirmDraftDel = $state(false);
  function deleteDraft() {
    if (editId) app.store.remove(editId);
    clearEditor(); confirmDraftDel = false;
    app.toast('Draft moved to the recycle bin', true);
  }
  $effect(() => () => { save(); });

  // sealed letters: peeking asks once, changes nothing in the data, and is forgotten on reload
  let peekAsk = $state<string | null>(null);
  let peeked = $state<string[]>([]);
  function openIt(l: Rec) {
    app.store.update(l.id, { state: 'opened', opened_on: app.todayIso }, 'Open a letter');
    app.toast('The letter is open');
  }
  let reseal = $state<string | null>(null);
  let reOn = $state('');
  let reErr = $state<string | null>(null);
  function sealAgain(l: Rec) {
    const p = sealProblem(l.data.body ?? '', reOn, app.todayIso);
    if (p) { reErr = p; return; }
    app.store.update(l.id, { state: 'sealed', open_on: reOn, opened_on: null }, 'Seal a letter again');
    app.toast(`Sealed again until ${when(reOn)}`, true);
    reseal = null; reOn = ''; reErr = null;
  }
  let confirmDel = $state<string | null>(null);
  function del(l: Rec) { app.store.remove(l.id); confirmDel = null; app.toast('Letter moved to the recycle bin', true); }
  const none = $derived(!letters.length);
</script>

<svelte:window onpagehide={() => save()} />

<p class="back"><a href="#garden">← The Garden</a></p>
<div class="two">
  <section class="card stack" aria-labelledby="ln-h">
    <div class="top">
      <h1 id="ln-h">A letter to your future self</h1>
      {#if saveState !== 'idle'}<span class="chip" class:bad={saveState === 'error'} role="status">{saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Draft saved' : 'Not saved'}</span>{/if}
    </div>
    <label for="ln-t">Title</label>
    <input id="ln-t" type="text" maxlength="200" placeholder="For the version of me in March" autocomplete="off" bind:value={title} oninput={changed} onblur={() => save()} />
    <label for="ln-b">Letter</label>
    <textarea id="ln-b" rows="9" maxlength="200000" placeholder="Dear future me…" bind:value={body} oninput={changed} onblur={() => save()}></textarea>
    <label for="ln-d">Open it on</label>
    <input id="ln-d" type="date" min={tomorrow} bind:value={openOn} onchange={changed} />
    {#if saveErr}<p class="err" role="alert">{saveErr}</p>{/if}
    {#if sealErr}<p class="err" role="alert">{sealErr}</p>{/if}
    <div class="row">
      <button class="btn primary" onclick={seal}>Seal it</button>
      <button class="btn" onclick={newLetter}>{editId ? 'New letter' : 'Clear'}</button>
      {#if editId}
        {#if confirmDraftDel}
          <button class="btn danger" onclick={deleteDraft}>Yes, move this draft to the recycle bin</button>
          <button class="btn" onclick={() => (confirmDraftDel = false)}>Keep it</button>
        {:else}
          <button class="linkbtn" onclick={() => (confirmDraftDel = true)}>Delete this draft…</button>
        {/if}
      {/if}
    </div>
    <p class="note">“Sealed” means the app hides the text until the date. It is a kindness to yourself, <strong>not</strong> encryption: the letter is still in your database, and a backup file contains it. Your words are saved as a draft while you type.</p>
  </section>

  <div class="stack" data-testid="letter-list">
    {#if none}<p class="muted">No letters yet. A letter you seal here stays hidden until the day you choose. On that day nothing is sent; it waits for you, as long as you like.</p>{/if}

    {#each g.ready as l (l.id)}
      <article class="env open" aria-label={`Letter: ${l.data.title}`}>
        <span class="seal">{l.data.open_on === app.todayIso ? 'Opens today' : 'Ready to open'}</span>
        <b class="t">{l.data.title}</b>
        <span class="muted small">Written {when(l.data.written)}. It has been waiting for {when(l.data.open_on)}.</span>
        <div class="row"><button class="btn primary sm" aria-label={`Open the letter: ${l.data.title}`} onclick={() => openIt(l)}>Open it</button></div>
      </article>
    {/each}

    {#each g.sealed as l (l.id)}
      <article class="env" aria-label={`Letter: ${l.data.title}`}>
        <span class="seal">Sealed until {when(l.data.open_on)}</span>
        <b class="t">{l.data.title}</b>
        <span class="muted small">Written {when(l.data.written)}. The text is hidden.</span>
        {#if peeked.includes(l.id)}
          <p class="text">{l.data.body}</p>
        {:else if peekAsk === l.id}
          <p class="small">Peeking early is allowed, and nothing is lost. The letter stays sealed.</p>
          <div class="row"><button class="btn sm" onclick={() => { peeked = [...peeked, l.id]; peekAsk = null; }}>Peek</button><button class="btn sm" onclick={() => (peekAsk = null)}>Not yet</button></div>
        {:else}
          <div class="row"><button class="linkbtn" aria-label={`Peek anyway: ${l.data.title}`} onclick={() => (peekAsk = l.id)}>Peek anyway…</button>{@render del_(l)}</div>
        {/if}
      </article>
    {/each}

    {#each g.drafts as l (l.id)}
      {#if l.id !== editId}
        <article class="env draft" aria-label={`Draft: ${l.data.title}`}>
          <span class="seal">Draft</span>
          <b class="t">{l.data.title}</b>
          <span class="muted small">Started {when(l.data.written)}.</span>
          <div class="row"><button class="btn sm" aria-label={`Continue writing: ${l.data.title}`} onclick={() => continueDraft(l)}>Continue writing</button></div>
        </article>
      {/if}
    {/each}

    {#each g.opened as l (l.id)}
      <article class="env open" aria-label={`Letter: ${l.data.title}`}>
        <span class="seal">Opened {l.data.opened_on ? when(l.data.opened_on) : ''}</span>
        <b class="t">{l.data.title}</b>
        <span class="muted small">Written {when(l.data.written)}.</span>
        <p class="text">{l.data.body}</p>
        {#if reseal === l.id}
          <label for={`rs-${l.id}`}>Seal it again until</label>
          <input id={`rs-${l.id}`} type="date" min={tomorrow} bind:value={reOn} />
          {#if reErr}<p class="err" role="alert">{reErr}</p>{/if}
          <div class="row"><button class="btn sm primary" onclick={() => sealAgain(l)}>Seal it again</button><button class="btn sm" onclick={() => { reseal = null; reErr = null; }}>Cancel</button></div>
        {:else}
          <div class="row"><button class="linkbtn" aria-label={`Seal again: ${l.data.title}`} onclick={() => { reseal = l.id; reOn = ''; reErr = null; }}>Seal it again…</button>{@render del_(l)}</div>
        {/if}
      </article>
    {/each}
  </div>
</div>

{#snippet del_(l: Rec)}
  {#if confirmDel === l.id}
    <button class="btn danger sm" onclick={() => del(l)}>Yes, move it to the recycle bin</button>
    <button class="btn sm" onclick={() => (confirmDel = null)}>Keep it</button>
  {:else}
    <button class="linkbtn" aria-label={`Delete letter: ${l.data.title}`} onclick={() => (confirmDel = l.id)}>Delete…</button>
  {/if}
{/snippet}

<style>
  .back { margin: 0 0 0.8rem; }
  .two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.2rem; align-items: start; }
  @media (max-width: 860px) { .two { grid-template-columns: 1fr; } }
  .stack { display: grid; gap: 0.8rem; align-content: start; min-width: 0; }
  .top { display: flex; justify-content: space-between; gap: 0.8rem; align-items: flex-start; flex-wrap: wrap; }
  h1 { font-size: 1.9rem; margin: 0; overflow-wrap: anywhere; }
  textarea { width: 100%; box-sizing: border-box; font-family: var(--display); font-size: 1.1rem; line-height: 1.6; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
  .err { margin: 0; font-weight: 600; color: var(--link); }
  .note { margin: 0; color: var(--muted); font-size: 0.92rem; }
  .chip { font-size: 0.8rem; font-weight: 600; padding: 0.15rem 0.7rem; border: 1px solid var(--accent); color: var(--link); border-radius: 999px; white-space: nowrap; }
  .chip.bad { border-color: var(--link); }
  .env { display: grid; gap: 0.4rem; border: 1px solid var(--line); border-radius: 1rem; padding: 0.9rem 1rem; background: var(--surface); min-width: 0; }
  .env.open { border-color: var(--accent); }
  .env.draft { border-style: dashed; }
  .seal { font-size: 0.8rem; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--link); }
  .t { overflow-wrap: anywhere; }
  .text { margin: 0.2rem 0; white-space: pre-wrap; overflow-wrap: anywhere; font-family: var(--display); font-size: 1.1rem; line-height: 1.6; }
  .small { font-size: 0.9rem; margin: 0; }
</style>
