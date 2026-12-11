<script lang="ts">
  // Inside a chapter's window: what this chapter plants and pays off, with quick ways to add one.
  import { app } from '../app.svelte';
  import { THREAD_KIND_LABEL, plantedOf, threadsInChapter } from '../core/writing';

  type Row = { id: string; created_at: string; data: Record<string, any> };
  let { projectId, chapter }: { projectId: string; chapter: Row } = $props();

  const threads = $derived.by(() => {
    app.tick;
    return (app.store.list('thread') as Row[]).filter((t) => t.data.project === projectId);
  });
  const flat = $derived(threads.map((t) => ({ id: t.id, plants: plantedOf(t.data), payoff: t.data.payoff as string | null | undefined, status: (t.data.status ?? 'open') as string })));
  const here = $derived(threadsInChapter(flat, chapter.id));
  const byId = (id: string) => threads.find((t) => t.id === id)!;
  const payable = $derived(threads.filter((t) => (t.data.status ?? 'open') === 'open' && !plantedOf(t.data).includes(chapter.id)));
  /** Threads this chapter could also plant: every thread that is not planted here yet, except ones already set aside. */
  const hintable = $derived(threads.filter((t) => (t.data.status ?? 'open') !== 'dropped' && !plantedOf(t.data).includes(chapter.id)));
  const chapterIds = $derived.by(() => { app.tick; return (app.store.list('chapter') as Row[]).filter((c) => c.data.project === projectId).sort((a, b) => a.data.order - b.data.order).map((c) => c.id); });

  let mode = $state<'' | 'plant' | 'hint' | 'pay'>('');
  let hintId = $state('');
  let title = $state('');
  let payId = $state('');
  let err = $state<string | null>(null);

  function plant(e: SubmitEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) { err = 'Write what it is first, even a few words.'; return; }
    app.store.create('thread', { project: projectId, title: t.slice(0, 300), kind: 'foreshadow', plants: [chapter.id], planted: chapter.id }, { label: 'Add thread' });
    title = ''; err = null; mode = '';
  }
  function hint(e: SubmitEvent) {
    e.preventDefault();
    if (!hintId) { err = 'Choose which thread this chapter plants more of.'; return; }
    const ids = [...new Set([...plantedOf(byId(hintId).data), chapter.id])].sort((a, b) => { const i = chapterIds.indexOf(a), j = chapterIds.indexOf(b); return (i < 0 ? 1e9 : i) - (j < 0 ? 1e9 : j); });
    app.store.update(hintId, { plants: ids, planted: ids[0] ?? null }, 'Plant thread in chapter');
    hintId = ''; err = null; mode = '';
  }
  function pay(e: SubmitEvent) {
    e.preventDefault();
    if (!payId) { err = 'Choose which thread this chapter pays off.'; return; }
    app.store.update(payId, { status: 'paid', payoff: chapter.id }, 'Pay off thread');
    payId = ''; err = null; mode = '';
  }
  const href = (id: string) => `#writing/${projectId}/thread/${id}`;
</script>

<section class="ct" aria-labelledby={`ct-h-${chapter.id}`}>
  <h3 id={`ct-h-${chapter.id}`}>Threads</h3>
  {#if here.plants.length}
    <p class="lbl">Plants</p>
    <ul>{#each here.plants as p (p.id)}<li><a href={href(p.id)}>{byId(p.id).data.title}</a> <span class="muted small">{THREAD_KIND_LABEL[byId(p.id).data.kind] ?? ''}</span></li>{/each}</ul>
  {/if}
  {#if here.pays.length}
    <p class="lbl">Pays off</p>
    <ul>{#each here.pays as p (p.id)}<li><a href={href(p.id)}>{byId(p.id).data.title}</a></li>{/each}</ul>
  {/if}
  {#if !here.plants.length && !here.pays.length}
    <p class="muted small">This chapter doesn't plant or pay off anything yet.</p>
  {/if}

  {#if mode === 'plant'}
    <form class="f" onsubmit={plant} aria-label="This chapter plants something">
      <label for={`ct-t-${chapter.id}`}>What does it plant?</label>
      <input id={`ct-t-${chapter.id}`} type="text" bind:value={title} maxlength="300" autocomplete="off" placeholder="e.g. the red thread on her wrist" />
      {#if err}<p class="err" role="alert">{err}</p>{/if}
      <div class="row"><button class="btn primary" type="submit">Add</button><button class="btn" type="button" onclick={() => { mode = ''; err = null; }}>Cancel</button></div>
    </form>
  {:else if mode === 'hint'}
    <form class="f" onsubmit={hint} aria-label="This chapter hints at an existing thread">
      <label for={`ct-h-sel-${chapter.id}`}>Which thread does it hint at?</label>
      <select id={`ct-h-sel-${chapter.id}`} bind:value={hintId}>
        <option value="">Choose one</option>
        {#each hintable as t (t.id)}<option value={t.id}>{t.data.title}</option>{/each}
      </select>
      {#if err}<p class="err" role="alert">{err}</p>{/if}
      <div class="row"><button class="btn primary" type="submit">Plant it here too</button><button class="btn" type="button" onclick={() => { mode = ''; err = null; }}>Cancel</button></div>
    </form>
  {:else if mode === 'pay'}
    <form class="f" onsubmit={pay} aria-label="This chapter pays something off">
      <label for={`ct-p-${chapter.id}`}>Which open thread does it pay off?</label>
      <select id={`ct-p-${chapter.id}`} bind:value={payId}>
        <option value="">Choose one</option>
        {#each payable as t (t.id)}<option value={t.id}>{t.data.title}</option>{/each}
      </select>
      {#if err}<p class="err" role="alert">{err}</p>{/if}
      <div class="row"><button class="btn primary" type="submit">Pay it off here</button><button class="btn" type="button" onclick={() => { mode = ''; err = null; }}>Cancel</button></div>
    </form>
  {:else}
    <div class="row">
      <button class="btn" type="button" onclick={() => { mode = 'plant'; err = null; }}>This chapter plants something</button>
      {#if hintable.length}<button class="btn" type="button" onclick={() => { mode = 'hint'; err = null; }}>This chapter hints at an existing thread</button>{/if}
      {#if payable.length}<button class="btn" type="button" onclick={() => { mode = 'pay'; err = null; }}>This chapter pays something off</button>{/if}
    </div>
  {/if}
</section>

<style>
  .ct { border-top: 1px solid var(--line); padding-top: 0.9rem; display: grid; gap: 0.5rem; }
  h3 { margin: 0; font-size: 1.1rem; }
  .lbl { margin: 0.2rem 0 0; font-size: 0.8rem; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); }
  ul { margin: 0; padding-left: 1.1rem; display: grid; gap: 0.25rem; }
  li { overflow-wrap: anywhere; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .f { display: grid; gap: 0.5rem; }
  label { display: block; }
  .small { font-size: 0.85rem; }
  .err { color: var(--link); font-weight: 600; margin: 0; }
</style>
