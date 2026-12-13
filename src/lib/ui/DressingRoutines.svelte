<script lang="ts">
  import { app } from '../app.svelte';
  import { AREA_LABEL, ENERGY_LABEL, WHEN_LABEL, areaOf, energyOf, nextDone, routineDays, routinesFor, stepsDone, todayWeekday, whenOf, type ProductLike, type RoutineLike } from '../core/beauty';
  import { dateFr } from '../core/library';
  import { clock, fromMin, toMin } from '../core/planner';
  import { backdropClose } from './dialog';
  import DressingTabs from './DressingTabs.svelte';

  let { adding = false }: { adding?: boolean } = $props();
  type Row<T> = { id: string; data: T & Record<string, any> };

  const routines = $derived.by(() => { app.tick; return app.store.list('routine') as unknown as Row<RoutineLike>[]; });
  const logs = $derived.by(() => { app.tick; return app.store.list('routinelog') as unknown as Row<{ routine: string; day: string; done: number[] }>[]; });
  const products = $derived.by(() => { app.tick; return new Map((app.store.list('product') as unknown as Row<ProductLike>[]).map((p) => [p.id, p])); });
  const split = $derived(routinesFor(routines, todayWeekday(app.todayIso), app.effective));
  const meta = (r: RoutineLike) => [WHEN_LABEL[whenOf(r)], AREA_LABEL[areaOf(r)], energyOf(r) !== 'any' ? ENERGY_LABEL[energyOf(r)] : '', routineDays(r) !== 'Every day' ? routineDays(r) : ''].filter(Boolean).join(' · ');

  function tick(r: Row<RoutineLike>, i: number) {
    const log = logs.find((l) => l.data.routine === r.id && l.data.day === app.todayIso);
    const done = nextDone(log?.data.done ?? [], i, (r.data.steps ?? []).length);
    try {
      if (log) app.store.update(log.id, { done }, null);
      else app.store.create('routinelog', { routine: r.id, day: app.todayIso, done }, { undoable: false });
    } catch { /* the routine is gone */ }
  }
  let showOther = $state(false);

  // ---- adding a routine ----
  let dlg = $state<HTMLDialogElement | null>(null);
  let name = $state('');
  let err = $state<string | null>(null);
  $effect(() => {
    if (!dlg) return;
    if (adding && !dlg.open) { dlg.showModal(); setTimeout(() => document.getElementById('rt-name')?.focus(), 40); }
    else if (!adding && dlg.open) dlg.close();
  });
  function onAddClosed() { err = null; name = ''; if (adding) location.hash = 'dressing'; }
  function add(e: SubmitEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) { err = 'Write a name first.'; return; }
    try { const rec = app.store.create('routine', { name: n.slice(0, 120) }, { label: 'Add a routine' }); name = ''; location.hash = `dressing/routine/${rec.id}`; }
    catch (x) { err = x instanceof Error ? x.message : 'This could not be added.'; }
  }

  // ---- appointments: ordinary Planner events, marked as beauty ones ----
  type Ev = { day: string; title: string; all_day?: boolean; start?: string | null; end?: string | null; area?: string };
  const appts = $derived.by(() => {
    app.tick;
    return (app.store.list('event') as unknown as Row<Ev>[])
      .filter((e) => e.data.area === 'beauty' && e.data.day >= app.todayIso)
      .sort((a, b) => a.data.day.localeCompare(b.data.day) || (a.data.start ?? '').localeCompare(b.data.start ?? '')).slice(0, 6);
  });
  let adlg = $state<HTMLDialogElement | null>(null);
  let aTitle = $state(''); let aDay = $state(''); let aFrom = $state(''); let aErr = $state<string | null>(null);
  function openAppt() { aTitle = ''; aDay = app.todayIso; aFrom = ''; aErr = null; adlg?.showModal(); setTimeout(() => document.getElementById('ap-title')?.focus(), 40); }
  function addAppt(e: SubmitEvent) {
    e.preventDefault();
    const t = aTitle.trim();
    if (!t) { aErr = 'Write a name first.'; return; }
    if (!aDay) { aErr = 'Choose the day first.'; return; }
    const timed = !!aFrom;
    if (timed && toMin(aFrom) >= 1439) { aErr = 'Start before 23:59.'; return; }
    try {
      app.store.create('event', { title: t.slice(0, 300), day: aDay, all_day: !timed, start: timed ? aFrom : null, end: timed ? fromMin(Math.min(1439, toMin(aFrom) + 60)) : null, tz: 'Europe/Paris', area: 'beauty' }, { label: 'Add an appointment' });
      adlg?.close();
      app.toast('Appointment added', true);
    } catch (x) { aErr = x instanceof Error ? x.message : 'This could not be added.'; }
  }
  const when = (e: Ev) => `${dateFr(e.day)}${e.start ? ` · ${e.start}` : ''}`;
</script>

<header class="head">
  <h1>Dressing Room</h1>
  <button class="btn primary" onclick={() => (location.hash = 'dressing/add')}>Add a routine</button>
</header>
<DressingTabs current="routines" />

{#if routines.length === 0}
  <p class="muted empty">No routines yet.</p>
{:else if split.shown.length === 0}
  <p class="muted empty">Nothing for today.</p>
{:else}
  <ul class="rts" data-testid="routines-today">
    {#each split.shown as r (r.id)}
      {@const done = stepsDone(r.id, app.todayIso, logs)}
      {@const steps = r.data.steps ?? []}
      <li class="card rt">
        <div class="rh"><h2>{r.data.name}</h2><a class="small" href={`#dressing/routine/${r.id}`} aria-label={`Edit ${r.data.name}`}>Edit</a></div>
        <p class="muted small">{meta(r.data)}</p>
        {#if steps.length}
          <ul class="steps">
            {#each steps as s, i (i)}
              {@const p = s.product ? products.get(s.product) : undefined}
              <li>
                <label class="chk"><input type="checkbox" checked={done.includes(i)} onchange={() => tick(r, i)} /><span class="tx" class:struck={done.includes(i)}>{s.text}{#if p}{' '}<span class="muted small">· {p.data.name}</span>{/if}</span></label>
              </li>
            {/each}
          </ul>
          <p class="muted small" role="status">{done.filter((x) => x < steps.length).length} of {steps.length}</p>
        {:else}
          <p class="muted small">No steps yet.</p>
        {/if}
      </li>
    {/each}
  </ul>
{/if}

{#if split.other.length}
  <div class="other">
    <button class="linkbtn" aria-expanded={showOther} onclick={() => (showOther = !showOther)}>{showOther ? 'Hide' : 'Show'} the other routines ({split.other.length})</button>
    {#if showOther}
      <ul class="olist" data-testid="routines-other">
        {#each split.other as r (r.id)}
          <li><span class="tx"><b>{r.data.name}</b> <span class="muted small">{meta(r.data)}</span></span><a href={`#dressing/routine/${r.id}`} aria-label={`Edit ${r.data.name}`}>Edit</a></li>
        {/each}
      </ul>
    {/if}
  </div>
{/if}

<section class="card appts" aria-labelledby="ap-h">
  <div class="rh"><h2 id="ap-h">Appointments</h2><button class="btn sm" onclick={openAppt}>Add an appointment</button></div>
  {#if appts.length}
    <ul class="alist" data-testid="beauty-appointments">
      {#each appts as e (e.id)}<li><a href={`#planner/day/${e.data.day}/${e.id}`}><span class="tx">{e.data.title}</span><span class="muted small">{when(e.data)}</span></a></li>{/each}
    </ul>
  {:else}
    <p class="muted">None coming up.</p>
  {/if}
</section>

<dialog bind:this={dlg} aria-labelledby="rt-add-h" use:backdropClose onclose={onAddClosed}>
  <form class="dlg" onsubmit={add}>
    <div class="dhead sticky-head"><h2 id="rt-add-h">Add a routine</h2><button type="button" class="btn" onclick={() => dlg?.close()}>Close</button></div>
    <div class="f"><label for="rt-name">Name</label><input id="rt-name" type="text" maxlength="120" autocomplete="off" bind:value={name} /></div>
    {#if err}<p class="err" role="alert">{err}</p>{/if}
    <div><button class="btn primary" type="submit">Add</button></div>
  </form>
</dialog>

<dialog bind:this={adlg} aria-labelledby="ap-add-h" use:backdropClose>
  <form class="dlg" onsubmit={addAppt}>
    <div class="dhead sticky-head"><h2 id="ap-add-h">Add an appointment</h2><button type="button" class="btn" onclick={() => adlg?.close()}>Close</button></div>
    <div class="f"><label for="ap-title">Name</label><input id="ap-title" type="text" maxlength="300" autocomplete="off" bind:value={aTitle} /></div>
    <div class="two">
      <div class="f"><label for="ap-day">Day</label><input id="ap-day" type="date" bind:value={aDay} /></div>
      <div class="f"><label for="ap-from">From</label><input id="ap-from" type="time" bind:value={aFrom} /></div>
    </div>
    {#if aErr}<p class="err" role="alert">{aErr}</p>{/if}
    <div><button class="btn primary" type="submit">Add</button></div>
  </form>
</dialog>

<style>
  .head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.4rem 1.2rem; margin-bottom: 0.8rem; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.2rem); margin: 0.2rem 0; }
  .empty { margin: 1.2rem 0; }
  .rts { list-style: none; margin: 0 0 1rem; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr)); gap: 0.9rem; }
  .rt { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; align-content: start; min-width: 0; }
  .rh { display: flex; align-items: baseline; justify-content: space-between; gap: 0.8rem; }
  .appts .rh { flex-wrap: wrap; align-items: center; }
  .appts .rh .btn { white-space: nowrap; }
  .rh h2 { font-size: 1.4rem; margin: 0; min-width: 0; overflow-wrap: anywhere; }
  .rh a { display: inline-flex; align-items: center; min-height: 44px; flex: none; }
  .rt p, .appts p { margin: 0; overflow-wrap: anywhere; }
  .steps { list-style: none; margin: 0; padding: 0; display: grid; min-width: 0; }
  .chk { display: inline-flex; align-items: center; gap: 0.7rem; min-height: 44px; min-width: 0; }
  .chk input { flex: none; width: 1.3rem; height: 1.3rem; accent-color: var(--accent); }
  .tx { min-width: 0; overflow-wrap: anywhere; }
  .struck { color: var(--muted); text-decoration: line-through; }
  .small { font-size: 0.9rem; }
  .other { margin: 0 0 1rem; }
  .olist { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; }
  .olist li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0.6rem; min-height: 48px; border-bottom: 1px solid var(--line); }
  .olist a { display: inline-flex; align-items: center; min-height: 44px; }
  .appts { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; margin-top: 1.2rem; }
  .alist { list-style: none; margin: 0; padding: 0; display: grid; min-width: 0; }
  .alist a { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.6rem; align-items: center; min-height: 48px; color: inherit; text-decoration: none; border-bottom: 1px solid var(--line); }
  .alist a:hover .tx { text-decoration: underline; }
  .dlg { display: grid; gap: 0.8rem; padding: 1.4rem; min-width: 0; }
  .dhead { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
  .dhead h2 { font-size: 1.5rem; margin: 0; }
  .f { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.25rem; min-width: 0; }
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr)); gap: 0.8rem; }
  .err { margin: 0; font-weight: 600; color: var(--link); }
</style>
