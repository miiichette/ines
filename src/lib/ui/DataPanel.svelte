<script lang="ts">
  import { app } from '../app.svelte';
  import { applyImportMerge, previewImport, type ImportPreview } from '../core/backup';
  import { exportBackupFile } from '../download';
  import { cameFromGoogle } from '../core/legacy';

  // $state.raw: the preview's records are handed to device storage, which cannot copy Svelte's reactive proxies.
  let preview = $state.raw<ImportPreview | null>(null);
  let fileName = $state('');
  let readError = $state<string | null>(null);
  let confirmEmpty = $state(false);
  let confirmGoogle = $state(false);
  let eraseText = $state('');
  let busy = $state(false);
  let purgeError = $state<string | null>(null);

  /** Events copied from Google Calendar in earlier versions. They are ordinary events now; this lets you clear them in one go. */
  const fromGoogle = $derived.by(() => { app.tick; return cameFromGoogle(app.store.list('event') as unknown as { id: string; data: Record<string, unknown> }[]); });
  function clearGoogleCopies() {
    const rows = fromGoogle.slice();
    for (const r of rows) app.store.remove(r.id);
    confirmGoogle = false;
    app.toast(`${rows.length} event${rows.length === 1 ? '' : 's'} moved to the recycle bin. You can restore them from there.`);
  }
  const trash = $derived.by(() => { app.tick; return app.store.trash().filter((r) => r.type !== 'link' && r.type !== 'pref'); });
  const label = (r: { type: string; data: Record<string, unknown> }) =>
    String(r.type === 'journal' ? `Journal page, ${r.data.day}` : r.type === 'letter' ? `Letter, written ${r.data.written}` : r.type === 'closing' ? `Closing the day, ${r.data.day}` : r.type === 'routinelog' ? `Routine ticks, ${r.data.day}` : r.type === 'case' ? [r.data.org, r.data.subject].filter(Boolean).join(' · ') : r.type === 'inspo' ? (r.data.caption || 'Inspiration image') : r.type === 'txn' ? (r.data.label || r.data.category || 'Money record') : r.type === 'recurring' ? r.data.label : r.type === 'limit' ? `Limit, ${r.data.name || 'the whole month'}` : r.type === 'account' ? 'Balance' : r.type === 'reading' ? `Reading, ${r.data.date}` : r.type === 'dream' ? `Dream, ${r.data.date}` : r.type === 'chart' ? `Chart, ${r.data.name}` : r.data.title ?? r.data.name ?? r.data.text ?? r.type).split('\n')[0]!.slice(0, 80);

  async function pick(e: Event) {
    readError = null; preview = null;
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    fileName = f.name;
    try { preview = previewImport(app.store, JSON.parse(await f.text())); }
    catch { readError = 'That file could not be read. Is it an Inès backup (.json)?'; }
    input.value = '';
  }
  function merge() {
    if (!preview?.ok) return;
    const n = applyImportMerge(app.store, preview);
    app.toast(n ? `Restored ${n} record${n === 1 ? '' : 's'}` : 'Nothing needed restoring');
    preview = null;
  }
  async function empty() {
    busy = true; purgeError = null;
    const ids = app.store.trash().map((r) => r.id);
    try {
      const remote = app.store.trash().filter((r) => r.rev > 0).map((r) => r.id);
      if (app.adapter && remote.length) await app.adapter.purge(remote);
      app.store.dropLocal(ids);
      confirmEmpty = false;
      app.toast('Recycle bin emptied');
    } catch (e) { purgeError = `Could not empty the bin: ${(e as Error).message}. Nothing was deleted.`; }
    busy = false;
  }
  async function erase() {
    if (eraseText !== 'ERASE') return;
    app.store.replaceAll([]);
    await app.store.flush();
    await app.db.wipe();
    eraseText = '';
    app.toast('This device’s copy was erased');
  }
</script>

<h2>Backup</h2>
<button class="btn primary" onclick={exportBackupFile}>Download a backup</button>

<h2>Restore</h2>
<label class="btn pickbtn" for="bk-file">Choose a backup file</label>
<input id="bk-file" class="sr" type="file" accept="application/json,.json" onchange={pick} />
{#if readError}<p class="err" role="alert">{readError}</p>{/if}
{#if preview}
  <div class="card prev" role="status">
    <p><strong>{fileName}</strong></p>
    {#if preview.ok}
      <p>{preview.toAdd} to add, {preview.toUpdate} to update, {preview.unchanged} already the same.{#if preview.newerThanApp} {preview.newerThanApp} come from a newer version of the app and are kept untouched.{/if}</p>
      <div class="row"><button class="btn primary" onclick={merge}>Restore into my data</button><button class="btn" onclick={() => (preview = null)}>Cancel</button></div>
    {:else}
      <p class="err">This file cannot be restored:</p>
      <ul>{#each preview.errors.slice(0, 8) as e}<li>{e}</li>{/each}</ul>
      {#if preview.errors.length > 8}<p class="muted">…and {preview.errors.length - 8} more.</p>{/if}
      <button class="btn" onclick={() => (preview = null)}>Close</button>
    {/if}
  </div>
{/if}

{#if fromGoogle.length > 0}
  <h2>Events that came from Google Calendar</h2>
  <p class="muted">Google Calendar is no longer connected. {fromGoogle.length} event{fromGoogle.length === 1 ? '' : 's'} copied from it earlier {fromGoogle.length === 1 ? 'is' : 'are'} still here as {fromGoogle.length === 1 ? 'an ordinary event' : 'ordinary events'}, and nothing in Google was touched. Keep them, or move them all to the recycle bin (you can restore them from there).</p>
  {#if confirmGoogle}
    <div class="row"><span class="small">Move {fromGoogle.length} event{fromGoogle.length === 1 ? '' : 's'} to the recycle bin?</span><button class="btn danger" onclick={clearGoogleCopies}>Yes, move them</button><button class="btn" onclick={() => (confirmGoogle = false)}>Keep them</button></div>
  {:else}
    <button class="btn" onclick={() => (confirmGoogle = true)}>Move them to the recycle bin…</button>
  {/if}
{/if}

<h2>Recycle bin</h2>
{#if trash.length === 0}
  <p class="muted">Nothing here.</p>
{:else}
  <ul class="bin">
    {#each trash as r (r.id)}
      <li><span><span class="eyebrow">{r.type}</span> {label(r)}</span><button class="linkbtn" onclick={() => { app.store.restore(r.id); app.toast('Restored'); }}>Restore</button></li>
    {/each}
  </ul>
  {#if confirmEmpty}
    <p class="err">This permanently deletes {app.store.trash().length} item{app.store.trash().length === 1 ? '' : 's'} (and the links attached to them). It cannot be undone.</p>
    <div class="row"><button class="btn danger" disabled={busy} onclick={empty}>Delete them forever</button><button class="btn" onclick={() => (confirmEmpty = false)}>Keep them</button></div>
  {:else}
    <button class="btn" onclick={() => (confirmEmpty = true)}>Empty the recycle bin…</button>
  {/if}
  {#if purgeError}<p class="err" role="alert">{purgeError}</p>{/if}
{/if}

{#if !app.cloud}
  <h2>Erase this device</h2>
  <p class="muted">Cloud sync is not set up, so this device holds the only copy. Download a backup first. Type ERASE to confirm.</p>
  <div class="row"><label class="sr" for="erase">Type ERASE</label><input id="erase" type="text" bind:value={eraseText} style="max-width: 12rem" /><button class="btn danger" disabled={eraseText !== 'ERASE'} onclick={erase}>Erase everything here</button></div>
{/if}

<style>
  h2 { font-size: 2rem; margin: 1.8rem 0 0.4rem; }
  .pickbtn { display: inline-flex; align-items: center; margin-top: 0.4rem; }
  :global(#bk-file:focus-visible + *) { outline: var(--focus); }
  .err { color: var(--link); font-weight: 600; margin: 0.6rem 0; }
  .prev { margin-top: 1rem; display: grid; gap: 0.5rem; }
  .row { display: flex; gap: 0.6rem; flex-wrap: wrap; align-items: center; margin-top: 0.6rem; }
  .bin { list-style: none; padding: 0; margin: 0.6rem 0 1rem; }
  .bin li { display: flex; justify-content: space-between; align-items: center; gap: 1rem; border-bottom: 1px solid var(--line); min-height: 44px; }
</style>
