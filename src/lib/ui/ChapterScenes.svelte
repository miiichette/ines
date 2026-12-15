<script lang="ts">
  // Inside a chapter's window: its scenes in order, who is in them, and a total that adds up.
  import { app } from '../app.svelte';
  import { castOf, scenesIn } from '../core/scenes';
  import { nextOrder, swapOrder } from '../core/writing';

  type Row = { id: string; created_at: string; data: Record<string, any> };
  let { projectId, chapter }: { projectId: string; chapter: Row } = $props();

  const all = $derived.by(() => { app.tick; return (app.store.list('scene') as Row[]).filter((s) => s.data.project === projectId); });
  const scenes = $derived(scenesIn(all as never, chapter.id) as unknown as Row[]);
  const people = $derived.by(() => { app.tick; return (app.store.list('character') as Row[]).filter((c) => c.data.project === projectId); });
  const nameOf = (id: string): string | undefined => people.find((p) => p.id === id)?.data.name;
  const cast = $derived(castOf(scenes as never).filter((c) => nameOf(c.id)));
  const fmt = (n: number) => n.toLocaleString('en-GB');

  let title = $state('');
  let err = $state<string | null>(null);
  function add(e: SubmitEvent) {
    e.preventDefault();
    if (!title.trim()) { err = 'Give the scene a title, even a working one.'; return; }
    app.store.create('scene', { project: projectId, chapter: chapter.id, title: title.trim().slice(0, 300), order: nextOrder(scenes.map((s) => s.data.order)) }, { label: 'Add scene' });
    title = ''; err = null;
  }
  function move(s: Row, dir: -1 | 1) {
    const changes = swapOrder(scenes.map((x) => ({ id: x.id, order: x.data.order as number })), s.id, dir);
    if (changes) for (const c of changes) app.store.update(c.id, { order: c.order }, 'Reorder scenes');
  }
  const open = (id: string) => { location.hash = `writing/${projectId}/${chapter.id}/${id}`; };
</script>

<section class="cs" aria-labelledby={`cs-h-${chapter.id}`}>
  <h3 id={`cs-h-${chapter.id}`}>Scenes</h3>
  {#if scenes.length}
    <ol class="list" aria-label="Scenes in order">
      {#each scenes as s, i (s.id)}
        {@const who = ((s.data.who as string[] | undefined) ?? []).map(nameOf).filter((n): n is string => !!n)}
        <li class="scene">
          <span class="n" aria-hidden="true">{i + 1}</span>
          <div class="body">
            <button class="stitle" onclick={() => open(s.id)}>{s.data.title}</button>
            <p class="meta muted small">{#if who.length}{who.join(', ')}{/if}{#if who.length && typeof s.data.words === 'number'}{' · '}{/if}{#if typeof s.data.words === 'number'}{fmt(s.data.words)} words{/if}</p>
          </div>
          <span class="arrows">
            <button class="icon" aria-label={`Move ${s.data.title} up`} disabled={i === 0} onclick={() => move(s, -1)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
            </button>
            <button class="icon" aria-label={`Move ${s.data.title} down`} disabled={i === scenes.length - 1} onclick={() => move(s, 1)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12l7 7 7-7" /></svg>
            </button>
          </span>
        </li>
      {/each}
    </ol>
  {/if}
  <form class="add" onsubmit={add}>
    <label class="sr" for={`cs-new-${chapter.id}`}>Name of a new scene</label>
    <input id={`cs-new-${chapter.id}`} type="text" placeholder="Add a scene" bind:value={title} maxlength="300" autocomplete="off" />
    <button class="btn" type="submit" aria-label="Add scene">Add</button>
  </form>
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  {#if cast.length}
    <p class="lbl">Who appears</p>
    <ul class="cast">{#each cast as c (c.id)}<li><a class="who" href={`#writing/${projectId}/character/${c.id}`}>{nameOf(c.id)}<span class="muted"> · {c.n}</span></a></li>{/each}</ul>
  {/if}
</section>

<style>
  .cs { display: grid; gap: 0.6rem; }
  .cs h3 { font-size: 1.3rem; }
  .list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
  .scene { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 0.2rem 0.7rem; align-items: center; padding: 0.35rem 0.6rem; border: 1px solid var(--line); border-radius: min(var(--r-card), 1rem); background: var(--page); }
  .n { width: 2rem; height: 2rem; border-radius: 50%; border: 2px solid var(--muted); display: grid; place-items: center; font-size: 0.8rem; font-weight: 700; color: var(--muted); }
  .body { min-width: 0; }
  .stitle { background: none; border: 0; padding: 0.3rem 0; min-height: 44px; text-align: left; font-weight: 600; font-size: 1rem; overflow-wrap: anywhere; width: 100%; color: var(--ink); }
  .meta { margin: 0 0 0.3rem; overflow-wrap: anywhere; }
  .arrows { display: flex; gap: 0.3rem; }
  .icon { width: 44px; height: 44px; border-radius: 12px; border: 1px solid var(--muted); background: transparent; display: inline-grid; place-items: center; color: var(--ink); }
  .icon[disabled] { opacity: 0.4; cursor: not-allowed; }
  .add { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .add input { flex: 1 1 12rem; min-width: 0; width: auto; }
  .small { font-size: 0.85rem; margin: 0; }
  .lbl { margin: 0.3rem 0 0; font-size: 0.8rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
  .cast { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .who { display: inline-flex; align-items: center; min-height: 44px; padding: 0 0.85rem; border-radius: var(--r-ctl); border: 1px solid var(--line); overflow-wrap: anywhere; text-decoration: none; color: var(--ink); }
  .err { color: var(--link); font-weight: 600; margin: 0; }
  @media (max-width: 640px) { .arrows { flex-direction: column; } .scene { padding: 0.35rem 0.5rem; } }
</style>
