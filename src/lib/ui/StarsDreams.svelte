<script lang="ts">
  import { app } from '../app.svelte';
  import { dateFr } from '../core/library';
  import { dreamLabel, parseTags, recurring } from '../core/stars';
  import { backdropClose } from './dialog';
  import StarsTabs from './StarsTabs.svelte';

  let { adding = false }: { adding?: boolean } = $props();
  type Rec = { id: string; created_at?: string; data: Record<string, any> };
  const all = $derived.by(() => {
    app.tick;
    return (app.store.list('dream') as unknown as Rec[]).slice().sort((a, b) => (a.data.date === b.data.date ? ((b.created_at ?? '') < (a.created_at ?? '') ? -1 : 1) : a.data.date < b.data.date ? 1 : -1));
  });
  const again = $derived(recurring(all.map((r) => r.data as { date: string; tags?: string[] })));
  let q = $state('');
  let tag = $state<string | null>(null);
  const shown = $derived.by(() => {
    const s = q.trim().toLowerCase();
    return all.filter((r) => (!tag || (r.data.tags ?? []).some((t: string) => t.toLowerCase() === tag)) && (!s || [r.data.title, r.data.text, (r.data.tags ?? []).join(' ')].join(' ').toLowerCase().includes(s)));
  });

  let dlg = $state<HTMLDialogElement | null>(null);
  let date = $state('');
  let words = $state('');
  let err = $state<string | null>(null);
  $effect(() => {
    if (!dlg) return;
    if (adding && !dlg.open) { date = app.todayIso; dlg.showModal(); setTimeout(() => document.getElementById('dr-t')?.focus(), 40); }
    else if (!adding && dlg.open) dlg.close();
  });
  function onclosed() { err = null; if (adding) location.hash = 'stars/dreams'; }
  function add(e: SubmitEvent) {
    e.preventDefault();
    const t = words.trim();
    if (!date) { err = 'Choose the day.'; return; }
    if (!t) { err = 'Write what you remember first.'; return; }
    try {
      const rec = app.store.create('dream', { date, text: t.slice(0, 20000) }, { label: 'Add a dream' });
      words = '';
      location.hash = `stars/dream/${rec.id}/edit`;
    } catch (x) { err = x instanceof Error ? x.message : 'This could not be added.'; }
  }
</script>

<header class="head">
  <h1>Celestial Room</h1>
  <button class="btn primary" onclick={() => (location.hash = 'stars/dreams/add')}>Add a dream</button>
</header>
<StarsTabs current="dreams" />

{#if all.length === 0}
  <p class="muted empty">No dreams yet.</p>
{:else}
  {#if again.length}
    <div class="tags" role="group" aria-label="Tags that came back">
      {#each again as r (r.tag)}
        <button class="pill" aria-pressed={tag === r.tag} onclick={() => (tag = tag === r.tag ? null : r.tag)}>{r.tag} <span class="n">{r.n}</span></button>
      {/each}
    </div>
  {/if}
  {#if all.length > 5}
    <div class="f find"><label class="sr" for="dr-find">Search dreams</label><input id="dr-find" type="search" placeholder="Search dreams" autocomplete="off" bind:value={q} /></div>
  {/if}
  {#if shown.length === 0}
    <p class="muted">Nothing matches.</p>
  {:else}
    <ul class="list">
      {#each shown as r (r.id)}
        <li>
          <a href={`#stars/dream/${r.id}`}>
            <time class="muted small" datetime={r.data.date}>{dateFr(r.data.date)}</time>
            <span class="main">{dreamLabel(r.data as { date: string })}</span>
            {#if (r.data.tags ?? []).length}<span class="muted small">{(r.data.tags as string[]).join(' · ')}</span>{/if}
          </a>
        </li>
      {/each}
    </ul>
  {/if}
{/if}

<dialog bind:this={dlg} aria-labelledby="dr-h" use:backdropClose onclose={onclosed}>
  <form class="dlg" onsubmit={add}>
    <div class="dhead sticky-head"><h2 id="dr-h">Add a dream</h2><button type="button" class="btn" onclick={() => dlg?.close()}>Close</button></div>
    <div class="f"><label for="dr-d">Night of</label><input id="dr-d" type="date" bind:value={date} /></div>
    <div class="f"><label for="dr-t">What you remember</label><textarea id="dr-t" rows="6" maxlength="20000" bind:value={words}></textarea></div>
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
  .tags { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.8rem; }
  .n { margin-left: 0.3rem; opacity: 0.85; }
  .find { margin-bottom: 0.8rem; max-width: 26rem; }
  .list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; max-width: 52rem; }
  .list a { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.15rem; padding: 0.7rem 0.9rem; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); color: var(--ink); text-decoration: none; min-height: 44px; }
  .list a:hover { border-color: var(--accent); }
  .list a:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .main { font-weight: 600; overflow-wrap: anywhere; }
  .small { font-size: 0.9rem; overflow-wrap: anywhere; }
</style>
