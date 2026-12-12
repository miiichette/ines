<script lang="ts">
  import { app } from '../app.svelte';
  import { backdropClose } from './dialog';
  import { clock, dayShort, freeSlot, type PItem } from '../core/planner';
  import { SIZES } from '../core/schemas';
  import { SIZE_LABEL } from '../core/breakdown';
  import { currentTimes } from './times';

  type Row = { id: string; data: Record<string, any> };
  let { open, day: startDay, tasks, nowMin, busy, onSchedule, onclose }: {
    open: boolean; day: string; tasks: Row[]; nowMin: number; busy: (day: string) => PItem[];
    onSchedule: (id: string, day: string, start: number | null) => void; onclose: () => void;
  } = $props();

  let dlg: HTMLDialogElement;
  let pick = $state('new');
  let title = $state('');
  let size = $state('');
  let day = $state('');
  let time = $state('');
  let error = $state<string | null>(null);
  let wasOpen = false;

  $effect(() => {
    if (open && !wasOpen) { pick = 'new'; title = ''; size = ''; day = startDay; time = ''; error = null; dlg.showModal(); queueMicrotask(() => dlg.querySelector<HTMLInputElement>('#pt-title')?.focus()); }
    if (!open && dlg?.open) dlg.close();
    wasOpen = open;
  });

  const times = $derived(currentTimes());
  const chosen = $derived(pick === 'new' ? null : tasks.find((t) => t.id === pick) ?? null);
  const minutes = $derived(chosen ? (chosen.data.minutes as number | undefined) ?? 30 : size ? times.minutes[size as keyof typeof times.minutes] : 30);

  function gap() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) { error = 'Choose a day first.'; return; }
    const s = freeSlot(busy(day), minutes, day === app.todayIso ? nowMin : null);
    if (s == null) { error = `No free gap of ${minutes} minutes on ${dayShort(day)} between 08:00 and 21:00. Pick a time yourself, or another day.`; return; }
    time = clock(s); error = null;
  }
  function save(e: Event) {
    e.preventDefault();
    error = null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) { error = 'Choose a day first.'; return; }
    try {
      let id = chosen?.id;
      if (!id) {
        const t = title.trim();
        if (!t) { error = 'Write a task, or choose one you already have.'; return; }
        id = app.store.create('task', { title: t.slice(0, 200), shelf: 'like', tier: app.effective, ...(size ? { minutes: times.minutes[size as keyof typeof times.minutes] } : {}) }, { label: 'Add task' }).id;
      }
      const m = /^(\d{2}):(\d{2})$/.exec(time);
      onSchedule(id, day, m ? Number(m[1]) * 60 + Number(m[2]) : null);
      onclose();
    } catch (err) { error = (err as Error).message; }
  }
</script>

<dialog bind:this={dlg} use:backdropClose aria-labelledby="pt-h" onclose={() => { if (open) onclose(); }}>
  <form class="f" onsubmit={save}>
    <div class="top sticky-head">
      <h2 id="pt-h">Plan a task</h2>
      <button type="button" class="btn" onclick={onclose}>Close</button>
    </div>
    {#if error}<p class="err" role="alert">{error}</p>{/if}
    {#if tasks.length}
      <div>
        <label for="pt-pick">Which task?</label>
        <select id="pt-pick" bind:value={pick}>
          <option value="new">A new one, written below</option>
          {#each tasks as t (t.id)}<option value={t.id}>{t.data.title}{t.data.minutes ? ` · ${t.data.minutes} min` : ''}</option>{/each}
        </select>
      </div>
    {/if}
    {#if !chosen}
      <div><label for="pt-title">What needs doing?</label><input id="pt-title" type="text" maxlength="200" autocomplete="off" bind:value={title} /></div>
      <div>
        <label for="pt-size">About how long? (optional)</label>
        <select id="pt-size" bind:value={size}>
          <option value="">Not sure yet</option>
          {#each SIZES as z}<option value={z}>{SIZE_LABEL[z]} · about {times.minutes[z]} min{times.learned[z] ? ' (your usual)' : ''}</option>{/each}
        </select>
        <p class="muted small">{SIZES.some((z) => times.learned[z]) ? 'Sizes marked “your usual” use your own timed steps; the others are starting guesses.' : 'The minutes are starting guesses, not facts about you.'}</p>
      </div>
    {:else}
      <p class="muted small">{chosen.data.minutes ? `${chosen.data.minutes} minutes, as you set it.` : 'No length set. 30 minutes is assumed when looking for a free gap.'}</p>
    {/if}
    <div class="grid">
      <div><label for="pt-day">Day</label><input id="pt-day" type="date" bind:value={day} /></div>
      <div><label for="pt-time">Time (optional)</label><input id="pt-time" type="time" bind:value={time} /></div>
    </div>
    <div class="row">
      <button type="button" class="btn" onclick={gap}>Find a free gap that day</button>
    </div>
    <p class="muted small">Without a time, the task is planned for the day only. Nothing is sent anywhere, and you can move it later.</p>
    <div class="foot"><span></span><button class="btn primary" type="submit">Plan it</button></div>
  </form>
</dialog>

<style>
  .f { padding: 1.4rem; display: grid; gap: 0.8rem; }
  .top, .foot { display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; }
  h2 { font-size: 2rem; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: 0.8rem; }
  .row { display: flex; gap: 0.5rem; flex-wrap: wrap; }
  .err { color: var(--link); font-weight: 600; }
  .small { font-size: 0.85rem; }
</style>
