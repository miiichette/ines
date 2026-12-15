<script lang="ts">
  // "To check": lines worked out from threads, chapters, scenes and the timeline. Nothing here changes the story.
  import { app } from '../app.svelte';
  import { checks, sortOut, toggleOff, type Flag } from '../core/checks';

  type Row = { id: string; created_at: string; data: Record<string, any> };
  let { project }: { project: Row } = $props();

  const mine = (type: string) => (app.store.list(type) as Row[]).filter((r) => r.data.project === project.id);
  const flags = $derived.by(() => {
    app.tick;
    return checks(
      project.id,
      mine('chapter').map((r) => ({ id: r.id, title: String(r.data.title), status: String(r.data.status), order: Number(r.data.order) })),
      mine('thread').map((r) => ({ id: r.id, title: String(r.data.title), status: String(r.data.status), payoff: r.data.payoff, plants: r.data.plants, planted: r.data.planted })),
      mine('scene').map((r) => ({ id: r.id, title: String(r.data.title), chapter: String(r.data.chapter), order: Number(r.data.order), who: r.data.who ?? [], events: r.data.events ?? [] })),
      mine('storyevent').map((r) => ({ id: r.id, text: String(r.data.text), side: String(r.data.side), chapter: r.data.chapter, aware: r.data.aware ?? [] })),
      mine('character').map((r) => ({ id: r.id, name: String(r.data.name) }))
    );
  });
  const off = $derived.by(() => { app.tick; return (app.store.get(project.id)?.data.checks_off as string[] | undefined) ?? []; });
  const sorted = $derived(sortOut(flags, off));
  let showAside = $state(false);
  let err = $state<string | null>(null);

  function setAside(f: Flag, hide: boolean) {
    try { app.store.update(project.id, { checks_off: toggleOff(off, f.key, hide) }, hide ? 'Set aside' : 'Show again'); err = null; }
    catch { err = 'That could not be saved.'; }
  }
  const GROUPS = [{ id: 'threads', name: 'Threads' }, { id: 'continuity', name: 'Continuity' }] as const;
</script>

<section class="chk" aria-labelledby="chk-h">
  <h2 id="chk-h">To check</h2>
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  {#if sorted.shown.length === 0}
    <p class="muted" data-testid="chk-empty">Nothing to check.</p>
  {:else}
    <p class="muted" data-testid="chk-count">{sorted.shown.length} {sorted.shown.length === 1 ? 'thing' : 'things'}</p>
    {#each GROUPS as g (g.id)}
      {@const items = sorted.shown.filter((f) => f.group === g.id)}
      {#if items.length}
        <h3>{g.name}</h3>
        <ul class="flags">
          {#each items as f (f.key)}
            <li>
              <span class="t">{f.text}</span>
              <span class="acts"><a class="btn small" href={`#${f.to}`}>Open</a><button class="btn small" onclick={() => setAside(f, true)}>Fine as is</button></span>
            </li>
          {/each}
        </ul>
      {/if}
    {/each}
  {/if}
  {#if sorted.aside.length}
    <p class="asidebar"><button class="btn small" aria-expanded={showAside} onclick={() => (showAside = !showAside)}>Set aside{' '}<span class="n">{sorted.aside.length}</span></button></p>
    {#if showAside}
      <ul class="flags aside">
        {#each sorted.aside as f (f.key)}
          <li>
            <span class="t">{f.text}</span>
            <span class="acts"><a class="btn small" href={`#${f.to}`}>Open</a><button class="btn small" onclick={() => setAside(f, false)}>Show again</button></span>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</section>

<style>
  .chk { display: grid; gap: 0.6rem; max-width: 52rem; min-width: 0; }
  h2, h3, p { margin: 0; }
  h3 { margin-top: 0.6rem; font-size: 1.05rem; }
  .flags { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
  .flags li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.6rem 0.9rem; align-items: center; border: 1px solid var(--line); border-radius: min(var(--r-card), 1rem); padding: 0.6rem 0.7rem 0.6rem 0.9rem; background: var(--surface); }
  .t { overflow-wrap: anywhere; line-height: 1.5; }
  .acts { display: flex; gap: 0.4rem; flex-wrap: wrap; justify-content: flex-end; }
  .aside li { opacity: 0.85; }
  .asidebar { margin-top: 0.6rem; }
  .n { margin-left: 0.2rem; }
  @media (max-width: 640px) {
    .flags li { grid-template-columns: minmax(0, 1fr); }
    .acts { justify-content: flex-start; }
  }
</style>
