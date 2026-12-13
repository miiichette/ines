<script lang="ts">
  import { app } from '../app.svelte';
  import { INSPO_KINDS, INSPO_LABEL, inspoKind, type InspoKind } from '../core/home';
  import HomeAdd from './HomeAdd.svelte';
  import HomeTabs from './HomeTabs.svelte';

  let { adding = false, preset = null }: { adding?: boolean; preset?: string | null } = $props();
  type Any = { id: string; created_at?: string; data: Record<string, any> };
  const all = $derived.by(() => { app.tick; return app.store.list('inspo') as unknown as Any[]; });
  const spaces = $derived.by(() => { app.tick; return (app.store.list('space') as unknown as Any[]).slice().sort((a, b) => String(a.data.name).localeCompare(String(b.data.name))); });
  let kind = $state<InspoKind | 'all'>('all');
  let room = $state('');
  const present = $derived(INSPO_KINDS.filter((k) => all.some((i) => inspoKind(i.data) === k)));
  const usedRooms = $derived(spaces.filter((s) => all.some((i) => i.data.space === s.id)));
  const rows = $derived(
    all
      .filter((i) => (kind === 'all' || inspoKind(i.data) === kind) && (!room || i.data.space === room))
      .sort((a, b) => ((a.created_at ?? '') < (b.created_at ?? '') ? 1 : -1))
  );
  $effect(() => { if (kind !== 'all' && !present.includes(kind)) kind = 'all'; });
  $effect(() => { if (room && !usedRooms.some((s) => s.id === room)) room = ''; });
  const label = (i: Any) => String(i.data.caption || `${INSPO_LABEL[inspoKind(i.data)]} image`);
</script>

<header class="head">
  <h1>Home</h1>
  <button class="btn primary" onclick={() => (location.hash = 'home/boards/add')}>Add an image</button>
</header>
<HomeTabs current="boards" />

{#if all.length === 0}
  <p class="muted empty">No images yet.</p>
{:else}
  <div class="filters">
    {#if present.length > 1}
      <div class="chips" role="group" aria-label="Kind">
        <button class="pill" aria-pressed={kind === 'all'} onclick={() => (kind = 'all')}>All</button>
        {#each present as k (k)}<button class="pill" aria-pressed={kind === k} onclick={() => (kind = k)}>{INSPO_LABEL[k]}</button>{/each}
      </div>
    {/if}
    {#if usedRooms.length > 1}
      <div class="f"><label for="bd-room">Room</label><select id="bd-room" bind:value={room}><option value="">All rooms</option>{#each usedRooms as s (s.id)}<option value={s.id}>{s.data.name}</option>{/each}</select></div>
    {/if}
  </div>
  <ul class="grid" data-testid="boards-list">
    {#each rows as i (i.id)}
      <li>
        <a class="shot" href={`#home/image/${i.id}`}>
          <img src={i.data.photo} alt="" />
          <span class="cap">{label(i)}</span>
        </a>
      </li>
    {/each}
  </ul>
{/if}

<HomeAdd kind="image" open={adding} {preset} />

<style>
  .head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.4rem 1.2rem; margin-bottom: 0.8rem; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.2rem); margin: 0.2rem 0; }
  .empty { margin: 1.2rem 0; }
  .filters { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.6rem 1.2rem; margin-bottom: 0.8rem; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .f { display: grid; gap: 0.2rem; min-width: 0; }
  .grid { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 10rem), 1fr)); gap: 0.8rem; }
  .grid li { display: grid; }
  .shot { box-sizing: border-box; display: grid; grid-template-rows: auto 1fr; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); color: inherit; text-decoration: none; overflow: hidden; }
  .shot:hover { border-color: var(--accent); }
  .shot:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .shot img { width: 100%; aspect-ratio: 1 / 1; object-fit: cover; display: block; background: var(--soft); }
  .cap { padding: 0.5rem 0.7rem 0.7rem; font-size: 0.95rem; overflow-wrap: anywhere; min-width: 0; }
</style>
