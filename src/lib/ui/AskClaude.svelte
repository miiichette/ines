<script lang="ts">
  import { app } from '../app.svelte';
  import { ASK_FIELD, ASK_KINDS, ASK_KIND_LABEL, INCLUDE_LABEL, buildPrompt, type AskInclude, type AskPerson } from '../core/ask';
  import { draftFor, modeFor, sceneDraftFor } from './askDraft.svelte';
  import AskScene from './AskScene.svelte';

  type Row = { id: string; created_at: string; data: Record<string, any> };
  let { project, selectId = '' }: { project: Row; selectId?: string } = $props();

  const pid = $derived(project.id);
  const d = $derived(draftFor(pid));

  const people = $derived.by(() => {
    app.tick;
    return (app.store.list('character') as Row[]).filter((c) => c.data.project === pid).sort((a, b) => a.data.name.localeCompare(b.data.name, undefined, { sensitivity: 'base' }));
  });
  const arcs = $derived.by(() => {
    app.tick;
    return (app.store.list('storyarc') as Row[]).filter((a) => a.data.project === pid).sort((a, b) => a.data.order - b.data.order);
  });
  const events = $derived.by(() => { app.tick; return (app.store.list('storyevent') as Row[]).filter((e) => e.data.project === pid); });
  const threads = $derived.by(() => { app.tick; return (app.store.list('thread') as Row[]).filter((t) => t.data.project === pid); });

  // Scenes, and whether this tab is asking about a character or a scene. The switch only shows once the project has a scene.
  const scenes = $derived.by(() => { app.tick; return (app.store.list('scene') as Row[]).filter((s) => s.data.project === pid); });
  const m = $derived(modeFor(pid));
  $effect(() => {
    if (!selectId) return;
    if (scenes.some((s) => s.id === selectId)) { m.mode = 'scene'; sceneDraftFor(pid).scene = selectId; }
    else if (people.some((p) => p.id === selectId)) m.mode = 'character';
  });
  const sceneMode = $derived(m.mode === 'scene' && scenes.length > 0);

  // Opened from a character's page: that character is chosen. Otherwise, a lone character is chosen for you.
  $effect(() => { if (selectId && people.some((p) => p.id === selectId)) d.person = selectId; });
  $effect(() => { if (!d.person && people.length === 1) d.person = people[0].id; });
  // A character who was deleted since: nothing is chosen.
  $effect(() => { if (d.person && !people.some((p) => p.id === d.person)) d.person = ''; });

  const reached = $derived((project.data.story_at as string | null | undefined) ?? null);
  const reachedName = $derived(reached ? arcs.find((a) => a.id === reached)?.data.name ?? null : null);
  const upTo = $derived(d.upTo !== undefined ? d.upTo || null : reachedName ? reached : null);
  const field = $derived(ASK_FIELD[d.kind]);
  const row = $derived(people.find((p) => p.id === d.person) ?? null);

  function asPerson(r: Row): AskPerson {
    const x = r.data;
    return { id: r.id, name: x.name, kind: x.kind, role: x.role, basics: x.basics, appearance: x.appearance, likes: x.likes, dislikes: x.dislikes, voice: x.voice, always: x.always, avoid: x.avoid, differs: x.differs, notes: x.notes, wiki: x.wiki ?? null };
  }
  const result = $derived(
    row
      ? buildPrompt({
          kind: d.kind,
          text: d.text,
          person: asPerson(row),
          arcs: arcs.map((a) => ({ id: a.id, name: a.data.name })),
          upTo,
          events: events.map((e) => ({ id: e.id, arc: e.data.arc, side: e.data.side, text: e.data.text, note: e.data.note, aware: e.data.aware, order: e.data.order, created_at: e.created_at })),
          people: Object.fromEntries(people.map((p) => [p.id, p.data.name as string])),
          threads: threads.map((t) => ({ title: t.data.title, kind: t.data.kind, status: t.data.status, note: t.data.note, characters: t.data.characters })),
          include: d.include
        })
      : null
  );
  const includedCount = $derived(Object.values(d.include).filter(Boolean).length);
  const KEYS = Object.keys(INCLUDE_LABEL) as (keyof AskInclude)[];

  // ---- copying ----
  let ta = $state<HTMLTextAreaElement | undefined>();
  let status = $state('');
  let failed = $state(false);
  $effect(() => { result?.text; status = ''; failed = false; });
  async function copy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.text);
      status = 'Copied. Now paste it into Claude.'; failed = false;
    } catch {
      let ok = false;
      try { ta?.focus(); ta?.select(); ok = document.execCommand('copy'); } catch { /* handled below */ }
      if (ok) { status = 'Copied. Now paste it into Claude.'; failed = false; }
      else { ta?.focus(); ta?.select(); status = 'Could not copy by itself. The text is selected: press Ctrl+C (Cmd+C on a Mac).'; failed = true; }
    }
  }
</script>


{#if scenes.length}
  <div class="row modes" role="group" aria-label="What to ask about">
    <button type="button" class="pill" aria-pressed={!sceneMode} onclick={() => (m.mode = 'character')}>About a character</button>
    <button type="button" class="pill" aria-pressed={sceneMode} onclick={() => (m.mode = 'scene')}>About a scene</button>
  </div>
{/if}

{#if sceneMode}
  <AskScene {project} />
{:else if !people.length}
  <section class="card empty">
    <h2>Add a character first</h2>
    <p>Add a character in the Characters tab first.</p>
  </section>
{:else}
  <form class="card form" onsubmit={(e) => e.preventDefault()} aria-label="Build a prompt">
    <fieldset class="kinds">
      <legend>What do you want to ask?</legend>
      <div class="row" role="group" aria-label="What do you want to ask?">
        {#each ASK_KINDS as k}
          <button type="button" class="pill" aria-pressed={d.kind === k} onclick={() => (d.kind = k)}>{ASK_KIND_LABEL[k]}</button>
        {/each}
      </div>
    </fieldset>

    <div class="grid">
      <div>
        <label for="ask-who">About which character</label>
        <select id="ask-who" bind:value={d.person}>
          <option value="">Choose a character…</option>
          {#each people as p (p.id)}<option value={p.id}>{p.data.name}{p.data.kind === 'canon' ? ' (canon)' : ''}</option>{/each}
        </select>
      </div>
      <div>
        <label for="ask-where">At which point in the story</label>
        <select id="ask-where" value={upTo ?? ''} onchange={(e) => (d.upTo = e.currentTarget.value)} disabled={!arcs.length}>
          <option value="">The whole story so far (no limit)</option>
          {#each arcs as a (a.id)}<option value={a.id}>Up to the end of “{a.data.name}”</option>{/each}
        </select>
      </div>
    </div>

    <div>
      <label for="ask-text">{field.label}</label>
      <textarea id="ask-text" rows={d.kind === 'incharacter' ? 7 : 3} bind:value={d.text} placeholder={field.hint} maxlength="20000"></textarea>
    </div>

    <details class="inc">
      <summary>What to include <span class="muted">({includedCount} of {KEYS.length})</span></summary>
      <div class="checks">
        {#each KEYS as k}
          <label class="check"><input type="checkbox" bind:checked={d.include[k]} /> {INCLUDE_LABEL[k]}</label>
        {/each}
      </div>
    </details>
  </form>

  {#if result}
  <section class="out" aria-labelledby="ask-out">
    <h2 id="ask-out">Your prompt</h2>
      {#if result.notes.length}
        <ul class="notes" aria-label="Things to know before you copy">{#each result.notes as n}<li>{n}</li>{/each}</ul>
      {/if}
      <label for="ask-prompt" class="sr">The prompt, ready to copy</label>
      <textarea id="ask-prompt" class="prompt" bind:this={ta} readonly rows="16" value={result.text}></textarea>
      <div class="row actions">
        <button type="button" class="btn primary" onclick={copy}>Copy this prompt</button>
        <a class="btn" href="https://claude.ai/new" target="_blank" rel="noopener noreferrer">Open Claude in a new tab</a>
        <span class="muted small">About {result.words.toLocaleString('en-GB')} words{#if result.counts.events}{' '}· {result.counts.events} event{result.counts.events === 1 ? '' : 's'}{/if}</span>
      </div>
      <p class="status" role="status" class:bad={failed}>{status}</p>
      <p class="muted small">This text contains your own notes.</p>
  </section>
  {/if}
{/if}

<style>
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .small { font-size: 0.85rem; }
  .modes { margin-bottom: 1rem; }
  .empty { max-width: 46rem; }
  .empty h2 { margin: 0 0 0.5rem; }
  .form { display: grid; gap: 1rem; max-width: 56rem; margin-bottom: 1.4rem; }
  .kinds { border: 0; padding: 0; margin: 0; }
  .kinds legend { padding: 0; margin-bottom: 0.5rem; }
  .grid { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); }
  label { display: block; margin-bottom: 0.3rem; }
  textarea { width: 100%; box-sizing: border-box; max-width: 100%; }
  .inc summary { cursor: pointer; font-weight: 600; min-height: 44px; display: flex; align-items: center; gap: 0.4rem; }
  .inc summary::before { content: ''; flex: none; width: 0.5rem; height: 0.5rem; margin-right: 0.4rem; border-right: 2px solid currentColor; border-bottom: 2px solid currentColor; transform: rotate(-45deg); transition: transform 0.15s; }
  .inc[open] > summary::before { transform: rotate(45deg); }
  @media (prefers-reduced-motion: reduce) { .inc summary::before { transition: none; } }
  .checks { display: grid; gap: 0.1rem 1.2rem; grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr)); margin-top: 0.4rem; }
  .check { display: flex; align-items: center; gap: 0.6rem; min-height: 44px; margin: 0; cursor: pointer; }
  .check input { width: 1.2rem; height: 1.2rem; flex: none; accent-color: var(--accent); }
  .out { max-width: 56rem; }
  .out h2 { margin: 0 0 0.6rem; font-family: var(--display); font-weight: 400; font-size: 1.6rem; }
  .notes { margin: 0 0 0.8rem; padding: 0.7rem 1rem 0.7rem 1.6rem; border: 1px solid var(--line); border-radius: 12px; display: grid; gap: 0.35rem; }
  .prompt { font: 0.92rem/1.55 var(--body); white-space: pre-wrap; overflow-wrap: anywhere; resize: vertical; min-height: 12rem; }
  .actions { margin-top: 0.8rem; }
  .status { min-height: 1.5em; margin: 0.5rem 0 0.2rem; font-weight: 600; color: var(--accent); }
  .status.bad { color: var(--link); }
</style>
