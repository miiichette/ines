<script lang="ts">
  import { untrack } from 'svelte';
  import { app } from '../app.svelte';
  import { MOODS, MOOD_LABEL, PROMPTS, pageOfDay, sameDayEarlier, type Mood } from '../core/garden';
  import { addDaysIso, dayLong, dayShort } from '../core/planner';

  // One instance per day (the parent keys it by day), so this day never changes under a pending save.
  let { day: dayProp }: { day: string } = $props();
  const day = untrack(() => dayProp);

  type Rec = { id: string; created_at: string; data: Record<string, any> };
  const pages = $derived.by(() => { app.tick; return app.store.list('journal') as Rec[]; });
  const rec = $derived(pageOfDay(pages as any, day) as Rec | null);
  const goods = $derived.by(() => { app.tick; return app.store.list('goodthing') as Rec[]; });
  const g = $derived(app.garden);
  const isToday = $derived(day === app.todayIso);
  const yearAgo = $derived(g.yearAgo && isToday ? (sameDayEarlier(pages as any, day) as unknown as Rec[]) : []);
  const yearAgoGood = $derived(g.yearAgo && isToday ? goods.filter((x) => x.data.day.slice(5) === day.slice(5) && x.data.day < day).sort((a, b) => (a.data.day < b.data.day ? 1 : -1)) : []);

  let draft = $state('');
  let mood = $state<Mood | null>(null);
  let hide = $state(true);
  let star = $state(false);
  let created: string | null = null; // the page made on this screen, until the list catches up
  let touched = false;
  let saveState = $state<'idle' | 'saving' | 'saved' | 'error'>('idle');
  let timer: ReturnType<typeof setTimeout> | null = null;
  let err = $state<string | null>(null);
  let confirmDel = $state(false);
  let promptAt = $state(0);

  // load the day's page into the editor once, and take it in if it arrives late (a sync finishing while she opens the page)
  let loaded = false;
  $effect(() => {
    const r = rec;
    untrack(() => {
      if (!loaded) {
        loaded = true;
        draft = r?.data.text ?? ''; mood = r?.data.mood ?? null; hide = r?.data.hide_search ?? true; star = r?.data.starred ?? false;
        promptAt = [...day].reduce((a, c) => a + c.charCodeAt(0), 0) % PROMPTS.length;
      } else if (r && !touched && draft === '' && r.data.text) { draft = r.data.text; mood = r.data.mood ?? null; hide = r.data.hide_search ?? true; star = r.data.starred ?? false; }
    });
  });

  const pageId = () => rec?.id ?? created;
  function save() {
    timer = null;
    const id = pageId();
    const text = draft;
    try {
      if (!id) {
        if (text === '' && !mood) return; // nothing written, no page
        created = app.store.create('journal', { day, text, mood, hide_search: hide, starred: star }, { undoable: false }).id;
      } else {
        const cur = app.store.get(id);
        if (!cur || cur.deleted_at) return;
        if (cur.data.text === text && (cur.data.mood ?? null) === mood && (cur.data.hide_search ?? true) === hide && (cur.data.starred ?? false) === star) { saveState = 'saved'; return; }
        app.store.update(id, { text, mood, hide_search: hide, starred: star }, null);
      }
      saveState = 'saved'; err = null;
    } catch (e) {
      saveState = 'error'; err = e instanceof Error ? e.message : 'This page could not be saved.';
    }
  }
  function flush() { if (timer) { clearTimeout(timer); timer = null; } if (touched) save(); }
  function changed() { touched = true; saveState = 'saving'; if (timer) clearTimeout(timer); timer = setTimeout(save, 600); }
  $effect(() => () => flush());

  function setMood(m: Mood) { mood = mood === m ? null : m; changed(); }
  function remove() {
    const id = pageId();
    if (timer) { clearTimeout(timer); timer = null; }
    touched = false;
    if (id) app.store.remove(id);
    app.toast('Page moved to the recycle bin', true);
    location.hash = 'garden';
  }
  function done() { flush(); location.hash = 'garden'; }
  const prev = $derived(addDaysIso(day, -1));
  const next = $derived(day < app.todayIso ? addDaysIso(day, 1) : null);
  const stateText = $derived(saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved' : saveState === 'error' ? 'Not saved' : '');
</script>

<svelte:window onpagehide={flush} />

<div class="page">
  <p class="back"><a href="#garden">← The Garden</a></p>
  <div class="top">
    <div>
      <p class="eyebrow">{isToday ? 'Today' : 'A page'}</p>
      <h1>{dayLong(day)} <span class="yr">{day.slice(0, 4)}</span></h1>
    </div>
    {#if stateText}<span class="chip" class:bad={saveState === 'error'} role="status" aria-live="polite">{stateText}</span>{/if}
  </div>
  {#if err}<p class="err" role="alert">{err}</p>{/if}

  <div class="prompt">
    <p class="ptext" data-testid="prompt">{PROMPTS[promptAt]}</p>
    <button class="round" onclick={() => (promptAt = (promptAt + 1) % PROMPTS.length)} aria-label="Show another prompt">↻</button>
  </div>

  <div class="paper">
    <label class="sr" for="jt">Your page for {dayLong(day)}</label>
    <textarea id="jt" placeholder="Write anything. Or nothing." bind:value={draft} oninput={changed} onblur={flush} maxlength="200000"></textarea>
  </div>

  <div class="moods" role="group" aria-label="Mood">
    {#each MOODS as m}<button class="pill" aria-pressed={mood === m} onclick={() => setMood(m)}>{MOOD_LABEL[m]}</button>{/each}
  </div>
  <label class="sw"><input type="checkbox" bind:checked={hide} onchange={changed} /> Keep this page out of search</label>
  <label class="sw"><input type="checkbox" bind:checked={star} onchange={changed} /> Star this page</label>

  {#if yearAgo.length || yearAgoGood.length}
    <details class="card year">
      <summary>A year ago today</summary>
      {#if yearAgoGood.length}<ul>{#each yearAgoGood as x (x.id)}<li><span class="muted small">{x.data.day.slice(0, 4)}</span> {x.data.text}</li>{/each}</ul>{/if}
      {#each yearAgo as p (p.id)}<p><a href={`#garden/page/${p.data.day}`}>A page from {dayShort(p.data.day)} {p.data.day.slice(0, 4)} </a></p>{/each}
    </details>
  {/if}

  <div class="row">
    <button class="btn primary" onclick={done}>Done</button>
  </div>
  <nav class="row days" aria-label="Other days">
    <a href={`#garden/page/${prev}`}>← {dayShort(prev)}</a>
    {#if next}<a href={`#garden/page/${next}`}>{dayShort(next)} →</a>{/if}
  </nav>

  {#if pageId()}
    {#if confirmDel}
      <div class="row"><button class="btn danger" onclick={remove}>Yes, move this page to the recycle bin</button><button class="btn" onclick={() => (confirmDel = false)}>Keep it</button></div>
    {:else}
      <button class="linkbtn" onclick={() => (confirmDel = true)}>Delete this page…</button>
    {/if}
  {/if}
</div>

<style>
  .page { max-width: 46rem; margin: 0 auto; display: grid; gap: 1rem; }
  .back { margin: 0; }
  .top { display: flex; justify-content: space-between; gap: 1rem; align-items: flex-start; flex-wrap: wrap; }
  h1 { font-size: clamp(2rem, 5vw, 2.8rem); margin: 0.1rem 0 0; overflow-wrap: anywhere; }
  .yr { color: var(--muted); font-size: 0.6em; }
  .chip { font-size: 0.8rem; font-weight: 600; padding: 0.15rem 0.7rem; border: 1px solid var(--accent); color: var(--link); border-radius: 999px; white-space: nowrap; }
  .chip.bad { border-color: var(--link); }
  .err { margin: 0; font-weight: 600; color: var(--link); }
  .prompt { display: flex; gap: 0.6rem; align-items: center; justify-content: space-between; }
  .ptext { margin: 0; font-family: var(--display); font-style: italic; font-size: 1.15rem; line-height: 1.4; color: var(--muted); min-width: 0; overflow-wrap: anywhere; }
  .round { flex: none; width: 44px; height: 44px; border-radius: 50%; border: 1px solid var(--line); background: var(--surface); color: var(--ink); font-size: 1.2rem; line-height: 1; cursor: pointer; }
  .moods { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; }
  .moods .pill { width: 100%; min-height: 44px; justify-content: center; text-align: center; }
  .paper { border: 1px solid var(--line); border-radius: 1.2rem; background: var(--surface); padding: 1.2rem 1.4rem; }
  textarea { width: 100%; min-height: 14rem; border: 0; background: transparent; resize: vertical; font-family: var(--display); font-size: 1.25rem; line-height: 1.7; color: var(--ink); padding: 0; box-sizing: border-box; }
  textarea:focus-visible { outline: 2px solid var(--accent); outline-offset: 6px; border-radius: 6px; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .sw { display: flex; gap: 0.7rem; align-items: center; min-height: 44px; cursor: pointer; }
  .sw input { width: 1.25rem; height: 1.25rem; accent-color: var(--accent); }
  .year summary { cursor: pointer; min-height: 44px; display: flex; align-items: center; font-weight: 600; }
  .year summary::-webkit-details-marker { display: none; }
  .year summary::before { content: ''; flex: none; width: 0.5rem; height: 0.5rem; margin-right: 0.75rem; border-right: 2px solid currentColor; border-bottom: 2px solid currentColor; transform: rotate(-45deg); transition: transform 0.15s; }
  .year[open] > summary::before { transform: rotate(45deg); }
  @media (prefers-reduced-motion: reduce) { .year summary::before { transition: none; } }
  .year ul { list-style: none; padding: 0; margin: 0.2rem 0 0.6rem; }
  .days { justify-content: space-between; }
  .days a { min-height: 44px; display: inline-flex; align-items: center; }
  .small { font-size: 0.9rem; }
</style>
