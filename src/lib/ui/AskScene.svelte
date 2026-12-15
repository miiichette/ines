<script lang="ts">
  // Ask Claude about a scene: everyone in it, the threads in play and the timeline up to its chapter, in one prompt to copy.
  import { app } from '../app.svelte';
  import type { AskPerson } from '../core/ask';
  import { SCENE_FIELD, SCENE_INCLUDE_LABEL, SCENE_KINDS, SCENE_KIND_LABEL, buildScenePrompt, type SceneInclude } from '../core/askscene';
  import { sceneDraftFor } from './askDraft.svelte';

  type Row = { id: string; created_at: string; data: Record<string, any> };
  let { project }: { project: Row } = $props();

  const pid = $derived(project.id);
  const d = $derived(sceneDraftFor(pid));
  const mine = (type: string) => (app.store.list(type) as Row[]).filter((r) => r.data.project === pid);

  const chapters = $derived.by(() => { app.tick; return mine('chapter').sort((a, b) => a.data.order - b.data.order); });
  const allScenes = $derived.by(() => { app.tick; return mine('scene'); });
  const options = $derived(
    chapters.flatMap((c, ci) =>
      allScenes.filter((s) => s.data.chapter === c.id).sort((a, b) => a.data.order - b.data.order).map((s, si) => ({ id: s.id, label: `${ci + 1}.${si + 1} ${s.data.title}` }))
    )
  );
  const people = $derived.by(() => { app.tick; return mine('character'); });
  const arcs = $derived.by(() => { app.tick; return mine('storyarc').sort((a, b) => a.data.order - b.data.order); });
  const events = $derived.by(() => { app.tick; return mine('storyevent'); });
  const threads = $derived.by(() => { app.tick; return mine('thread'); });

  // A scene that was deleted since: nothing is chosen. A lone scene is chosen for you.
  $effect(() => { if (d.scene && !options.some((o) => o.id === d.scene)) d.scene = ''; });
  $effect(() => { if (!d.scene && options.length === 1) d.scene = options[0]!.id; });
  const row = $derived(allScenes.find((s) => s.id === d.scene) ?? null);

  const reached = $derived((project.data.story_at as string | null | undefined) ?? null);
  const reachedName = $derived(reached ? arcs.find((a) => a.id === reached)?.data.name ?? null : null);
  const upTo = $derived(d.upTo !== undefined ? d.upTo || null : reachedName ? reached : null);
  const field = $derived(SCENE_FIELD[d.kind]);

  function asPerson(r: Row): AskPerson {
    const x = r.data;
    return { id: r.id, name: x.name, kind: x.kind, role: x.role, basics: x.basics, appearance: x.appearance, likes: x.likes, dislikes: x.dislikes, voice: x.voice, always: x.always, avoid: x.avoid, differs: x.differs, notes: x.notes, wiki: x.wiki };
  }
  const result = $derived.by(() => {
    if (!row) return null;
    const who = (row.data.who as string[] | undefined) ?? [];
    return buildScenePrompt({
      kind: d.kind,
      text: d.text,
      scene: { title: row.data.title, summary: row.data.summary, pov: row.data.pov, chapter: row.data.chapter, events: row.data.events },
      chapters: chapters.map((c) => ({ id: c.id, title: c.data.title, status: c.data.status })),
      people: people.filter((p) => who.includes(p.id)).sort((a, b) => who.indexOf(a.id) - who.indexOf(b.id)).map(asPerson),
      names: Object.fromEntries(people.map((p) => [p.id, p.data.name as string])),
      arcs: arcs.map((a) => ({ id: a.id, name: a.data.name })),
      upTo,
      events: events.map((e) => ({ id: e.id, arc: e.data.arc, side: e.data.side, text: e.data.text, note: e.data.note, aware: e.data.aware, order: e.data.order, created_at: e.created_at, chapter: e.data.chapter })),
      threads: threads.map((t) => ({ id: t.id, title: t.data.title, kind: t.data.kind, status: t.data.status, payoff: t.data.payoff, plants: t.data.plants, planted: t.data.planted, note: t.data.note })),
      include: d.include
    });
  });
  const KEYS = Object.keys(SCENE_INCLUDE_LABEL) as (keyof SceneInclude)[];
  const includedCount = $derived(Object.values(d.include).filter(Boolean).length);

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

<form class="card form" onsubmit={(e) => e.preventDefault()} aria-label="Build a prompt about a scene">
  <fieldset class="kinds">
    <legend>What do you want to ask?</legend>
    <div class="row" role="group" aria-label="What do you want to ask?">
      {#each SCENE_KINDS as k}
        <button type="button" class="pill" aria-pressed={d.kind === k} onclick={() => (d.kind = k)}>{SCENE_KIND_LABEL[k]}</button>
      {/each}
    </div>
  </fieldset>

  <div class="grid">
    <div>
      <label for="asks-scene">About which scene</label>
      <select id="asks-scene" bind:value={d.scene}>
        <option value="">Choose a scene…</option>
        {#each options as o (o.id)}<option value={o.id}>{o.label}</option>{/each}
      </select>
    </div>
    <div>
      <label for="asks-where">Canon, up to</label>
      <select id="asks-where" value={upTo ?? ''} onchange={(e) => (d.upTo = e.currentTarget.value)} disabled={!arcs.length}>
        <option value="">No limit</option>
        {#each arcs as a (a.id)}<option value={a.id}>The end of “{a.data.name}”</option>{/each}
      </select>
    </div>
  </div>

  <div>
    <label for="asks-text">{field.label}</label>
    <textarea id="asks-text" rows={d.kind === 'incharacter' ? 7 : 3} bind:value={d.text} placeholder={field.hint} maxlength="20000"></textarea>
  </div>

  <details class="inc">
    <summary>What goes in <span class="muted">({includedCount} of {KEYS.length})</span></summary>
    <div class="checks">
      {#each KEYS as k}
        <label class="check"><input type="checkbox" bind:checked={d.include[k]} /> {SCENE_INCLUDE_LABEL[k]}</label>
      {/each}
    </div>
  </details>
</form>

{#if result}
  <section class="out" aria-labelledby="asks-out">
    <h2 id="asks-out">Your prompt</h2>
    {#if result.notes.length}
      <ul class="notes" aria-label="Things to know before you copy">{#each result.notes as n}<li>{n}</li>{/each}</ul>
    {/if}
    <label for="asks-prompt" class="sr">The prompt, ready to copy</label>
    <textarea id="asks-prompt" class="prompt" bind:this={ta} readonly rows="16" value={result.text}></textarea>
    <div class="row actions">
      <button type="button" class="btn primary" onclick={copy}>Copy this prompt</button>
      <a class="btn" href="https://claude.ai/new" target="_blank" rel="noopener noreferrer">Open Claude in a new tab</a>
      <span class="muted small">About {result.words.toLocaleString('en-GB')} words{#if result.counts.people}{' '}· {result.counts.people} {result.counts.people === 1 ? 'person' : 'people'}{/if}</span>
    </div>
    <p class="status" role="status" class:bad={failed}>{status}</p>
    <p class="muted small">This text contains your own notes.</p>
  </section>
{/if}

<style>
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .small { font-size: 0.85rem; }
  .form { display: grid; gap: 1rem; max-width: 56rem; margin-bottom: 1.4rem; }
  .kinds { border: 0; padding: 0; margin: 0; }
  .kinds legend { padding: 0; margin-bottom: 0.5rem; }
  .grid { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); }
  label { display: block; margin-bottom: 0.3rem; }
  select { max-width: 100%; }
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
  .notes { margin: 0 0 0.8rem; padding: 0.7rem 1rem 0.7rem 1.6rem; border: 1px solid var(--line); border-radius: 12px; display: grid; gap: 0.35rem; overflow-wrap: anywhere; }
  .prompt { font: 0.92rem/1.55 var(--body); white-space: pre-wrap; overflow-wrap: anywhere; resize: vertical; min-height: 12rem; }
  .actions { margin-top: 0.8rem; }
  .status { min-height: 1.5em; margin: 0.5rem 0 0.2rem; font-weight: 600; color: var(--accent); }
  .status.bad { color: var(--link); }
</style>
