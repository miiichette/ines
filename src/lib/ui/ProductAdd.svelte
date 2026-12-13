<script lang="ts">
  import { app } from '../app.svelte';
  import { CATEGORIES, CATEGORY_LABEL } from '../core/beauty';
  import { backdropClose } from './dialog';

  let { open, status, back }: { open: boolean; status: 'owned' | 'wish'; back: string } = $props();
  let dlg = $state<HTMLDialogElement | null>(null);
  let name = $state('');
  let category = $state<(typeof CATEGORIES)[number]>('face');
  let type = $state('');
  let err = $state<string | null>(null);
  const types = $derived.by(() => { app.tick; return [...new Set((app.store.list('product') as { data: { type?: string } }[]).map((p) => (p.data.type ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)); });

  $effect(() => {
    if (!dlg) return;
    if (open && !dlg.open) { dlg.showModal(); setTimeout(() => document.getElementById('pa-name')?.focus(), 40); }
    else if (!open && dlg.open) dlg.close();
  });
  function onclosed() { err = null; name = ''; type = ''; if (open) location.hash = back; }
  function add(e: SubmitEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) { err = 'Write a name first.'; return; }
    try {
      const rec = app.store.create('product', { name: n.slice(0, 200), category, status, ...(type.trim() ? { type: type.trim().slice(0, 60) } : {}) }, { label: status === 'wish' ? 'Add to the wishlist' : 'Add a product' });
      name = ''; type = '';
      location.hash = `dressing/product/${rec.id}/edit`;
    } catch (x) { err = x instanceof Error ? x.message : 'This could not be added.'; }
  }
</script>

<dialog bind:this={dlg} aria-labelledby="pa-h" use:backdropClose onclose={onclosed}>
  <form class="dlg" onsubmit={add}>
    <div class="dhead sticky-head"><h2 id="pa-h">{status === 'wish' ? 'Add to the wishlist' : 'Add a product'}</h2><button type="button" class="btn" onclick={() => dlg?.close()}>Close</button></div>
    <div class="f"><label for="pa-name">Name</label><input id="pa-name" type="text" maxlength="200" autocomplete="off" bind:value={name} /></div>
    <div class="f"><label for="pa-cat">Category</label><select id="pa-cat" bind:value={category}>{#each CATEGORIES as c (c)}<option value={c}>{CATEGORY_LABEL[c]}</option>{/each}</select></div>
    <div class="f"><label for="pa-type">Kind of product</label><input id="pa-type" type="text" list="pa-types" maxlength="60" autocomplete="off" placeholder="cleanser, serum, shampoo" bind:value={type} /><datalist id="pa-types">{#each types as t (t)}<option value={t}></option>{/each}</datalist></div>
    {#if err}<p class="err" role="alert">{err}</p>{/if}
    <div><button class="btn primary" type="submit">Add</button></div>
  </form>
</dialog>

<style>
  .dlg { display: grid; gap: 0.8rem; padding: 1.4rem; min-width: 0; }
  .dhead { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
  .dhead h2 { font-size: 1.5rem; margin: 0; }
  .f { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.25rem; min-width: 0; }
  .err { margin: 0; font-weight: 600; color: var(--link); }
</style>
