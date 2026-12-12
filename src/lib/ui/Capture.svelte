<script lang="ts">
  import { backdropClose } from './dialog';
  import { app } from '../app.svelte';
  const KEY = 'ines.draft.capture';
  let dlg: HTMLDialogElement;
  let text = $state('');
  let kind = $state<'note' | 'task' | 'affirmation'>('note');

  $effect(() => {
    if (app.captureOpen && !dlg.open) {
      try { text = localStorage.getItem(KEY) ?? ''; } catch { text = ''; }
      dlg.showModal();
      queueMicrotask(() => dlg.querySelector('textarea')?.focus());
    }
    if (!app.captureOpen && dlg?.open) dlg.close();
  });

  function keep() {
    try { text ? localStorage.setItem(KEY, text) : localStorage.removeItem(KEY); } catch { /* storage may be unavailable */ }
  }
  function save() {
    const t = text.trim();
    if (!t) return;
    if (kind === 'note') app.store.create('note', { text: t }, { label: 'Add note' });
    else if (kind === 'task') app.store.create('task', { title: t.split('\n')[0]!.slice(0, 200), shelf: 'like', tier: app.effective, ...(t.includes('\n') ? { notes: t.split('\n').slice(1).join('\n') } : {}) }, { label: 'Add task' });
    else app.store.create('affirmation', { text: t.slice(0, 500) }, { label: 'Add line' });
    app.toast(kind === 'note' ? 'Saved to your Inbox' : kind === 'task' ? 'Added to Today' : 'Added to your lines', true);
    text = '';
    keep();
    app.captureOpen = false;
  }
</script>

<dialog bind:this={dlg} aria-labelledby="cap-h" use:backdropClose onclose={() => (app.captureOpen = false)} oncancel={keep}>
  <form onsubmit={(e) => { e.preventDefault(); save(); }} class="f">
    <h2 id="cap-h">Capture</h2>
    <label class="sr" for="cap-t">What is on your mind?</label>
    <textarea id="cap-t" rows="5" bind:value={text} oninput={keep} placeholder="Anything. You can decide what it is later."
      onkeydown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); save(); } }}></textarea>
    <fieldset>
      <legend class="sr">Save it as</legend>
      <label><input type="radio" bind:group={kind} value="note" /> Note (Inbox)</label>
      <label><input type="radio" bind:group={kind} value="task" /> Task for today</label>
      <label><input type="radio" bind:group={kind} value="affirmation" /> A line for Today</label>
    </fieldset>
    <p class="muted hint">An unfinished draft is kept on this device until you save it. Ctrl or Cmd + Enter saves.</p>
    <div class="row">
      <button type="button" class="btn" onclick={() => (app.captureOpen = false)}>Close</button>
      <button class="btn primary" type="submit">Save</button>
    </div>
  </form>
</dialog>

<style>
  .f { padding: 1.4rem; display: grid; gap: 0.9rem; }
  h2 { font-size: 2rem; }
  fieldset { border: 0; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 0.4rem 1.2rem; }
  fieldset label { display: inline-flex; align-items: center; gap: 0.4rem; min-height: 44px; font-weight: 400; }
  input[type='radio'] { width: 1.2rem; height: 1.2rem; min-height: 0; accent-color: var(--accent); }
  .hint { font-size: 0.85rem; }
  .row { display: flex; justify-content: flex-end; gap: 0.6rem; }
</style>
