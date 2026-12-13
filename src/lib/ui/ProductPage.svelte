<script lang="ts">
  import { app } from '../app.svelte';
  import { CATEGORIES, CATEGORY_LABEL, categoryOf, dueState, dueText, euros, inRoutines, parsePrice, similarOwned, statusOf, type ProductLike, type RoutineLike } from '../core/beauty';
  import { CoverError, shrinkCover } from '../core/image';
  import { dateFr } from '../core/library';
  import { safeUrl } from '../core/writing';
  import { createAutosave } from './autosave';

  let { id, editing = false }: { id: string; editing?: boolean } = $props();
  type Row<T> = { id: string; data: T & Record<string, any> };
  const rec = $derived.by(() => { app.tick; const r = app.store.get(id); return r && !r.deleted_at && r.type === 'product' ? r : null; });
  const d = $derived((rec?.data ?? {}) as Record<string, any>);
  const all = $derived.by(() => { app.tick; return app.store.list('product') as unknown as Row<ProductLike>[]; });
  const routines = $derived.by(() => { app.tick; return app.store.list('routine') as unknown as Row<RoutineLike>[]; });
  const status = $derived(statusOf(d));
  const types = $derived([...new Set(all.map((p) => (p.data.type ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)));
  const usedIn = $derived(inRoutines(id, routines));
  const have = $derived(status === 'wish' ? similarOwned(d as ProductLike, all) : []);
  const due = $derived(dueState(d as ProductLike, app.todayIso));
  const link = $derived(safeUrl(String(d.link ?? '')));
  const STATUS_LABEL = { owned: 'On the shelf', wish: 'Wishlist', finished: 'Used up' } as const;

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
  function setDate(name: 'opened' | 'expires') { return (e: Event) => set({ [name]: (e.currentTarget as HTMLInputElement).value || null }); }
  function setPao(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const raw = el.value.trim();
    if (!raw) { set({ pao: null }); return; }
    const n = Math.round(Number(raw.replace(',', '.')));
    if (!Number.isFinite(n) || n < 1 || n > 120) { err = 'Months: a number from 1 to 120.'; el.value = d.pao == null ? '' : String(d.pao); return; }
    set({ pao: n }); el.value = String(n);
  }
  function setPrice(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const p = parsePrice(el.value);
    if (p === undefined) { err = 'Write the price like 12,50.'; el.value = typeof d.price === 'number' ? String(d.price).replace('.', ',') : ''; return; }
    set({ price: p }); el.value = p === null ? '' : String(p).replace('.', ',');
  }
  function setStatus(s: 'owned' | 'wish' | 'finished') {
    if (s === status) return;
    set({ status: s, finished_on: s === 'finished' ? app.todayIso : null }, s === 'finished' ? 'Used up' : s === 'wish' ? 'Move to the wishlist' : 'Move to the shelf');
  }
  const quick = (s: 'owned' | 'wish' | 'finished', msg: string) => { setStatus(s); if (!err) app.toast(msg, true); };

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
    const name = String(d.name ?? '').slice(0, 60);
    app.store.remove(id);
    confirmDel = false;
    app.toast(`${name} moved to the recycle bin`, true);
    location.hash = status === 'wish' ? 'dressing/wishlist' : 'dressing/shelf';
  }
  const back = $derived(status === 'wish' ? 'dressing/wishlist' : 'dressing/shelf');
  const startEdit = () => { location.hash = `dressing/product/${id}/edit`; };
  const doneEditing = () => { save.flushAll(); confirmDel = false; location.hash = `dressing/product/${id}`; };
  const sub = $derived([d.brand, CATEGORY_LABEL[categoryOf(d)], d.type].filter(Boolean).join(' · '));
</script>

<svelte:window onpagehide={save.flushAll} />

<div class="bar">
  <p class="back"><a href={`#${back}`}>← {status === 'wish' ? 'Wishlist' : 'Shelf'}</a></p>
  {#if rec}{#if editing}<button class="btn primary" onclick={doneEditing}>Done</button>{:else}<button class="btn" onclick={startEdit}>Edit</button>{/if}{/if}
</div>

{#if !rec}
  <p class="muted">This product is not here any more.</p>
{:else if editing}
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  <div class="edit">
    <div class="f"><label for="pp-name">Name</label><input id="pp-name" type="text" maxlength="200" autocomplete="off" value={d.name} onchange={setName} /></div>
    <div class="two">
      <div class="f"><label for="pp-brand">Brand</label><input id="pp-brand" type="text" maxlength="120" autocomplete="off" value={d.brand ?? ''} oninput={save.typed('brand', text('brand', 120))} onchange={save.committed('brand', text('brand', 120))} /></div>
      <div class="f"><label for="pp-cat">Category</label><select id="pp-cat" value={categoryOf(d)} onchange={(e) => set({ category: e.currentTarget.value })}>{#each CATEGORIES as c (c)}<option value={c}>{CATEGORY_LABEL[c]}</option>{/each}</select></div>
    </div>
    <div class="f"><label for="pp-type">Kind of product</label>
      <input id="pp-type" type="text" list="pp-types" maxlength="60" autocomplete="off" placeholder="cleanser, serum, shampoo" value={d.type ?? ''} oninput={save.typed('type', text('type', 60))} onchange={save.committed('type', text('type', 60))} />
      <datalist id="pp-types">{#each types as t (t)}<option value={t}></option>{/each}</datalist>
    </div>
    <div class="f"><span class="lab" id="pp-st-l">Where it is</span>
      <div class="chips" role="group" aria-labelledby="pp-st-l">
        {#each ['owned', 'wish', 'finished'] as s (s)}<button class="pill" aria-pressed={status === s} onclick={() => setStatus(s as 'owned' | 'wish' | 'finished')}>{STATUS_LABEL[s as 'owned' | 'wish' | 'finished']}</button>{/each}
      </div>
    </div>
    <div class="f">
      <span class="lab" id="pp-photo-l">Photo</span>
      <div class="row" role="group" aria-labelledby="pp-photo-l">
        {#if d.photo}<img class="thumb" src={d.photo} alt="" />{/if}
        <label class="btn" class:busy={photoBusy}>{d.photo ? 'Change' : 'Choose a photo'}<input id="pp-photo" class="sr" type="file" accept="image/*" onchange={pickPhoto} /></label>
        {#if d.photo}<button class="linkbtn" onclick={() => set({ photo: null }, 'Remove the photo')}>Remove</button>{/if}
      </div>
      {#if photoErr}<p class="err" role="alert">{photoErr}</p>{/if}
    </div>
    <div class="two">
      <div class="f"><label for="pp-opened">Opened on</label><input id="pp-opened" type="date" value={d.opened ?? ''} onchange={setDate('opened')} /></div>
      <div class="f"><label for="pp-pao">Months after opening</label><input id="pp-pao" type="text" inputmode="numeric" autocomplete="off" value={d.pao ?? ''} onchange={setPao} /></div>
      <div class="f"><label for="pp-exp">Printed expiry date</label><input id="pp-exp" type="date" value={d.expires ?? ''} onchange={setDate('expires')} /></div>
      <div class="f"><label for="pp-price">Price (€)</label><input id="pp-price" type="text" inputmode="decimal" autocomplete="off" value={typeof d.price === 'number' ? String(d.price).replace('.', ',') : ''} onchange={setPrice} /></div>
    </div>
    <div class="row fr">
      <label class="chk"><input type="checkbox" checked={!!d.favourite} onchange={(e) => set({ favourite: e.currentTarget.checked })} /> Favourite</label>
      <div class="f rate"><label for="pp-stars">Rating</label><select id="pp-stars" value={d.stars ?? ''} onchange={(e) => set({ stars: e.currentTarget.value ? Number(e.currentTarget.value) : null })}><option value="">None</option>{#each [1, 2, 3, 4, 5] as n (n)}<option value={n}>{n} of 5</option>{/each}</select></div>
    </div>
    {#if categoryOf(d) === 'perfume'}
      <div class="f"><label for="pp-scent">Notes in the scent</label><input id="pp-scent" type="text" maxlength="500" autocomplete="off" value={d.scent ?? ''} oninput={save.typed('scent', text('scent', 500))} onchange={save.committed('scent', text('scent', 500))} /></div>
    {/if}
    <div class="f"><label for="pp-link">Link</label><input id="pp-link" type="text" inputmode="url" maxlength="2000" autocomplete="off" value={d.link ?? ''} onchange={save.committed('link', text('link', 2000))} /></div>
    <div class="f"><label for="pp-notes">Review and notes</label><textarea id="pp-notes" rows="5" maxlength="5000" value={d.notes ?? ''} oninput={save.typed('notes', text('notes', 5000))} onchange={save.committed('notes', text('notes', 5000))}></textarea></div>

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
      <h1>{d.name}{#if d.favourite}<span class="fav" aria-hidden="true"> ★</span><span class="sr"> Favourite</span>{/if}</h1>
      <p class="muted">{sub}</p>
      <p class="muted">{STATUS_LABEL[status]}{status === 'finished' && d.finished_on ? `, ${dateFr(d.finished_on)}` : ''}</p>
    </div>
  </header>

  {#if due}<p class="dueline" class:warn={due.state !== 'later'} role="status">{dueText(due)}</p>{/if}

  <div class="row quick">
    {#if status === 'owned'}
      {#if !d.opened}<button class="btn" onclick={() => set({ opened: app.todayIso }, 'Opened today')}>Opened today</button>{/if}
      <button class="btn" onclick={() => quick('finished', `${d.name} is used up`)}>Used up</button>
    {:else if status === 'wish'}
      <button class="btn" onclick={() => quick('owned', `${d.name} is on the shelf`)}>Got it</button>
    {:else}
      <button class="btn" onclick={() => quick('wish', `${d.name} is on the wishlist`)}>Buy again</button>
    {/if}
  </div>

  {#if have.length}
    <section class="card" aria-labelledby="pp-have-h" data-testid="already-own">
      <h2 id="pp-have-h">You already have</h2>
      <ul class="plain">{#each have as h (h.id)}<li><a href={`#dressing/product/${h.id}`}>{h.data.name}</a>{#if h.data.brand}{' '}<span class="muted small">· {h.data.brand}</span>{/if}</li>{/each}</ul>
    </section>
  {/if}

  {#if d.opened || d.pao || d.expires || d.stars || d.scent || typeof d.price === 'number' || link || usedIn.length}
    <section class="card" aria-labelledby="pp-facts-h">
      <h2 id="pp-facts-h">Details</h2>
      <dl class="facts">
        {#if d.opened}<dt>Opened</dt><dd>{dateFr(d.opened)}</dd>{/if}
        {#if d.pao}<dt>Months after opening</dt><dd>{d.pao}</dd>{/if}
        {#if d.expires}<dt>Printed expiry</dt><dd>{dateFr(d.expires)}</dd>{/if}
        {#if d.stars}<dt>Rating</dt><dd>{d.stars} of 5</dd>{/if}
        {#if d.scent}<dt>Notes in the scent</dt><dd>{d.scent}</dd>{/if}
        {#if typeof d.price === 'number'}<dt>Price</dt><dd>{euros(d.price)}</dd>{/if}
        {#if usedIn.length}<dt>Used in</dt><dd>{#each usedIn as r, i (r.id)}{i ? ', ' : ''}<a href={`#dressing/routine/${r.id}`}>{r.data.name}</a>{/each}</dd>{/if}
        {#if link}<dt>Link</dt><dd><a href={link} target="_blank" rel="noopener noreferrer">Open the page</a></dd>{/if}
      </dl>
    </section>
  {/if}

  {#if d.notes?.trim()}
    <section class="card" aria-labelledby="pp-notes-h"><h2 id="pp-notes-h">Review and notes</h2><p class="prose">{d.notes}</p></section>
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
  .fav { color: var(--accent); }
  .dueline { margin: 0 0 0.8rem; font-weight: 600; }
  .dueline.warn { color: var(--link); }
  .quick { margin-bottom: 1rem; }
  .card { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; margin-bottom: 1rem; min-width: 0; }
  .card h2 { font-size: 1.4rem; margin: 0; }
  .card p { margin: 0; overflow-wrap: anywhere; }
  .prose { white-space: pre-wrap; }
  .plain { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.3rem; }
  .plain li { overflow-wrap: anywhere; }
  .facts { display: grid; grid-template-columns: minmax(7rem, max-content) minmax(0, 1fr); gap: 0.5rem 1.2rem; margin: 0; }
  .facts dt { color: var(--muted); }
  .facts dd { margin: 0; overflow-wrap: anywhere; }
  @media (max-width: 560px) { .facts { grid-template-columns: minmax(0, 1fr); gap: 0.1rem; } .facts dd { margin-bottom: 0.5rem; } }
  .small { font-size: 0.9rem; }
  .edit { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; min-width: 0; }
  .f { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.25rem; min-width: 0; }
  .lab { font-weight: 600; }
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr)); gap: 0.8rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .rate { min-width: 9rem; }
  .fr { align-items: flex-end; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .chk { display: inline-flex; align-items: center; gap: 0.6rem; min-height: 44px; }
  .chk input { width: 1.25rem; height: 1.25rem; accent-color: var(--accent); }
  .thumb { width: 4.5rem; height: 4.5rem; object-fit: cover; border-radius: var(--r-ctl); }
  .busy { opacity: 0.6; }
  textarea { width: 100%; }
  .del { margin-top: 0.5rem; min-width: 0; }
  .del :is(.btn, .linkbtn) { max-width: 100%; white-space: normal; text-align: left; overflow-wrap: anywhere; }
</style>
