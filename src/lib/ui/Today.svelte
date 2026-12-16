<script lang="ts">
  import { app, longDate, parisHour, addDays } from '../app.svelte';
  import { SLOTS, SLOT_LABEL, mealsOn, type Slot } from '../core/kitchen';
  import { routineNow, routinesFor, stepsDone, todayWeekday, type RoutineLike } from '../core/beauty';
  import { choreEvery, choreState, choreText, choresDue } from '../core/home';
  import { planDay, type Mode, type TaskRec } from '../core/modes';
  import { dueItems } from '../core/study';
  import { billsDue } from '../core/money';
  import { todayItems } from '../core/people';
  import { SPAN_LABEL, currentIntentions, letterStatus } from '../core/garden';
  import { toggleTask } from '../core/tasks';
  import StuckPanel from './StuckPanel.svelte';
  import { focus } from './focusState.svelte';
  import { firstOpenStep } from '../core/focus';
  import { clock, dayShort, itemsByDay, type EventData } from '../core/planner';
  import { CARD_IDS, CARD_NAME, isUsual, layout, moveCard, withHidden, type CardId } from '../core/todaylayout';
  import { ROOM_LIST, SHELF_ORDER, SHELF_TITLES, roomById, type RoomId } from '../rooms';

  const now = new Date();
  const hour = parisHour(now);
  const greeting = hour >= 5 && hour < 12 ? 'Good morning.' : hour >= 12 && hour < 18 ? 'Good afternoon.' : hour >= 18 && hour < 22 ? 'Good evening.' : 'Good night.';

  const tasks = $derived.by(() => { app.tick; return app.store.list('task') as unknown as TaskRec[]; });
  const notes = $derived.by(() => { app.tick; return app.store.list('note').filter((n) => !n.data.archived); });
  const lines = $derived.by(() => { app.tick; return app.store.list('affirmation'); });
  const eff = $derived(app.effective);
  const day = $derived(planDay(tasks, eff, app.todayIso));
  /** Bills due soon or just past and not yet marked: names and dates only, no amounts. Recovery keeps only the essential ones. */
  const moneyDue = $derived.by(() => {
    app.tick;
    return billsDue(app.store.list('recurring') as any, app.store.list('txn') as any, app.todayIso, eff);
  });
  /** From the Study, only what is due today: nothing is shown just because a case exists, and nothing is moved or postponed. */
  const studyDue = $derived.by(() => {
    app.tick;
    return dueItems(app.store.list('case') as any, app.todayIso, eff);
  });
  /** From My People: only dates that are close and days she chose to ask about. Nothing is shown just because someone exists. */
  const peopleDue = $derived.by(() => {
    app.tick;
    return todayItems(app.store.list('person') as any, app.store.list('moment') as any, app.todayIso, eff);
  });
  /** The Kitchen: only what she planned for today, in meal order. Shown in every mode, because eating is not optional. */
  const mealsToday = $derived.by(() => {
    app.tick;
    const recipes = new Set((app.store.list('recipe') as { id: string }[]).map((r) => r.id));
    return mealsOn(app.store.list('meal') as any[], app.todayIso)
      .slice().sort((a, b) => SLOTS.indexOf(a.data.slot) - SLOTS.indexOf(b.data.slot))
      .map((m) => ({ id: m.id as string, slot: SLOT_LABEL[m.data.slot as Slot] ?? '', text: m.data.text as string, leftover: !!m.data.leftover, href: m.data.recipe && recipes.has(m.data.recipe) ? `#kitchen/${m.data.recipe}` : '#kitchen/week' }));
  });
  /** The Dressing Room: the routines that fit this moment and today's energy. Shown in every mode, because basic care is not a bonus. */
  const care = $derived.by(() => {
    app.tick;
    const rts = app.store.list('routine') as unknown as { id: string; data: RoutineLike }[];
    if (!rts.length) return [];
    const logs = app.store.list('routinelog') as unknown as { id: string; data: { routine: string; day: string; done: number[] } }[];
    return routinesFor(rts, todayWeekday(app.todayIso), eff).shown
      .filter((r) => routineNow(r.data, hour))
      .map((r) => ({ id: r.id, name: r.data.name, done: stepsDone(r.id, app.todayIso, logs).length, total: r.data.steps?.length ?? 0 }));
  });
  /** Home: chores that are ready, at most three. Hidden in Recovery, and nothing here is ever moved or marked for her. */
  const homeDue = $derived.by(() => {
    app.tick;
    if (eff === 'recovery') return { rows: [] as { id: string; title: string; text: string }[], more: 0 };
    const all = choresDue(app.store.list('chore') as unknown as { id: string; data: { title: string; last?: string | null; every?: number; unit?: string } }[], app.todayIso);
    return { rows: all.slice(0, 3).map((c) => ({ id: c.id, title: c.data.title, text: `${choreEvery(c.data)} · ${choreText(choreState(c.data, app.todayIso))}` })), more: Math.max(0, all.length - 3) };
  });
  /** The Garden's quiet strip: only what she switched on, and in Recovery only the intention. */
  const garden = $derived.by(() => {
    app.tick;
    const g = app.garden;
    const letter = g.todayLetter && eff !== 'recovery' && (app.store.list('letter') as { data: Record<string, any>; id: string; created_at: string }[]).some((l) => letterStatus(l, app.todayIso) === 'ready');
    const closing = g.closing && eff !== 'recovery' && hour >= 18 && !(app.store.list('closing') as { data: { day: string } }[]).some((c) => c.data.day === app.todayIso);
    if (!g.todayIntention && !g.todayGood && !letter && !closing) return null;
    const c = g.todayIntention ? currentIntentions(app.store.list('intention') as any, app.todayIso) : null;
    const span = c ? (c.day ? 'day' : c.week ? 'week' : c.season ? 'season' : null) : null;
    const intention = c && span ? (c[span] as { data: { text: string } }).data.text : null;
    const good = g.todayGood && eff !== 'recovery' ? ((app.store.list('goodthing')[0]?.data.text as string | undefined) ?? null) : null;
    return intention || good || letter || closing ? { intention, label: span ? SPAN_LABEL[span] : '', good, letter, closing } : null;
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
    return (itemsByDay(app.todayIso, app.todayIso, { events, tasks: [], todayIso: app.todayIso }).get(app.todayIso) ?? []).filter((i) => i.kind === 'event');
  });
  // ---- arranging the cards ----
  const lay = $derived(layout(app.todayPrefs));
  let arranging = $state(false);
  /** Whether a card has anything to show today. Only used to say so in the arrange list; hiding is her choice either way. */
  const has = $derived<Record<CardId, boolean>>({ tasks: true, garden: !!garden, events: todayEvents.length > 0, people: peopleDue.length > 0, meals: mealsToday.length > 0, care: care.length > 0, home: homeDue.rows.length > 0, money: moneyDue.length > 0, study: studyDue.length > 0 });
  function arrange(patch: Partial<{ order: CardId[]; hidden: CardId[] }>) {
    const cur = app.todayPrefs;
    app.setTodayPrefs({ order: patch.order ?? layout(cur).order, hidden: patch.hidden ?? [...layout(cur).hidden] });
  }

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

  // ---- "Stuck?" support lives in StuckPanel.svelte, shared with the focus window ----
  let stuckId = $state<string | null>(null);
  function openStuck(id: string) { stuckId = id; }
</script>

{#snippet tasksCard()}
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
                {@const ni = firstOpenStep(t.data.steps)}
                {@const waiting = ni == null ? t.data.steps.find((x) => !x.done) : null}
                {#if ni != null}<span class="muted small nextstep">Next step: {t.data.steps[ni]!.text}</span>{:else if waiting}<span class="muted small nextstep">Waiting: {waiting.text}</span>{/if}
              {/if}
            </div>
            {#if roomById(t.data.room)}<span class="tag muted">{roomById(t.data.room)?.name}</span>{/if}
            {#if t.data.minutes}<span class="tag muted">{t.data.minutes} min</span>{/if}
            {#if !done}<button class="linkbtn" aria-label={`Start a timer for ${t.data.title}`} onclick={() => focus.beginTask(t.id)}>Start</button><button class="linkbtn" onclick={() => openStuck(t.id)}>Stuck?</button>{/if}
          </div>
        {/each}
        <form class="add" onsubmit={(e) => { e.preventDefault(); addTask(s.key); }}>
          <label class="sr" for={`add-${s.key}`}>Add to {s.title}</label>
          <input id={`add-${s.key}`} type="text" placeholder="Add to “{s.title}”" bind:value={drafts[s.key]} autocomplete="off" />
        </form>
      </div>
    {/each}
    {#if eff === 'recovery'}
      <p class="muted small foot">{#if day.resting}{day.resting} other {day.resting === 1 ? 'thing is' : 'things are'} resting.{/if}</p>
    {:else if day.resting}
      <p class="muted small foot">{day.resting} {day.resting === 1 ? 'thing is' : 'things are'} waiting for a high-energy day.</p>
    {/if}
  </div>
{/snippet}

{#snippet gardenCard()}
  {#if garden}
    <div class="card studycard" aria-labelledby="garden-h" data-testid="garden-strip">
      <div class="head"><h2 id="garden-h">From your garden</h2><a href="#garden/page" class="small">Today’s page</a></div>
      {#if garden.intention}<p class="gline">{garden.intention}</p><p class="muted small gcap">{garden.label}’s intention</p>{/if}
      {#if garden.good}<p class="gline sm">{garden.good}</p><p class="muted small gcap">A good thing you noticed</p>{/if}
      {#if garden.letter}<p class="gline sm">A letter is ready to open.</p><p class="muted small gcap"><a href="#garden/letters">Open the letters</a></p>{/if}
      {#if garden.closing}<p class="muted small gcap"><a href="#garden/close">Closing the day, if you like</a></p>{/if}
    </div>
  {/if}
{/snippet}

{#snippet eventsCard()}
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
{/snippet}

{#snippet peopleCard()}
  {#if peopleDue.length}
    <div class="card studycard" aria-labelledby="people-due-h">
      <div class="head"><h2 id="people-due-h">From My People</h2><a href="#people" class="small">Open My People</a></div>
      <ul class="sdue">
        {#each peopleDue.slice(0, 5) as s (s.key)}
          <li><a href={`#people/${s.personId}`}><span class="stitle">{s.title}</span><span class="muted small">{s.text}</span></a></li>
        {/each}
      </ul>
      {#if peopleDue.length > 5}<p class="muted small">and {peopleDue.length - 5} more in My People</p>{/if}
    </div>
  {/if}
{/snippet}

{#snippet mealsCard()}
  {#if mealsToday.length}
    <div class="card studycard" aria-labelledby="meals-today-h">
      <div class="head"><h2 id="meals-today-h">Today’s meals</h2><a href="#kitchen/week" class="small">Open the week</a></div>
      <ul class="sdue">
        {#each mealsToday as m (m.id)}
          <li><a href={m.href}><span class="stitle">{m.text}{m.leftover ? ' (leftovers)' : ''}</span><span class="muted small">{m.slot}</span></a></li>
        {/each}
      </ul>
    </div>
  {/if}
{/snippet}

{#snippet careCard()}
  {#if care.length}
    <div class="card studycard" aria-labelledby="care-today-h">
      <div class="head"><h2 id="care-today-h">Care</h2><a href="#dressing" class="small">Open the Dressing Room</a></div>
      <ul class="sdue">
        {#each care as c (c.id)}
          <li><a href="#dressing"><span class="stitle">{c.name}</span><span class="muted small">{c.done} of {c.total}</span></a></li>
        {/each}
      </ul>
    </div>
  {/if}
{/snippet}

{#snippet homeCard()}
  {#if homeDue.rows.length}
    <div class="card studycard" aria-labelledby="home-today-h">
      <div class="head"><h2 id="home-today-h">Home</h2><a href="#home/care" class="small">Open Home care</a></div>
      <ul class="sdue">
        {#each homeDue.rows as c (c.id)}
          <li><a href="#home/care"><span class="stitle">{c.title}</span><span class="muted small">{c.text}</span></a></li>
        {/each}
      </ul>
      {#if homeDue.more}<p class="muted small">and {homeDue.more} more</p>{/if}
    </div>
  {/if}
{/snippet}

{#snippet moneyCard()}
  {#if moneyDue.length}
    <div class="card studycard" aria-labelledby="money-due-h" data-testid="money-today">
      <div class="head"><h2 id="money-due-h">Money</h2><a href="#study/money/ahead" class="small">Open Money</a></div>
      <ul class="sdue">
        {#each moneyDue.slice(0, 3) as b (b.key)}
          <li><a href="#study/money/ahead"><span class="stitle">{b.title}</span><span class="muted small">{b.text}</span></a></li>
        {/each}
      </ul>
      {#if moneyDue.length > 3}<p class="muted small">and {moneyDue.length - 3} more</p>{/if}
    </div>
  {/if}
{/snippet}

{#snippet studyCard()}
  {#if studyDue.length}
    <div class="card studycard" aria-labelledby="study-due-h">
      <div class="head"><h2 id="study-due-h">From the Study</h2><a href="#study" class="small">Open the Study</a></div>
      <ul class="sdue">
        {#each studyDue.slice(0, 5) as s (s.key)}
          <li><a href={`#study/${s.caseId}`}><span class="stitle">{s.title}</span><span class="muted small">{s.text}</span></a></li>
        {/each}
      </ul>
      {#if studyDue.length > 5}<p class="muted small">and {studyDue.length - 5} more in the Study</p>{/if}
    </div>
  {/if}
{/snippet}

{#snippet arrangePanel()}
  <div class="card" aria-labelledby="arr-h">
    <div class="head"><h2 id="arr-h">Arrange Today</h2></div>
    <ol class="arr" aria-label="Cards on Today, in order">
      {#each lay.order as id, i (id)}
        <li class:off={lay.hidden.has(id)}>
          <span class="nm">{CARD_NAME[id]}{#if !has[id]}<span class="muted small">{' '}· nothing today</span>{/if}</span>
          <span class="ctl">
            <button class="btn small" aria-label={`Move ${CARD_NAME[id]} up`} disabled={i === 0} onclick={() => arrange({ order: moveCard(lay.order, id, -1) })}>Up</button>
            <button class="btn small" aria-label={`Move ${CARD_NAME[id]} down`} disabled={i === lay.order.length - 1} onclick={() => arrange({ order: moveCard(lay.order, id, 1) })}>Down</button>
            <button class="btn small" aria-label={lay.hidden.has(id) ? `Show ${CARD_NAME[id]}` : `Hide ${CARD_NAME[id]}`} onclick={() => arrange({ hidden: withHidden(lay.hidden, id, !lay.hidden.has(id)) })}>{lay.hidden.has(id) ? 'Show' : 'Hide'}</button>
          </span>
        </li>
      {/each}
    </ol>
    <div class="row">
      <button class="btn" disabled={isUsual(app.todayPrefs)} onclick={() => { app.setTodayPrefs({ order: [], hidden: [] }); app.toast('Today is back to its usual order.'); }}>Back to the usual order</button>
      <button class="btn primary" onclick={() => (arranging = false)}>Done</button>
    </div>
  </div>
{/snippet}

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
  </section>

  <section class="side" id="today-panel" aria-label={selected === 'hall' ? 'Today' : (cur?.name ?? 'Room')}>
    {#if selected === 'hall'}
      {#if arranging}
        {@render arrangePanel()}
      {:else}
        <div class="arrangebar">
          <button class="btn small" onclick={() => (arranging = true)}>Arrange Today</button>
        </div>
        {#each lay.order as id (id)}
          {#if !lay.hidden.has(id)}
            {#if id === 'tasks'}{@render tasksCard()}
            {:else if id === 'garden'}{@render gardenCard()}
            {:else if id === 'events'}{@render eventsCard()}
            {:else if id === 'people'}{@render peopleCard()}
            {:else if id === 'meals'}{@render mealsCard()}
            {:else if id === 'care'}{@render careCard()}
            {:else if id === 'home'}{@render homeCard()}
            {:else if id === 'money'}{@render moneyCard()}
            {:else if id === 'study'}{@render studyCard()}
            {/if}
          {/if}
        {/each}
        {#if lay.hidden.size === CARD_IDS.length}<p class="muted">Nothing is shown.</p>{/if}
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
          {#if cur.id === 'garden'}<p><a class="btn primary go" href="#garden">Open the Garden</a></p>{/if}
          {#if cur.id === 'library'}<p><a class="btn primary go" href="#library">Open the Library</a></p>{/if}
          {#if cur.id === 'friends'}<p><a class="btn primary go" href="#people">Open My People</a></p>{/if}
          {#if cur.id === 'kitchen'}<p><a class="btn primary go" href="#kitchen">Open the Kitchen</a></p>{/if}
          {#if cur.id === 'dressing'}<p><a class="btn primary go" href="#dressing">Open the Dressing Room</a></p>{/if}
          {#if cur.id === 'home'}<p><a class="btn primary go" href="#home">Open Home</a></p>{/if}
          {#if cur.id === 'stars'}<p><a class="btn primary go" href="#stars">Open the Celestial Room</a></p>{/if}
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

    {#if stuckId}<StuckPanel id={stuckId} onclose={() => (stuckId = null)} />{/if}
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
  .head { display: flex; justify-content: space-between; align-items: baseline; gap: 0.8rem; flex-wrap: wrap; }
  h2 { font-size: 2.2rem; }
  .shelf { margin-top: 1.1rem; }
  .item { display: flex; align-items: center; gap: 0.25rem; border-bottom: 1px solid var(--line); flex-wrap: wrap; }
  .grow { flex: 1 1 10rem; min-width: 0; display: grid; }
  .nextstep { overflow-wrap: anywhere; }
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
  .arrangebar { display: flex; justify-content: flex-end; }
  .arr { list-style: none; margin: 0.8rem 0 1rem; padding: 0; display: grid; gap: 0.5rem; }
  .arr li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.5rem 0.8rem; align-items: center; border: 1px solid var(--line); border-radius: min(var(--r-card), 1rem); padding: 0.4rem 0.5rem 0.4rem 0.9rem; }
  .arr li.off .nm { color: var(--muted); text-decoration: line-through; }
  .nm { overflow-wrap: anywhere; }
  .ctl { display: flex; gap: 0.4rem; flex-wrap: wrap; justify-content: flex-end; }
  .gline { font-family: var(--display); font-size: 1.5rem; line-height: 1.3; margin: 0.2rem 0 0; overflow-wrap: anywhere; }
  .gline.sm { font-size: 1.2rem; margin-top: 0.8rem; }
  .gcap { margin: 0.1rem 0 0; }
  .sdue { list-style: none; margin: 0.5rem 0 0; padding: 0; display: grid; gap: 0.5rem; }
  .sdue a { display: grid; gap: 0.1rem; padding: 0.55rem 0.8rem; border-radius: var(--r-card); border: 1px solid var(--line); border-left: 4px solid var(--accent); color: var(--ink); text-decoration: none; min-height: 44px; overflow-wrap: anywhere; }
  .sdue .stitle { font-weight: 600; }
  .rline { border-bottom: 1px solid var(--line); }
  .go { display: inline-flex; align-items: center; text-decoration: none; }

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
    .house { grid-template-columns: repeat(3, 1fr); gap: 0.5rem; }
    .arr li { grid-template-columns: minmax(0, 1fr); }
    .ctl { justify-content: flex-start; }
    .room { min-height: 0; padding: 1.3rem 0.2rem 0.6rem; border-radius: 999px 999px 14px 14px; gap: 0.3rem; }
    .room svg { width: 26px; height: 26px; }
    .rname { font-size: 1rem; }
    .rsub { display: none; }
    .rstatus { font-size: 0.68rem; padding: 0.1rem 0.45rem; }
  }
</style>
