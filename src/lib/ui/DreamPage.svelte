<script lang="ts">
  import { app } from '../app.svelte';
  import { dateFr } from '../core/library';
  import { dreamLabel, parseTags } from '../core/stars';
  import { createSaver } from './saver';

  let { id, editing = false }: { id: string; editing?: boolean } = $props();
  type Rec = { id: string; data: Record<string, any> };
  const rec = $derived.by(() => { app.tick; const r = app.store.get(id); return r && !r.deleted_at && r.type === 'dream' ? (r as unknown as Rec) : null; });
  const d = $derived(rec?.data ?? ({} as Record<string, any>));
  const tags = $derived<string[]>(Array.isArray(d.tags) ? d.tags : []);

  let err = $state<string | null>(null);
  let confirmDel = $state(false);
  const { typed, committed, flushAll } = createSaver();
  $effect(() => () => flushAll());
  function set(patch: Record<string, unknown>) {
    if (!rec) return;
    try { app.store.update(id, patch, null); err = null; } catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  }
  const text = (key: string, max: number) => (v: string) => set({ [key]: v.slice(0, max) });
  const setTags = (v: string) => set({ tags: parseTags(v) });
  function setDate(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    if (!el.value) { el.value = d.date; return; }
    set({ date: el.value });
  }
  function remove() {
    const name = dreamLabel(d as { date: string });
    flushAll();
    app.store.remove(id);
    confirmDel = false;
    app.toast(`“${name.slice(0, 50)}” moved to the recycle bin`, true);
    location.hash = 'stars/dreams';
  }
  function startEdit() { location.hash = `stars/dream/${id}/edit`; }
  function doneEditing() { flushAll(); confirmDel = false; location.hash = `stars/dream/${id}`; }
</script>

<svelte:window onpagehide={flushAll} />

<div class="bar">
  <p class="back"><a href="#stars/dreams">← Dreams</a></p>
  {#if rec}
    {#if editing}<button class="btn primary" onclick={doneEditing}>Done</button>{:else}<button class="btn" onclick={startEdit}>Edit</button>{/if}
  {/if}
</div>

{#if !rec}
  <p class="muted">This dream is not here any more.</p>
{:else}
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  {#if !editing}
    <header class="rh">
      <time class="muted" datetime={d.date}>{dateFr(d.date)}</time>
      <h1 class="vt">{d.title?.trim() || 'A dream'}</h1>
    </header>
    {#if d.text?.trim()}<section class="card"><p class="pre">{d.text}</p></section>{/if}
    {#if tags.length}<ul class="tags" aria-label="Tags">{#each tags as t (t)}<li class="tag">{t}</li>{/each}</ul>{/if}
  {:else}
    <section class="card" aria-label="The dream">
      <div class="two">
        <div class="f"><label for="dp-d">Night of</label><input id="dp-d" type="date" value={d.date} onchange={setDate} /></div>
        <div class="f"><label for="dp-t">Title</label><input id="dp-t" type="text" maxlength="120" autocomplete="off" value={d.title ?? ''} oninput={typed('title', text('title', 120))} onchange={committed('title', text('title', 120))} /></div>
      </div>
      <div class="f"><label for="dp-x">What you remember</label><textarea id="dp-x" rows="10" maxlength="20000" value={d.text ?? ''} oninput={typed('text', text('text', 20000))} onchange={committed('text', text('text', 20000))}></textarea></div>
      <div class="f"><label for="dp-g">Tags, separated by commas</label><input id="dp-g" type="text" autocomplete="off" value={tags.join(', ')} onchange={committed('tags', setTags)} /></div>
    </section>
    <div class="del">
      {#if confirmDel}
        <p>Move this dream to the recycle bin?</p>
        <div class="row"><button class="btn danger" onclick={remove}>Yes, move it</button><button class="btn" onclick={() => (confirmDel = false)}>Keep it</button></div>
      {:else}
        <button class="linkbtn" onclick={() => (confirmDel = true)}>Delete this dream</button>
      {/if}
    </div>
  {/if}
{/if}

<style>
  .bar { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 0.8rem; }
  .back { margin: 0; }
  .back a { display: inline-flex; align-items: center; min-height: 44px; }
  .rh { display: grid; gap: 0.2rem; margin-bottom: 1rem; }
  .vt { font-size: clamp(1.6rem, 5vw, 2.4rem); margin: 0; overflow-wrap: anywhere; }
  .err { margin: 0 0 0.6rem; font-weight: 600; color: var(--link); }
  .card { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.7rem; min-width: 0; max-width: 52rem; margin-bottom: 1rem; }
  .pre { white-space: pre-wrap; overflow-wrap: anywhere; margin: 0; }
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap: 0.7rem; }
  .f { display: grid; gap: 0.25rem; min-width: 0; align-content: start; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
  textarea { width: 100%; }
  .tags { list-style: none; margin: 0 0 1rem; padding: 0; display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .tag { display: inline-flex; align-items: center; min-height: 1.9rem; padding: 0 0.8rem; border-radius: var(--r-ctl); border: 1px solid var(--muted); overflow-wrap: anywhere; }
  .del { margin-top: 0.5rem; min-width: 0; }
</style>
