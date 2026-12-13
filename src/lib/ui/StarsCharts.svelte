<script lang="ts">
  import { app } from '../app.svelte';
  import { dateFr } from '../core/library';
  import { SIGNS, buildChart, chartInput, signOf, type ChartFields } from '../core/stars';
  import { backdropClose } from './dialog';
  import { loadSky } from './skyLoader';
  import ChartFields_ from './ChartFields.svelte';
  import StarsTabs from './StarsTabs.svelte';

  let { adding = false }: { adding?: boolean } = $props();
  type Rec = { id: string; created_at?: string; data: Record<string, any> };
  const all = $derived.by(() => {
    app.tick;
    return (app.store.list('chart') as unknown as Rec[]).slice().sort((a, b) => Number(!!b.data.mine) - Number(!!a.data.mine) || a.data.name.localeCompare(b.data.name));
  });

  // a line for each chart, worked out when the page opens (the astronomy library is fetched then, not before)
  let sums = $state<Record<string, string>>({});
  $effect(() => {
    const list = all.map((c) => ({ id: c.id, input: chartInput(c.data) }));
    let dead = false;
    if (list.length === 0) { sums = {}; return; }
    loadSky().then((sky) => {
      if (dead) return;
      const next: Record<string, string> = {};
      for (const c of list) {
        const r = sky.calculate(c.input);
        if (!r.ok) { next[c.id] = ''; continue; }
        const at = (b: string) => r.points.find((p) => p.body === b);
        const bit = (label: string, b: string) => { const p = at(b); return p ? `${label} ${SIGNS[signOf(p.lon)]}` : ''; };
        next[c.id] = [bit('Sun', 'Sun'), bit('Moon', 'Moon'), bit('Ascendant', 'Ascendant')].filter(Boolean).join(' · ');
      }
      sums = next;
    }).catch(() => { if (!dead) sums = {}; });
    return () => { dead = true; };
  });

  let dlg = $state<HTMLDialogElement | null>(null);
  const blank = (): ChartFields => ({ name: '', person: '', mine: all.length === 0, born: '', time: '', tz: 'Europe/Paris', place: '', coords: '' });
  let f = $state<ChartFields>(blank());
  let err = $state<string | null>(null);
  $effect(() => {
    if (!dlg) return;
    if (adding && !dlg.open) { f = blank(); dlg.showModal(); setTimeout(() => document.getElementById('cf-n')?.focus(), 40); }
    else if (!adding && dlg.open) dlg.close();
  });
  function onclosed() { err = null; if (adding) location.hash = 'stars/charts'; }
  function add(e: SubmitEvent) {
    e.preventDefault();
    const r = buildChart(f);
    if (!r.ok) { err = r.error; return; }
    try {
      if (r.data.mine) for (const c of all) if (c.data.mine) app.store.update(c.id, { mine: false }, null);
      const rec = app.store.create('chart', r.data, { label: 'Add a chart' });
      location.hash = `stars/chart/${rec.id}`;
    } catch (x) { err = x instanceof Error ? x.message : 'This could not be added.'; }
  }
</script>

<header class="head">
  <h1>Celestial Room</h1>
  <button class="btn primary" onclick={() => (location.hash = 'stars/charts/add')}>Add a chart</button>
</header>
<StarsTabs current="charts" />

{#if all.length === 0}
  <p class="muted empty">No charts yet.</p>
{:else}
  <ul class="list">
    {#each all as c (c.id)}
      <li>
        <a href={`#stars/chart/${c.id}`}>
          <span class="main">{c.data.name}{#if c.data.mine} <span class="tag">Mine</span>{/if}</span>
          <span class="muted small">Born {dateFr(c.data.born)}{c.data.place ? ` · ${c.data.place}` : ''}</span>
          {#if sums[c.id]}<span class="small">{sums[c.id]}</span>{/if}
        </a>
      </li>
    {/each}
  </ul>
{/if}

<dialog bind:this={dlg} aria-labelledby="cf-h" use:backdropClose onclose={onclosed}>
  <form class="dlg" onsubmit={add}>
    <div class="dhead sticky-head"><h2 id="cf-h">Add a chart</h2><button type="button" class="btn" onclick={() => dlg?.close()}>Close</button></div>
    <ChartFields_ bind:f prefix="cf" />
    {#if err}<p class="err" role="alert">{err}</p>{/if}
    <div><button class="btn primary" type="submit">Add</button></div>
  </form>
</dialog>

<style>
  .dlg { display: grid; gap: 0.8rem; padding: 1.4rem; min-width: 0; }
  .dhead { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
  .dhead h2 { font-size: 1.5rem; margin: 0; }
  .err { margin: 0; font-weight: 600; color: var(--link); overflow-wrap: anywhere; }
  .head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.6rem 1rem; margin-bottom: 0.8rem; }
  .head h1 { margin: 0; }
  .empty { margin-top: 1rem; }
  .list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; max-width: 52rem; }
  .list a { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.15rem; padding: 0.7rem 0.9rem; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); color: var(--ink); text-decoration: none; min-height: 44px; }
  .list a:hover { border-color: var(--accent); }
  .list a:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .main { font-weight: 600; overflow-wrap: anywhere; }
  .small { font-size: 0.9rem; overflow-wrap: anywhere; }
  .tag { display: inline-flex; align-items: center; min-height: 1.5rem; padding: 0 0.6rem; border-radius: var(--r-ctl); background: var(--accent); color: var(--accent-ink); font-size: 0.8rem; font-weight: 500; margin-left: 0.3rem; vertical-align: 0.1em; }
</style>
