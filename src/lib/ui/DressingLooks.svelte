<script lang="ts">
  import { app } from '../app.svelte';
  import { LOOKS, LOOK_LABEL } from '../core/beauty';
  import { CoverError, shrinkCover } from '../core/image';
  import { backdropClose } from './dialog';
  import DressingTabs from './DressingTabs.svelte';

  let { adding = false }: { adding?: boolean } = $props();
  type Look = { id: string; data: { title: string; kind?: string; photo?: string | null; note?: string } };
  const all = $derived.by(() => { app.tick; return app.store.list('look') as unknown as Look[]; });
  const kindOf = (l: Look) => ((LOOKS as readonly string[]).includes(l.data.kind ?? '') ? (l.data.kind as (typeof LOOKS)[number]) : 'style');
  let kind = $state<(typeof LOOKS)[number] | 'all'>('all');
  const present = $derived(LOOKS.filter((k) => all.some((l) => kindOf(l) === k)));
  const rows = $derived(all.filter((l) => kind === 'all' || kindOf(l) === kind).sort((a, b) => a.data.title.localeCompare(b.data.title)));
  $effect(() => { if (kind !== 'all' && !present.includes(kind)) kind = 'all'; });

  let dlg = $state<HTMLDialogElement | null>(null);
  let title = $state('');
  let nkind = $state<(typeof LOOKS)[number]>('style');
  let photo = $state<string | null>(null);
  let err = $state<string | null>(null);
  let busy = $state(false);
  $effect(() => {
    if (!dlg) return;
    if (adding && !dlg.open) { dlg.showModal(); setTimeout(() => document.getElementById('lk-title')?.focus(), 40); }
    else if (!adding && dlg.open) dlg.close();
  });
  function onclosed() { err = null; title = ''; photo = null; if (adding) location.hash = 'dressing/looks'; }
  async function pick(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const f = el.files?.[0];
    el.value = '';
    if (!f) return;
    busy = true;
    try { photo = await shrinkCover(f); err = null; } catch (x) { err = x instanceof CoverError ? x.message : 'That picture could not be used.'; }
    finally { busy = false; }
  }
  function add(e: SubmitEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) { err = 'Write a title first.'; return; }
    try {
      const rec = app.store.create('look', { title: t.slice(0, 200), kind: nkind, ...(photo ? { photo } : {}) }, { label: 'Add a look' });
      title = ''; photo = null;
      location.hash = `dressing/look/${rec.id}`;
    } catch (x) { err = x instanceof Error ? x.message : 'This could not be added.'; }
  }
</script>

<header class="head">
  <h1>Dressing Room</h1>
  <button class="btn primary" onclick={() => (location.hash = 'dressing/looks/add')}>Add a look</button>
</header>
<DressingTabs current="looks" />

{#if all.length === 0}
  <p class="muted empty">No looks yet.</p>
{:else}
  {#if present.length > 1}
    <div class="chips" role="group" aria-label="Kind">
      <button class="pill" aria-pressed={kind === 'all'} onclick={() => (kind = 'all')}>All</button>
      {#each present as k (k)}<button class="pill" aria-pressed={kind === k} onclick={() => (kind = k)}>{LOOK_LABEL[k]}</button>{/each}
    </div>
  {/if}
  <ul class="grid" data-testid="looks-list">
    {#each rows as l (l.id)}
      <li>
        <a class="lcard" href={`#dressing/look/${l.id}`}>
          <span class="ph">{#if l.data.photo}<img src={l.data.photo} alt="" />{:else}<span class="blank" aria-hidden="true">{Array.from(l.data.title)[0]?.toUpperCase()}</span>{/if}</span>
          <span class="pt"><b>{l.data.title}</b><span class="muted small">{LOOK_LABEL[kindOf(l)]}</span></span>
        </a>
      </li>
    {/each}
  </ul>
{/if}

<dialog bind:this={dlg} aria-labelledby="lk-h" use:backdropClose onclose={onclosed}>
  <form class="dlg" onsubmit={add}>
    <div class="dhead sticky-head"><h2 id="lk-h">Add a look</h2><button type="button" class="btn" onclick={() => dlg?.close()}>Close</button></div>
    <div class="f"><label for="lk-title">Title</label><input id="lk-title" type="text" maxlength="200" autocomplete="off" bind:value={title} /></div>
    <div class="f"><label for="lk-kind">Kind</label><select id="lk-kind" bind:value={nkind}>{#each LOOKS as k (k)}<option value={k}>{LOOK_LABEL[k]}</option>{/each}</select></div>
    <div class="f">
      <span class="lab" id="lk-photo-l">Photo</span>
      <div class="row" role="group" aria-labelledby="lk-photo-l">
        {#if photo}<img class="thumb" src={photo} alt="" />{/if}
        <label class="btn" class:busy={busy}>{photo ? 'Change' : 'Choose a photo'}<input id="lk-photo" class="sr" type="file" accept="image/*" onchange={pick} /></label>
        {#if photo}<button type="button" class="linkbtn" onclick={() => (photo = null)}>Remove</button>{/if}
      </div>
    </div>
    {#if err}<p class="err" role="alert">{err}</p>{/if}
    <div><button class="btn primary" type="submit">Add</button></div>
  </form>
</dialog>

<style>
  .head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.4rem 1.2rem; margin-bottom: 0.8rem; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.2rem); margin: 0.2rem 0; }
  .empty { margin: 1.2rem 0; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.8rem; }
  .grid { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 10.5rem), 1fr)); gap: 0.8rem; }
  .grid li { display: grid; }
  .lcard { box-sizing: border-box; display: grid; grid-template-rows: auto 1fr; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); color: inherit; text-decoration: none; overflow: hidden; }
  .lcard:hover { border-color: var(--accent); }
  .lcard:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .ph { display: block; aspect-ratio: 4 / 5; background: var(--soft); overflow: hidden; }
  .ph img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .blank { display: grid; place-items: center; height: 100%; font-family: var(--display); font-size: 3rem; color: var(--muted); }
  .pt { display: grid; gap: 0.15rem; padding: 0.7rem 0.8rem 0.9rem; min-width: 0; align-content: start; overflow-wrap: anywhere; }
  .small { font-size: 0.9rem; }
  .dlg { display: grid; gap: 0.8rem; padding: 1.4rem; min-width: 0; }
  .dhead { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
  .dhead h2 { font-size: 1.5rem; margin: 0; }
  .f { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.25rem; min-width: 0; }
  .lab { font-weight: 600; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .thumb { width: 4.5rem; height: 5.5rem; object-fit: cover; border-radius: var(--r-ctl); }
  .busy { opacity: 0.6; }
  .err { margin: 0; font-weight: 600; color: var(--link); }
</style>
