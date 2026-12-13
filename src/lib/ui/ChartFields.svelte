<script lang="ts">
  // The boxes of a chart's birth details, shared by the add window and the edit page.
  // It only holds what she types: the parent decides when to check and save it.
  import { app } from '../app.svelte';
  import { allZones, type ChartFields } from '../core/stars';

  let { f = $bindable(), prefix, onchange = () => {} }: { f: ChartFields; prefix: string; onchange?: () => void } = $props();
  const zones = allZones();
  const people = $derived.by(() => { app.tick; return (app.store.list('person') as unknown as { id: string; data: { name: string } }[]).slice().sort((a, b) => a.data.name.localeCompare(b.data.name)); });
  function pickPerson() {
    if (f.person && !f.name.trim()) f.name = people.find((p) => p.id === f.person)?.data.name ?? '';
    if (f.person) f.mine = false;
    onchange();
  }
</script>

<div class="two">
  <div class="f"><label for={`${prefix}-n`}>Name</label><input id={`${prefix}-n`} type="text" maxlength="120" autocomplete="off" bind:value={f.name} {onchange} /></div>
  <div class="f"><label for={`${prefix}-p`}>Friend</label>
    <select id={`${prefix}-p`} bind:value={f.person} onchange={pickPerson}><option value="">Not in My People</option>{#each people as p (p.id)}<option value={p.id}>{p.data.name}</option>{/each}</select></div>
</div>
<label class="chk"><input type="checkbox" bind:checked={f.mine} onchange={() => { if (f.mine) f.person = ''; onchange(); }} /> My own chart</label>
<div class="two">
  <div class="f"><label for={`${prefix}-b`}>Born on</label><input id={`${prefix}-b`} type="date" min="1900-01-01" max="2100-12-31" bind:value={f.born} {onchange} /></div>
  <div class="f"><label for={`${prefix}-t`}>Birth time</label><input id={`${prefix}-t`} type="text" inputmode="numeric" maxlength="6" autocomplete="off" bind:value={f.time} {onchange} /></div>
</div>
<div class="two">
  <div class="f"><label for={`${prefix}-z`}>Time zone</label>
    <select id={`${prefix}-z`} bind:value={f.tz} {onchange}>{#each zones as z (z)}<option value={z}>{z.replace(/_/g, ' ')}</option>{/each}</select></div>
  <div class="f"><label for={`${prefix}-pl`}>Birthplace</label><input id={`${prefix}-pl`} type="text" maxlength="120" autocomplete="off" bind:value={f.place} {onchange} /></div>
</div>
<div class="f"><label for={`${prefix}-c`}>Latitude and longitude</label><input id={`${prefix}-c`} type="text" inputmode="decimal" autocomplete="off" bind:value={f.coords} {onchange} /></div>

<style>
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap: 0.7rem; }
  .f { display: grid; gap: 0.25rem; min-width: 0; align-content: start; }
  .chk { display: inline-flex; align-items: center; gap: 0.6rem; min-height: 44px; }
  .chk input { width: 1.25rem; height: 1.25rem; accent-color: var(--accent); }
</style>
