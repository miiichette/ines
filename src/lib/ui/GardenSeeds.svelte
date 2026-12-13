<script lang="ts">
  import { app } from '../app.svelte';
  import { toggleTask } from '../core/tasks';
  import { NEXT_STAGE, STAGES, STAGE_LABEL, STAGE_NOTE, linkedSteps, seedsByStage, stageOf, type Stage } from '../core/garden';

  type Rec = { id: string; created_at: string; deleted_at?: string | null; data: Record<string, any> };
  const seeds = $derived.by(() => { app.tick; return app.store.list('seed') as Rec[]; });
  const links = $derived.by(() => { app.tick; return app.store.list('link') as Rec[]; });
  const by = $derived(seedsByStage(seeds as any) as Record<Stage, Rec[]>);
  const stepsOf = (id: string) => linkedSteps(id, links as any, (tid) => app.store.get(tid) as Rec | undefined);

  let title = $state('');
  let why = $state('');
  let err = $state<string | null>(null);
  function plant(e: SubmitEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) { err = 'Write a few words for the seed first.'; return; }
    app.store.create('seed', { title: t.slice(0, 200), why: why.trim().slice(0, 2000), stage: 'seed', moved: app.todayIso }, { label: 'Plant a seed' });
    title = ''; why = ''; err = null;
  }

  function move(s: Rec, to: Stage) {
    if (stageOf(s) === to) return;
    app.store.update(s.id, { stage: to, moved: app.todayIso }, 'Move a seed');
    app.toast(`“${s.data.title}” is now ${STAGE_LABEL[to].toLowerCase()}`, true);
  }

  // planting a first step: an ordinary task, linked to the seed, made in one undoable action
  let stepFor = $state<string | null>(null);
  let stepText = $state('');
  let stepErr = $state<string | null>(null);
  function plantStep(e: SubmitEvent, s: Rec) {
    e.preventDefault();
    const t = stepText.trim();
    if (!t) { stepErr = 'Write the first step first.'; return; }
    const taskId = crypto.randomUUID();
    app.store.transaction('Plant a first step', {
      create: [
        { type: 'task', id: taskId, data: { title: t.slice(0, 200), shelf: 'like', tier: 'normal', room: 'garden' } },
        { type: 'link', id: crypto.randomUUID(), data: { from: s.id, to: taskId, rel: 'seed-step' } }
      ]
    });
    app.toast('Added to your tasks, linked to this seed');
    stepText = ''; stepErr = null; stepFor = null;
  }
  const tick = (t: Rec) => toggleTask(app.store, t as any, app.todayIso);

  // editing one seed at a time
  let editing = $state<string | null>(null);
  let confirmDel = $state<string | null>(null);
  function saveField(s: Rec, field: 'title' | 'why', value: string) {
    const v = field === 'title' ? value.trim() : value;
    if (field === 'title' && !v) return; // a seed always keeps a name
    if (v === (s.data[field] ?? '')) return;
    app.store.update(s.id, { [field]: v.slice(0, field === 'title' ? 200 : 2000) }, null);
  }
  function del(s: Rec) { app.store.remove(s.id); confirmDel = null; editing = null; app.toast('Seed moved to the recycle bin. Its first steps stay in your tasks.', true); }
</script>

<p class="back"><a href="#garden">← The Garden</a></p>
<header class="head">
  <h1>Seeds</h1>
  <p class="muted lead">Things you want in your life, from small to big. A seed can rest for a year and wake up, or rest for good. Nothing is overdue, and nothing here is deleted by itself.</p>
</header>

<form class="card plant" onsubmit={plant} aria-label="Plant a seed">
  <label for="sd-t">A new seed</label>
  <input id="sd-t" type="text" maxlength="200" placeholder="Something you would like to grow" autocomplete="off" bind:value={title} />
  <label for="sd-w">Why it matters (optional)</label>
  <input id="sd-w" type="text" maxlength="2000" placeholder="A few words, only if you want" autocomplete="off" bind:value={why} />
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  <div class="row"><button class="btn primary" type="submit">Plant it</button></div>
</form>

<div class="cols" data-testid="seed-board">
  {#each STAGES as st (st)}
    <section class="col card" aria-labelledby={`sd-h-${st}`}>
      <h2 id={`sd-h-${st}`}>{STAGE_LABEL[st]} <span class="muted small n">{by[st].length}</span></h2>
      <p class="muted small">{STAGE_NOTE[st]}</p>
      {#each by[st] as s (s.id)}
        {@const steps = stepsOf(s.id)}
        <article class="seed" aria-label={`Seed: ${s.data.title}`}>
          {#if editing === s.id}
            <label for={`e-t-${s.id}`}>Name</label>
            <input id={`e-t-${s.id}`} type="text" maxlength="200" value={s.data.title} onchange={(e) => saveField(s, 'title', e.currentTarget.value)} />
            <label for={`e-w-${s.id}`}>Why it matters</label>
            <textarea id={`e-w-${s.id}`} maxlength="2000" rows="3" value={s.data.why ?? ''} onchange={(e) => saveField(s, 'why', e.currentTarget.value)}></textarea>
            <label for={`e-s-${s.id}`}>Stage</label>
            <select id={`e-s-${s.id}`} value={stageOf(s)} onchange={(e) => move(s, e.currentTarget.value as Stage)}>
              {#each STAGES as o}<option value={o}>{STAGE_LABEL[o]}</option>{/each}
            </select>
            <div class="row">
              <button class="btn" onclick={() => (editing = null)}>Done</button>
              {#if confirmDel === s.id}
                <button class="btn danger" onclick={() => del(s)}>Yes, move it to the recycle bin</button>
                <button class="btn" onclick={() => (confirmDel = null)}>Keep it</button>
              {:else}
                <button class="linkbtn" onclick={() => (confirmDel = s.id)}>Delete this seed…</button>
              {/if}
            </div>
          {:else}
            <b class="t">{s.data.title}</b>
            {#if s.data.why}<span class="muted small why">{s.data.why}</span>{/if}
            {#if steps.length}
              <ul class="steps" aria-label={`First steps for ${s.data.title}`}>
                {#each steps as t (t.id)}
                  <li>
                    <input type="checkbox" checked={!!t.data.done_at} aria-label={`Done: ${t.data.title}`} onchange={() => tick(t)} />
                    <button class="linkbtn" class:done={!!t.data.done_at} onclick={() => (app.openRecordId = t.id)}>{t.data.title}</button>
                  </li>
                {/each}
              </ul>
              {#if stageOf(s) === 'seed' && steps.some((t) => t.data.done_at)}<span class="muted small">A first step is done. Water it, if it feels true.</span>{/if}
            {/if}
            <div class="row">
              <button class="btn sm" aria-label={`${NEXT_STAGE[stageOf(s)].label}: ${s.data.title}`} onclick={() => move(s, NEXT_STAGE[stageOf(s)].to)}>{NEXT_STAGE[stageOf(s)].label}</button>
              {#if stageOf(s) !== 'resting' && stepFor !== s.id}<button class="btn sm" aria-label={`Plant a first step for ${s.data.title}`} onclick={() => { stepFor = s.id; stepText = ''; stepErr = null; }}>Plant a first step…</button>{/if}
              <button class="linkbtn" aria-label={`Edit seed: ${s.data.title}`} onclick={() => { editing = s.id; confirmDel = null; }}>Edit</button>
            </div>
            {#if stepFor === s.id}
              <form onsubmit={(e) => plantStep(e, s)} aria-label={`A first step for ${s.data.title}`}>
                <label for={`ps-${s.id}`}>A first step, as small as you like</label>
                <input id={`ps-${s.id}`} type="text" maxlength="200" placeholder="For example: measure the corner" autocomplete="off" bind:value={stepText} />
                {#if stepErr}<p class="err" role="alert">{stepErr}</p>{/if}
                <div class="row"><button class="btn primary sm" type="submit">Add as a task</button><button class="btn sm" type="button" onclick={() => (stepFor = null)}>Cancel</button></div>
              </form>
            {/if}
          {/if}
        </article>
      {:else}
        <p class="muted small empty">Nothing here, and that is fine.</p>
      {/each}
    </section>
  {/each}
</div>

<p class="muted small note">“Plant a first step” makes an ordinary task, linked to the seed. It is the same task in your Planner and on Today, so ticking it there shows here too. Ticking a step never moves a seed by itself.</p>

<style>
  .back { margin: 0 0 0.8rem; }
  .head { margin-bottom: 1rem; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.2rem); margin: 0.2rem 0; }
  .lead { max-width: 44rem; margin: 0; }
  .plant { display: grid; gap: 0.5rem; max-width: 40rem; margin-bottom: 1.2rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
  .err { margin: 0.2rem 0 0; font-weight: 600; color: var(--link); }
  .cols { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1rem; align-items: start; }
  @media (max-width: 1100px) { .cols { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 640px) { .cols { grid-template-columns: minmax(0, 1fr); } }
  .col { display: grid; gap: 0.6rem; align-content: start; min-width: 0; }
  .col h2 { font-size: 1.4rem; margin: 0; }
  .col p { margin: 0; }
  .n { font-family: var(--body); font-weight: 400; }
  .seed { display: grid; gap: 0.45rem; min-width: 0; border: 1px solid var(--line); border-radius: 0.9rem; padding: 0.8rem 0.9rem; background: var(--page); }
  .t { overflow-wrap: anywhere; }
  .why { overflow-wrap: anywhere; }
  .steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.1rem; }
  .steps li { display: flex; gap: 0.6rem; align-items: center; min-height: 44px; min-width: 0; }
  .steps input { width: 1.25rem; height: 1.25rem; flex: none; accent-color: var(--accent); }
  .steps .linkbtn { text-align: left; overflow-wrap: anywhere; min-width: 0; }
  .done { text-decoration: line-through; color: var(--muted); }
  form { display: grid; gap: 0.4rem; }
  .empty { padding: 0.3rem 0; }
  .note { max-width: 46rem; margin-top: 1rem; }
  .small { font-size: 0.9rem; }
</style>
