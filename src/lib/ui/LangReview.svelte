<script lang="ts">
  import { tick } from 'svelte';
  import { app } from '../app.svelte';
  import { LANG_NAME, NEW_CHOICES, SIZE_CHOICES, answerPatch, buildSession, isNew, isReady, readyCounts, type Grade, type Lang, type WordData, type WordRow } from '../core/lang';
  import { dateFr } from '../core/library';
  import { addStarterWords } from './langActions';
  import Listen from './Listen.svelte';

  let { lang, running = false }: { lang: Lang; running?: boolean } = $props();

  type Row = WordRow & { created_at: string; deleted_at?: string | null };
  const words = $derived.by(() => { app.tick; return (app.store.list('word') as unknown as Row[]).filter((w) => w.data.lang === lang); });
  const counts = $derived(readyCounts(words, app.todayIso));
  const ready = $derived(counts.due + counts.fresh);
  const prefs = $derived(app.langs);
  const next = $derived.by(() => {
    const dues = words.filter((w) => !w.data.paused && !isReady(w.data, app.todayIso) && w.data.due).map((w) => w.data.due!).sort();
    return dues[0] ?? null;
  });
  const sessionSize = $derived(buildSession(words, app.todayIso, prefs.size, prefs.newMax).length);

  // ---- a session ----
  let queue = $state<string[] | null>(null);
  let idx = $state(0);
  let shown = $state(false);
  let reviewed = $state(0);
  let requeued = new Set<string>();
  let last = $state<{ id: string; idx: number; prev: Partial<WordData>; requeued: boolean } | null>(null);

  function begin() { queue = buildSession(words, app.todayIso, prefs.size, prefs.newMax); idx = 0; shown = false; reviewed = 0; requeued = new Set(); last = null; }
  $effect(() => {
    if (running && queue === null) begin();
    if (!running && queue !== null) queue = null;
  });
  const currentRow = $derived.by(() => { app.tick; return queue && idx < queue.length ? (app.store.get(queue[idx]!) as unknown as Row | undefined) : undefined; });
  // a word that was deleted or paused while the session was open is skipped
  $effect(() => {
    if (queue && idx < queue.length && (!currentRow || currentRow.deleted_at || currentRow.data.paused)) idx += 1;
  });
  const finished = $derived(!!queue && idx >= queue.length);

  async function show() { shown = true; await tick(); document.getElementById('lr-knew')?.focus(); }
  function grade(g: Grade) {
    const row = currentRow;
    if (!row || !queue) return;
    const prev: Partial<WordData> = { box: row.data.box ?? null, due: row.data.due ?? null, last: row.data.last ?? null, seen: row.data.seen ?? 0 };
    app.store.update(row.id, answerPatch(row.data, g, app.todayIso) as Record<string, unknown>, null);
    let again = false;
    if (g === 'not' && !requeued.has(row.id)) { requeued.add(row.id); queue = [...queue, row.id]; again = true; }
    last = { id: row.id, idx, prev, requeued: again };
    reviewed += 1; idx += 1; shown = false;
  }
  function undo() {
    if (!last || !queue) return;
    app.store.update(last.id, last.prev as Record<string, unknown>, null);
    if (last.requeued) { queue = queue.slice(0, -1); requeued.delete(last.id); }
    idx = last.idx; reviewed = Math.max(0, reviewed - 1); shown = false; last = null;
  }
  const stop = () => { location.hash = `study/languages/${lang}`; };
  const again = () => begin();

  let err = $state<string | null>(null);
  const source = $derived.by(() => { app.tick; const s = currentRow?.data.source; const m = s ? app.store.get(s) : null; return m && !m.deleted_at ? { id: m.id, title: String(m.data.title) } : null; });
  const lines = (s: string | undefined) => (s ?? '').split('\n').filter(Boolean);
</script>

{#if err}<p class="err" role="alert">{err}</p>{/if}

{#if !running}
  {#if words.length === 0}
    <p class="muted">No {LANG_NAME[lang]} words yet.</p>
    <div class="row">
      <button class="btn primary" onclick={() => addStarterWords(lang)}>Add the starter words</button>
      <a class="btn" href={`#study/languages/${lang}/words/add`}>Add a word</a>
    </div>
  {:else}
    <section class="card now" aria-labelledby="lr-h">
      <h2 id="lr-h">{ready} ready</h2>
      <p class="muted small">{counts.due} to see again · {counts.fresh} new · {counts.total} {counts.total === 1 ? 'word' : 'words'} in all</p>
      {#if ready === 0 && next}<p class="muted small">The next one comes back on {dateFr(next)}.</p>{/if}
      <div class="row">
        <a class="btn primary" class:off={sessionSize === 0} href={`#study/languages/${lang}/review`} aria-disabled={sessionSize === 0} tabindex={sessionSize === 0 ? -1 : undefined}>Review {sessionSize} {sessionSize === 1 ? 'word' : 'words'}</a>
      </div>
      <div class="sel">
        <div class="f"><label for="lr-size">Words in a session</label><select id="lr-size" value={prefs.size} onchange={(e) => app.setLangs({ size: Number(e.currentTarget.value) })}>{#each SIZE_CHOICES as n (n)}<option value={n}>{n}</option>{/each}</select></div>
        <div class="f"><label for="lr-new">New words in a session</label><select id="lr-new" value={prefs.newMax} onchange={(e) => app.setLangs({ newMax: Number(e.currentTarget.value) })}>{#each NEW_CHOICES as n (n)}<option value={n}>{n}</option>{/each}</select></div>
      </div>
    </section>
  {/if}
{:else if queue === null}
  <p class="muted">One moment.</p>
{:else if finished}
  <section class="card done" aria-labelledby="lr-d">
    <h2 id="lr-d">{reviewed ? 'Done for now' : 'Nothing to review'}</h2>
    {#if reviewed}<p class="muted">{reviewed} {reviewed === 1 ? 'answer' : 'answers'} saved.</p>{/if}
    <div class="row">
      {#if ready > 0}<button class="btn primary" onclick={again}>Another round</button>{/if}
      <button class="btn" onclick={stop}>Back</button>
      {#if last}<button class="linkbtn" onclick={undo}>Undo the last answer</button>{/if}
    </div>
  </section>
{:else if currentRow}
  {@const w = currentRow.data}
  <div class="top">
    <p class="muted small" aria-live="polite">{Math.min(idx + 1, queue.length)} of {queue.length}</p>
    <div class="acts">
      {#if last}<button class="linkbtn" onclick={undo}>Undo the last answer</button>{/if}
      <button class="linkbtn" onclick={stop}>Stop</button>
    </div>
  </div>
  <section class="card cardbox" aria-label="Card">
    {#if isNew(w)}<p class="tag">New</p>{/if}
    <p class="front" lang={lang}>{w.text}</p>
    <div class="listen"><Listen text={w.text} {lang} /></div>
    {#if !shown}
      <button class="btn primary big" onclick={show}>Show the answer</button>
    {:else}
      <div class="back">
        {#if w.reading}<p class="reading" lang={lang === 'ja' ? 'ja-Latn' : 'ko-Latn'}>{w.reading}</p>{/if}
        {#if w.alt}<p class="alt" lang={lang}>{w.alt}</p>{/if}
        <p class="meaning">{w.meaning}</p>
        {#if w.example}
          <div class="ex">
            {#each lines(w.example) as l, i (i)}<p class="exl" lang={i === 0 ? lang : undefined}>{l}</p>{/each}
            {#if w.example_meaning}<p class="muted">{w.example_meaning}</p>{/if}
          </div>
        {/if}
        {#if w.note}<p class="muted small">{w.note}</p>{/if}
        {#if source}<p class="small">From <a href={`#library/item/${source.id}`}>{source.title}</a></p>{/if}
      </div>
      <div class="grades" role="group" aria-label="How was it?">
        <button class="btn" onclick={() => grade('not')}>Not yet</button>
        <button class="btn" onclick={() => grade('almost')}>Almost</button>
        <button id="lr-knew" class="btn primary" onclick={() => grade('knew')}>Knew it</button>
      </div>
    {/if}
  </section>
{/if}

<style>
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; margin-top: 0.8rem; }
  .small { font-size: 0.9rem; }
  .err { margin: 0 0 0.6rem; font-weight: 600; color: var(--link); }
  .now { max-width: 36rem; display: grid; gap: 0.3rem; }
  .now h2 { margin: 0; font-size: 2rem; }
  .now p { margin: 0; }
  .off { opacity: 0.5; pointer-events: none; }
  .sel { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap: 0.8rem; margin-top: 1rem; }
  .f { display: grid; gap: 0.25rem; min-width: 0; }
  .top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.4rem 1rem; max-width: 36rem; margin-bottom: 0.4rem; }
  .top p { margin: 0; }
  .acts { display: flex; flex-wrap: wrap; gap: 0.4rem 1.2rem; }
  .cardbox { max-width: 36rem; display: grid; gap: 0.8rem; justify-items: center; text-align: center; padding: 1.6rem 1.2rem; min-width: 0; }
  .cardbox > * { min-width: 0; max-width: 100%; }
  .tag { margin: 0; display: inline-flex; align-items: center; min-height: 1.5rem; padding: 0 0.6rem; border-radius: var(--r-ctl); background: var(--accent); color: var(--accent-ink); font-size: 0.8rem; font-weight: 500; }
  .front { margin: 0; font-size: clamp(2.4rem, 11vw, 3.6rem); line-height: 1.2; overflow-wrap: anywhere; }
  .listen { min-height: 0; }
  .big { min-height: 48px; padding-inline: 1.6rem; }
  .back { display: grid; gap: 0.5rem; justify-items: center; width: 100%; }
  .back p { margin: 0; overflow-wrap: anywhere; }
  .reading { font-size: 1.15rem; color: var(--muted); }
  .alt { font-size: 1.4rem; }
  .meaning { font-size: 1.4rem; font-weight: 600; }
  .ex { display: grid; gap: 0.1rem; margin-top: 0.4rem; padding-top: 0.6rem; border-top: 1px solid var(--line); width: 100%; }
  .exl { font-size: 1.05rem; }
  .grades { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; width: 100%; }
  .grades .btn { min-height: 48px; padding-inline: 0.4rem; }
  .done { max-width: 36rem; }
  .done h2 { margin: 0 0 0.3rem; }
  .done p { margin: 0; }
</style>
