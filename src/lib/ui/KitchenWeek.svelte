<script lang="ts">
  import { app } from '../app.svelte';
  import { SLOTS, SLOT_LABEL, agoText, effortOf, mealsOn, minutesText, pendingMeals, planGroceries, rotation, totalMinutes, weekDays, type MealLike, type RecipeLike, type Slot } from '../core/kitchen';
  import { addDaysIso, dayLong, dayShort, mondayOf } from '../core/planner';
  import { backdropClose } from './dialog';
  import KitchenTabs from './KitchenTabs.svelte';

  let { monday = '' }: { monday?: string } = $props();
  type Row<T> = { id: string; created_at?: string; data: T & Record<string, any> };

  const start = $derived(/^\d{4}-\d{2}-\d{2}$/.test(monday) ? mondayOf(monday) : mondayOf(app.todayIso));
  const days = $derived(weekDays(start));
  const end = $derived(addDaysIso(start, 6));
  const thisWeek = $derived(start === mondayOf(app.todayIso));
  const label = $derived(`${dayShort(start)} to ${dayShort(end)}`);

  const recipes = $derived.by(() => { app.tick; return app.store.list('recipe') as unknown as Row<RecipeLike>[]; });
  const meals = $derived.by(() => { app.tick; return app.store.list('meal') as unknown as Row<MealLike>[]; });
  const pantry = $derived.by(() => { app.tick; return app.store.list('pantry') as any[]; });
  const items = $derived.by(() => { app.tick; return app.store.list('groceryitem') as any[]; });
  const byId = $derived(new Map(recipes.map((r) => [r.id, r])));

  // breakfast and snacks only show when she asks, or when something is planned there
  const KEY = 'ines.kitchen.allslots';
  let allSlots = $state((() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })());
  function toggleSlots() { allSlots = !allSlots; try { localStorage.setItem(KEY, allSlots ? '1' : '0'); } catch { /* storage may be blocked */ } }
  const slotsFor = (day: string): readonly Slot[] => {
    const here = mealsOn(meals, day);
    return SLOTS.filter((s) => allSlots || s === 'lunch' || s === 'dinner' || here.some((m) => m.data.slot === s));
  };

  // ---- the groceries for what is still to cook this week ----
  const from = $derived(start <= app.todayIso && app.todayIso <= end ? app.todayIso : start);
  const pending = $derived(pendingMeals(meals, recipes, from, end));
  let note = $state<string | null>(null);
  function makeList() {
    const plan = planGroceries(meals, recipes, pantry, items, from, end);
    if (!plan.listedMeals.length) return;
    try {
      app.store.transaction('Add ingredients to the list', {
        create: plan.create.map((c) => ({ type: 'groceryitem', data: { name: c.name, q: c.q, u: c.u, ...(c.for ? { for: c.for } : {}) } })),
        update: [...plan.update.map((u) => ({ id: u.id, patch: u.patch })), ...plan.listedMeals.map((id) => ({ id, patch: { listed: true } }))]
      });
      const bits = [`${plan.create.length + plan.update.length} on the list`, plan.inPantry ? `${plan.inPantry} already in your pantry` : ''].filter(Boolean).join(' · ');
      note = bits;
      app.toast(`Groceries updated: ${bits}`, true);
    } catch (x) { note = x instanceof Error ? x.message : 'The list could not be updated.'; }
  }

  function removeMeal(id: string) { app.store.remove(id); app.toast('Removed from the week', true); }

  // ---- choosing what to eat ----
  let dlg = $state<HTMLDialogElement | null>(null);
  let pickDay = $state('');
  let pickSlot = $state<Slot>('dinner');
  let q = $state('');
  let onlyFav = $state(false);
  let onlyEasy = $state(false);
  let leftover = $state(false);
  let servings = $state('');
  let free = $state('');
  let perr = $state<string | null>(null);

  const ordered = $derived(rotation(recipes, meals, app.todayIso));
  const choices = $derived.by(() => {
    const s = q.trim().toLowerCase();
    return ordered.filter(({ rec }) => (!onlyFav || rec.data.favourite) && (!onlyEasy || effortOf(rec.data) === 'easy') && (!s || rec.data.title.toLowerCase().includes(s)));
  });
  function openPicker(day: string, slot: Slot) {
    pickDay = day; pickSlot = slot; q = ''; onlyFav = false; onlyEasy = false; leftover = false; servings = ''; free = ''; perr = null;
    dlg?.showModal();
    setTimeout(() => document.getElementById('kw-q')?.focus(), 40);
  }
  function servingsValue(): number | null | false {
    const raw = servings.trim();
    if (!raw) return null;
    const n = Math.round(Number(raw.replace(',', '.')));
    if (!Number.isFinite(n) || n < 1 || n > 100) { perr = 'Servings: a number from 1 to 100.'; return false; }
    return n;
  }
  function addMeal(text: string, recipe: string | null) {
    const sv = servingsValue();
    if (sv === false) return;
    try {
      app.store.create('meal', { day: pickDay, slot: pickSlot, recipe, text: text.slice(0, 200), ...(sv ? { servings: sv } : {}), ...(leftover ? { leftover: true } : {}) }, { label: 'Plan a meal' });
      dlg?.close();
      app.toast(`Added for ${dayShort(pickDay)}`, true);
    } catch (x) { perr = x instanceof Error ? x.message : 'This could not be added.'; }
  }
  function addFree(e: SubmitEvent) {
    e.preventDefault();
    const t = free.trim();
    if (!t) { perr = 'Write what you will eat first.'; return; }
    addMeal(t, null);
  }
  const go = (iso: string) => { location.hash = `kitchen/week/${iso}`; };
</script>

<header class="head">
  <h1>Kitchen</h1>
</header>
<KitchenTabs current="week" />

<div class="nav">
  <button class="btn" aria-label="Previous week" onclick={() => go(addDaysIso(start, -7))}>‹</button>
  <h2 class="range" aria-live="polite">{label}</h2>
  <button class="btn" aria-label="Next week" onclick={() => go(addDaysIso(start, 7))}>›</button>
  {#if !thisWeek}<button class="btn" onclick={() => go(mondayOf(app.todayIso))}>This week</button>{/if}
  <button class="linkbtn" aria-pressed={allSlots} onclick={toggleSlots}>{allSlots ? 'Hide breakfast and snacks' : 'Show breakfast and snacks'}</button>
</div>

{#if pending.length}
  <div class="make"><button class="btn primary" onclick={makeList}>Add ingredients to groceries ({pending.length} meal{pending.length === 1 ? '' : 's'})</button></div>
{/if}
{#if note}<p class="muted" role="status">{note}. <a href="#kitchen/list">Open the list</a></p>{/if}

<ul class="days">
  {#each days as day (day)}
    {@const here = mealsOn(meals, day)}
    <li class="card day" aria-current={day === app.todayIso ? 'date' : undefined} class:today={day === app.todayIso}>
      <h3>{dayLong(day)}{#if day === app.todayIso}<span class="sr"> (today)</span>{/if}</h3>
      {#each slotsFor(day) as slot (slot)}
        {@const entries = here.filter((m) => m.data.slot === slot)}
        <div class="slot">
          <span class="sl">{SLOT_LABEL[slot]}</span>
          <button class="btn sm add" aria-label={`Add ${SLOT_LABEL[slot].toLowerCase()} on ${dayShort(day)}`} onclick={() => openPicker(day, slot)}>Add</button>
          {#if entries.length}
            <ul class="ent">
              {#each entries as m (m.id)}
                {@const r = m.data.recipe ? byId.get(m.data.recipe) : undefined}
                <li>
                  <span class="tx">
                    {#if r}<a href={`#kitchen/${r.id}`}>{m.data.text}</a>{:else}{m.data.text}{/if}
                    {#if m.data.leftover}<span class="tag">Leftovers</span>{/if}
                    {#if m.data.servings}<span class="muted small"> · {m.data.servings} serving{m.data.servings === 1 ? '' : 's'}</span>{/if}
                    {#if m.data.listed}<span class="muted small"> · on the list</span>{/if}
                  </span>
                  <button class="linkbtn" aria-label={`Remove ${m.data.text} from ${dayShort(day)}`} onclick={() => removeMeal(m.id)}>Remove</button>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {/each}
    </li>
  {/each}
</ul>

<dialog bind:this={dlg} aria-labelledby="kw-h" use:backdropClose>
  <div class="dlg">
    <div class="dhead sticky-head"><h2 id="kw-h">{SLOT_LABEL[pickSlot]} · {pickDay ? dayShort(pickDay) : ''}</h2><button type="button" class="btn" onclick={() => dlg?.close()}>Close</button></div>
    <div class="f"><label for="kw-q">Search the recipes</label><input id="kw-q" type="search" autocomplete="off" bind:value={q} /></div>
    <div class="chips" role="group" aria-label="Filter">
      <button class="pill" aria-pressed={onlyFav} onclick={() => (onlyFav = !onlyFav)}>Favourites</button>
      <button class="pill" aria-pressed={onlyEasy} onclick={() => (onlyEasy = !onlyEasy)}>Low energy</button>
    </div>
    <div class="row">
      <label class="chk"><input type="checkbox" bind:checked={leftover} /> Leftovers</label>
      <div class="f sv"><label for="kw-sv">Servings</label><input id="kw-sv" type="text" inputmode="numeric" autocomplete="off" bind:value={servings} /></div>
    </div>
    {#if perr}<p class="err" role="alert">{perr}</p>{/if}
    {#if recipes.length}
      <ul class="picks">
        {#each choices as { rec, last } (rec.id)}
          <li>
            <button class="pick" onclick={() => addMeal(rec.data.title, rec.id)}>
              <b>{rec.data.title}{#if rec.data.favourite} ★{/if}</b>
              <span class="muted small">{[minutesText(totalMinutes(rec.data)), agoText(last, app.todayIso)].filter(Boolean).join(' · ')}</span>
            </button>
          </li>
        {:else}
          <li class="muted">Nothing matches.</li>
        {/each}
      </ul>
    {/if}
    <form class="freeform" onsubmit={addFree}>
      <div class="f"><label for="kw-free">Something else</label><input id="kw-free" type="text" maxlength="200" autocomplete="off" bind:value={free} /></div>
      <button class="btn" type="submit">Add</button>
    </form>
  </div>
</dialog>

<style>
  .head { margin-bottom: 0.8rem; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.2rem); margin: 0.2rem 0; }
  .nav { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.7rem; margin-bottom: 1rem; }
  .range { font-size: 1.2rem; margin: 0; min-width: 0; overflow-wrap: anywhere; }
  .make { margin-bottom: 0.8rem; }
  .make .btn { max-width: 100%; white-space: normal; overflow-wrap: anywhere; text-align: left; }
  .days { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr)); gap: 0.9rem; }
  .day { display: grid; gap: 0.7rem; align-content: start; min-width: 0; }
  .day.today { border-color: var(--accent); }
  .day h3 { font-size: 1.15rem; margin: 0; }
  .slot { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 0.6rem; align-items: center; }
  .sl { font-size: 0.85rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
  .ent { grid-column: 1 / -1; list-style: none; margin: 0 0 0.3rem; padding: 0; display: grid; gap: 0.1rem; min-width: 0; }
  .ent li { display: grid; justify-items: start; gap: 0; }
  .ent .linkbtn { padding-inline: 0; }
  .tx { min-width: 0; overflow-wrap: anywhere; }
  .add { align-self: center; }
  .tag { display: inline-flex; margin-left: 0.4rem; padding: 0 0.6rem; border-radius: var(--r-ctl); border: 1px solid var(--muted); font-size: 0.8rem; }
  .small { font-size: 0.9rem; }
  .dlg { display: grid; gap: 0.8rem; padding: 1.4rem; min-width: 0; }
  .dhead { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
  .dhead h2 { font-size: 1.4rem; margin: 0; overflow-wrap: anywhere; }
  .f { display: grid; gap: 0.25rem; min-width: 0; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.8rem; align-items: end; }
  .sv { width: 7rem; }
  .chk { display: inline-flex; align-items: center; gap: 0.6rem; min-height: 44px; }
  .chk input { width: 1.25rem; height: 1.25rem; accent-color: var(--accent); }
  .picks { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.4rem; max-height: 40vh; overflow-y: auto; }
  .pick { width: 100%; min-height: 44px; display: grid; gap: 0.1rem; text-align: left; padding: 0.5rem 0.8rem; border: 1px solid var(--line); border-radius: var(--r-ctl); background: var(--surface); color: var(--ink); cursor: pointer; overflow-wrap: anywhere; }
  .pick:hover { border-color: var(--accent); }
  .pick:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .freeform { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.6rem; align-items: end; }
  .err { margin: 0; font-weight: 600; color: var(--link); }
</style>
