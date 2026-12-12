<script lang="ts">
  import { app } from '../app.svelte';
  import {
    addDaysIso, dayLong, dayShort, fromMin, inboxFilter, isUnscheduled, itemsByDay, mondayOf, tierShown,
    type Cal, type Chip, type EventData, type PItem, type TaskData
  } from '../core/planner';
  import { studyDates } from '../core/study';
  import { parisMinutes } from '../core/dates';
  import { toggleTask } from '../core/tasks';
  import PlanGrid from './PlanGrid.svelte';
  import PlanAgenda from './PlanAgenda.svelte';
  import PlanInbox from './PlanInbox.svelte';
  import GoogleStatus from './GoogleStatus.svelte';
  import PlanTask from './PlanTask.svelte';
  import EventEditor, { type Target } from './EventEditor.svelte';

  let { sub = '' }: { sub?: string } = $props();
  // The Planner is a calm day list, with the week as one small extra. (Month and Agenda views were retired in 0.4.2; their data was never theirs.)
  const VIEWS = ['day', 'week'] as const;
  type View = (typeof VIEWS)[number];
  const VIEW_LABEL: Record<View, string> = { day: 'Day', week: 'Week' };
  const isView = (v: unknown): v is View => (VIEWS as readonly unknown[]).includes(v);
  const stored = (): string | null => { try { return localStorage.getItem('ines.plannerview'); } catch { return null; } };

  const parts = $derived(sub.split('/'));
  const view = $derived<View>(isView(parts[0]) ? parts[0] : isView(stored()) ? (stored() as View) : 'day');
  const date = $derived(/^\d{4}-\d{2}-\d{2}$/.test(parts[1] ?? '') ? parts[1]! : app.todayIso);
  const eventId = $derived(parts[2] ?? '');
  $effect(() => { if (isView(parts[0])) { try { localStorage.setItem('ines.plannerview', parts[0]); } catch { /* private mode */ } } });

  const range = $derived.by((): [string, string] => {
    if (view === 'day') return [date, date];
    const m = mondayOf(date);
    return [m, addDaysIso(m, 6)];
  });
  const days = $derived.by(() => { const out: string[] = []; for (let d = range[0]; d <= range[1]; d = addDaysIso(d, 1)) out.push(d); return out; });
  const title = $derived(view === 'day' ? dayLong(date) : `${dayShort(range[0])} – ${dayShort(range[1])}`);
  const go = (v: View, d: string) => { location.hash = `planner/${v}/${d}`; };
  function step(n: 1 | -1) {
    go(view, addDaysIso(date, view === 'day' ? n : 7 * n));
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
    editing = { day: view === 'day' ? date : inRange ? app.todayIso : range[0] };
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

  let planning = $state(false);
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
  <span class="actions">
    <button class="btn" onclick={newEvent}>New event</button>
    <button class="btn primary" onclick={() => (planning = true)}>Plan a task</button>
  </span>
</div>

{#if eff === 'recovery'}
  <p class="card soft rec">Recovery day: appointments and the lightest tasks only.{#if restingPlanned > 0} {restingPlanned} planned {restingPlanned === 1 ? 'task is' : 'tasks are'} resting. Nothing was moved or changed.{/if}</p>
{/if}

<GoogleStatus />

<div class="layout" class:wide={view === 'week'}>
  <div class="main">
    {#if view === 'week' && narrow}
      <PlanGrid {days} {map} todayIso={app.todayIso} {nowMin} compact onItem={openItem} onDropTask={schedule} onDay={(d) => go('day', d)} />
      <h2 class="listh">The same week, as a list</h2>
      <PlanAgenda {days} {map} todayIso={app.todayIso} passed={[]} resting={0} onItem={openItem} onMove={moveTask} />
    {:else if view === 'week'}
      <PlanGrid {days} {map} todayIso={app.todayIso} {nowMin} onItem={openItem} onDropTask={schedule} onDay={(d) => go('day', d)} />
    {:else}
      <PlanAgenda {days} {map} todayIso={app.todayIso} passed={date === app.todayIso ? passed : []} resting={0} onItem={openItem} onMove={moveTask} />
    {/if}
    {#if passed.length && !(view === 'day' && date === app.todayIso)}
      <p class="muted small passedhint">{passed.length} earlier {passed.length === 1 ? 'date has' : 'dates have'} passed. <a href={`#planner/day/${app.todayIso}`}>See them on today’s list</a>.</p>
    {/if}
  </div>
  <aside class="side">
    <PlanInbox tasks={inbox} {filter} resting={restingInbox} todayIso={app.todayIso} {tomorrowIso} {nowMin} {busy} onFilter={(f) => (filter = f)} onSchedule={schedule} onTick={tick} />
  </aside>
</div>

<PlanTask open={planning} day={view === 'day' ? date : app.todayIso} tasks={inbox} {nowMin} {busy} onSchedule={schedule} onclose={() => (planning = false)} />
<EventEditor target={editing} {calendars} onclose={closeEditor} />

<style>
  .head { margin-bottom: 0.8rem; }
  h1 { font-size: clamp(1.8rem, 5vw, 2.6rem); }
  .bar { display: flex; flex-wrap: wrap; gap: 0.6rem 1rem; align-items: center; margin-bottom: 0.8rem; }
  .views { display: flex; gap: 0.2rem; }
  .views a { min-height: 44px; display: inline-flex; align-items: center; padding: 0 0.9rem; border-radius: 999px; text-decoration: none; color: var(--ink); border: 1px solid transparent; }
  .views a[aria-current='page'] { background: var(--soft); border-color: var(--line); font-weight: 600; }
  .steps { display: flex; gap: 0.3rem; }
  .actions { margin-left: auto; display: inline-flex; gap: 0.5rem; flex-wrap: wrap; }
  .rec { margin-bottom: 0.8rem; }
  .listh { font-size: 1.15rem; margin: 1.2rem 0 0.4rem; color: var(--muted); font-family: var(--body); font-weight: 500; }
  .layout { display: grid; gap: 1rem; grid-template-columns: minmax(0, 1fr); }
  .side { display: grid; gap: 0.8rem; align-content: start; min-width: 0; }
  @media (min-width: 1000px) { .layout:not(.wide) { grid-template-columns: minmax(0, 1fr) 21rem; } }
  .main { min-width: 0; }
  .small { font-size: 0.88rem; }
  .passedhint { margin-top: 0.6rem; }
</style>
