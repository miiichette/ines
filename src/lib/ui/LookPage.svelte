<script lang="ts">
  import { app } from '../app.svelte';
  import { LOOKS, LOOK_LABEL } from '../core/beauty';
  import { CoverError, shrinkCover } from '../core/image';
  import { safeUrl } from '../core/writing';
  import { createAutosave } from './autosave';

  let { id, editing = false }: { id: string; editing?: boolean } = $props();
  const rec = $derived.by(() => { app.tick; const r = app.store.get(id); return r && !r.deleted_at && r.type === 'look' ? r : null; });
  const d = $derived((rec?.data ?? {}) as Record<string, any>);
  const kind = $derived((LOOKS as readonly string[]).includes(d.kind) ? (d.kind as (typeof LOOKS)[number]) : 'style');
  const link = $derived(safeUrl(String(d.link ?? '')));

  let err = $state<string | null>(null);
  function set(patch: Record<string, unknown>, label: string | null = null) {
    if (!rec) return;
    try { app.store.update(id, patch, label); err = null; } catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  }
  const save = createAutosave();
  $effect(() => () => save.flushAll());
  const text = (name: string, max: number) => (v: string) => set({ [name]: v.slice(0, max) });
  function setTitle(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const v = el.value.trim();
    if (!v) { el.value = d.title; return; }
    set({ title: v.slice(0, 200) });
  }

  let photoErr = $state<string | null>(null);
  let photoBusy = $state(false);
  async function pickPhoto(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const f = el.files?.[0];
    el.value = '';
    if (!f) return;
    photoBusy = true;
    try { set({ photo: await shrinkCover(f) }, 'Change the photo'); photoErr = null; }
    catch (x) { photoErr = x instanceof CoverError ? x.message : 'That picture could not be used.'; }
    finally { photoBusy = false; }
  }

  let confirmDel = $state(false);
  function del() {
    const name = String(d.title ?? '').slice(0, 60);
    app.store.remove(id);
    confirmDel = false;
    app.toast(`${name} moved to the recycle bin`, true);
    location.hash = 'dressing/looks';
  }
  const startEdit = () => { location.hash = `dressing/look/${id}/edit`; };
  const doneEditing = () => { save.flushAll(); confirmDel = false; location.hash = `dressing/look/${id}`; };
</script>

<svelte:window onpagehide={save.flushAll} />

<div class="bar">
  <p class="back"><a href="#dressing/looks">← Looks</a></p>
  {#if rec}{#if editing}<button class="btn primary" onclick={doneEditing}>Done</button>{:else}<button class="btn" onclick={startEdit}>Edit</button>{/if}{/if}
</div>

{#if !rec}
  <p class="muted">This look is not here any more.</p>
{:else if editing}
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  <div class="edit">
    <div class="f"><label for="lp-title">Title</label><input id="lp-title" type="text" maxlength="200" autocomplete="off" value={d.title} onchange={setTitle} /></div>
    <div class="f"><label for="lp-kind">Kind</label><select id="lp-kind" value={kind} onchange={(e) => set({ kind: e.currentTarget.value })}>{#each LOOKS as k (k)}<option value={k}>{LOOK_LABEL[k]}</option>{/each}</select></div>
    <div class="f">
      <span class="lab" id="lp-photo-l">Photo</span>
      <div class="row" role="group" aria-labelledby="lp-photo-l">
        {#if d.photo}<img class="thumb" src={d.photo} alt="" />{/if}
        <label class="btn" class:busy={photoBusy}>{d.photo ? 'Change' : 'Choose a photo'}<input id="lp-photo" class="sr" type="file" accept="image/*" onchange={pickPhoto} /></label>
        {#if d.photo}<button class="linkbtn" onclick={() => set({ photo: null }, 'Remove the photo')}>Remove</button>{/if}
      </div>
      {#if photoErr}<p class="err" role="alert">{photoErr}</p>{/if}
    </div>
    <div class="f"><label for="lp-link">Link</label><input id="lp-link" type="text" inputmode="url" maxlength="2000" autocomplete="off" value={d.link ?? ''} onchange={save.committed('link', text('link', 2000))} /></div>
    <div class="f"><label for="lp-note">Notes</label><textarea id="lp-note" rows="5" maxlength="2000" value={d.note ?? ''} oninput={save.typed('note', text('note', 2000))} onchange={save.committed('note', text('note', 2000))}></textarea></div>
    <div class="row del">
      {#if confirmDel}
        <button class="btn danger" onclick={del}>Yes, move to the recycle bin</button>
        <button class="btn" onclick={() => (confirmDel = false)}>Keep</button>
      {:else}
        <button class="linkbtn" onclick={() => (confirmDel = true)}>Delete {d.title}…</button>
      {/if}
    </div>
  </div>
{:else}
  <header class="lh">
    {#if d.photo}<img class="hero" src={d.photo} alt="" />{/if}
    <div class="ln"><h1>{d.title}</h1><p class="muted">{LOOK_LABEL[kind]}</p></div>
  </header>
  {#if d.note?.trim()}<section class="card" aria-labelledby="lp-notes-h"><h2 id="lp-notes-h">Notes</h2><p class="prose">{d.note}</p></section>{/if}
  {#if link}<p class="lnk"><a class="btn" href={link} target="_blank" rel="noopener noreferrer">Open the page</a></p>{/if}
{/if}

<style>
  .bar { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 0.8rem; }
  .back { margin: 0; }
  .back a { display: inline-flex; align-items: center; min-height: 44px; }
  .err { margin: 0 0 0.6rem; font-weight: 600; color: var(--link); }
  .lh { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.8rem; margin-bottom: 1rem; min-width: 0; }
  .hero { width: min(100%, 20rem); aspect-ratio: 4 / 5; object-fit: cover; border-radius: var(--r-card); display: block; }
  h1 { font-size: clamp(2rem, 6vw, 3rem); margin: 0.2rem 0; overflow-wrap: anywhere; }
  .ln p { margin: 0; }
  .card { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; margin-bottom: 1rem; min-width: 0; }
  .card h2 { font-size: 1.4rem; margin: 0; }
  .card p { margin: 0; overflow-wrap: anywhere; }
  .prose { white-space: pre-wrap; }
  .edit { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; min-width: 0; }
  .f { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.25rem; min-width: 0; }
  .lab { font-weight: 600; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .thumb { width: 4.5rem; height: 5.5rem; object-fit: cover; border-radius: var(--r-ctl); }
  .busy { opacity: 0.6; }
  textarea { width: 100%; }
  .del { margin-top: 0.5rem; min-width: 0; }
  .del :is(.btn, .linkbtn) { max-width: 100%; white-space: normal; text-align: left; overflow-wrap: anywhere; }
</style>
