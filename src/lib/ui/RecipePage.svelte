<script lang="ts">
  import { app } from '../app.svelte';
  import { CATEGORIES, EFFORT_LABEL, SLOTS, SLOT_LABEL, effortOf, formatIngredient, minutesText, parseIngredients, totalMinutes, type Ingredient, type Slot } from '../core/kitchen';
  import { CoverError, shrinkCover } from '../core/image';
  import { dateFr } from '../core/library';
  import { safeUrl } from '../core/writing';

  let { id, editing = false }: { id: string; editing?: boolean } = $props();

  const rec = $derived.by(() => { app.tick; const r = app.store.get(id); return r && !r.deleted_at && r.type === 'recipe' ? r : null; });
  const d = $derived((rec?.data ?? {}) as Record<string, any>);
  const used = $derived.by(() => { app.tick; return (app.store.list('meal') as any[]).filter((m) => m.data.recipe === id).length; });
  const allCats = $derived.by(() => {
    app.tick;
    const inUse = (app.store.list('recipe') as any[]).map((r) => String(r.data.category ?? '').trim()).filter(Boolean);
    return [...new Set([...CATEGORIES, ...inUse])];
  });

  let err = $state<string | null>(null);
  function set(patch: Record<string, unknown>, label: string | null = null) {
    if (!rec) return;
    try { app.store.update(id, patch, label); err = null; } catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  }

  // ---- text is saved while she types, and at once when she leaves the box ----
  type Pending = { v: string; run: (v: string) => void; timer: ReturnType<typeof setTimeout> | null };
  const pend = new Map<string, Pending>();
  function flush(key: string) { const p = pend.get(key); if (!p) return; pend.delete(key); if (p.timer) clearTimeout(p.timer); p.run(p.v); }
  function flushAll() { for (const k of [...pend.keys()]) flush(k); }
  const valueOf = (e: Event) => (e.currentTarget as HTMLInputElement | HTMLTextAreaElement).value;
  function typed(key: string, run: (v: string) => void) {
    return (e: Event) => { const old = pend.get(key); if (old?.timer) clearTimeout(old.timer); pend.set(key, { v: valueOf(e), run, timer: setTimeout(() => flush(key), 700) }); };
  }
  function committed(key: string, run: (v: string) => void) {
    return (e: Event) => { const old = pend.get(key); if (old?.timer) clearTimeout(old.timer); pend.set(key, { v: valueOf(e), run, timer: null }); flush(key); };
  }
  $effect(() => () => flushAll());

  const text = (name: string, max: number) => (v: string) => set({ [name]: v.slice(0, max) });
  function setTitle(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const v = el.value.trim();
    if (!v) { el.value = d.title; return; } // a title is never empty
    set({ title: v.slice(0, 200) });
  }
  function setNum(name: 'servings' | 'prep' | 'cook', min: number, max: number) {
    return (e: Event) => {
      const el = e.currentTarget as HTMLInputElement;
      const raw = el.value.trim();
      if (!raw) { set({ [name]: null }); return; }
      const n = Math.round(Number(raw.replace(',', '.')));
      if (!Number.isFinite(n) || n < min || n > max) { err = `Use a number from ${min} to ${max}.`; el.value = d[name] == null ? '' : String(d[name]); return; }
      set({ [name]: n });
      el.value = String(n);
    };
  }

  // ---- ingredients: one line each, written the way she would say them ----
  const ingText = $derived((d.ingredients ?? []).map((i: Ingredient) => formatIngredient(i)).join('\n'));
  function setIngredients(v: string) { set({ ingredients: parseIngredients(v) }); }

  // ---- the photo, shrunk here before it is saved ----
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

  // ---- reading: scale the amounts to the servings she wants ----
  let want = $state<number | null>(null);
  const base = $derived<number>(d.servings ?? 0);
  const shown = $derived(want ?? base);
  const scale = $derived(base > 0 && shown > 0 ? shown / base : 1);
  const steps = $derived(String(d.steps ?? '').split('\n').map((s) => s.trim()).filter(Boolean));
  const link = $derived(safeUrl(String(d.link ?? '')));
  const mins = $derived(totalMinutes(d as any));
  const meta = $derived([d.category, minutesText(mins), d.effort ? EFFORT_LABEL[effortOf(d)] : '', d.servings ? `Serves ${d.servings}` : ''].filter(Boolean).join(' · '));

  // ---- planning it ----
  let planDay = $state('');
  let planSlot = $state<Slot>('dinner');
  let planned = $state<string | null>(null);
  $effect(() => { if (!planDay) planDay = app.todayIso; });
  function plan(e: SubmitEvent) {
    e.preventDefault();
    if (!rec || !planDay) return;
    try {
      app.store.create('meal', { day: planDay, slot: planSlot, recipe: id, text: String(d.title).slice(0, 200), ...(shown > 0 ? { servings: shown } : {}) }, { label: 'Plan a meal' });
      planned = `${SLOT_LABEL[planSlot]} on ${dateFr(planDay)}`;
      app.toast(`Planned for ${dateFr(planDay)}`, true);
    } catch (x) { err = x instanceof Error ? x.message : 'This could not be planned.'; }
  }

  // ---- leaving and deleting ----
  let confirmDel = $state(false);
  function del() {
    const title = String(d.title ?? '').slice(0, 60);
    app.store.remove(id);
    confirmDel = false;
    app.toast(`${title} moved to the recycle bin`, true);
    location.hash = 'kitchen';
  }
  const startEdit = () => { location.hash = `kitchen/${id}/edit`; };
  const doneEditing = () => { flushAll(); confirmDel = false; location.hash = `kitchen/${id}`; };
</script>

<svelte:window onpagehide={flushAll} />

<div class="bar">
  <p class="back"><a href="#kitchen">← Kitchen</a></p>
  {#if rec}
    {#if editing}<button class="btn primary" onclick={doneEditing}>Done</button>{:else}<button class="btn" onclick={startEdit}>Edit</button>{/if}
  {/if}
</div>

{#if !rec}
  <p class="muted">This recipe is not here any more.</p>
{:else if editing}
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  <div class="edit">
    <div class="f"><label for="rp-title">Title</label><input id="rp-title" type="text" maxlength="200" autocomplete="off" value={d.title} onchange={setTitle} /></div>

    <div class="f">
      <span class="lab" id="rp-photo-l">Photo</span>
      <div class="row" role="group" aria-labelledby="rp-photo-l">
        {#if d.photo}<img class="thumb" src={d.photo} alt="" />{/if}
        <label class="btn" class:busy={photoBusy}>{d.photo ? 'Change' : 'Choose a photo'}<input id="rp-photo" class="sr" type="file" accept="image/*" onchange={pickPhoto} /></label>
        {#if d.photo}<button class="linkbtn" onclick={() => set({ photo: null }, 'Remove the photo')}>Remove</button>{/if}
      </div>
      {#if photoErr}<p class="err" role="alert">{photoErr}</p>{/if}
    </div>

    <div class="two">
      <div class="f"><label for="rp-cat">Category</label>
        <input id="rp-cat" type="text" list="rp-cats" maxlength="40" autocomplete="off" value={d.category ?? ''} oninput={typed('cat', text('category', 40))} onchange={committed('cat', text('category', 40))} />
        <datalist id="rp-cats">{#each allCats as c (c)}<option value={c}></option>{/each}</datalist>
      </div>
      <div class="f"><label for="rp-serv">Servings</label><input id="rp-serv" type="text" inputmode="numeric" autocomplete="off" value={d.servings ?? ''} onchange={setNum('servings', 1, 100)} /></div>
      <div class="f"><label for="rp-prep">Preparation (minutes)</label><input id="rp-prep" type="text" inputmode="numeric" autocomplete="off" value={d.prep ?? ''} onchange={setNum('prep', 0, 1440)} /></div>
      <div class="f"><label for="rp-cook">Cooking (minutes)</label><input id="rp-cook" type="text" inputmode="numeric" autocomplete="off" value={d.cook ?? ''} onchange={setNum('cook', 0, 1440)} /></div>
    </div>

    <div class="f"><span class="lab" id="rp-eff-l">Effort</span>
      <div class="chips" role="group" aria-labelledby="rp-eff-l">
        {#each Object.entries(EFFORT_LABEL) as [k, name] (k)}
          <button class="pill" aria-pressed={effortOf(d) === k && !!d.effort} onclick={() => set({ effort: k })}>{name}</button>
        {/each}
      </div>
    </div>
    <label class="chk"><input type="checkbox" checked={!!d.favourite} onchange={(e) => set({ favourite: e.currentTarget.checked }, d.favourite ? 'Unmark favourite' : 'Mark favourite')} /> Favourite</label>

    <div class="f"><label for="rp-ing">Ingredients</label>
      <textarea id="rp-ing" rows="8" spellcheck="false" placeholder={'200 g flour\n2 eggs\n1 c. à soupe d’huile'} value={ingText} oninput={typed('ing', setIngredients)} onchange={committed('ing', setIngredients)}></textarea>
    </div>
    <div class="f"><label for="rp-steps">Steps</label><textarea id="rp-steps" rows="8" maxlength="20000" value={d.steps ?? ''} oninput={typed('steps', text('steps', 20000))} onchange={committed('steps', text('steps', 20000))}></textarea></div>
    <div class="f"><label for="rp-notes">Notes</label><textarea id="rp-notes" rows="4" maxlength="5000" value={d.notes ?? ''} oninput={typed('notes', text('notes', 5000))} onchange={committed('notes', text('notes', 5000))}></textarea></div>
    <div class="f"><label for="rp-link">Link</label><input id="rp-link" type="text" inputmode="url" maxlength="2000" autocomplete="off" value={d.link ?? ''} onchange={committed('link', text('link', 2000))} /></div>
    <div class="f"><label for="rp-nut">Nutrition</label><input id="rp-nut" type="text" maxlength="500" autocomplete="off" value={d.nutrition ?? ''} oninput={typed('nut', text('nutrition', 500))} onchange={committed('nut', text('nutrition', 500))} /></div>

    <div class="row del">
      {#if confirmDel}
        <button class="btn danger" onclick={del}>Yes, move to the recycle bin{used ? ` (${used} planned meal${used === 1 ? '' : 's'} keep their name)` : ''}</button>
        <button class="btn" onclick={() => (confirmDel = false)}>Keep</button>
      {:else}
        <button class="linkbtn" onclick={() => (confirmDel = true)}>Delete {d.title}…</button>
      {/if}
    </div>
  </div>
{:else}
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  <header class="rh">
    {#if d.photo}<img class="hero" src={d.photo} alt="" />{/if}
    <div class="rn">
      <h1>{d.title}{#if d.favourite}<span class="fav" aria-hidden="true"> ★</span><span class="sr"> Favourite</span>{/if}</h1>
      {#if meta}<p class="muted">{meta}</p>{/if}
    </div>
  </header>

  {#if (d.ingredients ?? []).length}
    <section class="card" aria-labelledby="rp-ing-h">
      <div class="ihead">
        <h2 id="rp-ing-h">Ingredients</h2>
        {#if base > 0}
          <div class="scaler" role="group" aria-label="Servings">
            <button class="btn sm" aria-label="Fewer servings" disabled={shown <= 1} onclick={() => (want = Math.max(1, shown - 1))}>−</button>
            <span class="sv" aria-live="polite">{shown} serving{shown === 1 ? '' : 's'}</span>
            <button class="btn sm" aria-label="More servings" disabled={shown >= 100} onclick={() => (want = Math.min(100, shown + 1))}>+</button>
          </div>
        {/if}
      </div>
      <ul class="ings">{#each d.ingredients as i, k (k)}<li>{formatIngredient(i, scale)}</li>{/each}</ul>
    </section>
  {/if}

  {#if steps.length}
    <section class="card" aria-labelledby="rp-steps-h">
      <h2 id="rp-steps-h">Steps</h2>
      <ol class="steps">{#each steps as s, k (k)}<li>{s}</li>{/each}</ol>
    </section>
  {/if}

  {#if d.notes?.trim() || link || d.nutrition?.trim()}
    <section class="card" aria-labelledby="rp-more-h">
      <h2 id="rp-more-h">Notes</h2>
      {#if d.notes?.trim()}<p class="prose">{d.notes}</p>{/if}
      {#if d.nutrition?.trim()}<p class="muted">{d.nutrition}</p>{/if}
      {#if link}<p><a href={link} target="_blank" rel="noopener noreferrer">Open the original recipe</a></p>{/if}
    </section>
  {/if}

  <section class="card" aria-labelledby="rp-plan-h">
    <h2 id="rp-plan-h">Plan it</h2>
    <form class="row plan" onsubmit={plan}>
      <div class="f"><label for="rp-day">Day</label><input id="rp-day" type="date" bind:value={planDay} required /></div>
      <div class="f"><label for="rp-slot">Meal</label><select id="rp-slot" bind:value={planSlot}>{#each SLOTS as s (s)}<option value={s}>{SLOT_LABEL[s]}</option>{/each}</select></div>
      <button class="btn primary" type="submit">Add to the week</button>
    </form>
    {#if planned}<p class="muted" role="status">Planned: {planned}. <a href="#kitchen/week">Open the week</a></p>{/if}
  </section>
{/if}

<style>
  .bar { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 0.8rem; }
  .back { margin: 0; }
  .back a { display: inline-flex; align-items: center; min-height: 44px; }
  .err { margin: 0 0 0.6rem; font-weight: 600; color: var(--link); }
  .rh { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.8rem; margin-bottom: 1rem; min-width: 0; }
  .hero { width: 100%; max-height: 18rem; object-fit: cover; border-radius: var(--r-card); display: block; }
  h1 { font-size: clamp(2rem, 6vw, 3rem); margin: 0.2rem 0; overflow-wrap: anywhere; }
  .rn p { margin: 0; }
  .fav { color: var(--accent); }
  .card { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.7rem; margin-bottom: 1rem; min-width: 0; }
  .card h2 { font-size: 1.4rem; margin: 0; }
  .ihead { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1rem; }
  .scaler { display: inline-flex; align-items: center; gap: 0.5rem; }
  .sv { min-width: 6.5rem; text-align: center; font-variant-numeric: tabular-nums; }
  .ings, .steps { margin: 0; padding-left: 1.3rem; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.4rem; min-width: 0; }
  .ings { list-style: none; padding-left: 0; }
  .ings li, .steps li { overflow-wrap: anywhere; }
  .card p, .rn p { margin: 0; overflow-wrap: anywhere; }
  .prose { white-space: pre-wrap; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: end; }
  .plan { align-items: end; }
  .f { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.25rem; min-width: 0; }
  .lab { font-weight: 600; }
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr)); gap: 0.8rem; }
  .edit { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; min-width: 0; }
  textarea { width: 100%; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .chk { display: inline-flex; align-items: center; gap: 0.6rem; min-height: 44px; }
  .chk input { width: 1.25rem; height: 1.25rem; accent-color: var(--accent); }
  .thumb { width: 4.5rem; height: 4.5rem; object-fit: cover; border-radius: var(--r-ctl); }
  .busy { opacity: 0.6; }
  .del { margin-top: 0.5rem; min-width: 0; align-items: center; }
  .del :is(.btn, .linkbtn) { max-width: 100%; white-space: normal; text-align: left; overflow-wrap: anywhere; }
</style>
