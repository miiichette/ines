<script lang="ts">
  import { app } from '../app.svelte';
  import type { Cal } from '../core/planner';
  import { CAL_COLOR_NAMES } from '../theme/calendars';

  const calendars = $derived.by(() => { app.tick; return (app.store.list('calendar') as unknown as Cal[]).slice().sort((a, b) => a.data.name.localeCompare(b.data.name)); });
  let newName = $state('');
  let newSlot = $state(0);
  let calErr = $state<string | null>(null);
  let removing = $state<string | null>(null);
  let openCal = $state<string | null>(null);
  const nameOf = (c: Cal) => c.data.name;
  function addCalendar(e: SubmitEvent) {
    e.preventDefault();
    if (!newName.trim()) { calErr = 'Give the calendar a name first.'; return; }
    try { app.store.create('calendar', { name: newName.trim(), slot: newSlot }, { label: 'Add calendar' }); newName = ''; calErr = null; }
    catch (err) { calErr = (err as Error).message; }
  }
  function patchCal(id: string, patch: Record<string, unknown>) {
    try { app.store.update(id, patch, null); calErr = null; } catch (err) { calErr = (err as Error).message; }
  }
  function removeCal(id: string) { app.store.remove(id); removing = null; openCal = null; app.toast('Calendar moved to the recycle bin. Its events stay, without a calendar.', true); }
</script>

<section class="card cals" aria-labelledby="cal-h">
  <h2 id="cal-h">Your calendars</h2>
  <p class="muted small">Calendars colour-code events. An event without one still appears. Hiding a calendar only hides it in the Planner; nothing is deleted. Calendars from Google are chosen in the Google Calendar tab.</p>
  {#if calErr}<p class="err" role="alert">{calErr}</p>{/if}
  {#if !calendars.length}<p class="muted">No calendars yet. Add one below, for example “Home” or “Writing”.</p>{/if}
  <ul>
    {#each calendars as c (c.id)}
      <li class:editing={openCal === c.id}>
        <span class="sw" style:background={`var(--cal-${c.data.slot ?? 0})`} aria-hidden="true"></span>
        {#if openCal === c.id}
          <input type="text" aria-label={`Name of calendar ${nameOf(c)}`} value={nameOf(c)} maxlength="80" onchange={(e) => patchCal(c.id, { name: e.currentTarget.value })} />
          <select aria-label={`Colour of ${nameOf(c)}`} value={c.data.slot ?? 0} onchange={(e) => patchCal(c.id, { slot: Number(e.currentTarget.value) })}>
            {#each CAL_COLOR_NAMES as n, k}<option value={k}>{n}</option>{/each}
          </select>
          <span class="acts">
            {#if removing === c.id}
              <button class="btn danger" onclick={() => removeCal(c.id)}>Yes, remove</button>
              <button class="btn" onclick={() => (removing = null)}>Keep</button>
            {:else}
              <button class="btn" onclick={() => (removing = c.id)} aria-label={`Remove calendar ${nameOf(c)}`}>Remove</button>
              <button class="btn" onclick={() => { openCal = null; removing = null; }} aria-label={`Done editing ${nameOf(c)}`}>Done</button>
            {/if}
          </span>
        {:else}
          <span class="nm">{nameOf(c)}</span>
          <label class="show"><input type="checkbox" checked={!c.data.hidden} onchange={(e) => patchCal(c.id, { hidden: !e.currentTarget.checked })} aria-label={`Show ${nameOf(c)} in the Planner`} /> Show</label>
          <button class="btn" onclick={() => { openCal = c.id; removing = null; }} aria-label={`Edit calendar ${nameOf(c)}`}>Edit</button>
        {/if}
      </li>
    {/each}
  </ul>
  <form class="add" onsubmit={addCalendar} aria-label="Add a calendar">
    <label for="cal-new">New calendar</label>
    <input id="cal-new" type="text" bind:value={newName} maxlength="80" autocomplete="off" />
    <label for="cal-new-c">Colour</label>
    <select id="cal-new-c" bind:value={newSlot}>{#each CAL_COLOR_NAMES as n, k}<option value={k}>{n}</option>{/each}</select>
    <button class="btn primary" type="submit">Add</button>
  </form>
</section>

<style>
  .cals { display: grid; gap: 0.6rem; max-width: 40rem; }
  h2 { font-size: 1.5rem; }
  .sw { display: inline-block; width: 0.8rem; height: 0.8rem; border-radius: 50%; flex: none; border: 1px solid var(--ink); }
  ul { list-style: none; margin: 0.2rem 0; padding: 0; display: grid; gap: 0.4rem; }
  li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; gap: 0.4rem 0.6rem; align-items: center; }
  li .nm { min-width: 0; overflow-wrap: anywhere; }
  .show { display: inline-flex; align-items: center; gap: 0.4rem; font-weight: 400; min-height: 44px; }
  .show input { width: 1.2rem; height: 1.2rem; accent-color: var(--accent); }
  li.editing { padding: 0.4rem 0; grid-template-columns: auto minmax(0, 1fr); }
  li.editing input[type='text'], li.editing select { min-width: 0; width: 100%; grid-column: 2; }
  .acts { grid-column: 2; display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .add { display: grid; gap: 0.3rem; margin-top: 0.6rem; }
  .add label { font-size: 0.88rem; }
  .add .btn { justify-self: start; margin-top: 0.3rem; }
  .err { color: var(--link); }
  .small { font-size: 0.88rem; }
</style>
