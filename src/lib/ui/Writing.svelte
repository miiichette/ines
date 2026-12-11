<script lang="ts">
  import { app } from '../app.svelte';
  import { PROJECT_KINDS } from '../core/schemas';
  import { KIND_LABEL, STATUS_LABEL, latestLog, wordsInWeek } from '../core/writing';
  import WritingProject from './WritingProject.svelte';

  let { sub = '' }: { sub?: string } = $props();

  type P = { title: string; kind: string; fandom?: string; status: string };
  const projects = $derived.by(() => { app.tick; return app.store.list<P>('project'); });
  const logs = $derived.by(() => { app.tick; return app.store.list<{ project: string; date: string; total: number }>('wordlog'); });
  const chapters = $derived.by(() => { app.tick; return app.store.list<{ project: string }>('chapter'); });

  const projectId = $derived(sub.split('/')[0] ?? '');
  // #writing/<project>/<chapter>, #writing/<project>/character/<character>  or  #writing/<project>/thread/<thread>  or  #writing/<project>/event/<event>  or  #writing/<project>/ask/<character>
  const isCharacter = $derived(sub.split('/')[1] === 'character');
  const isThread = $derived(sub.split('/')[1] === 'thread');
  const isEvent = $derived(sub.split('/')[1] === 'event');
  const isAsk = $derived(sub.split('/')[1] === 'ask');
  const chapterId = $derived(isCharacter || isThread || isEvent || isAsk ? '' : sub.split('/')[1] ?? '');
  const characterId = $derived(isCharacter ? sub.split('/')[2] ?? '' : '');
  const threadId = $derived(isThread ? sub.split('/')[2] ?? '' : '');
  const eventId = $derived(isEvent ? sub.split('/')[2] ?? '' : '');
  const askId = $derived(isAsk ? sub.split('/')[2] ?? '' : '');
  const current = $derived(projectId ? projects.find((p) => p.id === projectId) ?? null : null);

  let title = $state('');
  let kind = $state<string>('fanfiction');
  let error = $state<string | null>(null);

  function create(e: SubmitEvent) {
    e.preventDefault();
    if (!title.trim()) { error = 'A project needs a title. You can change it later.'; return; }
    try {
      const r = app.store.create('project', { title, kind }, { label: 'Add project' });
      title = ''; error = null;
      location.hash = `writing/${r.id}`;
    } catch (err) { error = (err as Error).message; }
  }
  const count = (id: string) => chapters.filter((c) => c.data.project === id).length;
  const week = (id: string) => wordsInWeek(logs as never, id, app.todayIso);
  const total = (id: string) => latestLog(logs as never, id)?.data.total ?? null;
  const fmt = (n: number) => n.toLocaleString('en-GB');
</script>

{#if projectId && current}
  <WritingProject project={current} {chapterId} {characterId} {threadId} {eventId} {askId} />
{:else}
  <header class="head">
    <p class="eyebrow">Writing Room</p>
    <h1>Your projects</h1>
    <p class="muted lead">Stories, drafts and the notes around them. Documents you already keep in Google Docs or Pages stay where they are; here you keep links to them.</p>
  </header>

  {#if projectId && !current}
    <p class="card notfound" role="status">That project is not here any more. It may be in the recycle bin (Settings, Data and backup).</p>
  {/if}

  {#if projects.length}
    <ul class="list">
      {#each projects as p (p.id)}
        <li class="card proj">
          <div>
            <h2><a href={`#writing/${p.id}`}>{p.data.title}</a></h2>
            <p class="muted small">{KIND_LABEL[p.data.kind] ?? p.data.kind}{p.data.fandom ? ` · ${p.data.fandom}` : ''} · {STATUS_LABEL[p.data.status] ?? p.data.status}</p>
          </div>
          <p class="stats muted small">
            {count(p.id)} chapter{count(p.id) === 1 ? '' : 's'}
            {#if total(p.id) !== null} · {fmt(total(p.id)!)} words{/if}
            {#if week(p.id) > 0} · +{fmt(week(p.id))} this week{/if}
          </p>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="card empty">Nothing here yet, and that is fine. Start with a title; chapters, characters and the rest can come whenever you want them.</p>
  {/if}

  <form class="card add" onsubmit={create}>
    <h2>Start a project</h2>
    <div class="fields">
      <div><label for="np-title">Title</label><input id="np-title" type="text" bind:value={title} maxlength="200" autocomplete="off" /></div>
      <div>
        <label for="np-kind">What kind of project</label>
        <select id="np-kind" bind:value={kind}>
          {#each PROJECT_KINDS as k}<option value={k}>{KIND_LABEL[k]}</option>{/each}
        </select>
      </div>
    </div>
    {#if error}<p class="err" role="alert">{error}</p>{/if}
    <div><button class="btn primary" type="submit">Create project</button></div>
  </form>
{/if}

<style>
  .head { display: grid; gap: 0.6rem; margin-bottom: 1.4rem; }
  h1 { font-size: clamp(2.4rem, 7vw, 3.6rem); }
  .lead { max-width: 40rem; }
  .small { font-size: 0.85rem; }
  .list { list-style: none; padding: 0; margin: 0 0 1.4rem; display: grid; gap: 0.8rem; }
  .proj { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.6rem 1.5rem; align-items: baseline; border-left: 4px solid var(--accent); }
  .proj h2 { font-size: 1.9rem; }
  .proj a { color: var(--ink); text-decoration-color: var(--accent); text-underline-offset: 4px; }
  .empty, .notfound { margin-bottom: 1.4rem; }
  .add { display: grid; gap: 1rem; max-width: 40rem; }
  .fields { display: grid; gap: 0.9rem; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); }
  label { display: block; margin-bottom: 0.3rem; }
  .err { color: var(--link); font-weight: 600; }
</style>
