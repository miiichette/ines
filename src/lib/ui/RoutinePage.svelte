<script lang="ts">
  import { app } from '../app.svelte';
  import { AREAS, AREA_LABEL, DAY_SHORT, ENERGIES, ENERGY_LABEL, WHENS, WHEN_LABEL, areaOf, energyOf, moveStep, routineDays, statusOf, whenOf, type ProductLike, type RoutineLike, type Step } from '../core/beauty';
  import { createAutosave } from './autosave';

  let { id }: { id: string } = $props();
  type Row<T> = { id: string; data: T & Record<string, any> };
  const rec = $derived.by(() => { app.tick; const r = app.store.get(id); return r && !r.deleted_at && r.type === 'routine' ? r : null; });
  const d = $derived((rec?.data ?? {}) as Record<string, any>);
  const steps = $derived<Step[]>(d.steps ?? []);
  const products = $derived.by(() => { app.tick; return (app.store.list('product') as unknown as Row<ProductLike>[]).slice().sort((a, b) => a.data.name.localeCompare(b.data.name)); });
  const usable = $derived(products.filter((p) => statusOf(p.data) === 'owned' || steps.some((s) => s.product === p.id)));

  let err = $state<string | null>(null);
  function set(patch: Record<string, unknown>, label: string | null = null) {
    if (!rec) return;
    try { app.store.update(id, patch, label); err = null; } catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  }
  const save = createAutosave();
  $effect(() => () => save.flushAll());

  function setName(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const v = el.value.trim();
    if (!v) { el.value = d.name; return; }
    set({ name: v.slice(0, 120) });
  }
  const toggleDay = (i: number) => {
    const cur: number[] = d.days ?? [];
    set({ days: (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]).sort((a, b) => a - b) });
  };
  const putSteps = (next: Step[], label: string | null = null) => set({ steps: next }, label);
  function setStepText(i: number, v: string) {
    const t = v.trim();
    if (!t) { const el = document.getElementById(`st-${i}`) as HTMLInputElement | null; if (el) el.value = steps[i]?.text ?? ''; return; }
    putSteps(steps.map((s, j) => (j === i ? { ...s, text: t.slice(0, 200) } : s)));
  }
  const setStepProduct = (i: number, pid: string) => putSteps(steps.map((s, j) => (j === i ? { ...s, product: pid || null } : s)));

  let newStep = $state('');
  function addStep(e: SubmitEvent) {
    e.preventDefault();
    const t = newStep.trim();
    if (!t) return;
    if (steps.length >= 40) { err = 'A routine can have up to 40 steps.'; return; }
    putSteps([...steps, { text: t.slice(0, 200), product: null }], 'Add a step');
    newStep = '';
    document.getElementById('st-new')?.focus();
  }
  const removeStep = (i: number) => putSteps(steps.filter((_, j) => j !== i), 'Remove a step');

  let confirmDel = $state(false);
  function del() {
    const name = String(d.name ?? '').slice(0, 60);
    app.store.remove(id);
    confirmDel = false;
    app.toast(`${name} moved to the recycle bin`, true);
    location.hash = 'dressing';
  }
  const done = () => { save.flushAll(); confirmDel = false; location.hash = 'dressing'; };
</script>

<svelte:window onpagehide={save.flushAll} />

<div class="bar">
  <p class="back"><a href="#dressing">← Dressing Room</a></p>
  {#if rec}<button class="btn primary" onclick={done}>Done</button>{/if}
</div>

{#if !rec}
  <p class="muted">This routine is not here any more.</p>
{:else}
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  <div class="edit">
    <div class="f"><label for="rp-name">Name</label><input id="rp-name" type="text" maxlength="120" autocomplete="off" value={d.name} onchange={setName} /></div>

    <div class="f"><span class="lab" id="rp-area-l">For</span>
      <div class="chips" role="group" aria-labelledby="rp-area-l">{#each AREAS as a (a)}<button class="pill" aria-pressed={areaOf(d) === a} onclick={() => set({ area: a })}>{AREA_LABEL[a]}</button>{/each}</div>
    </div>
    <div class="f"><span class="lab" id="rp-when-l">When</span>
      <div class="chips" role="group" aria-labelledby="rp-when-l">{#each WHENS as w (w)}<button class="pill" aria-pressed={whenOf(d) === w} onclick={() => set({ when: w })}>{WHEN_LABEL[w]}</button>{/each}</div>
    </div>
    <div class="f"><span class="lab" id="rp-en-l">Energy</span>
      <div class="chips" role="group" aria-labelledby="rp-en-l">{#each ENERGIES as en (en)}<button class="pill" aria-pressed={energyOf(d) === en} onclick={() => set({ energy: en })}>{ENERGY_LABEL[en]}</button>{/each}</div>
    </div>
    <div class="f"><span class="lab" id="rp-days-l">Days</span>
      <div class="chips" role="group" aria-labelledby="rp-days-l">{#each DAY_SHORT as day, i (i)}<button class="pill" aria-pressed={(d.days ?? []).includes(i)} onclick={() => toggleDay(i)}>{day}</button>{/each}</div>
      <p class="muted small" role="status">{routineDays(d as RoutineLike)}</p>
    </div>

    <section class="stepsec" aria-labelledby="rp-steps-h">
      <h2 id="rp-steps-h">Steps</h2>
      {#if steps.length}
        <ol class="steps" data-testid="routine-steps">
          {#each steps as s, i (i)}
            <li>
              <div class="srow">
                <label class="sr" for={`st-${i}`}>Step {i + 1}</label>
                <input id={`st-${i}`} type="text" maxlength="200" autocomplete="off" value={s.text} onchange={(e) => setStepText(i, e.currentTarget.value)} />
                <div class="acts">
                  <button class="btn sm" aria-label={`Move step ${i + 1} up`} disabled={i === 0} onclick={() => putSteps(moveStep(steps, i, -1))}>↑</button>
                  <button class="btn sm" aria-label={`Move step ${i + 1} down`} disabled={i === steps.length - 1} onclick={() => putSteps(moveStep(steps, i, 1))}>↓</button>
                  <button class="linkbtn" aria-label={`Remove step ${i + 1}`} onclick={() => removeStep(i)}>Remove</button>
                </div>
              </div>
              <div class="prow">
                <label class="sr" for={`sp-${i}`}>Product for step {i + 1}</label>
                <select id={`sp-${i}`} value={s.product ?? ''} onchange={(e) => setStepProduct(i, e.currentTarget.value)}>
                  <option value="">No product</option>
                  {#each usable as p (p.id)}<option value={p.id}>{p.data.name}{p.data.brand ? ` (${p.data.brand})` : ''}</option>{/each}
                </select>
              </div>
            </li>
          {/each}
        </ol>
      {/if}
      <form class="addrow" onsubmit={addStep}>
        <div class="f"><label for="st-new">Add a step</label><input id="st-new" type="text" maxlength="200" autocomplete="off" bind:value={newStep} /></div>
        <button class="btn" type="submit">Add</button>
      </form>
    </section>

    <div class="row del">
      {#if confirmDel}
        <button class="btn danger" onclick={del}>Yes, move to the recycle bin</button>
        <button class="btn" onclick={() => (confirmDel = false)}>Keep</button>
      {:else}
        <button class="linkbtn" onclick={() => (confirmDel = true)}>Delete {d.name}…</button>
      {/if}
    </div>
  </div>
{/if}

<style>
  .bar { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 0.8rem; }
  .back { margin: 0; }
  .back a { display: inline-flex; align-items: center; min-height: 44px; }
  .err { margin: 0 0 0.6rem; font-weight: 600; color: var(--link); }
  .edit { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; min-width: 0; }
  .f { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.25rem; min-width: 0; }
  .lab { font-weight: 600; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .small { font-size: 0.9rem; margin: 0; }
  .stepsec { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.7rem; min-width: 0; }
  .stepsec h2 { font-size: 1.4rem; margin: 0; }
  .steps { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.9rem; }
  .steps li { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.4rem; padding-bottom: 0.9rem; border-bottom: 1px solid var(--line); }
  .srow { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.4rem; }
  .acts { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
  .addrow { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.6rem; align-items: end; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .del { margin-top: 0.5rem; min-width: 0; }
  .del :is(.btn, .linkbtn) { max-width: 100%; white-space: normal; text-align: left; overflow-wrap: anywhere; }
</style>
