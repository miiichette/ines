<script lang="ts">
  import { app } from '../app.svelte';
  import { projectStatus, itemStatus } from '../core/home';
  import HomeAdd from './HomeAdd.svelte';
  import HomeTabs from './HomeTabs.svelte';

  let { adding = false }: { adding?: boolean } = $props();
  type Sp = { id: string; data: { name: string; photo?: string | null } };
  type Any = { id: string; data: Record<string, any> };
  const spaces = $derived.by(() => { app.tick; return (app.store.list('space') as unknown as Sp[]).slice().sort((a, b) => a.data.name.localeCompare(b.data.name)); });
  const projects = $derived.by(() => { app.tick; return app.store.list('homeproject') as unknown as Any[]; });
  const items = $derived.by(() => { app.tick; return app.store.list('homeitem') as unknown as Any[]; });
  const images = $derived.by(() => { app.tick; return app.store.list('inspo') as unknown as Any[]; });
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  function line(id: string): string {
    const p = projects.filter((x) => x.data.space === id && projectStatus(x.data) !== 'done').length;
    const t = items.filter((x) => x.data.space === id && itemStatus(x.data) !== 'gone').length;
    const b = images.filter((x) => x.data.space === id).length;
    return [p ? plural(p, 'project', 'projects') : '', t ? plural(t, 'thing', 'things') : '', b ? plural(b, 'image', 'images') : ''].filter(Boolean).join(' · ');
  }
</script>

<header class="head">
  <h1>Home</h1>
  <button class="btn primary" onclick={() => (location.hash = 'home/add')}>Add a room</button>
</header>
<HomeTabs current="rooms" />

{#if spaces.length === 0}
  <p class="muted empty">No rooms yet.</p>
{:else}
  <ul class="grid" data-testid="rooms-list">
    {#each spaces as s (s.id)}
      <li>
        <a class="rcard" href={`#home/room/${s.id}`}>
          <span class="ph">{#if s.data.photo}<img src={s.data.photo} alt="" />{:else}<span class="blank" aria-hidden="true">{Array.from(s.data.name)[0]?.toUpperCase()}</span>{/if}</span>
          <span class="pt"><b>{s.data.name}</b>{#if line(s.id)}<span class="muted small">{line(s.id)}</span>{/if}</span>
        </a>
      </li>
    {/each}
  </ul>
{/if}

<HomeAdd kind="space" open={adding} />

<style>
  .head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.4rem 1.2rem; margin-bottom: 0.8rem; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.2rem); margin: 0.2rem 0; }
  .empty { margin: 1.2rem 0; }
  .grid { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 9.5rem), 1fr)); gap: 0.8rem; }
  .grid li { display: grid; }
  .rcard { box-sizing: border-box; display: grid; grid-template-rows: auto 1fr; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); color: inherit; text-decoration: none; overflow: hidden; }
  .rcard:hover { border-color: var(--accent); }
  .rcard:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .ph { display: block; aspect-ratio: 4 / 3; background: var(--soft); overflow: hidden; }
  .ph img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .blank { display: grid; place-items: center; height: 100%; font-family: var(--display); font-size: 3rem; color: var(--muted); }
  .pt { display: grid; gap: 0.15rem; padding: 0.7rem 0.8rem 0.9rem; min-width: 0; align-content: start; overflow-wrap: anywhere; }
  .small { font-size: 0.9rem; }
</style>
