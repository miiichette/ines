<script lang="ts">
  import { app } from '../app.svelte';
  import { IN_LIST, byline, kindLabel, kindOf, linkOf, memberIds, statusLabel, statusOf, type MediaRec } from '../core/library';
  import LibraryCover from './LibraryCover.svelte';

  type Rec = MediaRec & { data: Record<string, any> };
  const media = $derived.by(() => { app.tick; return app.store.list('media') as unknown as Rec[]; });
  const lists = $derived.by(() => { app.tick; return (app.store.list('medialist') as any[]).sort((a, b) => (a.data.name.toLowerCase() < b.data.name.toLowerCase() ? -1 : 1)); });
  const links = $derived.by(() => { app.tick; return app.store.list('link') as any[]; });
  const byId = $derived(new Map(media.map((m) => [m.id, m])));
  const membersOf = (lid: string) => memberIds(lid, links).map((i) => byId.get(i)).filter((m): m is Rec => !!m);

  let name = $state('');
  let err = $state<string | null>(null);
  function create(e: SubmitEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) { err = 'Name the collection first.'; return; }
    try { app.store.create('medialist', { name: n.slice(0, 120) }, { label: 'Add a collection' }); name = ''; err = null; }
    catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  }
  function rename(id: string, el: HTMLInputElement, old: string) {
    const v = el.value.trim();
    if (!v) { el.value = old; return; }
    app.store.update(id, { name: v.slice(0, 120) }, null);
  }
  function addTo(listId: string, el: HTMLSelectElement) {
    const mid = el.value;
    el.value = '';
    if (mid) app.store.link(mid, listId, IN_LIST);
  }
  function take(mid: string, listId: string) {
    const l = linkOf(mid, listId, links);
    if (l) app.store.remove(l.id);
  }
  let confirmDel = $state<string | null>(null);
  function del(l: any) {
    app.store.remove(l.id);
    confirmDel = null;
    app.toast(`“${l.data.name.slice(0, 60)}” moved to the recycle bin. What was on it stays in the Library.`, true);
  }
</script>

<p class="back"><a href="#library">← Library</a></p>
<h1>Collections</h1>

<form class="card new" onsubmit={create} aria-label="Add a collection">
  <label for="ll-name">New collection</label>
  <input id="ll-name" type="text" maxlength="120" autocomplete="off" bind:value={name} />
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  <div><button class="btn primary" type="submit">Add</button></div>
</form>

<div class="lists">
  {#each lists as l (l.id)}
    {@const mem = membersOf(l.id)}
    {@const rest = media.filter((m) => !mem.some((x) => x.id === m.id))}
    <section class="card" aria-label={`Collection: ${l.data.name}`}>
      <label class="sr" for={`ll-n-${l.id}`}>Name of this collection</label>
      <input id={`ll-n-${l.id}`} class="nm" type="text" maxlength="120" value={l.data.name} onchange={(e) => rename(l.id, e.currentTarget, l.data.name)} />
      {#if mem.length}
        <ul class="mem">
          {#each mem as m (m.id)}
            <li>
              <a class="ml" href={`#library/item/${m.id}`}>
                <span class="mini"><LibraryCover data={m.data} variant="mini" /></span>
                <span class="mt"><b>{m.data.title}</b><span class="muted small">{[kindLabel(kindOf(m)), byline(m), statusLabel(kindOf(m), statusOf(m))].filter(Boolean).join(' · ')}</span></span>
              </a>
              <button class="linkbtn" aria-label={`Take ${m.data.title} off ${l.data.name}`} onclick={() => take(m.id, l.id)}>Take off</button>
            </li>
          {/each}
        </ul>
      {/if}
      {#if rest.length}
        <div class="f"><label for={`ll-a-${l.id}`}>Add something</label>
          <select id={`ll-a-${l.id}`} value="" onchange={(e) => addTo(l.id, e.currentTarget)}>
            <option value="">Choose…</option>
            {#each rest as m (m.id)}<option value={m.id}>{m.data.title}</option>{/each}
          </select>
        </div>
      {/if}
      <div class="row">
        {#if confirmDel === l.id}
          <button class="btn danger" onclick={() => del(l)}>Yes, move it to the recycle bin</button>
          <button class="btn" onclick={() => (confirmDel = null)}>Keep it</button>
        {:else}
          <button class="linkbtn" onclick={() => (confirmDel = l.id)}>Delete this collection…</button>
        {/if}
      </div>
    </section>
  {/each}
</div>

<style>
  .back { margin: 0 0 0.8rem; }
  .back a { display: inline-flex; align-items: center; min-height: 44px; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.2rem); margin: 0.2rem 0 1rem; }
  .new { display: grid; gap: 0.5rem; max-width: 40rem; margin-bottom: 1.2rem; }
  .lists { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr)); gap: 1rem; align-items: start; }
  .card { display: grid; gap: 0.7rem; min-width: 0; }
  .nm { font-family: var(--display); font-size: 1.3rem; }
  .mem { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.2rem; }
  .mem li { display: flex; gap: 0.6rem; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--line); min-height: 44px; }
  .ml { display: flex; gap: 0.7rem; align-items: center; min-width: 0; flex: 1; min-height: 44px; color: inherit; text-decoration: none; }
  .ml:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; border-radius: 0.3rem; }
  .mini { flex: none; display: block; width: 2.4rem; aspect-ratio: 2 / 3; }
  .mt { display: grid; min-width: 0; }
  .mt b { overflow-wrap: anywhere; }
  .f { display: grid; gap: 0.25rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
  .err { margin: 0; font-weight: 600; color: var(--link); }
  .small { font-size: 0.9rem; }
</style>
