<script lang="ts">
  import { backdropClose } from './dialog';
  import { onDestroy } from 'svelte';
  import { app } from '../app.svelte';
  import StageDisc from './StageDisc.svelte';
  import Characters from './Characters.svelte';
  import Threads from './Threads.svelte';
  import Timeline from './Timeline.svelte';
  import AskClaude from './AskClaude.svelte';
  import ProjectChecks from './ProjectChecks.svelte';
  import ChapterThreads from './ChapterThreads.svelte';
  import ChapterScenes from './ChapterScenes.svelte';
  import SceneEditor from './SceneEditor.svelte';
  import type { Stage } from '../theme/stages';
  import { CHAPTER_STATUS, PROJECT_KINDS, PROJECT_STATUS, SHELF_KINDS } from '../core/schemas';
  import { chapterWords, scenesIn } from '../core/scenes';
  import { CHAPTER_LABEL, KIND_LABEL, SHELF_LABEL, STATUS_LABEL, guessKind, hostOf, latestLog, nextOrder, safeUrl, swapOrder, withDeltas, wordsInWeek, wordsOn } from '../core/writing';

  type Row = { id: string; created_at: string; data: Record<string, any> };
  let { project, chapterId = '', sceneId = '', characterId = '', threadId = '', eventId = '', askId = '' }: { project: Row; chapterId?: string; sceneId?: string; characterId?: string; threadId?: string; eventId?: string; askId?: string } = $props();

  let tab = $state<'chapters' | 'characters' | 'threads' | 'timeline' | 'check' | 'ask' | 'shelf' | 'words'>('chapters');
  $effect(() => { if (characterId) tab = 'characters'; });
  $effect(() => { if (threadId) tab = 'threads'; });
  $effect(() => { if (eventId) tab = 'timeline'; });
  $effect(() => { if (askId) tab = 'ask'; });
  let details = $state(false);
  let confirmDelete = $state(false);
  let projectError = $state<string | null>(null);

  const pid = $derived(project.id);
  const chapters = $derived.by(() => {
    app.tick;
    return (app.store.list('chapter') as Row[]).filter((c) => c.data.project === pid).sort((a, b) => a.data.order - b.data.order);
  });
  const shelf = $derived.by(() => { app.tick; return (app.store.list('shelf') as Row[]).filter((s) => s.data.project === pid).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)); });
  const logs = $derived.by(() => { app.tick; return app.store.list('wordlog') as never as Parameters<typeof withDeltas>[0]; });
  const fmt = (n: number) => n.toLocaleString('en-GB');
  const signed = (n: number) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : '0');
  const fmtDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

  // ---- project details ----
  function saveProject(patch: Record<string, unknown>) {
    try { app.store.update(pid, patch, 'Edit project'); projectError = null; }
    catch { projectError = 'A project needs a title, so that change was not saved.'; }
  }
  function deleteProject() {
    app.store.remove(pid);
    app.toast('Project moved to the recycle bin. Its chapters and links come back if you restore it.', true);
    location.hash = 'writing';
  }

  // ---- chapters ----
  // Show every chapter (always in book order), or only those at one stage.
  let stageFilter = $state<Stage | 'all'>('all');
  const counts = $derived(Object.fromEntries(CHAPTER_STATUS.map((s) => [s, chapters.filter((c) => c.data.status === s).length])) as Record<Stage, number>);
  const shown = $derived(stageFilter === 'all' ? chapters : chapters.filter((c) => c.data.status === stageFilter));
  let bulk = $state(false);
  let bulkText = $state('');
  function addMany(e: SubmitEvent) {
    e.preventDefault();
    const lines = bulkText.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 200);
    if (!lines.length) { chapterError = 'Write one chapter title per line.'; return; }
    let order = nextOrder(chapters.map((c) => c.data.order));
    for (const title of lines) app.store.create('chapter', { project: pid, title: title.slice(0, 300), status: 'idea', order: order++ }, { label: 'Add chapters' });
    app.toast(`Added ${lines.length} chapter${lines.length === 1 ? '' : 's'}`, true);
    bulkText = ''; bulk = false; chapterError = null;
  }
  function moveInBook(c: Row, dir: -1 | 1) {
    const changes = swapOrder(chapters.map((x) => ({ id: x.id, order: x.data.order as number })), c.id, dir);
    if (changes) for (const ch of changes) app.store.update(ch.id, { order: ch.order }, 'Reorder chapters');
  }
  let newChapter = $state('');
  let chapterError = $state<string | null>(null);
  function addChapter(e: SubmitEvent) {
    e.preventDefault();
    if (!newChapter.trim()) { chapterError = 'Give the chapter a title, even a working one.'; return; }
    app.store.create('chapter', { project: pid, title: newChapter, status: 'idea', order: nextOrder(chapters.map((c) => c.data.order)) }, { label: 'Add chapter' });
    newChapter = ''; chapterError = null;
  }
  // The number being typed in the open chapter's window. The total counts it straight away, before it is saved.
  let liveWords = $state<{ id: string; v: number | null } | null>(null);
  const allScenes = $derived.by(() => { app.tick; return (app.store.list('scene') as Row[]).filter((s) => s.data.project === pid); });
  /** The words in a chapter: its scenes' counts added up when any has one, otherwise the number typed on the chapter. */
  const wordInfo = (c: Row) => chapterWords(liveWords && liveWords.id === c.id ? liveWords.v : typeof c.data.words === 'number' ? c.data.words : null, scenesIn(allScenes as never, c.id).map((s) => s.data));
  const wordsOf = (c: Row): number | null => wordInfo(c).value;
  const chapterTotal = $derived.by(() => { const w = chapters.map(wordsOf).filter((n): n is number => n !== null); return w.length ? w.reduce((a, n) => a + n, 0) : null; });
  function setStatus(c: Row, status: string) { app.store.update(c.id, { status }, 'Move chapter'); }
  const openChapter = (id: string) => { location.hash = `writing/${pid}/${id}`; };

  // chapter dialog
  let dlg: HTMLDialogElement | undefined = $state();
  const chapter = $derived(chapterId ? chapters.find((c) => c.id === chapterId) ?? null : null);
  let chErr = $state<string | null>(null);
  let pend: Record<string, unknown> = {};
  let pendFor = '';
  let timer: ReturnType<typeof setTimeout> | null = null;
  $effect(() => {
    if (!dlg) return;
    if (chapter && !dlg.open) { chErr = null; dlg.showModal(); }
    if (!chapter && dlg.open) dlg.close();
  });
  function edit(patch: Record<string, unknown>, now = false) {
    if (!chapter) return;
    if (pendFor && pendFor !== chapter.id) flushChapter();
    pendFor = chapter.id; pend = { ...pend, ...patch };
    if (timer) clearTimeout(timer);
    if (now) flushChapter(); else timer = setTimeout(flushChapter, 500);
  }
  function flushChapter() {
    if (timer) { clearTimeout(timer); timer = null; }
    if (!pendFor || !Object.keys(pend).length) return;
    const id = pendFor, p = pend; pend = {}; pendFor = '';
    try { app.store.update(id, p, 'Edit chapter'); chErr = null; }
    catch { chErr = 'A chapter needs a title, so that change was not saved.'; }
  }
  $effect(() => { if (liveWords && liveWords.id !== chapterId) liveWords = null; });
  onDestroy(flushChapter);
  function closeChapter() { flushChapter(); location.hash = `writing/${pid}`; }
  function deleteChapter() {
    if (!chapter) return;
    pend = {}; pendFor = '';
    app.store.remove(chapter.id);
    app.toast('Chapter moved to the recycle bin', true);
    location.hash = `writing/${pid}`;
  }
  const showWords = (c: Row) => (typeof c.data.words === 'number' ? fmt(c.data.words) : '');
  const wordsField = (v: string) => { const n = v.trim() === '' ? null : Number(v.replace(/[\s,]/g, '')); return n === null || (Number.isInteger(n) && n >= 0) ? n : undefined; };

  // ---- shelf ----
  let sTitle = $state(''); let sUrl = $state(''); let sKind = $state<string>('doc'); let sNote = $state(''); let sKindTouched = false;
  let sError = $state<string | null>(null);
  let editing = $state<string | null>(null);
  let eTitle = $state(''); let eUrl = $state(''); let eNote = $state(''); let eKind = $state('doc'); let eError = $state<string | null>(null);
  const needsUrl = (k: string) => k === 'doc' || k === 'folder' || k === 'web';
  function checkShelf(title: string, url: string, kind: string): { url: string | null } | string {
    if (!title.trim()) return 'Give it a name you will recognise.';
    const clean = safeUrl(url);
    if (url.trim() && !clean) return 'That does not look like a web address. Paste the full link, starting with https://';
    if (needsUrl(kind) && !clean) return 'Paste the link to the document. For a file that only lives on your computer, choose "Apple Pages file (name only)".';
    return { url: clean };
  }
  function addShelf(e: SubmitEvent) {
    e.preventDefault();
    const r = checkShelf(sTitle, sUrl, sKind);
    if (typeof r === 'string') { sError = r; return; }
    app.store.create('shelf', { project: pid, title: sTitle, kind: sKind, url: r.url, note: sNote }, { label: 'Add to shelf' });
    sTitle = sUrl = sNote = ''; sKind = 'doc'; sKindTouched = false; sError = null;
  }
  function urlTyped() { if (!sKindTouched) sKind = guessKind(safeUrl(sUrl)); }
  function startEdit(s: Row) { editing = s.id; eTitle = s.data.title; eUrl = s.data.url ?? ''; eNote = s.data.note ?? ''; eKind = s.data.kind; eError = null; }
  function saveEdit() {
    const r = checkShelf(eTitle, eUrl, eKind);
    if (typeof r === 'string') { eError = r; return; }
    app.store.update(editing!, { title: eTitle, url: r.url, note: eNote, kind: eKind }, 'Edit shelf item');
    editing = null;
  }
  function removeShelf(s: Row) { app.store.remove(s.id); app.toast('Removed from the shelf. The document itself was not touched.', true); }

  // ---- words ----
  let wDate = $state(app.todayIso); let wTotal = $state(''); let wNote = $state('');
  let wError = $state<string | null>(null);
  const counted = $derived(withDeltas(logs, pid));
  const latest = $derived(latestLog(logs, pid));
  const today = $derived(wordsOn(logs, pid, app.todayIso));
  const week = $derived(wordsInWeek(logs, pid, app.todayIso));
  const chapterSum = $derived(chapterTotal);
  function addCount(e: SubmitEvent) {
    e.preventDefault();
    const n = Number(wTotal.replace(/[\s,]/g, ''));
    if (wTotal.trim() === '' || !Number.isInteger(n) || n < 0) { wError = 'Enter the whole-number total for the manuscript as it is right now.'; return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(wDate)) { wError = 'Choose a date.'; return; }
    if (wDate > app.todayIso) { wError = 'That date is in the future.'; return; }
    if (latest && latest.data.date === wDate && latest.data.total === n) { wError = 'That is the same as your last count for that day.'; return; }
    app.store.create('wordlog', { project: pid, date: wDate, total: n, note: wNote }, { label: 'Add word count' });
    wTotal = ''; wNote = ''; wError = null;
  }
  const recent = $derived([...counted].reverse().slice(0, 15));
  const goal = $derived<number | null>(project.data.daily_goal ?? null);
</script>

<svelte:window onpagehide={flushChapter} />

<nav class="crumbs" aria-label="Breadcrumb"><a href="#writing">Writing Room</a></nav>

<header class="hero">
  <p class="eyebrow">{KIND_LABEL[project.data.kind] ?? project.data.kind}{project.data.fandom ? ` · ${project.data.fandom}` : ''} · {STATUS_LABEL[project.data.status] ?? project.data.status}</p>
  <h1>{project.data.title}</h1>
  {#if project.data.summary}<p class="muted summary">{project.data.summary}</p>{/if}
  <div class="row">
    <button class="btn" aria-expanded={details} onclick={() => (details = !details)}>{details ? 'Hide details' : 'Edit details'}</button>
  </div>
</header>

{#if details}
  <section class="card detail" aria-label="Project details">
    <div class="grid">
      <div><label for="pd-title">Title</label><input id="pd-title" type="text" value={project.data.title} maxlength="200" onchange={(e) => saveProject({ title: e.currentTarget.value })} /></div>
      <div><label for="pd-kind">Kind</label>
        <select id="pd-kind" value={project.data.kind} onchange={(e) => saveProject({ kind: e.currentTarget.value })}>{#each PROJECT_KINDS as k}<option value={k}>{KIND_LABEL[k]}</option>{/each}</select></div>
      <div><label for="pd-fandom">Fandom or setting</label><input id="pd-fandom" type="text" value={project.data.fandom ?? ''} maxlength="200" onchange={(e) => saveProject({ fandom: e.currentTarget.value })} /></div>
      <div><label for="pd-status">Where it is</label>
        <select id="pd-status" value={project.data.status} onchange={(e) => saveProject({ status: e.currentTarget.value })}>{#each PROJECT_STATUS as s}<option value={s}>{STATUS_LABEL[s]}</option>{/each}</select></div>
      <div><label for="pd-goal">Words per writing day</label>
        <input id="pd-goal" type="text" inputmode="numeric" value={project.data.daily_goal ?? ''} placeholder="No goal" onchange={(e) => { const v = wordsField(e.currentTarget.value); if (v === undefined || v === 0) { projectError = 'A goal must be a whole number above zero, or empty for none.'; } else saveProject({ daily_goal: v }); }} /></div>
    </div>
    <div><label for="pd-sum">Summary</label><textarea id="pd-sum" rows="4" value={project.data.summary ?? ''} maxlength="20000" onchange={(e) => saveProject({ summary: e.currentTarget.value })}></textarea></div>
    {#if projectError}<p class="err" role="alert">{projectError}</p>{/if}
    <div class="row">
      {#if confirmDelete}
        <span>Move this project to the recycle bin?</span>
        <button class="btn danger" onclick={deleteProject}>Yes, move it</button>
        <button class="btn" onclick={() => (confirmDelete = false)}>Keep it</button>
      {:else}
        <button class="btn danger" onclick={() => (confirmDelete = true)}>Delete project…</button>
      {/if}
    </div>
  </section>
{/if}

<div class="tabs" role="group" aria-label="Project sections">
  <button class="pill" aria-pressed={tab === 'chapters'} onclick={() => (tab = 'chapters')}>Chapters</button>
  <button class="pill" aria-pressed={tab === 'characters'} onclick={() => (tab = 'characters')}>Characters</button>
  <button class="pill" aria-pressed={tab === 'threads'} onclick={() => (tab = 'threads')}>Threads</button>
  <button class="pill" aria-pressed={tab === 'timeline'} onclick={() => (tab = 'timeline')}>Timeline</button>
  <button class="pill" aria-pressed={tab === 'check'} onclick={() => (tab = 'check')}>To check</button>
  <button class="pill" aria-pressed={tab === 'ask'} onclick={() => (tab = 'ask')}>Ask Claude</button>
  <button class="pill" aria-pressed={tab === 'shelf'} onclick={() => (tab = 'shelf')}>Reference shelf</button>
  <button class="pill" aria-pressed={tab === 'words'} onclick={() => (tab = 'words')}>Words</button>
</div>

{#if tab === 'chapters'}
  {#if bulk}
    <form class="card bulkform" onsubmit={addMany}>
      <label for="bulk-ch">One chapter title per line</label>
      <textarea id="bulk-ch" rows="6" bind:value={bulkText} placeholder={'Prologue\nChapter 1\nChapter 2'}></textarea>
      <div class="row"><button class="btn primary" type="submit">Add them</button><button class="btn" type="button" onclick={() => (bulk = false)}>Cancel</button></div>
    </form>
  {:else}
    <form class="add" onsubmit={addChapter}>
      <label class="sr" for="new-ch">New chapter title</label>
      <input id="new-ch" type="text" placeholder="Add a chapter, even a working title" bind:value={newChapter} maxlength="300" autocomplete="off" />
      <button class="btn primary" type="submit">Add</button>
      <button class="linkbtn" type="button" onclick={() => (bulk = true)}>Add several at once</button>
    </form>
  {/if}
  {#if chapterError}<p class="err" role="alert">{chapterError}</p>{/if}
  {#if !chapters.length}
    <p class="card">No chapters yet.</p>
  {:else}
    <div class="strip" aria-hidden="true">
      {#each chapters as c (c.id)}<span class="seg" style={`--stage: var(--stage-${c.data.status})`} title={`${c.data.title}: ${CHAPTER_LABEL[c.data.status] ?? c.data.status}`}></span>{/each}
    </div>
    <p class="muted small total">{chapters.length} chapter{chapters.length === 1 ? '' : 's'}{#if chapterTotal !== null}{' · '}{fmt(chapterTotal)} words in chapters{/if}</p>
    <div class="chips" role="group" aria-label="Show chapters at a stage">
      <button class="chip" aria-pressed={stageFilter === 'all'} onclick={() => (stageFilter = 'all')}>All <span class="n">{chapters.length}</span></button>
      {#each CHAPTER_STATUS as s (s)}
        <button class="chip" class:zero={!counts[s]} aria-pressed={stageFilter === s} onclick={() => (stageFilter = stageFilter === s ? 'all' : s)}>
          <StageDisc stage={s} size={18} />{CHAPTER_LABEL[s]} <span class="n">{counts[s]}</span>
        </button>
      {/each}
    </div>
    {#if stageFilter !== 'all'}<p class="muted small">Showing {CHAPTER_LABEL[stageFilter]?.toLowerCase()} only.</p>{/if}
    {#if !shown.length}
      <p class="card">No chapters at this stage right now.</p>
    {:else}
      <ol class="book" aria-label="Chapters in book order">
        {#each shown as c, i (c.id)}
          <li class="line" style={`--stage: var(--stage-${c.data.status})`}>
            <button class="chtitle" onclick={() => openChapter(c.id)}><StageDisc stage={c.data.status} />{c.data.title}</button>
            <span class="wc muted">{#if wordsOf(c) !== null}<span class="sr">Words in {c.data.title}{': '}</span>{fmt(wordsOf(c) as number)}{:else}<span class="sr">No word count for {c.data.title}</span><span aria-hidden="true">—</span>{/if}</span>
            <label class="sr" for={`st-${c.id}`}>Stage of {c.data.title}</label>
            <select id={`st-${c.id}`} value={c.data.status} onchange={(e) => setStatus(c, e.currentTarget.value)}>
              {#each CHAPTER_STATUS as s}<option value={s}>{CHAPTER_LABEL[s]}</option>{/each}
            </select>
            <span class="arrows">
              <button class="icon" aria-label={`Move ${c.data.title} up`} disabled={stageFilter !== 'all' || i === 0} onclick={() => moveInBook(c, -1)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
              </button>
              <button class="icon" aria-label={`Move ${c.data.title} down`} disabled={stageFilter !== 'all' || i === shown.length - 1} onclick={() => moveInBook(c, 1)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12l7 7 7-7" /></svg>
              </button>
            </span>
          </li>
        {/each}
      </ol>
    {/if}
  {/if}
{:else if tab === 'characters'}
  <Characters {project} selectId={characterId} />
{:else if tab === 'threads'}
  <Threads {project} selectId={threadId} />
{:else if tab === 'timeline'}
  <Timeline {project} selectId={eventId} />
{:else if tab === 'check'}
  <ProjectChecks {project} />
{:else if tab === 'ask'}
  <AskClaude {project} selectId={askId} />
{:else if tab === 'shelf'}
  <form class="card shelfform" onsubmit={addShelf}>
    <h2>Add to the shelf</h2>
    <div class="grid">
      <div><label for="sh-title">Name</label><input id="sh-title" type="text" bind:value={sTitle} maxlength="200" autocomplete="off" /></div>
      <div><label for="sh-kind">What it is</label>
        <select id="sh-kind" bind:value={sKind} onchange={() => (sKindTouched = true)}>{#each SHELF_KINDS as k}<option value={k}>{SHELF_LABEL[k]}</option>{/each}</select></div>
    </div>
    <div><label for="sh-url">Link </label><input id="sh-url" type="text" inputmode="url" bind:value={sUrl} oninput={urlTyped} placeholder="https://docs.google.com/…" autocomplete="off" /></div>
    <div><label for="sh-note">Note</label><input id="sh-note" type="text" bind:value={sNote} maxlength="5000" /></div>
    {#if sError}<p class="err" role="alert">{sError}</p>{/if}
    <div><button class="btn primary" type="submit">Add to shelf</button></div>
  </form>
  {#if shelf.length}
    <ul class="shelflist">
      {#each shelf as s (s.id)}
        {@const href = safeUrl(s.data.url)}
        <li class="card item">
          {#if editing === s.id}
            <div class="grid">
              <div><label for={`e-t-${s.id}`}>Name</label><input id={`e-t-${s.id}`} type="text" bind:value={eTitle} maxlength="200" /></div>
              <div><label for={`e-k-${s.id}`}>What it is</label><select id={`e-k-${s.id}`} bind:value={eKind}>{#each SHELF_KINDS as k}<option value={k}>{SHELF_LABEL[k]}</option>{/each}</select></div>
            </div>
            <div><label for={`e-u-${s.id}`}>Link</label><input id={`e-u-${s.id}`} type="text" inputmode="url" bind:value={eUrl} /></div>
            <div><label for={`e-n-${s.id}`}>Note</label><input id={`e-n-${s.id}`} type="text" bind:value={eNote} maxlength="5000" /></div>
            {#if eError}<p class="err" role="alert">{eError}</p>{/if}
            <div class="row"><button class="btn primary" onclick={saveEdit}>Save</button><button class="btn" onclick={() => (editing = null)}>Cancel</button></div>
          {:else}
            <div>
              <h3>{s.data.title}</h3>
              <p class="muted small">{SHELF_LABEL[s.data.kind] ?? s.data.kind}{href ? ` · ${hostOf(href)}` : ''}</p>
              {#if s.data.note}<p class="small">{s.data.note}</p>{/if}
            </div>
            <div class="row">
              {#if href}<a class="btn" href={href} target="_blank" rel="noopener noreferrer">Open in a new tab</a>{/if}
              <button class="linkbtn" onclick={() => startEdit(s)}>Edit</button>
              <button class="linkbtn" onclick={() => removeShelf(s)}>Remove</button>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {:else}
    <p class="card">Nothing on the shelf yet.</p>
  {/if}
{:else}
  <section class="card stats" aria-label="Summary">
    <div><p class="eyebrow">Now</p><p class="big">{latest ? fmt(latest.data.total) : '—'}</p><p class="muted small">words</p></div>
    <div><p class="eyebrow">Today</p><p class="big">{counted.length > 1 ? signed(today) : '—'}</p>
      <p class="muted small">{#if goal}{today > 0 ? `${fmt(today)} of ${fmt(goal)}` : `goal ${fmt(goal)}, whenever you write`}{:else}words{/if}</p></div>
    <div><p class="eyebrow">This week</p><p class="big">{counted.length > 1 ? signed(week) : '—'}</p><p class="muted small">since Monday</p></div>
  </section>
  <form class="card wform" onsubmit={addCount}>
    <h2>Add a count</h2>
    <div class="grid">
      <div><label for="w-total">Words in the whole manuscript now</label><input id="w-total" type="text" inputmode="numeric" bind:value={wTotal} placeholder={latest ? `last: ${fmt(latest.data.total)}` : 'e.g. 12 400'} autocomplete="off" /></div>
      <div><label for="w-date">Date</label><input id="w-date" type="date" bind:value={wDate} max={app.todayIso} /></div>
    </div>
    {#if chapterSum !== null}<div><button type="button" class="linkbtn" onclick={() => (wTotal = String(chapterSum))}>Use the chapters' total ({fmt(chapterSum)})</button></div>{/if}
    <div><label for="w-note">Note</label><input id="w-note" type="text" bind:value={wNote} maxlength="500" /></div>
    {#if wError}<p class="err" role="alert">{wError}</p>{/if}
    <div><button class="btn primary" type="submit">Save count</button></div>
  </form>
  {#if recent.length}
    <ul class="log" aria-label="Recent counts">
      {#each recent as c (c.rec.id)}
        <li>
          <span class="d">{fmtDate(c.rec.data.date)}</span>
          <span class="w muted">{fmt(c.rec.data.total)} words{c.rec.data.note ? ` · ${c.rec.data.note}` : ''}</span>
          <strong class="c">{c.delta === null ? 'Starting point' : signed(c.delta)}</strong>
          <button class="linkbtn x" aria-label={`Delete the count from ${fmtDate(c.rec.data.date)}`} onclick={() => { app.store.remove(c.rec.id); app.toast('Count removed', true); }}>Delete</button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="card">No counts yet.</p>
  {/if}
{/if}

<dialog bind:this={dlg} aria-labelledby="chd-h" use:backdropClose onclose={() => { if (chapterId) closeChapter(); }}>
  {#if chapter}
    {@const scene = sceneId ? allScenes.find((s) => s.id === sceneId && s.data.chapter === chapter.id) ?? null : null}
    {@const wi = wordInfo(chapter)}
    <div class="dlg">
      <div class="dhead sticky-head"><h2 id="chd-h">{scene ? 'Scene' : 'Chapter'}</h2><button class="btn" onclick={closeChapter}>Close</button></div>
      {#if scene}
        <SceneEditor projectId={pid} {chapter} {scene} {chapters} />
      {:else}
      <div><label for="chd-title">Title</label><input id="chd-title" type="text" value={chapter.data.title} maxlength="300" oninput={(e) => edit({ title: e.currentTarget.value })} /></div>
      <div class="grid">
        <div><label for="chd-status">Stage</label>
          <select id="chd-status" value={chapter.data.status} onchange={(e) => edit({ status: e.currentTarget.value }, true)}>{#each CHAPTER_STATUS as s}<option value={s}>{CHAPTER_LABEL[s]}</option>{/each}</select></div>
        <div><label for="chd-words">Words in this chapter</label>
          {#if wi.from === 'scenes'}
            <input id="chd-words" type="text" value={fmt(wi.value as number)} readonly />
            <p class="muted small">From {wi.counted === wi.of ? `${wi.of} ${wi.of === 1 ? 'scene' : 'scenes'}` : `${wi.counted} of ${wi.of} scenes`}</p>
          {:else}
            <input id="chd-words" type="text" inputmode="numeric" value={chapter.data.words ?? ''}
              oninput={(e) => { const v = wordsField(e.currentTarget.value); if (v === undefined) { chErr = 'Words must be a whole number, or empty.'; } else { chErr = null; liveWords = { id: chapter.id, v }; edit({ words: v }); } }}
              onblur={(e) => { const v = wordsField(e.currentTarget.value); if (v === undefined) { e.currentTarget.value = chapter.data.words ?? ''; chErr = null; liveWords = null; } else { flushChapter(); e.currentTarget.value = v === null ? '' : fmt(v); } }} />
          {/if}
        </div>
      </div>
      <ChapterScenes projectId={pid} {chapter} />
      <div><label for="chd-sum">What happens</label><textarea id="chd-sum" rows="4" value={chapter.data.summary ?? ''} oninput={(e) => edit({ summary: e.currentTarget.value })}></textarea></div>
      <div><label for="chd-notes">Notes</label><textarea id="chd-notes" rows="5" value={chapter.data.notes ?? ''} oninput={(e) => edit({ notes: e.currentTarget.value })}></textarea></div>
      <ChapterThreads projectId={pid} {chapter} />
      {#if chErr}<p class="err" role="alert">{chErr}</p>{/if}
      <div class="row"><button class="btn danger" onclick={deleteChapter}>Delete chapter</button></div>
      {/if}
    </div>
  {/if}
</dialog>

<style>
  .crumbs { margin-bottom: 0.4rem; }
  .crumbs a { display: inline-flex; min-height: 44px; align-items: center; }
  .hero { display: grid; gap: 0.7rem; margin-bottom: 1.2rem; }
  h1 { font-size: clamp(2.4rem, 7vw, 3.8rem); overflow-wrap: anywhere; }
  .summary { max-width: 44rem; white-space: pre-wrap; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .small { font-size: 0.85rem; }
  .err { color: var(--link); font-weight: 600; margin: 0.4rem 0; }
  .detail { display: grid; gap: 1rem; margin-bottom: 1.2rem; }
  .grid { display: grid; gap: 0.9rem; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); }
  label { display: block; margin-bottom: 0.3rem; }
  .tabs { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 1.2rem 0; }
  .add { display: flex; gap: 0.6rem; margin-bottom: 1rem; max-width: 36rem; }
  .bulkform { display: grid; gap: 0.7rem; max-width: 36rem; margin-bottom: 1rem; }
  .add { flex-wrap: wrap; align-items: center; max-width: 44rem; }
  .add input { width: auto; flex: 1 1 14rem; min-width: 0; }
  .book { list-style: none; margin: 0; padding: 0; max-width: 52rem; border-top: 1px solid var(--line); }
  .line { display: grid; grid-template-columns: minmax(0, 1fr) 6.5rem 8.5rem auto; align-items: center; gap: 0.2rem 0.7rem; border-bottom: 1px solid var(--line); border-left: 5px solid var(--stage); padding: 0.15rem 0 0.15rem 0.7rem; }
  .line .chtitle { padding: 0.2rem 0; }
  .line select { min-height: 44px; padding: 0 0.5rem; font-size: 0.9rem; border-color: var(--stage); background: var(--page); background: color-mix(in srgb, var(--stage) 16%, var(--page)); }
  .arrows { display: flex; gap: 0.3rem; }
  .line .wc { text-align: right; padding: 0 0.3rem; font-size: 0.9rem; font-variant-numeric: tabular-nums; }
  .chtitle { background: none; border: 0; padding: 0.4rem 0; min-height: 44px; text-align: left; font-family: var(--display); font-size: 1.25rem; line-height: 1.15; overflow-wrap: anywhere; display: flex; align-items: center; gap: 0.6rem; }
  .icon { width: 44px; height: 44px; border-radius: 12px; border: 1px solid var(--muted); background: transparent; display: inline-grid; place-items: center; color: var(--ink); }
  .icon[disabled] { opacity: 0.4; cursor: not-allowed; }
  .strip { display: flex; gap: 3px; margin: 0.2rem 0 0.5rem; max-width: 52rem; }
  .seg { flex: 1 1 0; min-width: 3px; height: 12px; border-radius: 4px; background: var(--stage); }
  .total { margin-bottom: 0.7rem; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.8rem; }
  .chip { min-height: 44px; display: inline-flex; align-items: center; gap: 0.45rem; padding: 0 0.85rem; border-radius: var(--r-ctl); border: 1px solid var(--muted); background: transparent; font-size: 0.95rem; }
  .chip .n { font-variant-numeric: tabular-nums; color: var(--muted); }
  .chip.zero { color: var(--muted); }
  .chip[aria-pressed='true'] { background: var(--soft); border-color: var(--ink); outline: 1px solid var(--ink); }
  .chip[aria-pressed='true'] .n { color: var(--ink); }
  .shelfform { display: grid; gap: 0.9rem; max-width: 44rem; margin-bottom: 1.2rem; }
  .shelflist { list-style: none; padding: 0; margin: 0; display: grid; gap: 0.7rem; max-width: 44rem; }
  .item { display: grid; gap: 0.7rem; }
  .item h3 { font-size: 1.5rem; overflow-wrap: anywhere; }
  .item a.btn { display: inline-flex; align-items: center; text-decoration: none; }
  .stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; margin-bottom: 1.2rem; text-align: center; }
  .big { font-family: var(--display); font-size: clamp(1.8rem, 6vw, 2.8rem); line-height: 1.1; }
  .wform { display: grid; gap: 0.9rem; max-width: 44rem; margin-bottom: 1.2rem; }
  .log { list-style: none; padding: 0; margin: 0; max-width: 44rem; }
  .log li { display: grid; grid-template-columns: 6.5rem 1fr auto auto; grid-template-areas: 'd w c x'; gap: 0.2rem 0.8rem; align-items: center; border-bottom: 1px solid var(--line); padding: 0.3rem 0; }
  .log .d { grid-area: d; } .log .w { grid-area: w; overflow-wrap: anywhere; } .log .c { grid-area: c; text-align: right; } .log .x { grid-area: x; }
  .dlg { display: grid; gap: 1rem; padding: 1.4rem; }
  .dhead { display: flex; justify-content: space-between; align-items: center; }
  @media (max-width: 640px) {
    .line { grid-template-columns: 6.2rem minmax(0, 1fr) auto; grid-template-areas: 't t t' 'w s a'; padding: 0.3rem 0 0.3rem 0.7rem; }
    .line .chtitle { grid-area: t; }
    .line .wc { grid-area: w; }
    .line select { grid-area: s; }
    .line .arrows { grid-area: a; }
    .log li { grid-template-columns: 1fr auto; grid-template-areas: 'd c' 'w x'; }
    .tabs .pill { padding: 0 0.8rem; }
    .stats { gap: 0.4rem; padding: 1rem 0.6rem; }
  }
</style>
