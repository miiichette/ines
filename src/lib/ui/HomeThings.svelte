<script lang="ts">
  import { app } from '../app.svelte';
  import { euros, ITEM_STATUS_LABEL, itemStatus, type ItemStatus } from '../core/home';
  import HomeAdd from './HomeAdd.svelte';
  import HomeTabs from './HomeTabs.svelte';

  let { adding = false, preset = null }: { adding?: boolean; preset?: string | null } = $props();
  type Any = { id: string; data: Record<string, any> };
  const all = $derived.by(() => { app.tick; return app.store.list('homeitem') as unknown as Any[]; });
  const spaces = $derived.by(() => { app.tick; return (app.store.list('space') as unknown as Any[]).slice().sort((a, b) => String(a.data.name).localeCompare(String(b.data.name))); });
  const roomName = (id: string | null | undefined) => spaces.find((s) => s.id === id)?.data.name as string | undefined;
  let status = $state<ItemStatus | 'all'>('all');
  let room = $state('');
  const present = $derived((['have', 'want', 'gone'] as ItemStatus[]).filter((s) => all.some((i) => itemStatus(i.data) === s)));
  const usedRooms = $derived(spaces.filter((s) => all.some((i) => i.data.space === s.id)));
  const rows = $derived(
    all
      .filter((i) => (status === 'all' ? itemStatus(i.data) !== 'gone' : itemStatus(i.data) === status))
      .filter((i) => !room || i.data.space === room)
      .sort((a, b) => String(a.data.name).localeCompare(String(b.data.name)))
  );
  $effect(() => { if (status !== 'all' && !present.includes(status)) status = 'all'; });
  $effect(() => { if (room && !usedRooms.some((s) => s.id === room)) room = ''; });
</script>

<header class="head">
  <h1>Home</h1>
  <button class="btn primary" onclick={() => (location.hash = 'home/things/add')}>Add a thing</button>
</header>
<HomeTabs current="things" />

{#if all.length === 0}
  <p class="muted empty">Nothing here yet.</p>
{:else}
  <div class="filters">
    {#if present.length > 1}
      <div class="chips" role="group" aria-label="Show">
        <button class="pill" aria-pressed={status === 'all'} onclick={() => (status = 'all')}>All</button>
        {#each present as s (s)}<button class="pill" aria-pressed={status === s} onclick={() => (status = s)}>{ITEM_STATUS_LABEL[s]}</button>{/each}
      </div>
    {/if}
    {#if usedRooms.length > 1}
      <div class="f"><label for="th-room">Room</label><select id="th-room" bind:value={room}><option value="">All rooms</option>{#each usedRooms as s (s.id)}<option value={s.id}>{s.data.name}</option>{/each}</select></div>
    {/if}
  </div>
  <ul class="list" data-testid="things-list">
    {#each rows as i (i.id)}
      <li>
        <a class="row" href={`#home/item/${i.id}`}>
          {#if i.data.photo}<img src={i.data.photo} alt="" />{:else}<span class="blank" aria-hidden="true">{Array.from(String(i.data.name))[0]?.toUpperCase()}</span>{/if}
          <span class="tx"><b>{i.data.name}</b><span class="muted small">{[roomName(i.data.space), itemStatus(i.data) !== 'have' ? ITEM_STATUS_LABEL[itemStatus(i.data)] : '', typeof i.data.price === 'number' ? euros(i.data.price) : ''].filter(Boolean).join(' · ')}</span></span>
        </a>
      </li>
    {/each}
  </ul>
{/if}

<HomeAdd kind="item" open={adding} {preset} />

<style>
  .head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.4rem 1.2rem; margin-bottom: 0.8rem; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.2rem); margin: 0.2rem 0; }
  .empty { margin: 1.2rem 0; }
  .filters { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.6rem 1.2rem; margin-bottom: 0.8rem; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .f { display: grid; gap: 0.2rem; min-width: 0; }
  .list { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr)); gap: 0.6rem; }
  .row { box-sizing: border-box; display: grid; grid-template-columns: 3.4rem minmax(0, 1fr); gap: 0.8rem; align-items: center; padding: 0.6rem 0.8rem; min-height: 44px; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); color: inherit; text-decoration: none; }
  .row:hover { border-color: var(--accent); }
  .row:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .row img, .blank { width: 3.4rem; height: 3.4rem; border-radius: var(--r-ctl); object-fit: cover; background: var(--soft); display: grid; place-items: center; font-family: var(--display); font-size: 1.4rem; color: var(--muted); }
  .tx { display: grid; gap: 0.1rem; min-width: 0; overflow-wrap: anywhere; }
  .small { font-size: 0.9rem; }
</style>
