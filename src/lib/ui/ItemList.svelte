<script lang="ts">
  // A short list the owner can add to, edit line by line, and remove from. Saves on every change.
  type Item = { t: string; src: 'wiki' | 'mine' };
  let { items, label, placeholder = 'Add one', onchange }: { items: Item[]; label: string; placeholder?: string; onchange: (items: Item[]) => void } = $props();
  const uid = Math.random().toString(36).slice(2, 8);
  let draft = $state('');

  function add(e: SubmitEvent) {
    e.preventDefault();
    const t = draft.trim();
    if (!t) return;
    onchange([...items, { t: t.slice(0, 500), src: 'mine' }]);
    draft = '';
  }
  function edit(i: number, value: string) {
    const t = value.trim().slice(0, 500);
    const next = items.slice();
    if (!t) next.splice(i, 1);
    else if (t !== items[i]!.t) next[i] = { t, src: 'mine' }; // reworded: it is now the owner's own line
    else return;
    onchange(next);
  }
  const remove = (i: number) => onchange(items.filter((_, k) => k !== i));

  /** Grows the box to fit its text, so a long sentence is never cut off. */
  function grow(node: HTMLTextAreaElement) {
    const fit = () => { node.style.height = 'auto'; node.style.height = node.scrollHeight + 2 + 'px'; };
    fit();
    node.addEventListener('input', fit);
    const ro = new ResizeObserver(fit); // the box is narrower on a phone, or after a window resize
    ro.observe(node);
    return { destroy() { node.removeEventListener('input', fit); ro.disconnect(); } };
  }
  const commitOnEnter = (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); (e.currentTarget as HTMLTextAreaElement).blur(); } };
</script>

{#if items.length}
  <ul class="items" aria-label={label}>
    {#each items as it, i (i + it.t)}
      <li>
        <textarea rows="1" use:grow aria-label={`${label}, line ${i + 1}`} value={it.t} maxlength="500" onkeydown={commitOnEnter} onchange={(e) => edit(i, e.currentTarget.value)}></textarea>
        {#if it.src === 'wiki'}<span class="tag" title="Taken from the wiki snapshot. Reword it and it becomes your own line.">wiki</span>{/if}
        <button class="icon" type="button" aria-label={`Remove: ${it.t}`} onclick={() => remove(i)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </li>
    {/each}
  </ul>
{/if}
<form class="add" onsubmit={add}>
  <label class="sr" for={`add-${uid}`}>{label}: add a line</label>
  <input id={`add-${uid}`} type="text" bind:value={draft} {placeholder} maxlength="500" autocomplete="off" />
  <button class="btn" type="submit">Add</button>
</form>

<style>
  .items { list-style: none; margin: 0 0 0.6rem; padding: 0; display: grid; gap: 0.4rem; }
  li { display: flex; gap: 0.4rem; align-items: center; }
  li textarea { flex: 1; min-width: 0; resize: none; overflow: hidden; min-height: 44px; line-height: 1.4; }
  .tag { font-size: 0.72rem; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); border: 1px solid var(--line); border-radius: 999px; padding: 0.1rem 0.5rem; white-space: nowrap; }
  .icon { min-width: 44px; min-height: 44px; display: inline-flex; align-items: center; justify-content: center; border: 1px solid var(--line); border-radius: var(--r-ctl); background: transparent; }
  .add { display: flex; gap: 0.5rem; }
  .add input { flex: 1; min-width: 0; }
</style>
