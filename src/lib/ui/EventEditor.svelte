<script lang="ts">
  import { backdropClose } from './dialog';
  import { app } from '../app.svelte';
  import { ValidationError } from '../core/schemas';
  import { addDaysIso, clock, dayLong, describeRepeat, occurrences, toMin, type EventData, type Freq } from '../core/planner';

  export interface Target { id?: string; origDate?: string; day: string; start?: number }
  let { target, onclose }: { target: Target | null; onclose: () => void } = $props();

  let dlg: HTMLDialogElement;
  let loadedKey = '';
  const rec = $derived.by(() => { app.tick; return target?.id ? (app.store.get(target.id) as { id: string; data: EventData } | undefined) ?? null : null; });
  const repeating = $derived(!!rec?.data.repeat);

  let title = $state('');
  let allDay = $state(false);
  let day = $state('');
  let endDay = $state('');
  let start = $state('10:00');
  let end = $state('11:00');
  let where = $state('');
  let notes = $state('');
  let travel = $state('');
  let freq = $state<'none' | Freq>('none');
  let interval = $state(1);
  let until = $state('');
  let scope = $state<'one' | 'all'>('one');
  let error = $state<string | null>(null);
  let confirmDelete = $state(false);

  const isNew = $derived(!target?.id);

  function load() {
    error = null; confirmDelete = false;
    if (!target) return;
    if (!rec) {
      const s = target.start != null ? Math.min(target.start, 22 * 60 + 30) : 10 * 60;
      title = ''; allDay = false; day = target.day; endDay = ''; start = clock(s); end = clock(s + 60);
      where = ''; notes = ''; travel = ''; freq = 'none'; interval = 1; until = ''; scope = 'all';
      return;
    }
    const d = rec.data;
    const occ = d.repeat ? occurrences(rec, target.origDate ?? d.day, target.origDate ?? d.day)[0] : null;
    title = occ?.title ?? d.title;
    allDay = !!d.all_day;
    day = occ?.date ?? d.day;
    endDay = d.end_day ?? '';
    start = occ?.start != null ? clock(occ.start) : d.start ?? '10:00';
    end = occ?.end != null ? clock(occ.end) : d.end ?? '11:00';
    where = occ?.where ?? d.where ?? '';
    notes = occ?.notes ?? d.notes ?? '';
    travel = d.travel ? String(d.travel) : '';
    freq = d.repeat?.freq ?? 'none'; interval = d.repeat?.interval ?? 1; until = d.repeat?.until ?? '';
    scope = d.repeat ? 'one' : 'all';
  }

  $effect(() => {
    const key = target ? `${target.id ?? 'new'}|${target.origDate ?? ''}|${target.day}|${target.start ?? ''}` : '';
    if (target && key !== loadedKey) { loadedKey = key; load(); loadedSnap = snap(); if (!dlg.open) dlg.showModal(); }
    if (!target) { loadedKey = ''; if (dlg?.open) dlg.close(); }
  });

  // Closing the window keeps what was typed: it saves, or says what is missing and stays open. Nothing typed is lost silently.
  const snap = () => JSON.stringify([title, allDay, day, endDay, start, end, where, travel, notes, freq, interval, until, scope]);
  let loadedSnap = $state('');
  const dirty = $derived(!!target && snap() !== loadedSnap);
  function leave(e?: Event) {
    if (dirty) { e?.preventDefault(); save(e ?? new Event('submit')); }
    else if (!e) onclose();
  }
  function discard() { loadedSnap = snap(); onclose(); }

  function nice(e: unknown): string {
    if (e instanceof ValidationError) return e.issues.map((i) => i.replace(/^[\w.[\]]+: /, '')).join(' ');
    return (e as Error).message;
  }
  /** Moving the start moves the end with it, so the length of the event stays the same. */
  function startChanged(e: Event & { currentTarget: HTMLInputElement }) {
    const old = toMin(start), len = toMin(end) - old;
    start = e.currentTarget.value;
    if (start && len > 0) end = clock(Math.min(1439, toMin(start) + len));
  }

  function build(): Record<string, unknown> {
    const d: Record<string, unknown> = { title: title.trim(), day, all_day: allDay, where: where.trim(), notes };
    if (allDay) { d.start = null; d.end = null; d.end_day = endDay && endDay > day ? endDay : null; }
    else { d.start = start; d.end = end; d.end_day = null; }
    const tr = travel.trim();
    if (tr && !/^\d{1,3}$/.test(tr)) throw new Error('Travel time is a whole number of minutes, like 30. Leave it empty for none.');
    d.travel = allDay || !tr || Number(tr) === 0 ? null : Number(tr);
    d.repeat = freq === 'none' ? null : { freq, interval: Math.max(1, Math.min(99, Math.round(interval) || 1)), until: until || null };
    return d;
  }

  function save(e: Event) {
    e.preventDefault();
    error = null;
    try {
      if (!title.trim()) throw new Error('Give it a short name first.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('Choose a date.');
      if (rec && repeating && scope === 'one') {
        const orig = target?.origDate ?? rec.data.day;
        const ex = { ...(rec.data.exceptions ?? {}) };
        const prev = ex[orig] ?? {};
        const one: Record<string, unknown> = { ...prev, cancelled: undefined, title: title.trim(), where: where.trim(), notes };
        if (!allDay) { one.start = start; one.end = end; }
        if (day !== orig) one.day = day; else delete one.day;
        ex[orig] = JSON.parse(JSON.stringify(one));
        app.store.update(rec.id, { exceptions: ex }, 'Change one occurrence');
        app.toast('Changed this one only. The rest of the series is untouched.', true);
      } else if (rec) {
        const d = build();
        if (repeating) { d.day = rec.data.day; d.end_day = rec.data.end_day ?? null; } // the series keeps its first date
        app.store.update(rec.id, d, 'Edit event');
        app.toast('Event saved', true);
      } else {
        app.store.create('event', build(), { label: 'Add event' });
        app.toast('Event added', true);
      }
      onclose();
    } catch (err) { error = nice(err); }
  }

  function skipOne() {
    if (!rec || !target) return;
    const orig = target.origDate ?? rec.data.day;
    const ex = { ...(rec.data.exceptions ?? {}), [orig]: { ...(rec.data.exceptions?.[orig] ?? {}), cancelled: true } };
    app.store.update(rec.id, { exceptions: ex }, 'Skip one occurrence');
    app.toast('Skipped this one. The other dates stay.', true);
    onclose();
  }
  function removeAll() {
    if (!rec) return;
    app.store.remove(rec.id);
    app.toast('Event moved to the recycle bin', true);
    onclose();
  }
</script>

<dialog bind:this={dlg} aria-labelledby="ev-h" use:backdropClose oncancel={leave} onclose={() => { if (target) onclose(); }}>
  <form class="f" onsubmit={save}>
    <div class="top sticky-head">
      <h2 id="ev-h">{isNew ? 'New appointment' : 'Appointment'}</h2>
      <span class="hbtns">
        {#if dirty}<button type="button" class="linkbtn" onclick={discard}>Discard changes</button>{/if}
        <button type="button" class="btn" onclick={() => leave()}>Close</button>
      </span>
    </div>
    {#if error}<p class="err" role="alert">{error}</p>{/if}
    <label for="ev-title">Name</label>
    <input id="ev-title" type="text" bind:value={title} maxlength="300" autocomplete="off" />

    {#if rec && repeating}
      <fieldset>
        <legend>This event repeats ({describeRepeat(rec.data.repeat)})</legend>
        <label class="chk"><input type="radio" name="scope" value="one" bind:group={scope} /> Change this one only ({dayLong(target?.origDate ?? rec.data.day)})</label>
        <label class="chk"><input type="radio" name="scope" value="all" bind:group={scope} /> Change all of them</label>
      </fieldset>
    {/if}

    <label class="chk"><input type="checkbox" bind:checked={allDay} /> All day</label>
    <div class="grid">
      <div><label for="ev-day">{allDay ? 'First day' : 'Date'}</label><input id="ev-day" type="date" bind:value={day} disabled={repeating && scope === 'all'} /></div>
      {#if allDay}
        <div><label for="ev-endday">Last day (if it lasts several days)</label><input id="ev-endday" type="date" bind:value={endDay} min={day} disabled={repeating && scope === 'one'} /></div>
      {:else}
        <div><label for="ev-start">From</label><input id="ev-start" type="time" value={start} onchange={startChanged} /></div>
        <div><label for="ev-end">To</label><input id="ev-end" type="time" bind:value={end} /></div>
      {/if}
    </div>
    {#if repeating && scope === 'all'}<p class="muted small">The date follows the series. To move a single date, choose “Change this one only”.</p>{/if}

    <label for="ev-where">Where</label>
    <input id="ev-where" type="text" bind:value={where} maxlength="300" autocomplete="off" />

    {#if !(repeating && scope === 'one')}
      <fieldset>
        <legend>Repeat</legend>
        <div class="grid">
          <div>
            <label for="ev-freq">How often</label>
            <select id="ev-freq" bind:value={freq}>
              <option value="none">Does not repeat</option><option value="daily">Every day</option><option value="weekly">Every week</option>
              <option value="monthly">Every month</option><option value="yearly">Every year</option>
            </select>
          </div>
          {#if freq !== 'none'}
            <div><label for="ev-int">Every how many?</label><input id="ev-int" type="number" min="1" max="99" bind:value={interval} /></div>
            <div><label for="ev-until">Until (optional)</label><input id="ev-until" type="date" bind:value={until} /></div>
          {/if}
        </div>
        {#if freq === 'monthly' || freq === 'yearly'}<p class="muted small">If a month does not have that date (the 31st, or 29 February), that month is skipped, not moved.</p>{/if}
      </fieldset>
    {/if}

    {#if !allDay}
      <div>
        <label for="ev-travel">Travel time, in minutes (optional)</label>
        <input id="ev-travel" type="text" inputmode="numeric" autocomplete="off" bind:value={travel} placeholder="for example 30" />
        <p class="muted small">Only used to tell you when to leave. Nothing is looked up for you.</p>
      </div>
    {/if}

    <label for="ev-notes">Notes</label>
    <textarea id="ev-notes" rows="3" bind:value={notes}></textarea>

    <div class="foot">
      <div class="row">
        {#if rec && !confirmDelete}
          {#if repeating}<button type="button" class="btn" onclick={skipOne}>Skip this date</button>{/if}
          <button type="button" class="btn danger" onclick={() => (confirmDelete = true)}>{repeating ? 'Delete the whole series…' : 'Delete…'}</button>
        {:else if rec && confirmDelete}
          <span class="small">Move {repeating ? 'every date of this series' : 'this event'} to the recycle bin?</span>
          <button type="button" class="btn danger" onclick={removeAll}>Yes, move it</button>
          <button type="button" class="btn" onclick={() => (confirmDelete = false)}>Keep it</button>
        {/if}
      </div>
      <button type="submit" class="btn primary">Save</button>
    </div>
  </form>
</dialog>

<style>
  .f { padding: 1.4rem; display: grid; gap: 0.7rem;  }
  .top, .foot { display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; }
  h2 { font-size: 2rem; }
  .hbtns { display: inline-flex; align-items: center; gap: 0.8rem; flex-wrap: wrap; justify-content: flex-end; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: 0.8rem; }
  fieldset { border: 1px solid var(--line); border-radius: 14px; padding: 0.7rem 1rem; display: grid; gap: 0.3rem; margin: 0; }
  legend { padding: 0 0.4rem; font-weight: 500; }
  .chk { display: flex; align-items: center; gap: 0.6rem; min-height: 44px; font-weight: 400; }
  .chk input { width: 1.2rem; height: 1.2rem; accent-color: var(--accent); }
  .row { display: flex; gap: 0.5rem; flex-wrap: wrap; align-items: center; }
  .small { font-size: 0.88rem; }
  .err { color: var(--link); border: 1px solid var(--link); border-radius: 10px; padding: 0.5rem 0.8rem; }
  input[type='time'], input[type='date'] { width: 100%; min-height: 44px; }
</style>
