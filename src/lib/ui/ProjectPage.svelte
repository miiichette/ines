<script lang="ts">
  import { app } from '../app.svelte';
  import { euros, linkedTasks, parsePrice, PROJECT_KINDS, PROJECT_KIND_LABEL, PROJECT_STATUS, PROJECT_STATUS_LABEL, projectKind, projectSpend, projectStatus, spendText, itemStatus, type ProjectStatus } from '../core/home';
  import { CoverError, PICTURE_OPTIONS, shrinkCover } from '../core/image';
  import { dateFr } from '../core/library';
  import { toggleTask } from '../core/tasks';
  import { safeUrl } from '../core/writing';
  import { createAutosave } from './autosave';

  let { id, editing = false }: { id: string; editing?: boolean } = $props();
  type Rec = { id: string; created_at: string; deleted_at?: string | null; data: Record<string, any> };
  const rec = $derived.by(() => { app.tick; const r = app.store.get(id); return r && !r.deleted_at && r.type === 'homeproject' ? r : null; });
  const d = $derived((rec?.data ?? {}) as Record<string, any>);
  const spaces = $derived.by(() => { app.tick; return (app.store.list('space') as unknown as Rec[]).slice().sort((a, b) => String(a.data.name).localeCompare(String(b.data.name))); });
  const room = $derived(spaces.find((s) => s.id === d.space) ?? null);
  const links = $derived.by(() => { app.tick; return app.store.list('link') as unknown as Rec[]; });
  const tasks = $derived(linkedTasks(id, links as any, (tid) => app.store.get(tid) as Rec | undefined) as Rec[]);
  const items = $derived.by(() => { app.tick; return (app.store.list('homeitem') as unknown as Rec[]).filter((i) => i.data.project === id && itemStatus(i.data) !== 'gone'); });
  const allItems = $derived.by(() => { app.tick; return app.store.list('homeitem') as unknown as Rec[]; });
  const images = $derived.by(() => { app.tick; return (app.store.list('inspo') as unknown as Rec[]).filter((i) => i.data.project === id); });
  const money = $derived(projectSpend(id, d.budget, allItems));
  const moneyText = $derived(spendText(money, d.budget));
  const status = $derived(projectStatus(d));
  const link = $derived(safeUrl(String(d.link ?? '')));
  const open = $derived(tasks.filter((t) => !t.data.done_at));
  const done = $derived(tasks.filter((t) => t.data.done_at));

  let err = $state<string | null>(null);
  function set(patch: Record<string, unknown>, label: string | null = null) {
    if (!rec) return;
    try { app.store.update(id, patch, label); err = null; } catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  }
  const save = createAutosave();
  $effect(() => () => save.flushAll());
  const text = (name: string, max: number) => (v: string) => set({ [name]: v.slice(0, max) });

  function setTitle(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const v = el.value.trim();
    if (!v) { el.value = d.title; return; }
    set({ title: v.slice(0, 200) });
  }
  function setStatus(s: ProjectStatus) {
    if (s === status) return;
    set({ status: s, done_on: s === 'done' ? app.todayIso : null }, `Mark as ${PROJECT_STATUS_LABEL[s].toLowerCase()}`);
  }
  function setBudget(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const p = parsePrice(el.value);
    if (p === undefined) { err = 'Write the amount like 450 or 450,50.'; el.value = typeof d.budget === 'number' ? String(d.budget).replace('.', ',') : ''; return; }
    set({ budget: p }); el.value = p === null ? '' : String(p).replace('.', ',');
  }

  // tasks: ordinary tasks, linked to this project, made in one undoable action
  let taskText = $state('');
  let taskErr = $state<string | null>(null);
  function addTask(e: SubmitEvent) {
    e.preventDefault();
    const t = taskText.trim();
    if (!t) { taskErr = 'Write the task first.'; return; }
    const taskId = crypto.randomUUID();
    app.store.transaction('Add a project task', {
      create: [
        { type: 'task', id: taskId, data: { title: t.slice(0, 200), shelf: 'like', tier: 'normal', room: 'home' } },
        { type: 'link', id: crypto.randomUUID(), data: { from: id, to: taskId, rel: 'home-task' } }
      ]
    });
    taskText = ''; taskErr = null;
  }
  const tick = (t: Rec) => toggleTask(app.store, t as any, app.todayIso);

  let photoErr = $state<string | null>(null);
  let photoBusy = $state(false);
  function pickPhoto(field: 'before' | 'after') {
    return async (e: Event) => {
      const el = e.currentTarget as HTMLInputElement;
      const f = el.files?.[0];
      el.value = '';
      if (!f) return;
      photoBusy = true;
      try { set({ [field]: await shrinkCover(f, PICTURE_OPTIONS) }, `Change the ${field} photo`); photoErr = null; }
      catch (x) { photoErr = x instanceof CoverError ? x.message : 'That picture could not be used.'; }
      finally { photoBusy = false; }
    };
  }

  let confirmDel = $state(false);
  function del() {
    const name = String(d.title ?? '').slice(0, 60);
    app.store.remove(id);
    confirmDel = false;
    app.toast(`${name} moved to the recycle bin. Its tasks stay in your task list.`, true);
    location.hash = 'home/projects';
  }
  const startEdit = () => { location.hash = `home/project/${id}/edit`; };
  const doneEditing = () => { save.flushAll(); confirmDel = false; location.hash = `home/project/${id}`; };
  const sub = $derived([PROJECT_STATUS_LABEL[status], PROJECT_KIND_LABEL[projectKind(d)], room?.data.name].filter(Boolean).join(' · '));
</script>

<svelte:window onpagehide={save.flushAll} />

<div class="bar">
  <p class="back"><a href="#home/projects">← Projects</a></p>
  {#if rec}{#if editing}<button class="btn primary" onclick={doneEditing}>Done</button>{:else}<button class="btn" onclick={startEdit}>Edit</button>{/if}{/if}
</div>

{#if !rec}
  <p class="muted">This project is not here any more.</p>
{:else if editing}
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  <div class="edit">
    <div class="f"><label for="pj-title">Title</label><input id="pj-title" type="text" maxlength="200" autocomplete="off" value={d.title} onchange={setTitle} /></div>
    <div class="f"><span class="lab" id="pj-st-l">Where it is</span>
      <div class="chips" role="group" aria-labelledby="pj-st-l">{#each PROJECT_STATUS as s (s)}<button class="pill" aria-pressed={status === s} onclick={() => setStatus(s)}>{PROJECT_STATUS_LABEL[s]}</button>{/each}</div>
    </div>
    <div class="two">
      <div class="f"><label for="pj-kind">Kind</label><select id="pj-kind" value={projectKind(d)} onchange={(e) => set({ kind: e.currentTarget.value })}>{#each PROJECT_KINDS as k (k)}<option value={k}>{PROJECT_KIND_LABEL[k]}</option>{/each}</select></div>
      <div class="f"><label for="pj-room">Room</label><select id="pj-room" value={d.space ?? ''} onchange={(e) => set({ space: e.currentTarget.value || null })}><option value="">No room</option>{#each spaces as s (s.id)}<option value={s.id}>{s.data.name}</option>{/each}</select></div>
    </div>
    <div class="f"><label for="pj-budget">Budget (€)</label><input id="pj-budget" type="text" inputmode="decimal" autocomplete="off" value={typeof d.budget === 'number' ? String(d.budget).replace('.', ',') : ''} onchange={setBudget} /></div>
    <label class="chk"><input type="checkbox" checked={!!d.landlord} onchange={(e) => set({ landlord: e.currentTarget.checked })} /> Needs my landlord’s yes</label>
    <div class="two">
      {#each ['before', 'after'] as f (f)}
        <div class="f">
          <span class="lab" id={`pj-${f}-l`}>{f === 'before' ? 'Before' : 'After'}</span>
          <div class="row" role="group" aria-labelledby={`pj-${f}-l`}>
            {#if d[f]}<img class="thumb" src={d[f]} alt="" />{/if}
            <label class="btn" class:busy={photoBusy}>{d[f] ? 'Change' : 'Choose a photo'}<input id={`pj-${f}`} class="sr" type="file" accept="image/*" onchange={pickPhoto(f as 'before' | 'after')} /></label>
            {#if d[f]}<button class="linkbtn" onclick={() => set({ [f]: null }, `Remove the ${f} photo`)}>Remove</button>{/if}
          </div>
        </div>
      {/each}
    </div>
    {#if photoErr}<p class="err" role="alert">{photoErr}</p>{/if}
    <div class="f"><label for="pj-link">Link</label><input id="pj-link" type="text" inputmode="url" maxlength="2000" autocomplete="off" value={d.link ?? ''} onchange={save.committed('link', text('link', 2000))} /></div>
    <div class="f"><label for="pj-note">Notes</label><textarea id="pj-note" rows="5" maxlength="5000" value={d.note ?? ''} oninput={save.typed('note', text('note', 5000))} onchange={save.committed('note', text('note', 5000))}></textarea></div>
    <div class="row del">
      {#if confirmDel}
        <button class="btn danger" onclick={del}>Yes, move to the recycle bin</button>
        <button class="btn" onclick={() => (confirmDel = false)}>Keep</button>
      {:else}
        <button class="linkbtn" onclick={() => (confirmDel = true)}>Delete {d.title}…</button>
      {/if}
    </div>
  </div>
{:else}
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  <header class="ph">
    <h1>{d.title}</h1>
    <p class="muted">{sub}{#if status === 'done' && d.done_on}{`, ${dateFr(d.done_on)}`}{/if}</p>
    {#if d.landlord}<p class="mark">Needs my landlord’s yes</p>{/if}
    {#if moneyText}<p class="muted" role="status">{moneyText}{money.unpriced ? `. ${money.unpriced} ${money.unpriced === 1 ? 'wish has' : 'wishes have'} no price` : ''}</p>{/if}
  </header>

  {#if d.before || d.after}
    <section class="card" aria-labelledby="pj-ba-h">
      <h2 id="pj-ba-h">Before and after</h2>
      <div class="ba">
        {#if d.before}<figure><img src={d.before} alt="" /><figcaption class="muted small">Before</figcaption></figure>{/if}
        {#if d.after}<figure><img src={d.after} alt="" /><figcaption class="muted small">After</figcaption></figure>{/if}
      </div>
    </section>
  {/if}

  <section class="card" aria-labelledby="pj-t-h">
    <h2 id="pj-t-h">Tasks</h2>
    {#if open.length || done.length}
      <ul class="tasks" data-testid="project-tasks">
        {#each open as t (t.id)}<li><label class="chk"><input type="checkbox" checked={false} onchange={() => tick(t)} /> <span>{t.data.title}</span></label></li>{/each}
        {#each done as t (t.id)}<li class="doneT"><label class="chk"><input type="checkbox" checked={true} onchange={() => tick(t)} /> <span>{t.data.title}</span></label></li>{/each}
      </ul>
    {/if}
    <form class="addrow" onsubmit={addTask}>
      <label class="sr" for="pj-newtask">New task</label>
      <input id="pj-newtask" type="text" maxlength="200" autocomplete="off" placeholder="Next step" bind:value={taskText} />
      <button class="btn" type="submit">Add</button>
    </form>
    {#if taskErr}<p class="err" role="alert">{taskErr}</p>{/if}
  </section>

  {#if items.length}
    <section class="card" aria-labelledby="pj-i-h">
      <h2 id="pj-i-h">Things</h2>
      <ul class="plain">{#each items as i (i.id)}<li><a href={`#home/item/${i.id}`}>{i.data.name}</a>{#if itemStatus(i.data) === 'want'}{' '}<span class="muted small">· Want it</span>{/if}{#if typeof i.data.price === 'number'}{' '}<span class="muted small">· {euros(i.data.price)}</span>{/if}</li>{/each}</ul>
    </section>
  {/if}

  {#if images.length}
    <section class="card" aria-labelledby="pj-im-h">
      <h2 id="pj-im-h">Inspiration</h2>
      <ul class="shots">{#each images as im (im.id)}<li><a href={`#home/image/${im.id}`} aria-label={im.data.caption || 'Inspiration image'}><img src={im.data.photo} alt="" /></a></li>{/each}</ul>
    </section>
  {/if}

  {#if link || d.note?.trim()}
    <section class="card" aria-labelledby="pj-n-h">
      <h2 id="pj-n-h">Notes</h2>
      {#if d.note?.trim()}<p class="prose">{d.note}</p>{/if}
      {#if link}<p><a href={link} target="_blank" rel="noopener noreferrer">Open the page</a></p>{/if}
    </section>
  {/if}
{/if}

<style>
  .bar { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 0.8rem; }
  .back { margin: 0; }
  .back a { display: inline-flex; align-items: center; min-height: 44px; }
  .err { margin: 0 0 0.6rem; font-weight: 600; color: var(--link); }
  .ph { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.2rem; margin-bottom: 0.8rem; min-width: 0; }
  h1 { font-size: clamp(2rem, 6vw, 3rem); margin: 0.2rem 0; overflow-wrap: anywhere; }
  .ph p { margin: 0; overflow-wrap: anywhere; }
  .mark { font-weight: 600; }
  .card { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; margin-bottom: 1rem; min-width: 0; }
  .card h2 { font-size: 1.4rem; margin: 0; }
  .card p { margin: 0; overflow-wrap: anywhere; }
  .prose { white-space: pre-wrap; }
  .small { font-size: 0.9rem; }
  .plain { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.3rem; }
  .plain li { overflow-wrap: anywhere; }
  .tasks { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.1rem; }
  .tasks li { min-width: 0; }
  .tasks .chk span { overflow-wrap: anywhere; min-width: 0; }
  .doneT span { text-decoration: line-through; color: var(--muted); }
  .addrow { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.5rem; align-items: center; }
  .ba { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.5rem), 1fr)); gap: 0.8rem; }
  .ba figure { margin: 0; display: grid; gap: 0.3rem; min-width: 0; }
  .ba img { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: var(--r-card); display: block; }
  .shots { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 7.5rem), 1fr)); gap: 0.5rem; }
  .shots a { display: block; border-radius: var(--r-card); overflow: hidden; }
  .shots a:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .shots img { width: 100%; aspect-ratio: 1 / 1; object-fit: cover; display: block; }
  .edit { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; min-width: 0; }
  .f { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.25rem; min-width: 0; }
  .lab { font-weight: 600; }
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr)); gap: 0.8rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .chk { display: inline-flex; align-items: center; gap: 0.6rem; min-height: 44px; }
  .chk input { width: 1.25rem; height: 1.25rem; accent-color: var(--accent); flex: none; }
  .thumb { width: 6rem; height: 4.5rem; object-fit: cover; border-radius: var(--r-card); }
  .busy { opacity: 0.6; }
  textarea { width: 100%; }
  .del { margin-top: 0.5rem; min-width: 0; }
  .del :is(.btn, .linkbtn) { max-width: 100%; white-space: normal; text-align: left; overflow-wrap: anywhere; }
</style>
