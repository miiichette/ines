<script lang="ts">
  import { app } from '../app.svelte';
  import { aggregate, formatIngredient, mergeIntoList, parseIngredient, type GroceryLike } from '../core/kitchen';
  import KitchenTabs from './KitchenTabs.svelte';

  type Row = { id: string; created_at?: string; data: GroceryLike & Record<string, any> };
  const all = $derived.by(() => { app.tick; return app.store.list('groceryitem') as unknown as Row[]; });
  const open = $derived(all.filter((i) => !i.data.archived && !i.data.done));
  const ticked = $derived(all.filter((i) => !i.data.archived && i.data.done));
  const line = (i: Row) => formatIngredient({ q: i.data.q ?? null, u: i.data.u ?? '', n: i.data.name });

  let text = $state('');
  let err = $state<string | null>(null);
  function add(e: SubmitEvent) {
    e.preventDefault();
    const ing = parseIngredient(text);
    if (!ing) { err = 'Write what to buy first.'; return; }
    const plan = mergeIntoList(aggregate([ing]), all as any);
    try {
      app.store.transaction('Add to the list', {
        create: plan.create.map((c) => ({ type: 'groceryitem', data: { name: c.name, q: c.q, u: c.u } })),
        update: plan.update.map((u) => ({ id: u.id, patch: u.patch }))
      });
      text = ''; err = null;
      document.getElementById('gl-add')?.focus();
    } catch (x) { err = x instanceof Error ? x.message : 'This could not be added.'; }
  }
  function tick(i: Row, done: boolean) {
    try { app.store.update(i.id, { done }, done ? 'Tick an item' : 'Untick an item'); } catch { /* the item is gone */ }
  }
  function removeItem(i: Row) { app.store.remove(i.id); app.toast('Removed from the list', true); }
  function clearTicked() {
    if (!ticked.length) return;
    app.store.transaction('Clear ticked items', { update: ticked.map((i) => ({ id: i.id, patch: { archived: true } })) });
    app.toast(`${ticked.length} item${ticked.length === 1 ? '' : 's'} cleared`, true);
  }
</script>

<header class="head"><h1>Kitchen</h1></header>
<KitchenTabs current="list" />

<form class="addrow" onsubmit={add}>
  <div class="f"><label for="gl-add">Add to the list</label><input id="gl-add" type="text" maxlength="160" autocomplete="off" placeholder="2 kg potatoes" bind:value={text} /></div>
  <button class="btn primary" type="submit">Add</button>
</form>
{#if err}<p class="err" role="alert">{err}</p>{/if}

{#if open.length === 0 && ticked.length === 0}
  <p class="muted empty">The list is empty.</p>
{/if}

{#if open.length}
  <ul class="items" data-testid="grocery-open">
    {#each open as i (i.id)}
      <li>
        <label class="chk"><input type="checkbox" checked={false} onchange={() => tick(i, true)} /><span class="tx">{line(i)}{#if i.data.for}{' '}<span class="muted small">· {i.data.for}</span>{/if}</span></label>
        <button class="linkbtn" aria-label={`Remove ${i.data.name}`} onclick={() => removeItem(i)}>Remove</button>
      </li>
    {/each}
  </ul>
{/if}

{#if ticked.length}
  <section class="done" aria-labelledby="gl-done-h">
    <div class="dh"><h2 id="gl-done-h">Ticked</h2><button class="btn sm" onclick={clearTicked}>Clear ticked ({ticked.length})</button></div>
    <ul class="items" data-testid="grocery-ticked">
      {#each ticked as i (i.id)}
        <li>
          <label class="chk"><input type="checkbox" checked={true} onchange={() => tick(i, false)} /><span class="tx struck">{line(i)}</span></label>
          <button class="linkbtn" aria-label={`Remove ${i.data.name}`} onclick={() => removeItem(i)}>Remove</button>
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .head { margin-bottom: 0.8rem; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.2rem); margin: 0.2rem 0; }
  .addrow { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.6rem; align-items: end; margin-bottom: 0.8rem; }
  .f { display: grid; gap: 0.25rem; min-width: 0; }
  .err { margin: 0 0 0.6rem; font-weight: 600; color: var(--link); }
  .empty { margin: 1.2rem 0; }
  .items { list-style: none; margin: 0 0 1rem; padding: 0; display: grid; gap: 0.2rem; min-width: 0; }
  .items li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0.5rem; border-bottom: 1px solid var(--line); }
  .chk { display: inline-flex; align-items: center; gap: 0.7rem; min-height: 44px; min-width: 0; }
  .chk input { flex: none; width: 1.3rem; height: 1.3rem; accent-color: var(--accent); }
  .tx { min-width: 0; overflow-wrap: anywhere; }
  .struck { text-decoration: line-through; color: var(--muted); }
  .small { font-size: 0.9rem; }
  .dh { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1rem; margin-bottom: 0.4rem; }
  .dh h2 { font-size: 1.3rem; margin: 0; }
</style>
