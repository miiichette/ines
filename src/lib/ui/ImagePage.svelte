<script lang="ts">
  import { app } from '../app.svelte';
  import { dominantColours, inkOn, INSPO_KINDS, INSPO_LABEL, inspoKind } from '../core/home';
  import { CoverError, PICTURE_OPTIONS, shrinkCover } from '../core/image';
  import { safeUrl } from '../core/writing';
  import { createAutosave } from './autosave';

  let { id }: { id: string } = $props();
  type Rec = { id: string; deleted_at?: string | null; data: Record<string, any> };
  const rec = $derived.by(() => { app.tick; const r = app.store.get(id); return r && !r.deleted_at && r.type === 'inspo' ? r : null; });
  const d = $derived((rec?.data ?? {}) as Record<string, any>);
  const spaces = $derived.by(() => { app.tick; return (app.store.list('space') as unknown as Rec[]).slice().sort((a, b) => String(a.data.name).localeCompare(String(b.data.name))); });
  const projects = $derived.by(() => { app.tick; return (app.store.list('homeproject') as unknown as Rec[]).slice().sort((a, b) => String(a.data.title).localeCompare(String(b.data.title))); });
  const things = $derived.by(() => { app.tick; return (app.store.list('homeitem') as unknown as Rec[]).slice().sort((a, b) => String(a.data.name).localeCompare(String(b.data.name))); });
  const room = $derived(spaces.find((s) => s.id === d.space) ?? null);
  const roomColours = $derived(((room?.data.colours ?? []) as { name: string; hex?: string | null }[]));
  const link = $derived(safeUrl(String(d.link ?? '')));

  let err = $state<string | null>(null);
  function set(patch: Record<string, unknown>, label: string | null = null) {
    if (!rec) return;
    try { app.store.update(id, patch, label); err = null; } catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  }
  const save = createAutosave();
  $effect(() => () => save.flushAll());
  const text = (name: string, max: number) => (v: string) => set({ [name]: v.slice(0, max) });

  let photoBusy = $state(false);
  async function replace(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const f = el.files?.[0];
    el.value = '';
    if (!f) return;
    photoBusy = true;
    try { set({ photo: await shrinkCover(f, PICTURE_OPTIONS) }, 'Replace the picture'); picked = []; }
    catch (x) { err = x instanceof CoverError ? x.message : 'That picture could not be used.'; }
    finally { photoBusy = false; }
  }

  // colours are read in this browser only: the picture is drawn small on a hidden canvas and counted.
  let picked = $state<string[]>([]);
  let pickErr = $state<string | null>(null);
  function pickColours() {
    pickErr = null;
    const img = new Image();
    img.onload = () => {
      try {
        const w = 48, h = 48;
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error('no canvas');
        ctx.drawImage(img, 0, 0, w, h);
        picked = dominantColours(ctx.getImageData(0, 0, w, h).data, 5);
        if (!picked.length) pickErr = 'No colours found in this picture.';
      } catch { pickErr = 'The colours could not be read from this picture.'; }
    };
    img.onerror = () => { pickErr = 'The colours could not be read from this picture.'; };
    img.src = String(d.photo);
  }
  const inRoom = (hex: string) => roomColours.some((c) => (c.hex ?? '').toLowerCase() === hex.toLowerCase());
  function addToRoom(hex: string) {
    if (!room || inRoom(hex) || roomColours.length >= 24) return;
    try { app.store.update(room.id, { colours: [...roomColours, { name: hex, hex }] }, 'Add a colour'); app.toast(`${hex} added to ${String(room.data.name).slice(0, 40)}`, true); }
    catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  }

  let confirmDel = $state(false);
  function del() {
    app.store.remove(id);
    confirmDel = false;
    app.toast('Image moved to the recycle bin', true);
    location.hash = 'home/boards';
  }
</script>

<svelte:window onpagehide={save.flushAll} />

<div class="bar">
  <p class="back"><a href="#home/boards">← Boards</a></p>
</div>

{#if !rec}
  <p class="muted">This image is not here any more.</p>
{:else}
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  <img class="big" src={d.photo} alt={d.caption ? String(d.caption) : ''} />

  <div class="edit">
    <div class="f"><label for="im-cap">Caption</label><input id="im-cap" type="text" maxlength="500" autocomplete="off" value={d.caption ?? ''} oninput={save.typed('caption', text('caption', 500))} onchange={save.committed('caption', text('caption', 500))} /></div>
    <div class="two">
      <div class="f"><label for="im-kind">Kind</label><select id="im-kind" value={inspoKind(d)} onchange={(e) => set({ kind: e.currentTarget.value })}>{#each INSPO_KINDS as k (k)}<option value={k}>{INSPO_LABEL[k]}</option>{/each}</select></div>
      <div class="f"><label for="im-room">Room</label><select id="im-room" value={d.space ?? ''} onchange={(e) => set({ space: e.currentTarget.value || null })}><option value="">No room</option>{#each spaces as s (s.id)}<option value={s.id}>{s.data.name}</option>{/each}</select></div>
      <div class="f"><label for="im-proj">Project</label><select id="im-proj" value={d.project ?? ''} onchange={(e) => set({ project: e.currentTarget.value || null })}><option value="">No project</option>{#each projects as p (p.id)}<option value={p.id}>{p.data.title}</option>{/each}</select></div>
      <div class="f"><label for="im-item">Thing</label><select id="im-item" value={d.item ?? ''} onchange={(e) => set({ item: e.currentTarget.value || null })}><option value="">No thing</option>{#each things as t (t.id)}<option value={t.id}>{t.data.name}</option>{/each}</select></div>
    </div>
    <div class="f"><label for="im-link">Link</label><input id="im-link" type="text" inputmode="url" maxlength="2000" autocomplete="off" value={d.link ?? ''} onchange={save.committed('link', text('link', 2000))} /></div>
    {#if link}<p class="lk"><a href={link} target="_blank" rel="noopener noreferrer">Open the page</a></p>{/if}

    <div class="f">
      <span class="lab" id="im-col-l">Colours</span>
      <div class="row" role="group" aria-labelledby="im-col-l">
        <button class="btn" onclick={pickColours}>Pick colours</button>
        {#each picked as hex (hex)}
          <button class="sw" style:background={hex} style:color={inkOn(hex)} disabled={!room || inRoom(hex) || roomColours.length >= 24} aria-label={room ? (inRoom(hex) ? `${hex} is already in ${room.data.name}` : `Add ${hex} to ${room.data.name}`) : `${hex}, choose a room to keep it`} onclick={() => addToRoom(hex)}>{hex}</button>
        {/each}
      </div>
      {#if pickErr}<p class="err" role="alert">{pickErr}</p>{/if}
    </div>

    <div class="row">
      <label class="btn" class:busy={photoBusy}>Replace picture<input id="im-replace" class="sr" type="file" accept="image/*" onchange={replace} /></label>
    </div>
    <div class="row del">
      {#if confirmDel}
        <button class="btn danger" onclick={del}>Yes, move to the recycle bin</button>
        <button class="btn" onclick={() => (confirmDel = false)}>Keep</button>
      {:else}
        <button class="linkbtn" onclick={() => (confirmDel = true)}>Delete this image…</button>
      {/if}
    </div>
  </div>
{/if}

<style>
  .bar { margin-bottom: 0.8rem; }
  .back { margin: 0; }
  .back a { display: inline-flex; align-items: center; min-height: 44px; }
  .err { margin: 0 0 0.6rem; font-weight: 600; color: var(--link); }
  .big { width: 100%; max-height: 28rem; object-fit: contain; border-radius: var(--r-card); background: var(--soft); display: block; margin-bottom: 1rem; }
  .edit { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; min-width: 0; }
  .f { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.25rem; min-width: 0; }
  .lab { font-weight: 600; }
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr)); gap: 0.8rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .lk { margin: 0; }
  .sw { min-height: 44px; min-width: 44px; padding: 0 0.8rem; border: 1px solid var(--line); border-radius: 999px; font: inherit; cursor: pointer; }
  .sw:disabled { opacity: 0.55; cursor: default; }
  .sw:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .busy { opacity: 0.6; }
  .del { margin-top: 0.5rem; min-width: 0; }
  .del :is(.btn, .linkbtn) { max-width: 100%; white-space: normal; text-align: left; overflow-wrap: anywhere; }
</style>
