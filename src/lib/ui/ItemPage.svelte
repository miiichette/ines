<script lang="ts">
  import { app } from '../app.svelte';
  import { euros, ITEM_STATUS, ITEM_STATUS_LABEL, itemStatus, parseCm, parsePrice, sizeText, type ItemStatus } from '../core/home';
  import { CoverError, PICTURE_OPTIONS, shrinkCover } from '../core/image';
  import { dateFr } from '../core/library';
  import { safeUrl } from '../core/writing';
  import { createAutosave } from './autosave';

  let { id, editing = false }: { id: string; editing?: boolean } = $props();
  type Rec = { id: string; deleted_at?: string | null; data: Record<string, any> };
  const rec = $derived.by(() => { app.tick; const r = app.store.get(id); return r && !r.deleted_at && r.type === 'homeitem' ? r : null; });
  const d = $derived((rec?.data ?? {}) as Record<string, any>);
  const spaces = $derived.by(() => { app.tick; return (app.store.list('space') as unknown as Rec[]).slice().sort((a, b) => String(a.data.name).localeCompare(String(b.data.name))); });
  const projects = $derived.by(() => { app.tick; return (app.store.list('homeproject') as unknown as Rec[]).slice().sort((a, b) => String(a.data.title).localeCompare(String(b.data.title))); });
  const images = $derived.by(() => { app.tick; return (app.store.list('inspo') as unknown as Rec[]).filter((i) => i.data.item === id); });
  const room = $derived(spaces.find((s) => s.id === d.space) ?? null);
  const project = $derived(projects.find((p) => p.id === d.project) ?? null);
  const status = $derived(itemStatus(d));
  const link = $derived(safeUrl(String(d.link ?? '')));
  const size = $derived(sizeText(d));

  let err = $state<string | null>(null);
  function set(patch: Record<string, unknown>, label: string | null = null) {
    if (!rec) return;
    try { app.store.update(id, patch, label); err = null; } catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  }
  const save = createAutosave();
  $effect(() => () => save.flushAll());
  const text = (name: string, max: number) => (v: string) => set({ [name]: v.slice(0, max) });

  function setName(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const v = el.value.trim();
    if (!v) { el.value = d.name; return; }
    set({ name: v.slice(0, 200) });
  }
  function setCm(name: 'width' | 'depth' | 'height') {
    return (e: Event) => {
      const el = e.currentTarget as HTMLInputElement;
      const n = parseCm(el.value);
      if (n === undefined) { err = 'Sizes are whole centimetres from 1 to 10000.'; el.value = d[name] == null ? '' : String(d[name]); return; }
      set({ [name]: n }); el.value = n == null ? '' : String(n);
    };
  }
  function setPrice(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const p = parsePrice(el.value);
    if (p === undefined) { err = 'Write the price like 12,50.'; el.value = typeof d.price === 'number' ? String(d.price).replace('.', ',') : ''; return; }
    set({ price: p }); el.value = p === null ? '' : String(p).replace('.', ',');
  }
  function setStatus(s: ItemStatus) {
    if (s === status) return;
    set({ status: s, ...(s === 'have' && !d.got_on ? { got_on: app.todayIso } : {}) }, s === 'have' ? 'Got it' : s === 'want' ? 'Move to the wishes' : 'Mark as gone');
  }
  function gotIt() { setStatus('have'); if (!err) app.toast(`${String(d.name).slice(0, 60)} is yours`, true); }

  let photoErr = $state<string | null>(null);
  let photoBusy = $state(false);
  async function pickPhoto(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const f = el.files?.[0];
    el.value = '';
    if (!f) return;
    photoBusy = true;
    try { set({ photo: await shrinkCover(f, PICTURE_OPTIONS) }, 'Change the photo'); photoErr = null; }
    catch (x) { photoErr = x instanceof CoverError ? x.message : 'That picture could not be used.'; }
    finally { photoBusy = false; }
  }

  let confirmDel = $state(false);
  function del() {
    const name = String(d.name ?? '').slice(0, 60);
    app.store.remove(id);
    confirmDel = false;
    app.toast(`${name} moved to the recycle bin`, true);
    location.hash = 'home/things';
  }
  const startEdit = () => { location.hash = `home/item/${id}/edit`; };
  const doneEditing = () => { save.flushAll(); confirmDel = false; location.hash = `home/item/${id}`; };
  const sub = $derived([room?.data.name, status === 'have' ? '' : ITEM_STATUS_LABEL[status]].filter(Boolean).join(' · '));
</script>

<svelte:window onpagehide={save.flushAll} />

<div class="bar">
  <p class="back"><a href="#home/things">← Things</a></p>
  {#if rec}{#if editing}<button class="btn primary" onclick={doneEditing}>Done</button>{:else}<button class="btn" onclick={startEdit}>Edit</button>{/if}{/if}
</div>

{#if !rec}
  <p class="muted">This thing is not here any more.</p>
{:else if editing}
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  <div class="edit">
    <div class="f"><label for="it-name">Name</label><input id="it-name" type="text" maxlength="200" autocomplete="off" value={d.name} onchange={setName} /></div>
    <div class="f"><span class="lab" id="it-st-l">Do you have it?</span>
      <div class="chips" role="group" aria-labelledby="it-st-l">{#each ITEM_STATUS as s (s)}<button class="pill" aria-pressed={status === s} onclick={() => setStatus(s)}>{ITEM_STATUS_LABEL[s]}</button>{/each}</div>
    </div>
    <div class="two">
      <div class="f"><label for="it-room">Room</label><select id="it-room" value={d.space ?? ''} onchange={(e) => set({ space: e.currentTarget.value || null })}><option value="">No room</option>{#each spaces as s (s.id)}<option value={s.id}>{s.data.name}</option>{/each}</select></div>
      <div class="f"><label for="it-proj">Project</label><select id="it-proj" value={d.project ?? ''} onchange={(e) => set({ project: e.currentTarget.value || null })}><option value="">No project</option>{#each projects as p (p.id)}<option value={p.id}>{p.data.title}</option>{/each}</select></div>
    </div>
    <div class="f">
      <span class="lab" id="it-photo-l">Photo</span>
      <div class="row" role="group" aria-labelledby="it-photo-l">
        {#if d.photo}<img class="thumb" src={d.photo} alt="" />{/if}
        <label class="btn" class:busy={photoBusy}>{d.photo ? 'Change' : 'Choose a photo'}<input id="it-photo" class="sr" type="file" accept="image/*" onchange={pickPhoto} /></label>
        {#if d.photo}<button class="linkbtn" onclick={() => set({ photo: null }, 'Remove the photo')}>Remove</button>{/if}
      </div>
      {#if photoErr}<p class="err" role="alert">{photoErr}</p>{/if}
    </div>
    <div class="three">
      <div class="f"><label for="it-w">Width (cm)</label><input id="it-w" type="text" inputmode="numeric" autocomplete="off" value={d.width ?? ''} onchange={setCm('width')} /></div>
      <div class="f"><label for="it-d">Depth (cm)</label><input id="it-d" type="text" inputmode="numeric" autocomplete="off" value={d.depth ?? ''} onchange={setCm('depth')} /></div>
      <div class="f"><label for="it-h">Height (cm)</label><input id="it-h" type="text" inputmode="numeric" autocomplete="off" value={d.height ?? ''} onchange={setCm('height')} /></div>
    </div>
    <div class="two">
      <div class="f"><label for="it-mat">Material</label><input id="it-mat" type="text" maxlength="200" autocomplete="off" value={d.material ?? ''} oninput={save.typed('material', text('material', 200))} onchange={save.committed('material', text('material', 200))} /></div>
      <div class="f"><label for="it-col">Colour</label><input id="it-col" type="text" maxlength="100" autocomplete="off" value={d.colour ?? ''} oninput={save.typed('colour', text('colour', 100))} onchange={save.committed('colour', text('colour', 100))} /></div>
    </div>
    <div class="two">
      <div class="f"><label for="it-price">Price (€)</label><input id="it-price" type="text" inputmode="decimal" autocomplete="off" value={typeof d.price === 'number' ? String(d.price).replace('.', ',') : ''} onchange={setPrice} /></div>
      <div class="f"><label for="it-got">Got it on</label><input id="it-got" type="date" value={d.got_on ?? ''} onchange={(e) => set({ got_on: e.currentTarget.value || null })} /></div>
    </div>
    <div class="f"><label for="it-link">Link</label><input id="it-link" type="text" inputmode="url" maxlength="2000" autocomplete="off" value={d.link ?? ''} onchange={save.committed('link', text('link', 2000))} /></div>
    <div class="f"><label for="it-note">Notes</label><textarea id="it-note" rows="5" maxlength="2000" value={d.note ?? ''} oninput={save.typed('note', text('note', 2000))} onchange={save.committed('note', text('note', 2000))}></textarea></div>
    <div class="row del">
      {#if confirmDel}
        <button class="btn danger" onclick={del}>Yes, move to the recycle bin</button>
        <button class="btn" onclick={() => (confirmDel = false)}>Keep</button>
      {:else}
        <button class="linkbtn" onclick={() => (confirmDel = true)}>Delete {d.name}…</button>
      {/if}
    </div>
  </div>
{:else}
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  <header class="ph">
    {#if d.photo}<img class="hero" src={d.photo} alt="" />{/if}
    <div class="pn">
      <h1>{d.name}</h1>
      {#if sub}<p class="muted">{sub}</p>{/if}
    </div>
  </header>

  {#if status === 'want'}<div class="row quick"><button class="btn" onclick={gotIt}>Got it</button></div>{/if}

  {#if size || d.material || d.colour || typeof d.price === 'number' || d.got_on || project || link}
    <section class="card" aria-labelledby="it-f-h">
      <h2 id="it-f-h">Details</h2>
      <dl class="facts">
        {#if room}<dt>Room</dt><dd><a href={`#home/room/${room.id}`}>{room.data.name}</a></dd>{/if}
        {#if project}<dt>Project</dt><dd><a href={`#home/project/${project.id}`}>{project.data.title}</a></dd>{/if}
        {#if size}<dt>Size</dt><dd>{size}</dd>{/if}
        {#if d.material}<dt>Material</dt><dd>{d.material}</dd>{/if}
        {#if d.colour}<dt>Colour</dt><dd>{d.colour}</dd>{/if}
        {#if typeof d.price === 'number'}<dt>Price</dt><dd>{euros(d.price)}</dd>{/if}
        {#if d.got_on}<dt>Got it</dt><dd>{dateFr(d.got_on)}</dd>{/if}
        {#if link}<dt>Link</dt><dd><a href={link} target="_blank" rel="noopener noreferrer">Open the page</a></dd>{/if}
      </dl>
    </section>
  {/if}

  {#if images.length}
    <section class="card" aria-labelledby="it-im-h">
      <h2 id="it-im-h">Inspiration</h2>
      <ul class="shots">{#each images as im (im.id)}<li><a href={`#home/image/${im.id}`} aria-label={im.data.caption || 'Inspiration image'}><img src={im.data.photo} alt="" /></a></li>{/each}</ul>
    </section>
  {/if}

  {#if d.note?.trim()}
    <section class="card" aria-labelledby="it-n-h"><h2 id="it-n-h">Notes</h2><p class="prose">{d.note}</p></section>
  {/if}
{/if}

<style>
  .bar { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 0.8rem; }
  .back { margin: 0; }
  .back a { display: inline-flex; align-items: center; min-height: 44px; }
  .err { margin: 0 0 0.6rem; font-weight: 600; color: var(--link); }
  .ph { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.8rem; margin-bottom: 0.8rem; min-width: 0; }
  .hero { width: min(100%, 16rem); aspect-ratio: 1 / 1; object-fit: cover; border-radius: var(--r-card); display: block; }
  h1 { font-size: clamp(2rem, 6vw, 3rem); margin: 0.2rem 0; overflow-wrap: anywhere; }
  .pn p { margin: 0; overflow-wrap: anywhere; }
  .quick { margin-bottom: 1rem; }
  .card { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; margin-bottom: 1rem; min-width: 0; }
  .card h2 { font-size: 1.4rem; margin: 0; }
  .card p { margin: 0; overflow-wrap: anywhere; }
  .prose { white-space: pre-wrap; }
  .facts { display: grid; grid-template-columns: minmax(7rem, max-content) minmax(0, 1fr); gap: 0.5rem 1.2rem; margin: 0; }
  .facts dt { color: var(--muted); }
  .facts dd { margin: 0; overflow-wrap: anywhere; }
  @media (max-width: 560px) { .facts { grid-template-columns: minmax(0, 1fr); gap: 0.1rem; } .facts dd { margin-bottom: 0.5rem; } }
  .shots { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 7.5rem), 1fr)); gap: 0.5rem; }
  .shots a { display: block; border-radius: var(--r-card); overflow: hidden; }
  .shots a:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .shots img { width: 100%; aspect-ratio: 1 / 1; object-fit: cover; display: block; }
  .edit { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; min-width: 0; }
  .f { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.25rem; min-width: 0; }
  .lab { font-weight: 600; }
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr)); gap: 0.8rem; }
  .three { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.6rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .thumb { width: 4.5rem; height: 4.5rem; object-fit: cover; border-radius: var(--r-ctl); }
  .busy { opacity: 0.6; }
  textarea { width: 100%; }
  .del { margin-top: 0.5rem; min-width: 0; }
  .del :is(.btn, .linkbtn) { max-width: 100%; white-space: normal; text-align: left; overflow-wrap: anywhere; }
</style>
