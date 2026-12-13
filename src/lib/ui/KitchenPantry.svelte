<script lang="ts">
  import { app } from '../app.svelte';
  import { aggregate, keyOf, mergeIntoList } from '../core/kitchen';
  import KitchenTabs from './KitchenTabs.svelte';

  type Row = { id: string; data: { name: string } };
  const all = $derived.by(() => { app.tick; return (app.store.list('pantry') as unknown as Row[]).slice().sort((a, b) => a.data.name.localeCompare(b.data.name)); });
  const items = $derived.by(() => { app.tick; return app.store.list('groceryitem') as any[]; });

  let name = $state('');
  let err = $state<string | null>(null);
  function add(e: SubmitEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) { err = 'Write what you have first.'; return; }
    if (all.some((p) => keyOf(p.data.name) === keyOf(n))) { err = `${n} is already here.`; return; }
    try { app.store.create('pantry', { name: n.slice(0, 120) }, { label: 'Add to the pantry' }); name = ''; err = null; document.getElementById('pt-add')?.focus(); }
    catch (x) { err = x instanceof Error ? x.message : 'This could not be added.'; }
  }
  function remove(p: Row) { app.store.remove(p.id); app.toast(`${p.data.name} removed`, true); }
  function buy(p: Row) {
    const plan = mergeIntoList(aggregate([{ q: null, u: '', n: p.data.name }]), items);
    if (!plan.create.length && !plan.update.length) { app.toast(`${p.data.name} is on the list already`); return; }
    app.store.transaction('Buy more', { create: plan.create.map((c) => ({ type: 'groceryitem', data: { name: c.name, q: c.q, u: c.u } })), update: plan.update.map((u) => ({ id: u.id, patch: u.patch })) });
    app.toast(`${p.data.name} added to the list`, true);
  }
</script>

<header class="head"><h1>Kitchen</h1></header>
<KitchenTabs current="pantry" />

<form class="addrow" onsubmit={add}>
  <div class="f"><label for="pt-add">Add to the pantry</label><input id="pt-add" type="text" maxlength="120" autocomplete="off" bind:value={name} /></div>
  <button class="btn primary" type="submit">Add</button>
</form>
{#if err}<p class="err" role="alert">{err}</p>{/if}

{#if all.length === 0}
  <p class="muted empty">Nothing in the pantry yet.</p>
{:else}
  <ul class="items" data-testid="pantry-list">
    {#each all as p (p.id)}
      <li>
        <span class="tx">{p.data.name}</span>
        <span class="acts">
          <button class="btn sm" aria-label={`Buy more ${p.data.name}`} onclick={() => buy(p)}>Buy more</button>
          <button class="linkbtn" aria-label={`Remove ${p.data.name}`} onclick={() => remove(p)}>Remove</button>
        </span>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .head { margin-bottom: 0.8rem; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.2rem); margin: 0.2rem 0; }
  .addrow { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.6rem; align-items: end; margin-bottom: 0.8rem; }
  .f { display: grid; gap: 0.25rem; min-width: 0; }
  .err { margin: 0 0 0.6rem; font-weight: 600; color: var(--link); }
  .empty { margin: 1.2rem 0; }
  .items { list-style: none; margin: 0; padding: 0; display: grid; min-width: 0; }
  .items li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0.5rem; min-height: 48px; border-bottom: 1px solid var(--line); }
  .tx { min-width: 0; overflow-wrap: anywhere; }
  .acts { display: inline-flex; align-items: center; gap: 0.6rem; }
</style>
