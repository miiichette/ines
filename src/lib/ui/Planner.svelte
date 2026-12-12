<script lang="ts">
  import { app } from '../app.svelte';
  import {
    addDaysIso, addMonthsClamped, dayLong, dayShort, fromMin, inboxFilter, isUnscheduled, itemsByDay, mondayOf, monthGrid, monthTitle, tierShown,
    type Cal, type Chip, type EventData, type PItem, type TaskData
  } from '../core/planner';
  import { studyDates } from '../core/study';
  import { parisMinutes } from '../core/dates';
  import { toggleTask } from '../core/tasks';
  import { CAL_COLOR_NAMES } from '../theme/calendars';
  import PlanGrid from './PlanGrid.svelte';
  import PlanMonth from './PlanMonth.svelte';
  import PlanAgenda from './PlanAgenda.svelte';
  import PlanInbox from './PlanInbox.svelte';
  import GoogleStatus from './GoogleStatus.svelte';
  import EventEditor, { type Target } from './EventEditor.svelte';

  let { sub = '' }: { sub?: string } = $props();
  const VIEWS = ['day', 'week', 'month', 'agenda'] as const;
  type View = (typeof VIEWS)[number];
  const VIEW_LABEL: Record<View, string> = { day: 'Day', week: 'Week', month: 'Month', agenda: 'Agenda' };
  const isView = (v: unknown): v is View => (VIEWS as readonly unknown[]).includes(v);
  const stored = (): string | null => { try { return localStorage.getItem('ines.plannerview'); } catch { return null; } };

  const parts = $derived(sub.split('/'));
  const view = $derived<View>(isView(parts[0]) ? parts[0] : isView(stored()) ? (stored() as View) : 'day');
  const date = $derived(/^\d{4}-\d{2}-\d{2}$/.test(parts[1] ?? '') ? parts[1]! : app.todayIso);
  const eventId = $derived(parts[2] ?? '');
  $effect(() => { if (isView(parts[0])) { try { localStorage.setItem('ines.plannerview', parts[0]); } catch { /* private mode */ } } });

  const range = $derived.by((): [string, string] => {
    if (view === 'day') return [date, date];
    if (view === 'week') { const m = mondayOf(date); return [m, addDaysIso(m, 6)]; }
    if (view === 'month') { const g = monthGrid(date); return [g[0]!, g[g.length - 1]!]; }
    return [date, addDaysIso(date, 13)];
  });
  const days = $derived.by(() => { const out: string[] = []; for (let d = range[0]; d <= range[1]; d = addDaysIso(d, 1)) out.push(d); return out; });
  const title = $derived(view === 'day' ? dayLong(date) : view === 'month' ? monthTitle(date) : `${dayShort(range[0])} – ${dayShort(range[1])}`);
  const go = (v: View, d: string) => { location.hash = `planner/${v}/${d}`; };
  function step(n: 1 | -1) {
    go(view, view === 'day' ? addDaysIso(date, n) : view === 'week' ? addDaysIso(date, 7 * n) : view === 'month' ? addMonthsClamped(date, n) : addDaysIso(date, 14 * n));
  }

  // ---- data
  type Row<T> = { id: string; data: T };
  const eff = $derived(app.effective);
  const events = $derived.by(() => { app.tick; return app.store.list('event') as unknown as Row<EventData>[]; });
  const allTasks = $derived.by(() => { app.tick; return app.store.list('task') as unknown as Row<TaskData>[]; });
  const calendars = $derived.by(() => { app.tick; return (app.store.list('calendar') as unknown as Cal[]).slice().sort((a, b) => a.data.name.localeCompare(b.data.name)); });
  const cases = $derived.by(() => { app.tick; return app.store.list('case') as any[]; });
  /** The energy rule is a view filter only: tasks above today's mode are hidden here and counted, never changed. */
  const tasks = $derived(allTasks.filter((t) => tierShown(t.data.tier as string | undefined, eff)));
  const isOpen = (t: Row<TaskData>) => !t.data.done_at && !t.data.converted_to && !(t.data.parked_until && t.data.parked_until > app.todayIso);
  const restingPlanned = $derived(allTasks.filter((t) => isOpen(t) && !tierShown(t.data.tier as string | undefined, eff) && ((t.data.plan_day && t.data.plan_day >= range[0] && t.data.plan_day <= range[1]) || (t.data.due && t.data.due >= range[0] && t.data.due <= range[1]))).length);
  const restingInbox = $derived(allTasks.filter((t) => isUnscheduled(t, app.todayIso) && !tierShown(t.data.tier as string | undefined, eff)).length);
  const chips = $derived<Chip[]>(studyDates(cases, eff));
  const map = $derived(itemsByDay(range[0], range[1], { events, tasks, calendars, chips, todayIso: app.todayIso }));
  const busy = (day: string): PItem[] => itemsByDay(day, day, { events, tasks, calendars, todayIso: app.todayIso }).get(day) ?? [];
  const passed = $derived(tasks.filter((t) => isOpen(t) && ((t.data.plan_day && t.data.plan_day < app.todayIso) || (!t.data.plan_day && t.data.due && t.data.due < app.todayIso))).sort((a, b) => String(a.data.plan_day ?? a.data.due).localeCompare(String(b.data.plan_day ?? b.data.due))));
  let filter = $state<'all' | 'low' | 'quick'>('all');
  const inbox = $derived(inboxFilter(tasks.filter((t) => isUnscheduled(t, app.todayIso)), filter));
  const tomorrowIso = $derived(addDaysIso(app.todayIso, 1));

  /** On a phone the week is a strip of seven days and a list, so nothing scrolls sideways inside the page. */
  let narrow = $state(typeof matchMedia !== 'undefined' && matchMedia('(max-width: 720px)').matches);
  $effect(() => {
    const mq = matchMedia('(max-width: 720px)');
    const f = () => (narrow = mq.matches);
    mq.addEventListener('change', f); f();
    return () => mq.removeEventListener('change', f);
  });

  let nowMin = $state(parisMinutes(new Date()));
  $effect(() => { const t = setInterval(() => (nowMin = parisMinutes(new Date())), 30000); return () => clearInterval(t); });

  // ---- actions
  let editing = $state<Target | null>(null);
  let openedFor = '';
  $effect(() => {
    if (eventId && openedFor !== eventId) {
      const rec = events.find((e) => e.id === eventId);
      if (rec) { openedFor = eventId; editing = { id: rec.id, day: rec.data.day, origDate: rec.data.day }; }
    }
    if (!eventId) openedFor = '';
  });
  function closeEditor() {
    editing = null;
    if (eventId) location.hash = `planner/${view}/${date}`;
  }
  function newEvent() {
    const inRange = app.todayIso >= range[0] && app.todayIso <= range[1];
    editing = { day: view === 'day' || view === 'agenda' ? date : inRange ? app.todayIso : range[0] };
  }
  function openItem(i: PItem) {
    if (i.kind === 'event') editing = { id: i.id, day: i.date, origDate: i.origDate };
    else if (i.kind === 'task' || i.kind === 'due') app.openRecordId = i.id;
    else if (i.href) location.hash = i.href.replace(/^#/, '');
  }
  function schedule(id: string, day: string, start: number | null) {
    try {
      app.store.update(id, { plan_day: day, plan_start: start == null ? null : fromMin(start) }, 'Plan task');
      app.toast(`Planned for ${dayShort(day)}${start == null ? '' : ' at ' + fromMin(start)}`, true);
    } catch (e) { app.toast((e as Error).message); }
  }
  function moveTask(id: string, day: string) { schedule(id, day, null); }
  function tick(id: string) {
    const rec = app.store.get(id);
    if (!rec) return;
    const r = toggleTask(app.store, rec as never, app.todayIso);
    app.toast(r.next ? `Done. The next one is planned for ${dayShort(r.next)}.` : 'Done', true);
  }

  // ---- calendars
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

<header class="head">
  <p class="eyebrow">Planner</p>
  <h1>{title}</h1>
</header>

<div class="bar">
  <nav class="views" aria-label="Planner view">
    {#each VIEWS as v}
      <a href={`#planner/${v}/${date}`} aria-current={view === v ? 'page' : undefined}>{VIEW_LABEL[v]}</a>
    {/each}
  </nav>
  <div class="steps" role="group" aria-label="Move through time">
    <button class="btn" onclick={() => step(-1)} aria-label="Previous">‹</button>
    <button class="btn" onclick={() => go(view, app.todayIso)}>Today</button>
    <button class="btn" onclick={() => step(1)} aria-label="Next">›</button>
  </div>
  <button class="btn primary" onclick={newEvent}>New event</button>
</div>

{#if calendars.length}
  <div class="chips" role="group" aria-label="Show or hide calendars">
    {#each calendars as c (c.id)}
      <button class="pill calchip" aria-pressed={!c.data.hidden} onclick={() => patchCal(c.id, { hidden: !c.data.hidden })}>
        <span class="sw" style:background={`var(--cal-${c.data.slot ?? 0})`}></span>{nameOf(c)}
      </button>
    {/each}
  </div>
{/if}

{#if eff === 'recovery'}
  <p class="card soft rec">Recovery day: appointments and the lightest tasks only.{#if restingPlanned > 0} {restingPlanned} planned {restingPlanned === 1 ? 'task is' : 'tasks are'} resting. Nothing was moved or changed.{/if}</p>
{/if}

<GoogleStatus />

<div class="layout" class:wide={view === 'week'}>
  <div class="main">
    {#if view === 'week' && narrow}
      <PlanGrid {days} {map} todayIso={app.todayIso} {nowMin} compact onItem={openItem} onDropTask={schedule} onDay={(d) => go('day', d)} />
      <h2 class="listh">The same week, as a list</h2>
      <PlanAgenda {days} {map} todayIso={app.todayIso} passed={[]} resting={eff === 'recovery' ? restingPlanned : 0} onItem={openItem} onMove={moveTask} />
    {:else if view === 'day' || view === 'week'}
      <PlanGrid {days} {map} todayIso={app.todayIso} {nowMin} onItem={openItem} onDropTask={schedule} onDay={view === 'week' ? (d) => go('day', d) : undefined} />
    {:else if view === 'month'}
      {#key date.slice(0, 7)}
        <PlanMonth {days} month={date.slice(0, 7)} {map} todayIso={app.todayIso} onItem={openItem} onDay={(d) => go('day', d)} onNew={(d) => (editing = { day: d })} />
      {/key}
    {:else}
      <PlanAgenda {days} {map} todayIso={app.todayIso} {passed} resting={eff === 'recovery' ? restingPlanned : 0} onItem={openItem} onMove={moveTask} />
    {/if}
    {#if view !== 'agenda' && passed.length}
      <p class="muted small passedhint">{passed.length} earlier {passed.length === 1 ? 'date has' : 'dates have'} passed. <a href={`#planner/agenda/${app.todayIso}`}>See them in the Agenda</a>.</p>
    {/if}
  </div>
  <aside class="side">
    <PlanInbox tasks={inbox} {filter} resting={restingInbox} todayIso={app.todayIso} {tomorrowIso} {nowMin} {busy} onFilter={(f) => (filter = f)} onSchedule={schedule} onTick={tick} />
    <details class="card cals">
      <summary>Calendars{calendars.length ? ` (${calendars.length})` : ''}</summary>
      <p class="muted small">Calendars colour-code events. An event without one still appears. Hiding a calendar only hides it here.</p>
      {#if calErr}<p class="err" role="alert">{calErr}</p>{/if}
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
    </details>
  </aside>
</div>

<EventEditor target={editing} {calendars} onclose={closeEditor} />

<style>
  .head { margin-bottom: 0.8rem; }
  h1 { font-size: clamp(1.8rem, 5vw, 2.6rem); }
  .bar { display: flex; flex-wrap: wrap; gap: 0.6rem 1rem; align-items: center; margin-bottom: 0.8rem; }
  .views { display: flex; gap: 0.2rem; }
  .views a { min-height: 44px; display: inline-flex; align-items: center; padding: 0 0.9rem; border-radius: 999px; text-decoration: none; color: var(--ink); border: 1px solid transparent; }
  .views a[aria-current='page'] { background: var(--soft); border-color: var(--line); font-weight: 600; }
  .steps { display: flex; gap: 0.3rem; }
  .bar .primary { margin-left: auto; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.8rem; }
  .sw { display: inline-block; width: 0.8rem; height: 0.8rem; border-radius: 50%; margin-right: 0.45rem; flex: none; border: 1px solid var(--ink); }
  .rec { margin-bottom: 0.8rem; }
  .listh { font-size: 1.15rem; margin: 1.2rem 0 0.4rem; color: var(--muted); font-family: var(--body); font-weight: 500; }
  .layout { display: grid; gap: 1rem; grid-template-columns: minmax(0, 1fr); }
  .side { display: grid; gap: 0.8rem; align-content: start; min-width: 0; }
  @media (min-width: 1000px) { .layout:not(.wide) { grid-template-columns: minmax(0, 1fr) 21rem; } }
  .layout.wide .side { grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr)); }
  :global(.pill.calchip[aria-pressed='true']) { background: var(--soft); border-color: var(--ink); color: var(--ink); }
  :global(.pill.calchip[aria-pressed='false']) { border-style: dashed; color: var(--muted); }
  .main { min-width: 0; }
  .small { font-size: 0.88rem; }
  .passedhint { margin-top: 0.6rem; }
  .cals summary { min-height: 44px; display: flex; align-items: center; gap: 0.5rem; cursor: pointer; font-weight: 600; list-style: none; }
  .cals summary::-webkit-details-marker { display: none; }
  .cals summary::before { content: ''; flex: none; width: 0.5rem; height: 0.5rem; border-right: 2px solid currentColor; border-bottom: 2px solid currentColor; transform: rotate(-45deg); transition: transform 0.15s; }
  .cals[open] > summary::before { transform: rotate(45deg); }
  @media (prefers-reduced-motion: reduce) { .cals summary::before { transition: none; } }
  .cals ul { list-style: none; margin: 0.4rem 0; padding: 0; display: grid; gap: 0.4rem; }
  /* A calendar is one quiet line: colour dot, name, Edit. Editing opens that one calendar's
     name, colour and Remove below it. The global form rule makes inputs and selects 100% wide. */
  .cals li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 0.4rem 0.6rem; align-items: center; }
  .cals li .nm { min-width: 0; overflow-wrap: anywhere; }
  .cals li.editing { padding: 0.4rem 0; }
  .cals li.editing input[type='text'] { min-width: 0; width: 100%; }
  .cals li.editing select { grid-column: 2 / 4; min-width: 0; width: 100%; }
  .acts { grid-column: 2 / 4; display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .add { display: grid; gap: 0.3rem; margin-top: 0.6rem; }
  .add label { font-size: 0.88rem; }
  .add .btn { justify-self: start; margin-top: 0.3rem; }
  .err { color: var(--link); }
</style>
