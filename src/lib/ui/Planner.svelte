<script lang="ts">
  import { app } from '../app.svelte';
  import {
    addDaysIso, addMonthsClamped, dayLong, dayShort, fromMin, inboxFilter, isUnscheduled, itemsByDay, monthGrid, monthTitle, mondayOf, tierShown,
    type Chip, type EventData, type PItem, type TaskData
  } from '../core/planner';
  import { busyBlocks, plannedMinutes, type Proposal } from '../core/dayplan';
  import { studyDates } from '../core/study';
  import { planChips } from '../core/people';
  import { parisMinutes } from '../core/dates';
  import { toggleTask } from '../core/tasks';
  import PlanDay from './PlanDay.svelte';
  import PlanWeek from './PlanWeek.svelte';
  import PlanMonth from './PlanMonth.svelte';
  import PlanSuggest from './PlanSuggest.svelte';
  import PlanInbox from './PlanInbox.svelte';
  import PlanTask from './PlanTask.svelte';
  import EventEditor, { type Target } from './EventEditor.svelte';

  let { sub = '' }: { sub?: string } = $props();
  // The Planner is paper-like: one day page, one week page, one month page with only dots. (The hour grid and the agenda were retired.)
  const VIEWS = ['day', 'week', 'month'] as const;
  type View = (typeof VIEWS)[number];
  const VIEW_LABEL: Record<View, string> = { day: 'Day', week: 'Week', month: 'Month' };
  const isView = (v: unknown): v is View => (VIEWS as readonly unknown[]).includes(v);
  const stored = (): string | null => { try { return localStorage.getItem('ines.plannerview'); } catch { return null; } };

  const parts = $derived(sub.split('/'));
  const view = $derived<View>(isView(parts[0]) ? parts[0] : isView(stored()) ? (stored() as View) : 'day');
  const date = $derived(/^\d{4}-\d{2}-\d{2}$/.test(parts[1] ?? '') ? parts[1]! : app.todayIso);
  const eventId = $derived(parts[2] ?? '');
  $effect(() => { if (isView(parts[0])) { try { localStorage.setItem('ines.plannerview', parts[0]); } catch { /* private mode */ } } });

  const range = $derived.by((): [string, string] => {
    if (view === 'day') return [date, date];
    if (view === 'month') { const g = monthGrid(date); return [g[0]!, g[g.length - 1]!]; }
    const m = mondayOf(date);
    return [m, addDaysIso(m, 6)];
  });
  const days = $derived.by(() => { const out: string[] = []; for (let d = range[0]; d <= range[1]; d = addDaysIso(d, 1)) out.push(d); return out; });
  const title = $derived(view === 'day' ? dayLong(date) : view === 'month' ? monthTitle(date) : `${dayShort(range[0])} – ${dayShort(range[1])}`);
  const go = (v: View, d: string) => { location.hash = `planner/${v}/${d}`; };
  function step(n: 1 | -1) {
    go(view, view === 'month' ? addMonthsClamped(date, n) : addDaysIso(date, view === 'day' ? n : 7 * n));
  }

  // ---- data
  type Row<T> = { id: string; data: T };
  const eff = $derived(app.effective);
  const events = $derived.by(() => { app.tick; return app.store.list('event') as unknown as Row<EventData>[]; });
  const allTasks = $derived.by(() => { app.tick; return app.store.list('task') as unknown as Row<TaskData>[]; });
  const cases = $derived.by(() => { app.tick; return app.store.list('case') as any[]; });
  /** The energy rule is a view filter only: tasks above today's mode are hidden here and counted, never changed. */
  const tasks = $derived(allTasks.filter((t) => tierShown(t.data.tier as string | undefined, eff)));
  const isOpen = (t: Row<TaskData>) => !t.data.done_at && !t.data.converted_to && !(t.data.parked_until && t.data.parked_until > app.todayIso);
  const restingPlanned = $derived(allTasks.filter((t) => isOpen(t) && !tierShown(t.data.tier as string | undefined, eff) && ((t.data.plan_day && t.data.plan_day >= range[0] && t.data.plan_day <= range[1]) || (t.data.due && t.data.due >= range[0] && t.data.due <= range[1]))).length);
  const restingInbox = $derived(allTasks.filter((t) => isUnscheduled(t, app.todayIso) && !tierShown(t.data.tier as string | undefined, eff)).length);
  const persons = $derived.by(() => { app.tick; return app.store.list('person') as any[]; });
  const moments = $derived.by(() => { app.tick; return app.store.list('moment') as any[]; });
  const chips = $derived<Chip[]>([...studyDates(cases, eff), ...planChips(persons, moments, range[0], range[1], eff)]);
  /** For the "coming up" list: the next 30 days, whatever page is open. */
  const soonChips = $derived<Chip[]>([...studyDates(cases, eff), ...planChips(persons, moments, app.todayIso, addDaysIso(app.todayIso, 30), eff)]);
  const map = $derived(itemsByDay(range[0], range[1], { events, tasks, chips, todayIso: app.todayIso }));
  /** Everything that occupies time on a day, including tasks resting above today's energy mode: they still take up their hour. */
  const busy = (day: string): PItem[] => itemsByDay(day, day, { events, tasks: allTasks, todayIso: app.todayIso }).get(day) ?? [];
  const passed = $derived(tasks.filter((t) => isOpen(t) && ((t.data.plan_day && t.data.plan_day < app.todayIso) || (!t.data.plan_day && t.data.due && t.data.due < app.todayIso))).sort((a, b) => String(a.data.plan_day ?? a.data.due).localeCompare(String(b.data.plan_day ?? b.data.due))));
  let filter = $state<'all' | 'low' | 'quick'>('all');
  const inbox = $derived(inboxFilter(tasks.filter((t) => isUnscheduled(t, app.todayIso)), filter));
  const tomorrowIso = $derived(addDaysIso(app.todayIso, 1));

  const dayItems = $derived(view === 'day' ? map.get(date) ?? [] : []);
  const dayBusy = $derived(view === 'day' ? busyBlocks(busy(date)) : []);
  const pool = $derived(tasks.filter((t) => isUnscheduled(t, app.todayIso)));
  const waiting = $derived(pool);
  const upcoming = $derived(soonChips.filter((c) => c.date >= app.todayIso && c.date <= addDaysIso(app.todayIso, 30)).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6));
  let proposals = $state<Proposal[]>([]);
  const titleOf = (id: string) => String((allTasks.find((t) => t.id === id)?.data.title) ?? '');
  function acceptSuggestions(list: Proposal[]) {
    if (!list.length) return;
    try {
      app.store.transaction('Plan my day', { update: list.map((p) => ({ id: p.id, patch: { plan_day: date, plan_start: fromMin(p.start) } })) });
      app.toast(list.length === 1 ? `Planned for ${fromMin(list[0]!.start)}` : `${list.length} tasks planned`, true);
    } catch (e) { app.toast((e as Error).message); }
  }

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
    <button class="btn" onclick={newEvent}>New appointment</button>
    <button class="btn primary" onclick={() => (planning = true)}>Plan a task</button>
  </span>
</div>

{#if eff === 'recovery'}
  <p class="card soft rec">Recovery day: appointments and the lightest tasks only.{#if restingPlanned > 0} {restingPlanned} planned {restingPlanned === 1 ? 'task is' : 'tasks are'} resting.{/if}</p>
{/if}

<div class="layout" class:wide={view !== 'day'}>
  <div class="main">
    {#if view === 'week'}
      <PlanWeek {days} {map} todayIso={app.todayIso} {waiting} onItem={openItem} onMove={moveTask} />
    {:else if view === 'month'}
      <PlanMonth {date} {map} todayIso={app.todayIso} />
    {:else}
      <PlanDay {date} items={dayItems} todayIso={app.todayIso} {nowMin} mode={eff} {passed} suggestions={proposals} {titleOf} onItem={openItem} onTick={tick} onMove={moveTask} />
    {/if}
    {#if passed.length && !(view === 'day' && date === app.todayIso)}
      <p class="muted small passedhint">{passed.length} earlier {passed.length === 1 ? 'date has' : 'dates have'} passed. <a href={`#planner/day/${app.todayIso}`}>See them on today’s list</a>.</p>
    {/if}
  </div>
  <aside class="side">
    {#if view === 'day'}
      <PlanSuggest day={date} isToday={date === app.todayIso} isPast={date < app.todayIso} {nowMin} mode={eff} {pool} busy={dayBusy} used={plannedMinutes(dayItems)} bind:proposals onAccept={acceptSuggestions} />
    {/if}
    <PlanInbox tasks={inbox} {filter} resting={restingInbox} todayIso={app.todayIso} {tomorrowIso} {nowMin} {busy} onFilter={(f) => (filter = f)} onSchedule={schedule} onTick={tick} />
    {#if view === 'day' && upcoming.length}
      <section class="card rooms" aria-labelledby="rooms-h">
        <h2 id="rooms-h">From your other rooms</h2>
        <ul>{#each upcoming as c (c.href + c.date + c.label)}<li><span class="chip">{c.room}</span> <a href={c.href}>{c.label}</a> <span class="muted small">· {dayShort(c.date)}</span></li>{/each}</ul>
      </section>
    {/if}
  </aside>
</div>

<PlanTask open={planning} day={view === 'day' ? date : app.todayIso} tasks={inbox} {nowMin} {busy} onSchedule={schedule} onclose={() => (planning = false)} />
<EventEditor target={editing} onclose={closeEditor} />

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
  .rooms h2 { font-size: 1.5rem; margin-bottom: 0.2rem; }
  .rooms ul { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; gap: 0.5rem; }
  .rooms li { overflow-wrap: anywhere; }
  .chip { border: 1px solid var(--line); border-radius: 999px; padding: 0 0.55rem; font-size: 0.78rem; white-space: nowrap; }
  .layout { display: grid; gap: 1rem; grid-template-columns: minmax(0, 1fr); }
  .side { display: grid; gap: 0.8rem; align-content: start; min-width: 0; }
  @media (min-width: 1000px) { .layout:not(.wide) { grid-template-columns: minmax(0, 1fr) 21rem; } }
  .main { min-width: 0; }
  .small { font-size: 0.88rem; }
  .passedhint { margin-top: 0.6rem; }
</style>
