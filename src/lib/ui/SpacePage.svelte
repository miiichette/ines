<script lang="ts">
  import { app } from '../app.svelte';
  import { euros, inkOn, isHex, itemStatus, parseCm, parsePrice, PROJECT_STATUS_LABEL, projectStatus, roomSpend, sizeText, spendText, choreEvery, choreState, choreText } from '../core/home';
  import { CoverError, PICTURE_OPTIONS, shrinkCover } from '../core/image';
  import { createAutosave } from './autosave';

  let { id, editing = false }: { id: string; editing?: boolean } = $props();
  type Any = { id: string; data: Record<string, any> };
  const rec = $derived.by(() => { app.tick; const r = app.store.get(id); return r && !r.deleted_at && r.type === 'space' ? r : null; });
  const d = $derived((rec?.data ?? {}) as Record<string, any>);
  const mine = (type: string) => { app.tick; return (app.store.list(type) as unknown as Any[]).filter((x) => x.data.space === id); };
  const projects = $derived(mine('homeproject').sort((a, b) => String(a.data.title).localeCompare(String(b.data.title))));
  const things = $derived(mine('homeitem').filter((x) => itemStatus(x.data) !== 'gone').sort((a, b) => String(a.data.name).localeCompare(String(b.data.name))));
  const images = $derived(mine('inspo'));
  const chores = $derived(mine('chore').sort((a, b) => String(a.data.title).localeCompare(String(b.data.title))));
  const allItems = $derived.by(() => { app.tick; return app.store.list('homeitem') as unknown as Any[]; });
  const colours = $derived(((d.colours ?? []) as { name: string; hex?: string | null }[]));
  const size = $derived(sizeText(d, 'Length'));
  const money = $derived(roomSpend(id, d.budget, allItems));
  const moneyText = $derived(spendText(money, d.budget));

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
    set({ name: v.slice(0, 120) });
  }
  function setCm(name: 'width' | 'length' | 'height') {
    return (e: Event) => {
      const el = e.currentTarget as HTMLInputElement;
      const n = parseCm(el.value);
      if (n === undefined) { err = 'Sizes are whole centimetres from 1 to 10000.'; el.value = d[name] == null ? '' : String(d[name]); return; }
      set({ [name]: n }); el.value = n == null ? '' : String(n);
    };
  }
  function setBudget(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const p = parsePrice(el.value);
    if (p === undefined) { err = 'Write the amount like 450 or 450,50.'; el.value = typeof d.budget === 'number' ? String(d.budget).replace('.', ',') : ''; return; }
    set({ budget: p }); el.value = p === null ? '' : String(p).replace('.', ',');
  }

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

  // colours: a name and a colour each; the list is saved whole.
  const saveColours = (next: { name: string; hex?: string | null }[], label: string | null = null) => set({ colours: next }, label);
  function addColour() { if (colours.length < 24) saveColours([...colours, { name: 'New colour', hex: '#c8b8a8' }], 'Add a colour'); }
  function setColour(i: number, patch: Partial<{ name: string; hex: string | null }>) {
    const cur = colours[i];
    if (!cur) return;
    if (patch.name !== undefined && !patch.name.trim()) return;
    saveColours(colours.map((c, k) => (k === i ? { ...c, ...patch, ...(patch.name !== undefined ? { name: patch.name.trim().slice(0, 60) } : {}) } : c)));
  }
  const dropColour = (i: number) => saveColours(colours.filter((_, k) => k !== i), 'Remove a colour');

  let confirmDel = $state(false);
  function del() {
    const name = String(d.name ?? '').slice(0, 60);
    app.store.remove(id);
    confirmDel = false;
    app.toast(`${name} moved to the recycle bin`, true);
    location.hash = 'home';
  }
  const startEdit = () => { location.hash = `home/room/${id}/edit`; };
  const doneEditing = () => { save.flushAll(); confirmDel = false; location.hash = `home/room/${id}`; };
</script>

<svelte:window onpagehide={save.flushAll} />

<div class="bar">
  <p class="back"><a href="#home">← Rooms</a></p>
  {#if rec}{#if editing}<button class="btn primary" onclick={doneEditing}>Done</button>{:else}<button class="btn" onclick={startEdit}>Edit</button>{/if}{/if}
</div>

{#if !rec}
  <p class="muted">This room is not here any more.</p>
{:else if editing}
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  <div class="edit">
    <div class="f"><label for="sp-name">Name</label><input id="sp-name" type="text" maxlength="120" autocomplete="off" value={d.name} onchange={setName} /></div>
    <div class="f">
      <span class="lab" id="sp-photo-l">Photo</span>
      <div class="row" role="group" aria-labelledby="sp-photo-l">
        {#if d.photo}<img class="thumb" src={d.photo} alt="" />{/if}
        <label class="btn" class:busy={photoBusy}>{d.photo ? 'Change' : 'Choose a photo'}<input id="sp-photo" class="sr" type="file" accept="image/*" onchange={pickPhoto} /></label>
        {#if d.photo}<button class="linkbtn" onclick={() => set({ photo: null }, 'Remove the photo')}>Remove</button>{/if}
      </div>
      {#if photoErr}<p class="err" role="alert">{photoErr}</p>{/if}
    </div>
    <div class="three">
      <div class="f"><label for="sp-w">Width (cm)</label><input id="sp-w" type="text" inputmode="numeric" autocomplete="off" value={d.width ?? ''} onchange={setCm('width')} /></div>
      <div class="f"><label for="sp-l">Length (cm)</label><input id="sp-l" type="text" inputmode="numeric" autocomplete="off" value={d.length ?? ''} onchange={setCm('length')} /></div>
      <div class="f"><label for="sp-h">Height (cm)</label><input id="sp-h" type="text" inputmode="numeric" autocomplete="off" value={d.height ?? ''} onchange={setCm('height')} /></div>
    </div>
    <div class="f"><label for="sp-budget">Budget (€)</label><input id="sp-budget" type="text" inputmode="decimal" autocomplete="off" value={typeof d.budget === 'number' ? String(d.budget).replace('.', ',') : ''} onchange={setBudget} /></div>
    <div class="f">
      <span class="lab" id="sp-col-l">Paint and colours</span>
      <ul class="cols" aria-labelledby="sp-col-l">
        {#each colours as c, i (i)}
          <li class="crow">
            <input class="sw" type="color" aria-label={`Colour of ${c.name}`} value={isHex(c.hex) ? c.hex : '#c8b8a8'} onchange={(e) => setColour(i, { hex: e.currentTarget.value })} />
            <input type="text" maxlength="60" autocomplete="off" aria-label={`Name of colour ${i + 1}`} value={c.name} onchange={(e) => { const v = e.currentTarget.value; if (!v.trim()) { e.currentTarget.value = c.name; return; } setColour(i, { name: v }); }} />
            <button class="linkbtn" onclick={() => dropColour(i)} aria-label={`Remove ${c.name}`}>Remove</button>
          </li>
        {/each}
      </ul>
      <div><button class="btn" onclick={addColour} disabled={colours.length >= 24}>Add a colour</button></div>
    </div>
    <div class="f"><label for="sp-mat">Materials</label><textarea id="sp-mat" rows="3" maxlength="2000" value={d.materials ?? ''} oninput={save.typed('materials', text('materials', 2000))} onchange={save.committed('materials', text('materials', 2000))}></textarea></div>
    <div class="f"><label for="sp-note">Placement ideas and notes</label><textarea id="sp-note" rows="5" maxlength="5000" value={d.note ?? ''} oninput={save.typed('note', text('note', 5000))} onchange={save.committed('note', text('note', 5000))}></textarea></div>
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
      {#if size}<p class="muted">{size}</p>{/if}
      {#if moneyText}<p class="muted" role="status">{moneyText}{money.unpriced ? `. ${money.unpriced} ${money.unpriced === 1 ? 'wish has' : 'wishes have'} no price` : ''}</p>{/if}
    </div>
  </header>

  {#if colours.length || d.materials?.trim()}
    <section class="card" aria-labelledby="sp-pal-h">
      <h2 id="sp-pal-h">Colours and materials</h2>
      {#if colours.length}
        <ul class="chipsw">
          {#each colours as c, i (i)}
            <li class="cs" style:background={isHex(c.hex) ? c.hex : 'var(--soft)'} style:color={isHex(c.hex) ? inkOn(c.hex) : 'var(--ink)'}>{c.name}</li>
          {/each}
        </ul>
      {/if}
      {#if d.materials?.trim()}<p class="prose">{d.materials}</p>{/if}
    </section>
  {/if}

  {#if d.note?.trim()}
    <section class="card" aria-labelledby="sp-note-h"><h2 id="sp-note-h">Placement ideas and notes</h2><p class="prose">{d.note}</p></section>
  {/if}

  <section class="card" aria-labelledby="sp-pr-h">
    <div class="sh"><h2 id="sp-pr-h">Projects</h2><a class="btn sm" href={`#home/projects/add/${id}`}>Add a project</a></div>
    {#if projects.length}
      <ul class="plain">{#each projects as p (p.id)}<li><a href={`#home/project/${p.id}`}>{p.data.title}</a> <span class="muted small">· {PROJECT_STATUS_LABEL[projectStatus(p.data)]}</span></li>{/each}</ul>
    {/if}
  </section>

  <section class="card" aria-labelledby="sp-th-h">
    <div class="sh"><h2 id="sp-th-h">Things</h2><a class="btn sm" href={`#home/things/add/${id}`}>Add a thing</a></div>
    {#if things.length}
      <ul class="plain">{#each things as t (t.id)}<li><a href={`#home/item/${t.id}`}>{t.data.name}</a>{#if itemStatus(t.data) === 'want'}{' '}<span class="muted small">· Want it</span>{/if}{#if typeof t.data.price === 'number'}{' '}<span class="muted small">· {euros(t.data.price)}</span>{/if}</li>{/each}</ul>
    {/if}
  </section>

  <section class="card" aria-labelledby="sp-bo-h">
    <div class="sh"><h2 id="sp-bo-h">Board</h2><a class="btn sm" href={`#home/boards/add/${id}`}>Add an image</a></div>
    {#if images.length}
      <ul class="shots">{#each images as im (im.id)}<li><a href={`#home/image/${im.id}`} aria-label={im.data.caption || 'Inspiration image'}><img src={im.data.photo} alt="" /></a></li>{/each}</ul>
    {/if}
  </section>

  <section class="card" aria-labelledby="sp-ch-h">
    <div class="sh"><h2 id="sp-ch-h">Care</h2><a class="btn sm" href={`#home/care/add/${id}`}>Add a chore</a></div>
    {#if chores.length}
      <ul class="plain">{#each chores as c (c.id)}<li>{c.data.title} <span class="muted small">· {choreEvery(c.data)} · {choreText(choreState(c.data, app.todayIso))}</span></li>{/each}</ul>
    {/if}
  </section>
{/if}

<style>
  .bar { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 0.8rem; }
  .back { margin: 0; }
  .back a { display: inline-flex; align-items: center; min-height: 44px; }
  .err { margin: 0 0 0.6rem; font-weight: 600; color: var(--link); }
  .ph { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.8rem; margin-bottom: 0.8rem; min-width: 0; }
  .hero { width: 100%; max-height: 18rem; aspect-ratio: 16 / 9; object-fit: cover; border-radius: var(--r-card); display: block; }
  h1 { font-size: clamp(2rem, 6vw, 3rem); margin: 0.2rem 0; overflow-wrap: anywhere; }
  .pn p { margin: 0; overflow-wrap: anywhere; }
  .card { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; margin-bottom: 1rem; min-width: 0; }
  .card h2 { font-size: 1.4rem; margin: 0; }
  .card p { margin: 0; overflow-wrap: anywhere; }
  .sh { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1rem; }
  .prose { white-space: pre-wrap; }
  .plain { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.3rem; }
  .plain li { overflow-wrap: anywhere; }
  .small { font-size: 0.9rem; }
  .chipsw { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .cs { padding: 0.45rem 0.8rem; border-radius: 999px; border: 1px solid var(--line); overflow-wrap: anywhere; max-width: 100%; }
  .shots { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 7.5rem), 1fr)); gap: 0.5rem; }
  .shots a { display: block; border-radius: var(--r-card); overflow: hidden; }
  .shots a:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .shots img { width: 100%; aspect-ratio: 1 / 1; object-fit: cover; display: block; }
  .edit { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; min-width: 0; }
  .f { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.25rem; min-width: 0; }
  .lab { font-weight: 600; }
  .three { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.6rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .thumb { width: 6rem; height: 4.5rem; object-fit: cover; border-radius: var(--r-card); }
  .busy { opacity: 0.6; }
  .cols { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; }
  .crow { display: grid; grid-template-columns: 3rem minmax(0, 1fr) auto; gap: 0.5rem; align-items: center; }
  .sw { width: 3rem; height: 44px; padding: 0.15rem; }
  textarea { width: 100%; }
  .del { margin-top: 0.5rem; min-width: 0; }
  .del :is(.btn, .linkbtn) { max-width: 100%; white-space: normal; text-align: left; overflow-wrap: anywhere; }
</style>
