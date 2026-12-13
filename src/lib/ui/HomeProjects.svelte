<script lang="ts">
  import { app } from '../app.svelte';
  import { PROJECT_STATUS, PROJECT_STATUS_LABEL, projectStatus, PROJECT_KIND_LABEL, projectKind } from '../core/home';
  import HomeAdd from './HomeAdd.svelte';
  import HomeTabs from './HomeTabs.svelte';

  let { adding = false, preset = null }: { adding?: boolean; preset?: string | null } = $props();
  type Any = { id: string; data: Record<string, any> };
  const all = $derived.by(() => { app.tick; return app.store.list('homeproject') as unknown as Any[]; });
  const spaces = $derived.by(() => { app.tick; return app.store.list('space') as unknown as Any[]; });
  const roomName = (id: string | null | undefined) => spaces.find((s) => s.id === id)?.data.name as string | undefined;
  let status = $state<'open' | 'all'>('open');
  const rank = (p: Any) => PROJECT_STATUS.indexOf(projectStatus(p.data));
  const order = ['doing', 'planned', 'idea', 'done'];
  const rows = $derived(
    all
      .filter((p) => status === 'all' || projectStatus(p.data) !== 'done')
      .sort((a, b) => order.indexOf(projectStatus(a.data)) - order.indexOf(projectStatus(b.data)) || String(a.data.title).localeCompare(String(b.data.title)))
  );
  const doneCount = $derived(all.filter((p) => projectStatus(p.data) === 'done').length);
  void rank;
</script>

<header class="head">
  <h1>Home</h1>
  <button class="btn primary" onclick={() => (location.hash = 'home/projects/add')}>Add a project</button>
</header>
<HomeTabs current="projects" />

{#if all.length === 0}
  <p class="muted empty">No projects yet.</p>
{:else}
  {#if doneCount}
    <div class="chips" role="group" aria-label="Show">
      <button class="pill" aria-pressed={status === 'open'} onclick={() => (status = 'open')}>Open</button>
      <button class="pill" aria-pressed={status === 'all'} onclick={() => (status = 'all')}>All</button>
    </div>
  {/if}
  <ul class="list" data-testid="projects-list">
    {#each rows as p (p.id)}
      <li>
        <a class="row" href={`#home/project/${p.id}`}>
          <b>{p.data.title}</b>
          <span class="muted small">{[PROJECT_STATUS_LABEL[projectStatus(p.data)], PROJECT_KIND_LABEL[projectKind(p.data)], roomName(p.data.space), p.data.landlord ? 'Landlord to ask' : ''].filter(Boolean).join(' · ')}</span>
        </a>
      </li>
    {/each}
  </ul>
{/if}

<HomeAdd kind="project" open={adding} {preset} />

<style>
  .head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.4rem 1.2rem; margin-bottom: 0.8rem; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.2rem); margin: 0.2rem 0; }
  .empty { margin: 1.2rem 0; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.8rem; }
  .list { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; }
  .row { box-sizing: border-box; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.15rem; padding: 0.8rem 1rem; min-height: 44px; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); color: inherit; text-decoration: none; overflow-wrap: anywhere; }
  .row:hover { border-color: var(--accent); }
  .row:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .small { font-size: 0.9rem; }
</style>
