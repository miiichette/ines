<script lang="ts">
  import { app, longDate, parisHour, addDays } from '../app.svelte';
  import { planDay, type Mode, type TaskRec } from '../core/modes';
  import { dueItems } from '../core/study';
  import { toggleTask } from '../core/tasks';
  import { clock, dayShort, itemsByDay, type Cal, type EventData } from '../core/planner';
  import { ROOM_LIST, SHELF_ORDER, SHELF_TITLES, roomById, type RoomId } from '../rooms';

  const now = new Date();
  const hour = parisHour(now);
  const greeting = hour >= 5 && hour < 12 ? 'Good morning.' : hour >= 12 && hour < 18 ? 'Good afternoon.' : hour >= 18 && hour < 22 ? 'Good evening.' : 'Good night.';

  const tasks = $derived.by(() => { app.tick; return app.store.list('task') as unknown as TaskRec[]; });
  const notes = $derived.by(() => { app.tick; return app.store.list('note').filter((n) => !n.data.archived); });
  const lines = $derived.by(() => { app.tick; return app.store.list('affirmation'); });
  const eff = $derived(app.effective);
  const day = $derived(planDay(tasks, eff, app.todayIso));
  /** From the Study, only what is due today: nothing is shown just because a case exists, and nothing is moved or postponed. */
  const studyDue = $derived.by(() => {
    app.tick;
    return dueItems(app.store.list('case') as any, app.todayIso, eff);
  });
  const openVisible = $derived(day.visible.filter((t) => !t.data.done_at));

  const line = $derived.by(() => {
    if (!lines.length) return null;
    const seed = [...app.todayIso].reduce((a, c) => a + c.charCodeAt(0), 0);
    return lines[seed % lines.length]!;
  });

  const shelves = $derived(
    SHELF_ORDER.map((k) => ({ key: k, ...SHELF_TITLES[k]!, items: day.visible.filter((t) => (t.data.shelf ?? 'like') === k) })).filter(
      (s) => s.items.length > 0 || eff !== 'recovery' || s.key === 'holds' || s.key === 'like'
    )
  );

  const rooms = $derived(
    ROOM_LIST.map((r) => {
      const open = openVisible.filter((t) => t.data.room === r.id).length;
      const shut = eff === 'recovery' && open === 0;
      return { ...r, open, shut, status: shut ? 'resting' : open ? `${open} open` : 'quiet' };
    })
  );

  let selected = $state<'hall' | RoomId>('hall');
  let peek = $state(false);
  const cur = $derived(rooms.find((r) => r.id === selected) ?? null);
  const roomTasks = $derived(cur ? tasks.filter((t) => t.data.room === cur.id && !t.data.done_at) : []);
  const roomNotes = $derived(cur ? notes.filter((n) => n.data.room === cur.id) : []);

  const MODES: [Mode, string][] = [['recovery', 'Recovery'], ['normal', 'Normal'], ['high', 'High energy'], ['adaptive', 'Adaptive']];
  const CAPTION: Record<Mode, string> = {
    recovery: 'Recovery: appointments, a few small things, basic care. Everything else rests out of view. Nothing is deleted, moved or postponed.',
    normal: 'Normal: a day’s worth, in whatever order suits you.',
    high: 'High energy: everything is on the desk, including the bigger pieces.',
    adaptive: 'Adaptive: tell me how you are and I will set the desk. I never guess.'
  };

  let drafts = $state<Record<string, string>>({});
  let roomDraft = $state('');

  function addTask(shelf: string) {
    const title = (drafts[shelf] ?? '').trim();
    if (!title) return;
    app.store.create('task', { title, shelf, tier: eff }, { label: 'Add task' });
    drafts[shelf] = '';
  }
  function toggle(t: TaskRec) {
    const r = toggleTask(app.store, t, app.todayIso);
    if (r.next) app.toast(`Done. The next one is planned for ${dayShort(r.next)}.`, true);
  }
  /** Today's events from the Planner. Appointments are essential, so they show in every mode, including Recovery. */
  const todayEvents = $derived.by(() => {
    app.tick;
    const events = app.store.list('event') as unknown as { id: string; data: EventData }[];
    const calendars = app.store.list('calendar') as unknown as Cal[];
    return (itemsByDay(app.todayIso, app.todayIso, { events, tasks: [], calendars, todayIso: app.todayIso }).get(app.todayIso) ?? []).filter((i) => i.kind === 'event');
  });
  function addRoomNote() {
    const text = roomDraft.trim();
    if (!text || !cur) return;
    app.store.create('note', { text, room: cur.id }, { label: 'Add note' });
    roomDraft = '';
    app.toast(`Saved for the ${cur.name}`, true);
  }
  function select(id: 'hall' | RoomId) {
    selected = id; peek = false;
    // On a phone the panel sits above the rooms, so bring it into view.
    if (matchMedia('(max-width: 640px)').matches) {
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      queueMicrotask(() => document.getElementById('today-panel')?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }));
    }
  }

  // ---- "Stuck?" support ----
  const REASONS: { id: string; label: string; text: string }[] = [
    { id: 'begin', label: 'I do not know where to begin', text: 'Pick the smallest visible first move, such as opening the file. Nothing else counts yet.' },
    { id: 'large', label: 'It feels too large', text: 'Write down just the first ten-minute step. Only that step needs to exist today.' },
    { id: 'info', label: 'I lack information', text: 'Add a "find out" step first and let the rest wait until you know.' },
    { id: 'tired', label: 'I am exhausted', text: 'Park it until tomorrow. Parking changes nothing else on your desk, and it comes back by itself.' },
    { id: 'anx', label: 'I am anxious about it', text: 'Write the worst plausible outcome in one line. Then choose: do the first two minutes, ask someone, or let it wait.' },
    { id: 'wait', label: 'I am waiting for someone', text: 'Move it to "Can wait" so it stops sitting on your desk. It stays visible when you look for it.' },
    { id: 'switch', label: 'I cannot switch from what I am doing', text: 'Take a five-minute landing: finish your sentence, save, then start this.' }
  ];
  let stuckId = $state<string | null>(null);
  let reason = $state<string | null>(null);
  let stepText = $state('');
  let worry = $state('');
  let timerLeft = $state(0);
  let timerHandle: ReturnType<typeof setInterval> | null = null;
  const stuckTask = $derived(stuckId ? tasks.find((t) => t.id === stuckId) ?? null : null);
  const reasonObj = $derived(REASONS.find((r) => r.id === reason) ?? null);

  function openStuck(id: string) { stuckId = id; reason = null; stepText = ''; worry = ''; }
  function closeStuck() { stuckId = null; reason = null; if (timerHandle) clearInterval(timerHandle); timerLeft = 0; }
  function addStep(text: string) {
    if (!stuckTask || !text.trim()) return;
    app.store.update(stuckTask.id, { steps: [...(stuckTask.data.steps ?? []), { text: text.trim(), done: false }] }, 'Add step');
    stepText = '';
    app.toast('Step added', true);
  }
  function park() {
    if (!stuckTask) return;
    app.store.update(stuckTask.id, { parked_until: addDays(app.todayIso, 1) }, 'Park task');
    app.toast('Parked until tomorrow', true);
    closeStuck();
  }
  function toWaiting() {
    if (!stuckTask) return;
    app.store.update(stuckTask.id, { shelf: 'wait' }, 'Move task');
    app.toast('Moved to Can wait', true);
    closeStuck();
  }
  function saveWorry() {
    if (!stuckTask || !worry.trim()) return;
    const prev = stuckTask.data.notes ? stuckTask.data.notes + '\n' : '';
    app.store.update(stuckTask.id, { notes: `${prev}Worst plausible outcome: ${worry.trim()}` }, 'Add note to task');
    worry = '';
    app.toast('Written down', true);
  }
  function startTimer() {
    if (timerHandle) clearInterval(timerHandle);
    timerLeft = 300;
    timerHandle = setInterval(() => {
      timerLeft -= 1;
      if (timerLeft <= 0 && timerHandle) { clearInterval(timerHandle); timerHandle = null; app.toast('Your landing time is up. Start when you are ready.'); }
    }, 1000);
  }
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
</script>

<div class="top">
  <div class="intro">
    <p class="eyebrow">{longDate(now)}</p>
    <h1>{greeting}</h1>
    <div class="modes" role="group" aria-label="How today feels">
      <span class="muted">Today feels</span>
      {#each MODES as [id, name]}
        <button class="pill" aria-pressed={app.mode === id} onclick={() => app.setMode(id)}>{name}</button>
      {/each}
    </div>
    <p class="caption muted">{CAPTION[app.mode]}</p>
    {#if app.mode === 'adaptive'}
      <div class="checkin" role="group" aria-label="How much energy do you have right now?">
        <span>How much energy do you have right now?</span>
        <button class="pill" aria-pressed={app.adapt === 'recovery'} onclick={() => app.decideAdapt('recovery')}>Low</button>
        <button class="pill" aria-pressed={app.adapt === 'normal'} onclick={() => app.decideAdapt('normal')}>Okay</button>
        <button class="pill" aria-pressed={app.adapt === 'high'} onclick={() => app.decideAdapt('high')}>Plenty</button>
        {#if app.adapt === null}<span class="muted small">Until you answer, today looks like Normal.</span>{/if}
      </div>
    {/if}
  </div>
  <div class="quote">
    <svg width="64" height="86" viewBox="0 0 92 120" fill="none" stroke="var(--accent)" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M46 118C44 82 50 42 46 6"/><path d="M0 0C6-8 18-8 26 0C18 8 6 8 0 0Z" transform="translate(46 98) rotate(-30)"/><path d="M0 0C6-8 18-8 26 0C18 8 6 8 0 0Z" transform="translate(46 90) rotate(-150)"/><path d="M0 0C6-8 18-8 26 0C18 8 6 8 0 0Z" transform="translate(46 70) rotate(-30)"/><path d="M0 0C6-8 18-8 26 0C18 8 6 8 0 0Z" transform="translate(46 62) rotate(-150)"/><path d="M0 0C6-8 18-8 26 0C18 8 6 8 0 0Z" transform="translate(46 42) rotate(-30)"/><path d="M0 0C6-8 18-8 26 0C18 8 6 8 0 0Z" transform="translate(46 34) rotate(-150)"/></svg>
    {#if line}
      <p class="line">{line.data.text}</p>
    {:else}
      <button class="linkbtn" onclick={() => (app.captureOpen = true)}>Add a line you would like to see here</button>
    {/if}
  </div>
</div>

<div class="cols">
  <section aria-label="Rooms">
    <div class="house">
      {#each rooms as r (r.id)}
        <button class="room" class:shut={r.shut} class:sel={selected === r.id} aria-pressed={selected === r.id}
          style="--tint: var(--tint-{r.tint})" onclick={() => select(r.id)}>
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={r.icon} /></svg>
          <span class="rname">{r.name}</span>
          <span class="rsub">{r.sub}</span>
          <span class="rstatus" class:on={!r.shut && r.open > 0}>{r.status}</span>
        </button>
      {/each}
    </div>
    <p class="muted small note">
      {#if eff === 'recovery'}Shuttered rooms are resting, not locked. Tap one and you can still open it.{:else}A lit room has something open. A quiet room is simply quiet; nothing is overdue because a window is dark.{/if}
    </p>
  </section>

  <section class="side" id="today-panel" aria-label={selected === 'hall' ? 'Today' : (cur?.name ?? 'Room')}>
    {#if selected === 'hall'}
      <div class="card">
        <div class="head">
          <h2>Today</h2>
          <span class="muted small">{openVisible.length} open · {eff === 'recovery' ? 'Recovery' : eff === 'high' ? 'High energy' : 'Normal'}</span>
        </div>
        {#each shelves as s (s.key)}
          <div class="shelf">
            <h3 class="eyebrow">{s.title}</h3>
            {#each s.items as t (t.id)}
              {@const done = !!t.data.done_at}
              <div class="item">
                <button class="tick" aria-pressed={done} aria-label={`Mark "${t.data.title}" done`} onclick={() => toggle(t)}><span class:filled={done}></span></button>
                <div class="grow">
                  <button class="title" class:done onclick={() => (app.openRecordId = t.id)}>{t.data.title}</button>
                  {#if t.data.steps?.length}
                    {@const next = t.data.steps.find((x) => !x.done)}
                    {#if next}<span class="muted small">Next step: {next.text}</span>{/if}
                  {/if}
                </div>
                {#if roomById(t.data.room)}<span class="tag muted">{roomById(t.data.room)?.name}</span>{/if}
                {#if t.data.minutes}<span class="tag muted">{t.data.minutes} min</span>{/if}
                {#if !done}<button class="linkbtn" onclick={() => openStuck(t.id)}>Stuck?</button>{/if}
              </div>
            {/each}
            <form class="add" onsubmit={(e) => { e.preventDefault(); addTask(s.key); }}>
              <label class="sr" for={`add-${s.key}`}>Add to {s.title}</label>
              <input id={`add-${s.key}`} type="text" placeholder="Add to “{s.title}”" bind:value={drafts[s.key]} autocomplete="off" />
            </form>
          </div>
        {/each}
        {#if eff === 'recovery'}
          <p class="muted small foot">A minimum viable day is the appointment, one small thing, a little care. That counts as a day.{#if day.resting}{' '}{day.resting} other {day.resting === 1 ? 'thing is' : 'things are'} resting, not removed. Nothing was changed.{/if}</p>
        {:else if day.resting}
          <p class="muted small foot">{day.resting} {day.resting === 1 ? 'thing is' : 'things are'} waiting for a high-energy day. Nothing was changed.</p>
        {/if}
      </div>
      {#if todayEvents.length}
        <div class="card studycard" aria-labelledby="ev-today-h">
          <div class="head"><h2 id="ev-today-h">Today’s events</h2><a href={`#planner/day/${app.todayIso}`} class="small">Open the Planner</a></div>
          <ul class="sdue">
            {#each todayEvents.slice(0, 6) as i (i.key)}
              <li><a href={`#planner/day/${app.todayIso}/${i.id}`}><span class="stitle">{i.title}</span><span class="muted small">{i.allDay ? 'All day' : `${clock(i.start ?? 0)}–${clock(i.end ?? 0)}`}{i.where ? ` · ${i.where}` : ''}</span></a></li>
            {/each}
          </ul>
          {#if todayEvents.length > 6}<p class="muted small">and {todayEvents.length - 6} more in the Planner</p>{/if}
        </div>
      {/if}
      {#if studyDue.length}
        <div class="card studycard" aria-labelledby="study-due-h">
          <div class="head"><h2 id="study-due-h">From the Study</h2><a href="#study" class="small">Open the Study</a></div>
          <ul class="sdue">
            {#each studyDue.slice(0, 5) as s (s.key)}
              <li><a href={`#study/${s.caseId}`}><span class="stitle">{s.title}</span><span class="muted small">{s.text}</span></a></li>
            {/each}
          </ul>
          {#if studyDue.length > 5}<p class="muted small">and {studyDue.length - 5} more in the Study</p>{/if}
          {#if eff === 'recovery'}<p class="muted small">Only hard deadlines show while you are in Recovery. Everything else is resting in the Study, not removed.</p>{/if}
        </div>
      {/if}
    {:else if cur}
      {#if cur.shut && !peek}
        <div class="card">
          <h2>{cur.name} is resting.</h2>
          <p class="lead">The shutters are closed for Recovery. Nothing in this room was moved, postponed or deleted.</p>
          <div class="row">
            <button class="btn primary" onclick={() => (peek = true)}>Open it anyway</button>
            <button class="btn" onclick={() => select('hall')}>Back to Today</button>
          </div>
        </div>
      {:else}
        <div class="card">
          <button class="btn" onclick={() => select('hall')}>Back to Today</button>
          <h2 class="rtitle">{cur.name}</h2>
          <p class="muted">{cur.sub}</p>
          <p class="planned"><strong>{cur.planned}.</strong> {cur.blurb}</p>
          {#if cur.id === 'writing'}<p><a class="btn primary go" href="#writing">Open the Writing Room</a></p>{/if}
          {#if cur.id === 'study'}<p><a class="btn primary go" href="#study">Open the Study</a></p>{/if}
          {#if roomTasks.length}
            <h3 class="eyebrow">Open tasks here</h3>
            {#each roomTasks as t (t.id)}
              <div class="rline"><button class="title" onclick={() => (app.openRecordId = t.id)}>{t.data.title}</button></div>
            {/each}
          {/if}
          {#if roomNotes.length}
            <h3 class="eyebrow">Notes kept here</h3>
            {#each roomNotes as n (n.id)}
              <div class="rline"><button class="title" onclick={() => (app.openRecordId = n.id)}>{String(n.data.text).slice(0, 120)}</button></div>
            {/each}
          {/if}
          <form class="add" onsubmit={(e) => { e.preventDefault(); addRoomNote(); }}>
            <label class="sr" for="room-note">Keep an idea for this room</label>
            <input id="room-note" type="text" bind:value={roomDraft} placeholder="Keep an idea for this room" autocomplete="off" />
          </form>
        </div>
      {/if}
    {/if}

    {#if stuckTask}
      <div class="card soft">
        <div class="head">
          <h2 class="stuckh">What is in the way of “{stuckTask.data.title}”?</h2>
          <button class="btn" onclick={closeStuck}>Close</button>
        </div>
        <div class="chips">
          {#each REASONS as r (r.id)}
            <button class="pill" aria-pressed={reason === r.id} onclick={() => (reason = r.id)}>{r.label}</button>
          {/each}
        </div>
        {#if reasonObj}
          <p class="lead">{reasonObj.text}</p>
          {#if reason === 'begin' || reason === 'large' || reason === 'info'}
            <form class="add" onsubmit={(e) => { e.preventDefault(); addStep(stepText); }}>
              <label class="sr" for="step">First step</label>
              <input id="step" type="text" bind:value={stepText} placeholder={reason === 'info' ? 'e.g. Find out what I need' : 'The smallest first step'} />
              <button class="btn primary" type="submit">Add step</button>
            </form>
          {:else if reason === 'tired'}
            <button class="btn primary" onclick={park}>Park until tomorrow</button>
          {:else if reason === 'wait'}
            <button class="btn primary" onclick={toWaiting}>Move to “Can wait”</button>
          {:else if reason === 'anx'}
            <form class="add" onsubmit={(e) => { e.preventDefault(); saveWorry(); }}>
              <label class="sr" for="worry">Worst plausible outcome</label>
              <input id="worry" type="text" bind:value={worry} placeholder="The worst plausible outcome is…" />
              <button class="btn primary" type="submit">Write it down</button>
            </form>
          {:else if reason === 'switch'}
            {#if timerLeft > 0}<p class="timer" role="timer">{mmss(timerLeft)}</p>{:else}<button class="btn primary" onclick={startTimer}>Start a 5-minute landing</button>{/if}
          {/if}
        {/if}
      </div>
    {/if}
  </section>
</div>

<style>
  .top { display: flex; flex-wrap: wrap; gap: 1.5rem; justify-content: space-between; align-items: center; margin-bottom: 1.6rem; }
  .intro { flex: 1 1 28rem; min-width: 0; display: grid; gap: 0.7rem; }
  h1 { font-size: clamp(2.8rem, 8vw, 4.2rem); }
  .modes, .checkin { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
  .checkin { background: var(--soft); border-radius: 18px; padding: 0.7rem 1rem; max-width: 40rem; }
  .caption { max-width: 40rem; }
  .small { font-size: 0.85rem; }
  .quote { flex: 0 1 22rem; display: flex; align-items: center; gap: 1rem; }
  .line { font-family: var(--display); font-style: italic; font-size: 1.75rem; line-height: 1.2; }
  .cols { display: flex; flex-wrap: wrap; gap: 1.8rem; align-items: flex-start; }
  .cols > section { min-width: 0; }
  .cols > section:first-child { flex: 1 1 34rem; }
  .side { flex: 1 1 24rem; display: grid; gap: 1.1rem; }
  .house { display: grid; grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr)); gap: 0.9rem; }
  .room { min-height: 13rem; padding: 2.8rem 0.8rem 1rem; border: 0; border-radius: 999px 999px 20px 20px; background: var(--tint); color: var(--room-ink); display: flex; flex-direction: column; align-items: center; gap: 0.5rem; text-align: center; }
  .room.shut { background: var(--shut) repeating-linear-gradient(180deg, var(--line) 0 2px, transparent 2px 11px); color: var(--muted); }
  .room.sel { outline: 2px solid var(--accent); outline-offset: 4px; }
  .rname { font-family: var(--display); font-size: 1.45rem; line-height: 1.05; }
  .rsub { font-size: 0.82rem; line-height: 1.3; }
  .rstatus { margin-top: auto; font-size: 0.8rem; font-weight: 600; padding: 0.2rem 0.75rem; border-radius: 999px; border: 1px solid currentColor; }
  .rstatus.on { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
  .note { margin-top: 1rem; }
  .head { display: flex; justify-content: space-between; align-items: baseline; gap: 0.8rem; flex-wrap: wrap; }
  h2 { font-size: 2.2rem; }
  .shelf { margin-top: 1.1rem; }
  .item { display: flex; align-items: center; gap: 0.25rem; border-bottom: 1px solid var(--line); flex-wrap: wrap; }
  .grow { flex: 1 1 10rem; min-width: 0; display: grid; }
  .tick { width: 44px; height: 44px; background: none; border: 0; display: grid; place-items: center; }
  .tick span { width: 1.3rem; height: 1.3rem; border-radius: 50%; border: 2px solid var(--ink); }
  .tick span.filled { background: var(--ink); }
  .title { background: none; border: 0; text-align: left; padding: 0.55rem 0; font-size: 1rem; min-height: 44px; }
  .title.done { text-decoration: line-through; color: var(--muted); }
  .tag { font-size: 0.78rem; white-space: nowrap; }
  .add { display: flex; gap: 0.5rem; margin-top: 0.5rem; flex-wrap: wrap; }
  .add input { flex: 1 1 12rem; }
  .foot { margin-top: 1.1rem; }
  .lead { margin: 0.6rem 0 1rem; font-size: 1.05rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; }
  .rtitle { font-size: 2.6rem; margin-top: 1rem; }
  .planned { margin: 0.8rem 0 1rem; }
  .studycard { margin-top: 1rem; }
  .sdue { list-style: none; margin: 0.5rem 0 0; padding: 0; display: grid; gap: 0.5rem; }
  .sdue a { display: grid; gap: 0.1rem; padding: 0.55rem 0.8rem; border-radius: var(--r-card); border: 1px solid var(--line); border-left: 4px solid var(--accent); color: var(--ink); text-decoration: none; min-height: 44px; overflow-wrap: anywhere; }
  .sdue .stitle { font-weight: 600; }
  .rline { border-bottom: 1px solid var(--line); }
  .card.soft { background: var(--soft); }
  .stuckh { font-size: 1.6rem; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.8rem; }
  .go { display: inline-flex; align-items: center; text-decoration: none; }
  .timer { font-family: var(--display); font-size: 3rem; }

  /* Phone layout: today's list first, rooms as a compact row of small arches. */
  @media (max-width: 640px) {
    .top { margin-bottom: 1rem; gap: 0.6rem; }
    .intro { flex-basis: 100%; gap: 0.5rem; }
    .modes { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.4rem; }
    .modes > span { grid-column: 1 / -1; }
    .modes .pill { padding: 0 0.2rem; text-align: center; font-size: 0.9rem; line-height: 1.15; }
    .quote { flex-basis: 100%; }
    .quote svg { display: none; }
    .line { font-size: 1.45rem; }
    .cols { flex-direction: column; flex-wrap: nowrap; gap: 1.4rem; align-items: stretch; }
    .side { order: 1; flex: none; width: 100%; scroll-margin-top: 0.5rem; }
    .cols > section:first-child { order: 2; flex: none; width: 100%; }
    .house { grid-template-columns: repeat(4, 1fr); gap: 0.5rem; }
    .room { min-height: 0; padding: 1.3rem 0.2rem 0.6rem; border-radius: 999px 999px 14px 14px; gap: 0.3rem; }
    .room svg { width: 26px; height: 26px; }
    .rname { font-size: 1rem; }
    .rsub { display: none; }
    .rstatus { font-size: 0.68rem; padding: 0.1rem 0.45rem; }
  }
</style>
