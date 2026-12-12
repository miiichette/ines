<script lang="ts">
  import { app } from '../app.svelte';
  import { SIZES } from '../core/schemas';
  import {
    KIND_LABEL, MAX_STEPS, SIZE_LABEL, buildBreakdownPrompt, durationLabel, mergeSteps, parseBreakdown, summarize,
    type Size, type Step
  } from '../core/breakdown';
  import { copyText } from './clipboard';
  import { MIN_TIMINGS } from '../core/learned';
  import { focus } from './focusState.svelte';
  import { currentTimes } from './times';

  let { id }: { id: string } = $props();

  const rec = $derived.by(() => { app.tick; return app.store.get(id) ?? null; });
  const steps = $derived(((rec?.data.steps as Step[] | undefined) ?? []));
  const times = $derived(currentTimes());
  const sum = $derived(summarize(steps, times.minutes));
  const templates = $derived.by(() => { app.tick; return app.store.list<{ title: string; steps: Step[] }>('steptemplate').sort((a, b) => a.data.title.localeCompare(b.data.title)); });

  const summaryText = $derived.by(() => {
    const bits = [`${plural(sum.open, 'step')} left`];
    if (sum.workMin) bits.push(`about ${durationLabel(sum.workMin)} of work`);
    if (sum.unsized && sum.workMin) bits.push(`${sum.unsized} without a size`);
    if (sum.waits) bits.push(`${sum.waits} to wait for`);
    return bits.join(' · ');
  });

  let draft = $state('');
  let context = $state('');
  let pasted = $state('');
  let tplName = $state('');
  let note = $state<string | null>(null);
  let confirmTpl = $state<string | null>(null);

  const prompt = $derived(buildBreakdownPrompt(String(rec?.data.title ?? ''), context));
  const parsed = $derived(pasted.trim() ? parseBreakdown(pasted, MAX_STEPS) : null);

  const foundText = $derived.by(() => {
    if (!parsed) return '';
    const s = parsed.steps;
    const buy = s.filter((x) => x.kind === 'buy').length, wait = s.filter((x) => x.kind === 'wait').length;
    let out = `Found ${plural(s.length, 'step')}`;
    if (buy) out += `, ${buy} to buy`;
    if (wait) out += `, ${wait} to wait for`;
    out += '.';
    if (s.some((x) => !x.size && x.kind !== 'wait')) out += ' Steps without a size can be sized in the list afterwards.';
    if (parsed.ignored) out += ` ${plural(parsed.ignored, 'line')} ignored (headings or blank).`;
    if (parsed.shortened) out += ` ${plural(parsed.shortened, 'line')} shortened to 300 characters.`;
    if (parsed.overflow) out += ` ${parsed.overflow} too many for one task.`;
    return out;
  });

  function save(next: Step[]) {
    try { app.store.update(id, { steps: next }); note = null; }
    catch (e) { note = (e as Error).message; }
  }
  function add() {
    const t = draft.trim();
    if (!t) return;
    const m = mergeSteps(steps, [{ text: t.slice(0, 300), done: false }]);
    if (!m.added) { note = m.duplicates ? 'That step is already in the list.' : `A task can hold ${MAX_STEPS} steps. Split this one into two tasks if it needs more.`; return; }
    save(m.steps); draft = '';
  }
  /** Close this window and open the focus window on one step, or on the whole task when there is none to pick. */
  function startFocus(step: number | null) {
    const taskId = id; // read it first: closing the window removes the record this prop comes from
    app.openRecordId = null;
    focus.begin(taskId, step);
  }
  function toggle(i: number) { save(steps.map((s, j) => (j === i ? { ...s, done: !s.done } : s))); }
  function remove(i: number) { save(steps.filter((_, j) => j !== i)); }
  function setSize(i: number, v: string) {
    save(steps.map((s, j) => (j === i ? { ...s, size: (v || null) as Size | null } : s)));
  }
  async function copyPrompt() { app.toast((await copyText(prompt)) ? 'Prompt copied. Paste it into Claude.' : 'Could not copy. Select the text and press Ctrl or Cmd + C.'); }
  async function copyBuy() { app.toast((await copyText(sum.buy.join('\n'))) ? 'Shopping list copied' : 'Could not copy. Select the text and press Ctrl or Cmd + C.'); }

  function addPasted() {
    if (!parsed || !parsed.steps.length) return;
    const m = mergeSteps(steps, parsed.steps);
    if (!m.added) { note = 'Every one of those steps is already in the list.'; return; }
    save(m.steps);
    const bits = [`Added ${m.added} step${m.added === 1 ? '' : 's'}`];
    if (m.duplicates) bits.push(`${m.duplicates} already there`);
    if (m.overflow + parsed.overflow) bits.push(`${m.overflow + parsed.overflow} left out: a task holds ${MAX_STEPS} steps`);
    app.toast(bits.join(', '));
    pasted = '';
  }

  function useTemplate(tid: string) {
    const t = templates.find((x) => x.id === tid);
    if (!t) return;
    const m = mergeSteps(steps, t.data.steps.map((s) => ({ ...s, done: false })));
    if (!m.added) { note = 'Every step of that template is already here.'; return; }
    save(m.steps);
    app.toast(`Added ${m.added} step${m.added === 1 ? '' : 's'} from “${t.data.title}”`);
  }
  function saveTemplate() {
    const title = (tplName.trim() || String(rec?.data.title ?? '')).trim();
    if (!title || !steps.length) return;
    try {
      app.store.create('steptemplate', { title, steps: steps.map(({ done: _d, took: _t, ...s }) => s) }, { label: `Template ${title}` });
      tplName = '';
      app.toast(`Saved “${title}” as a template`);
    } catch (e) { note = (e as Error).message; }
  }
  function deleteTemplate(tid: string, title: string) {
    app.store.remove(tid);
    confirmTpl = null;
    app.toast(`Template “${title}” moved to the recycle bin. Restore it from Settings, Data.`);
  }
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
</script>

<fieldset>
  <legend>Steps</legend>
  {#if steps.length}
    <p class="muted small" data-testid="steps-summary">{summaryText}</p>
  {/if}
  {#each steps as s, i (i)}
    <div class="step">
      <label class="chk"><input type="checkbox" checked={s.done} onchange={() => toggle(i)} /> <span class:done={s.done}>{s.text}</span></label>
      {#if !s.done && s.kind !== 'wait'}
        <button class="linkbtn go" aria-label={`Start a timer for step ${s.text}`} onclick={() => startFocus(i)}>Start</button>
      {/if}
      <span class="side">
        {#if s.kind && s.kind !== 'do'}<span class="tag" data-kind={s.kind}>{KIND_LABEL[s.kind]}</span>{/if}
        {#if s.kind !== 'wait'}
          <select class="size" aria-label={`Size of step ${s.text}`} value={s.size ?? ''} onchange={(e) => setSize(i, e.currentTarget.value)}>
            <option value="">Size?</option>
            {#each SIZES as z}<option value={z}>{SIZE_LABEL[z]} · {times.minutes[z]} min</option>{/each}
          </select>
        {/if}
        <button class="linkbtn" aria-label={`Remove step ${s.text}`} onclick={() => remove(i)}>Remove</button>
      </span>
    </div>
  {/each}
  {#if !rec?.data.done_at && !steps.some((s) => !s.done && s.kind !== 'wait')}
    <div class="row"><button class="btn" onclick={() => startFocus(null)}>Start a timer for the whole task</button></div>
  {/if}
  <form class="addstep" onsubmit={(e) => { e.preventDefault(); add(); }}>
    <label class="sr" for="t-step">New step</label>
    <input id="t-step" type="text" maxlength="300" placeholder="Add a small step" bind:value={draft} />
    <button class="btn" type="submit">Add</button>
  </form>
  {#if note}<p class="err small" role="status">{note}</p>{/if}

  {#if sum.buy.length}
    <details class="sub">
      <summary>Things to buy ({sum.buy.length})</summary>
      <ul class="buy">{#each sum.buy as b}<li>{b}</li>{/each}</ul>
      <button class="btn" onclick={copyBuy}>Copy the list</button>
    </details>
  {/if}

  <details class="sub" data-testid="breakdown">
    <summary>Break it down with Claude</summary>
    <p class="muted small">Nothing is sent from Inès. Copy the prompt, paste it into Claude yourself, then paste its answer back here.</p>
    <label for="bd-ctx">Anything Claude should know? (optional)</label>
    <input id="bd-ctx" type="text" maxlength="300" placeholder="e.g. I rent, so nothing permanent" bind:value={context} />
    <label for="bd-prompt">1. Copy this prompt</label>
    <textarea id="bd-prompt" rows="6" readonly value={prompt} onfocus={(e) => e.currentTarget.select()}></textarea>
    <div class="row"><button class="btn" onclick={copyPrompt}>Copy this prompt</button></div>
    <label for="bd-paste">2. Paste Claude’s answer</label>
    <textarea id="bd-paste" rows="5" placeholder="One step per line. Lines with sizes and types are understood; plain lines work too." bind:value={pasted}></textarea>
    {#if parsed}
      <p class="muted small" role="status" data-testid="bd-found">{foundText}</p>
    {/if}
    <div class="row"><button class="btn" disabled={!parsed || !parsed.steps.length} onclick={addPasted}>Add these steps</button></div>
    <p class="muted small">Sizes start as guesses: quick {times.minutes.quick}, short {times.minutes.short}, medium {times.minutes.medium}, long {times.minutes.long} minutes. A size switches to your own usual time once you have timed {MIN_TIMINGS} steps of it (Settings, Your times).</p>
  </details>

  <details class="sub" data-testid="templates">
    <summary>{templates.length ? `Templates (${templates.length})` : 'Templates'}</summary>
    {#if templates.length}
      <ul class="tpl">
        {#each templates as t (t.id)}
          <li>
            <span class="tt">{t.data.title} <span class="muted small">· {plural(t.data.steps.length, 'step')}</span></span>
            <span class="side">
              <button class="btn" onclick={() => useTemplate(t.id)} aria-label={`Add the steps of ${t.data.title}`}>Add its steps</button>
              {#if confirmTpl === t.id}
                <span class="muted small">Delete it?</span>
                <button class="linkbtn" onclick={() => deleteTemplate(t.id, t.data.title)} aria-label={`Yes, delete template ${t.data.title}`}>Yes, delete</button>
                <button class="linkbtn" onclick={() => (confirmTpl = null)}>Keep</button>
              {:else}
                <button class="linkbtn" onclick={() => (confirmTpl = t.id)} aria-label={`Delete template ${t.data.title}`}>Delete</button>
              {/if}
            </span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="muted small">No templates yet. Save a list of steps you might use again, such as “Redo a piece of furniture”.</p>
    {/if}
    {#if steps.length}
      <form class="addstep" onsubmit={(e) => { e.preventDefault(); saveTemplate(); }}>
        <label class="sr" for="tpl-name">Template name</label>
        <input id="tpl-name" type="text" maxlength="120" placeholder={String(rec?.data.title ?? 'Template name')} bind:value={tplName} />
        <button class="btn" type="submit">Save these steps as a template</button>
      </form>
    {/if}
  </details>
</fieldset>

<style>
  fieldset { border: 1px solid var(--line); border-radius: 14px; padding: 0.7rem 1rem; display: grid; gap: 0.4rem; min-width: 0; }
  legend { padding: 0 0.4rem; font-weight: 500; }
  .step { display: flex; justify-content: space-between; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
  .chk { display: flex; align-items: center; gap: 0.6rem; min-height: 44px; font-weight: 400; flex: 1 1 12rem; min-width: 0; }
  .chk span { overflow-wrap: anywhere; }
  .chk input { width: 1.2rem; height: 1.2rem; accent-color: var(--accent); flex: none; }
  .done { text-decoration: line-through; color: var(--muted); }
  .side { display: inline-flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
  .go { flex: none; }
  .size { width: auto; min-height: 44px; font-size: 0.9rem; }
  .tag { font-size: 0.78rem; border: 1px solid var(--line); border-radius: 999px; padding: 0.1rem 0.55rem; color: var(--text); background: var(--soft); }
  .addstep { display: flex; gap: 0.5rem; flex-wrap: wrap; }
  .addstep input { flex: 1 1 12rem; min-width: 0; }
  .sub { border-top: 1px solid var(--line); padding-top: 0.5rem; display: grid; gap: 0.4rem; }
  .sub > summary { cursor: pointer; font-weight: 500; min-height: 44px; display: flex; align-items: center; gap: 0.5rem; list-style: none; }
  .sub > summary::-webkit-details-marker { display: none; }
  .sub > summary::before { content: ''; width: 0.5rem; height: 0.5rem; border-right: 2px solid currentColor; border-bottom: 2px solid currentColor; transform: rotate(-45deg); transition: transform 0.15s; }
  .sub[open] > summary::before { transform: rotate(45deg); }
  @media (prefers-reduced-motion: reduce) { .sub > summary::before { transition: none; } }
  .buy, .tpl { margin: 0; padding-left: 1.2rem; display: grid; gap: 0.2rem; }
  .tpl { list-style: none; padding: 0; }
  .tpl li { display: flex; justify-content: space-between; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
  .tt { overflow-wrap: anywhere; min-width: 0; flex: 1 1 10rem; }
  textarea { width: 100%; }
  .row { display: flex; gap: 0.5rem; }
  .err { color: var(--link); font-weight: 600; }
  .small { font-size: 0.85rem; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
