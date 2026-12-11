<script lang="ts">
  import { app } from '../app.svelte';
  import { roomById } from '../rooms';

  let draft = $state('');
  let query = $state('');
  let showArchived = $state(false);

  const notes = $derived.by(() => {
    app.tick;
    const q = query.trim().toLowerCase();
    return app.store
      .list('note')
      .filter((n) => !n.data.conflict_of || true)
      .filter((n) => !!n.data.archived === showArchived)
      .filter((n) => !q || String(n.data.text).toLowerCase().includes(q) || (n.data.tags as string[] | undefined)?.some((t) => t.toLowerCase().includes(q)))
      .sort((a, b) => Number(!!b.data.pinned) - Number(!!a.data.pinned));
  });

  function add() {
    const text = draft.trim();
    if (!text) return;
    app.store.create('note', { text }, { label: 'Add note' });
    draft = '';
  }
  function makeTask(id: string) {
    const n = app.store.get(id)!;
    const [first, ...rest] = String(n.data.text).split('\n');
    const t = app.store.create('task', { title: (first ?? '').trim().slice(0, 200) || 'Untitled', shelf: 'like', tier: app.effective, ...(rest.join('\n').trim() ? { notes: rest.join('\n').trim() } : {}), ...(n.data.room ? { room: n.data.room } : {}) }, { label: 'Turn note into task' });
    app.store.link(id, t.id, 'became');
    app.store.update(id, { converted_to: t.id }, null);
    app.toast('Made a task. The note is kept.', true);
  }
  function togglePin(id: string, v: boolean) { app.store.update(id, { pinned: !v }, v ? 'Unpin' : 'Pin'); }
  function archive(id: string, v: boolean) { app.store.update(id, { archived: !v }, v ? 'Restore from archive' : 'Archive note'); app.toast(v ? 'Back in the Inbox' : 'Archived', true); }
  function del(id: string) { app.store.remove(id); app.toast('Moved to the recycle bin', true); }
  const firstLine = (s: unknown) => String(s).split('\n')[0]!.slice(0, 140);
</script>

<h1>Inbox</h1>
<p class="muted lead">Put anything here without deciding what it is. Turn it into something later, or never.</p>

<form class="card add" onsubmit={(e) => { e.preventDefault(); add(); }}>
  <label for="inbox-add" class="sr">New note</label>
  <textarea id="inbox-add" rows="2" bind:value={draft} placeholder="What is on your mind?"
    onkeydown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); add(); } }}></textarea>
  <button class="btn primary" type="submit">Add to Inbox</button>
</form>

<div class="tools">
  <label class="sr" for="inbox-q">Search notes</label>
  <input id="inbox-q" type="search" placeholder="Search notes and tags" bind:value={query} />
  <button class="pill" aria-pressed={showArchived} onclick={() => (showArchived = !showArchived)}>{showArchived ? 'Showing archive' : 'Show archive'}</button>
</div>

{#if notes.length === 0}
  <p class="empty card">{query ? 'Nothing matches that search.' : showArchived ? 'The archive is empty.' : 'Your Inbox is empty. That is a perfectly good state.'}</p>
{/if}

<ul>
  {#each notes as n (n.id)}
    <li class="card note" id={`rec-${n.id}`}>
      <button class="text" onclick={() => (app.openRecordId = n.id)}>
        {#if n.data.pinned}<span class="eyebrow">Pinned · </span>{/if}{firstLine(n.data.text) || 'Empty note'}
      </button>
      <div class="meta muted">
        {#if roomById(n.data.room as string)}<span>{roomById(n.data.room as string)?.name}</span>{/if}
        {#each (n.data.tags as string[] | undefined) ?? [] as tag}<span>#{tag}</span>{/each}
        {#if n.data.converted_to}<span>Became a task</span>{/if}
        {#if n.data.conflict_of}<span>Saved copy from a clash between two devices</span>{/if}
      </div>
      <div class="actions">
        {#if !n.data.converted_to}<button class="linkbtn" onclick={() => makeTask(n.id)}>Make a task</button>{/if}
        <button class="linkbtn" onclick={() => togglePin(n.id, !!n.data.pinned)}>{n.data.pinned ? 'Unpin' : 'Pin'}</button>
        <button class="linkbtn" onclick={() => archive(n.id, !!n.data.archived)}>{n.data.archived ? 'Unarchive' : 'Archive'}</button>
        <button class="linkbtn" onclick={() => del(n.id)}>Delete</button>
      </div>
    </li>
  {/each}
</ul>

<style>
  h1 { font-size: 3rem; margin-bottom: 0.3rem; }
  .lead { margin-bottom: 1.4rem; }
  .add { display: grid; gap: 0.7rem; margin-bottom: 1rem; }
  .tools { display: flex; gap: 0.7rem; flex-wrap: wrap; margin-bottom: 1rem; }
  .tools input { flex: 1 1 14rem; }
  ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 0.8rem; }
  .note { padding: 0.9rem 1.2rem; display: grid; gap: 0.2rem; }
  .text { background: none; border: 0; text-align: left; font-size: 1.05rem; min-height: 44px; padding: 0.3rem 0; }
  .meta { display: flex; gap: 0.8rem; flex-wrap: wrap; font-size: 0.82rem; }
  .actions { display: flex; flex-wrap: wrap; gap: 0.2rem; margin-left: -0.6rem; }
  .empty { color: var(--muted); }
</style>
