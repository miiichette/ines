<script lang="ts">
  import { app } from '../app.svelte';
  import { ROOM_LIST } from '../rooms';
  import { SHELVES, TIERS } from '../core/schemas';

  let dlg: HTMLDialogElement;
  let error = $state<string | null>(null);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: Record<string, unknown> = {};

  const rec = $derived.by(() => { app.tick; return app.openRecordId ? app.store.get(app.openRecordId) ?? null : null; });
  let stepDraft = $state('');
  let tagsText = $state('');
  let loadedFor = '';

  $effect(() => {
    if (rec && !dlg.open) { error = null; dlg.showModal(); }
    if (!rec && dlg?.open) dlg.close();
    if (rec && loadedFor !== rec.id) { loadedFor = rec.id; tagsText = ((rec.data.tags as string[] | undefined) ?? []).join(', '); stepDraft = ''; }
  });

  /** Edits save automatically a moment after you stop typing, and immediately when you leave the field or close. */
  function change(patch: Record<string, unknown>, now = false) {
    pending = { ...pending, ...patch };
    if (timer) clearTimeout(timer);
    if (now) flush();
    else timer = setTimeout(flush, 500);
  }
  function flush() {
    if (timer) { clearTimeout(timer); timer = null; }
    if (!rec || !Object.keys(pending).length) return;
    const p = pending;
    pending = {};
    try { app.store.update(rec.id, p); error = null; }
    catch (e) { error = rec.type === 'task' ? 'A task needs a title, so that change was not saved.' : (e as Error).message; }
  }
  function close() { flush(); app.openRecordId = null; }
  function remove() {
    if (!rec) return;
    pending = {};
    app.store.remove(rec.id);
    app.openRecordId = null;
    app.toast('Moved to the recycle bin', true);
  }
  function saveTags() {
    change({ tags: tagsText.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean) }, true);
  }
  function addStep() {
    if (!rec || !stepDraft.trim()) return;
    flush();
    app.store.update(rec.id, { steps: [...((rec.data.steps as { text: string; done: boolean }[] | undefined) ?? []), { text: stepDraft.trim(), done: false }] });
    stepDraft = '';
  }
  function toggleStep(i: number) {
    if (!rec) return;
    const steps = [...(rec.data.steps as { text: string; done: boolean }[])];
    steps[i] = { ...steps[i]!, done: !steps[i]!.done };
    app.store.update(rec.id, { steps });
  }
  function removeStep(i: number) {
    if (!rec) return;
    app.store.update(rec.id, { steps: (rec.data.steps as unknown[]).filter((_, j) => j !== i) });
  }
  const SHELF_LABEL: Record<string, string> = { holds: 'Today holds', like: 'I’d like to', wait: 'Can wait', forward: 'Looking forward to' };
  const TIER_LABEL: Record<string, string> = { recovery: 'Shown on every day, even Recovery days', normal: 'Shown on Normal and High-energy days', high: 'Shown on High-energy days only' };
</script>

<dialog bind:this={dlg} aria-labelledby="rec-h" onclose={() => { flush(); app.openRecordId = null; }}>
  {#if rec}
    <div class="f">
      <div class="top">
        <h2 id="rec-h">{rec.type === 'task' ? 'Task' : rec.type === 'note' ? 'Note' : rec.type === 'affirmation' ? 'A line for Today' : 'Record'}</h2>
        <button class="btn" onclick={close}>Done</button>
      </div>
      {#if error}<p class="err" role="alert">{error}</p>{/if}
      {#if rec.deleted_at}<p class="card soft">This is in the recycle bin. Restore it from Settings, Data.</p>{/if}

      {#if rec.type === 'task'}
        <label for="t-title">Title</label>
        <input id="t-title" type="text" value={String(rec.data.title ?? '')} oninput={(e) => change({ title: e.currentTarget.value })} onblur={flush} />
        <div class="grid">
          <div><label for="t-shelf">Where it sits</label>
            <select id="t-shelf" value={rec.data.shelf ?? 'like'} onchange={(e) => change({ shelf: e.currentTarget.value }, true)}>{#each SHELVES as s}<option value={s}>{SHELF_LABEL[s]}</option>{/each}</select></div>
          <div><label for="t-tier">When it appears</label>
            <select id="t-tier" value={rec.data.tier ?? 'normal'} onchange={(e) => change({ tier: e.currentTarget.value }, true)}>{#each TIERS as s}<option value={s}>{TIER_LABEL[s]}</option>{/each}</select></div>
          <div><label for="t-room">Room</label>
            <select id="t-room" value={rec.data.room ?? ''} onchange={(e) => change({ room: e.currentTarget.value || null }, true)}><option value="">None</option>{#each ROOM_LIST as r}<option value={r.id}>{r.name}</option>{/each}</select></div>
          <div><label for="t-min">Minutes (estimate)</label>
            <input id="t-min" type="number" min="1" max="1440" value={rec.data.minutes ?? ''} onchange={(e) => change({ minutes: e.currentTarget.value ? Number(e.currentTarget.value) : null }, true)} /></div>
        </div>
        <fieldset>
          <legend>Steps</legend>
          {#each (rec.data.steps as { text: string; done: boolean }[] | undefined) ?? [] as s, i}
            <div class="step">
              <label class="chk"><input type="checkbox" checked={s.done} onchange={() => toggleStep(i)} /> <span class:done={s.done}>{s.text}</span></label>
              <button class="linkbtn" aria-label={`Remove step ${s.text}`} onclick={() => removeStep(i)}>Remove</button>
            </div>
          {/each}
          <form class="addstep" onsubmit={(e) => { e.preventDefault(); addStep(); }}>
            <label class="sr" for="t-step">New step</label>
            <input id="t-step" type="text" placeholder="Add a small step" bind:value={stepDraft} />
            <button class="btn" type="submit">Add</button>
          </form>
        </fieldset>
        <label for="t-notes">Notes</label>
        <textarea id="t-notes" rows="3" value={String(rec.data.notes ?? '')} oninput={(e) => change({ notes: e.currentTarget.value })} onblur={flush}></textarea>
      {:else if rec.type === 'note'}
        <label for="n-text">Text</label>
        <textarea id="n-text" rows="8" value={String(rec.data.text ?? '')} oninput={(e) => change({ text: e.currentTarget.value })} onblur={flush}></textarea>
        <div class="grid">
          <div><label for="n-tags">Tags (separated by commas)</label><input id="n-tags" type="text" bind:value={tagsText} onblur={saveTags} /></div>
          <div><label for="n-room">Room</label>
            <select id="n-room" value={rec.data.room ?? ''} onchange={(e) => change({ room: e.currentTarget.value || null }, true)}><option value="">None</option>{#each ROOM_LIST as r}<option value={r.id}>{r.name}</option>{/each}</select></div>
        </div>
      {:else if rec.type === 'affirmation'}
        <label for="a-text">Line</label>
        <textarea id="a-text" rows="3" value={String(rec.data.text ?? '')} oninput={(e) => change({ text: e.currentTarget.value })} onblur={flush}></textarea>
      {:else}
        <p class="muted">This kind of record has no editor yet.</p>
      {/if}

      <div class="foot">
        <span class="muted small">Saved automatically.</span>
        {#if !rec.deleted_at}<button class="btn danger" onclick={remove}>Delete</button>{/if}
      </div>
    </div>
  {/if}
</dialog>

<style>
  .f { padding: 1.4rem; display: grid; gap: 0.7rem; max-height: 90dvh; overflow: auto; }
  .top, .foot { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
  h2 { font-size: 2rem; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 0.8rem; }
  fieldset { border: 1px solid var(--line); border-radius: 14px; padding: 0.7rem 1rem; display: grid; gap: 0.3rem; }
  legend { padding: 0 0.4rem; font-weight: 500; }
  .step { display: flex; justify-content: space-between; align-items: center; gap: 0.6rem; }
  .chk { display: flex; align-items: center; gap: 0.6rem; min-height: 44px; font-weight: 400; }
  .chk input { width: 1.2rem; height: 1.2rem; accent-color: var(--accent); }
  .done { text-decoration: line-through; color: var(--muted); }
  .addstep { display: flex; gap: 0.5rem; }
  .err { color: var(--link); font-weight: 600; }
  .small { font-size: 0.85rem; }
  .soft { background: var(--soft); }
</style>
