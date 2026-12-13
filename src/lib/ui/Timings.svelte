<script lang="ts">
  import { app } from '../app.svelte';
  import { SIZES } from '../core/schemas';
  import { SIZE_LABEL } from '../core/breakdown';
  import { MIN_TIMINGS, forgetAllPatches, sizeStats, withoutTiming } from '../core/learned';
  import { currentTimings } from './times';
  import { focus } from './focusState.svelte';
  import { test as playChime } from './chime';

  const timings = $derived(currentTimings());
  const stats = $derived(sizeStats(timings));
  const shown = $derived(timings.slice(0, 200));
  let confirm = $state(false);

  const when = (n: number) => `${n} step${n === 1 ? '' : 's'}`;

  function forget(taskId: string, step: number | null) {
    const rec = app.store.get(taskId);
    if (!rec) return;
    app.store.update(taskId, withoutTiming(rec as any, step), 'Forget a timing');
    app.toast('Timing forgotten', true);
  }
  function forgetAll() {
    const patches = forgetAllPatches(app.store.list('task') as any);
    if (patches.length) app.store.transaction('Forget all timings', { update: patches });
    confirm = false;
    app.toast('All timings forgotten', true);
  }
</script>

<h2>Your times</h2>

<table data-testid="times-table">
  <caption class="sr">Starting guess and your usual time for each size</caption>
  <thead><tr><th scope="col">Size</th><th scope="col">Starting guess</th><th scope="col">Your usual</th><th scope="col">Timed</th></tr></thead>
  <tbody>
    {#each SIZES as z}
      {@const s = stats[z]}
      <tr>
        <th scope="row">{SIZE_LABEL[z]}</th>
        <td>{s.guess} min</td>
        <td data-testid={`usual-${z}`}>{s.usual != null ? `${s.usual} min` : '–'}</td>
        <td>{#if s.usual != null}{when(s.n)}{:else if s.n}{s.n} of {MIN_TIMINGS}{:else}none yet{/if}</td>
      </tr>
    {/each}
  </tbody>
</table>

<h3>Focus chime</h3>
<div class="row">
  <label class="snd"><input type="checkbox" checked={focus.sound} onchange={(e) => focus.setSound(e.currentTarget.checked)} /> Chime when time’s up</label>
  <button class="btn" onclick={() => playChime()}>Play it once</button>
</div>

<details class="all" data-testid="all-timings">
  <summary>{timings.length ? `All timings (${timings.length})` : 'All timings'}</summary>
  {#if !timings.length}
    <p class="muted">Nothing yet.</p>
  {:else}
    <ul>
      {#each shown as t (t.taskId + ':' + t.step)}
        <li>
          <span class="what"><span class="txt">{t.text || 'Untitled'}</span>
            <span class="meta muted small">{t.step == null ? 'Whole task' : `${t.taskTitle || 'Untitled task'}`} · {t.size ? SIZE_LABEL[t.size] : 'no size'} · {t.took} min</span></span>
          <button class="linkbtn" aria-label={`Forget the timing of ${t.text || 'this step'}`} onclick={() => forget(t.taskId, t.step)}>Forget</button>
        </li>
      {/each}
    </ul>
    {#if timings.length > shown.length}<p class="muted small">Showing the first {shown.length} of {timings.length}.</p>{/if}
  {/if}
</details>

{#if timings.length}
  <h3>Start again</h3>
  {#if confirm}
    <div class="row">
      <button class="btn danger" onclick={forgetAll}>Yes, forget {timings.length} timing{timings.length === 1 ? '' : 's'}</button>
      <button class="btn" onclick={() => (confirm = false)}>Keep them</button>
    </div>
  {:else}
    <button class="btn" onclick={() => (confirm = true)}>Forget what Inès has learned…</button>
  {/if}
{/if}

<style>
  table { border-collapse: collapse; width: 100%; max-width: 40rem; margin: 0.8rem 0 0.4rem; }
  th, td { text-align: left; padding: 0.55rem 0.5rem; border-bottom: 1px solid var(--line); vertical-align: top; overflow-wrap: anywhere; }
  thead th { font-size: 0.85rem; color: var(--muted); font-weight: 600; }
  tbody th { font-weight: 600; }
  .all { margin: 1rem 0; max-width: 40rem; }
  .all summary { cursor: pointer; min-height: 44px; display: flex; align-items: center; font-weight: 600; }
  ul { list-style: none; padding: 0; margin: 0.4rem 0; }
  li { display: flex; justify-content: space-between; align-items: center; gap: 0.8rem; border-bottom: 1px solid var(--line); padding: 0.4rem 0; min-height: 44px; }
  .what { display: grid; min-width: 0; }
  .txt, .meta { overflow-wrap: anywhere; }
  .row { display: flex; gap: 0.6rem; flex-wrap: wrap; align-items: center; margin-top: 0.6rem; }
  h3 { margin: 1.6rem 0 0.2rem; }
  .snd { display: inline-flex; align-items: center; gap: 0.5rem; min-height: 44px; cursor: pointer; }
  .snd input { width: 1.2rem; height: 1.2rem; accent-color: var(--accent); }
  .small { font-size: 0.9rem; }
</style>
