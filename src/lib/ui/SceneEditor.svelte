<script lang="ts">
  // A scene, inside the chapter's window: title, where it sits, who is in it, what happens, its words, and other ways it could go.
  import { onDestroy } from 'svelte';
  import { app } from '../app.svelte';
  import { nextOrder } from '../core/writing';
  import { parseWords, scenesIn } from '../core/scenes';

  type Row = { id: string; created_at: string; data: Record<string, any> };
  type Idea = { text: string; kept: boolean };
  let { projectId, chapter, scene, chapters }: { projectId: string; chapter: Row; scene: Row; chapters: Row[] } = $props();

  const people = $derived.by(() => { app.tick; return (app.store.list('character') as Row[]).filter((c) => c.data.project === projectId).sort((a, b) => String(a.data.name).localeCompare(String(b.data.name))); });
  const who = $derived(((scene.data.who as string[] | undefined) ?? []));
  const inScene = $derived(people.filter((p) => who.includes(p.id)));
  const fmt = (n: number) => n.toLocaleString('en-GB');

  // ---- saving (debounced, flushed when you leave) ----
  let pend: Record<string, unknown> = {};
  let pendFor = '';
  let timer: ReturnType<typeof setTimeout> | null = null;
  let err = $state<string | null>(null);
  function flush() {
    if (timer) { clearTimeout(timer); timer = null; }
    if (!pendFor || !Object.keys(pend).length) return;
    const id = pendFor, p = pend; pend = {}; pendFor = '';
    try { app.store.update(id, p, 'Edit scene'); err = null; }
    catch { err = 'A scene needs a title, so that change was not saved.'; }
  }
  function edit(patch: Record<string, unknown>, now = false) {
    if (pendFor && pendFor !== scene.id) flush();
    pendFor = scene.id; pend = { ...pend, ...patch };
    if (timer) clearTimeout(timer);
    if (now) flush(); else timer = setTimeout(flush, 500);
  }
  onDestroy(flush);
  const toChapter = () => { flush(); location.hash = `writing/${projectId}/${chapter.id}`; };

  // ---- who is in it ----
  function toggle(id: string) {
    const next = who.includes(id) ? who.filter((x) => x !== id) : [...who, id];
    const patch: Record<string, unknown> = { who: next };
    if (scene.data.pov === id && !next.includes(id)) patch.pov = null;
    edit(patch, true);
  }

  // ---- timeline events it touches ----
  const allEvents = $derived.by(() => { app.tick; return (app.store.list('storyevent') as Row[]).filter((e) => e.data.project === projectId).sort((a, b) => (a.data.side === b.data.side ? 0 : a.data.side === 'canon' ? -1 : 1) || (a.data.order as number) - (b.data.order as number)); });
  const touched = $derived(((scene.data.events as string[] | undefined) ?? []));
  const touchedRows = $derived(touched.map((id) => allEvents.find((e) => e.id === id)).filter((e): e is Row => !!e));
  const untouched = $derived(allEvents.filter((e) => !touched.includes(e.id)));
  const evName = (e: Row) => `${e.data.side === 'canon' ? 'Canon' : 'Mine'}: ${String(e.data.text).length > 70 ? String(e.data.text).slice(0, 69) + '…' : e.data.text}`;
  function touch(id: string) { if (id && !touched.includes(id)) edit({ events: [...touched, id] }, true); }
  const untouch = (id: string) => edit({ events: touched.filter((x) => x !== id) }, true);
  const askHere = () => { flush(); location.hash = `writing/${projectId}/ask/${scene.id}`; };

  // ---- moving it to another chapter ----
  function moveTo(chapterId: string) {
    if (chapterId === scene.data.chapter) return;
    flush();
    // Once it has moved, this window no longer shows it, so what is needed from it is taken first.
    const sid = scene.id, pid = projectId;
    const there = scenesIn((app.store.list('scene') as Row[]).filter((s) => s.data.project === pid) as never, chapterId);
    app.store.update(sid, { chapter: chapterId, order: nextOrder(there.map((s) => s.data.order as number)) }, 'Move scene');
    location.hash = `writing/${pid}/${chapterId}/${sid}`;
  }

  // ---- words ----
  function wordsTyped(e: Event & { currentTarget: HTMLInputElement }) {
    const v = parseWords(e.currentTarget.value);
    if (v === undefined) { err = 'Words must be a whole number, or empty.'; return; }
    err = null; edit({ words: v });
  }
  function wordsDone(e: FocusEvent & { currentTarget: HTMLInputElement }) {
    const v = parseWords(e.currentTarget.value);
    if (v === undefined) { e.currentTarget.value = typeof scene.data.words === 'number' ? String(scene.data.words) : ''; err = null; return; }
    flush(); e.currentTarget.value = v === null ? '' : fmt(v);
  }

  // ---- other ways it could go ----
  let ideas = $state<Idea[]>([]);
  let ideasFor = '';
  $effect(() => {
    if (ideasFor !== scene.id) { ideasFor = scene.id; ideas = ((scene.data.ideas as Idea[] | undefined) ?? []).map((i) => ({ text: i.text, kept: !!i.kept })); }
  });
  const saveIdeas = (now = false) => edit({ ideas: ideas.filter((i) => i.text.trim() !== '').map((i) => ({ text: i.text, kept: i.kept })) }, now);
  let lastIdea: HTMLTextAreaElement | undefined = $state();
  async function addIdea() {
    ideas = [...ideas, { text: '', kept: false }];
    await Promise.resolve();
    setTimeout(() => lastIdea?.focus(), 0);
  }
  function removeIdea(i: number) { ideas = ideas.filter((_, j) => j !== i); saveIdeas(true); }
  function keepIdea(i: number) { ideas[i]!.kept = !ideas[i]!.kept; saveIdeas(true); }

  // The window is modal, so an Undo button in a message would sit behind it. A question first, and the recycle bin afterwards.
  let confirmDelete = $state(false);
  function deleteScene() {
    const sid = scene.id, pid = projectId, cid = chapter.id;
    pend = {}; pendFor = '';
    app.store.remove(sid);
    app.toast('Scene moved to the recycle bin');
    location.hash = `writing/${pid}/${cid}`;
  }
</script>

<div class="se">
  <p class="crumb"><button class="linkbtn" onclick={toChapter}>‹ {chapter.data.title}</button></p>
  <div><label for="sc-title">Title</label><input id="sc-title" type="text" value={scene.data.title} maxlength="300" oninput={(e) => edit({ title: e.currentTarget.value })} onblur={flush} /></div>
  <div class="grid">
    <div><label for="sc-chapter">Chapter</label>
      <select id="sc-chapter" value={scene.data.chapter} onchange={(e) => moveTo(e.currentTarget.value)}>{#each chapters as c (c.id)}<option value={c.id}>{c.data.title}</option>{/each}</select></div>
    <div><label for="sc-pov">Point of view</label>
      <select id="sc-pov" value={scene.data.pov ?? ''} onchange={(e) => edit({ pov: e.currentTarget.value || null }, true)}>
        <option value="">No one in particular</option>
        {#each inScene as p (p.id)}<option value={p.id}>{p.data.name}</option>{/each}
      </select></div>
  </div>
  <div role="group" aria-labelledby="sc-who">
    <p id="sc-who" class="lbl">Who is in it</p>
    {#if people.length}
      <div class="pills">{#each people as p (p.id)}<button class="pill" aria-pressed={who.includes(p.id)} onclick={() => toggle(p.id)}>{p.data.name}</button>{/each}</div>
    {:else}
      <p class="muted">No characters yet.</p>
    {/if}
  </div>
  {#if allEvents.length}
    <div role="group" aria-labelledby="sc-events">
      <p id="sc-events" class="lbl">Timeline events it touches</p>
      {#if touchedRows.length}
        <ul class="evs">{#each touchedRows as e (e.id)}<li><span>{evName(e)}</span><button class="btn small" aria-label={`Remove ${e.data.text}`} onclick={() => untouch(e.id)}>Remove</button></li>{/each}</ul>
      {/if}
      {#if untouched.length}
        <label class="sr" for="sc-ev-add">Add a timeline event</label>
        <select id="sc-ev-add" onchange={(e) => { touch(e.currentTarget.value); e.currentTarget.value = ''; }}>
          <option value="">Add an event…</option>
          {#each untouched as e (e.id)}<option value={e.id}>{evName(e)}</option>{/each}
        </select>
      {/if}
    </div>
  {/if}
  <div><label for="sc-sum">What happens</label><textarea id="sc-sum" rows="4" value={scene.data.summary ?? ''} oninput={(e) => edit({ summary: e.currentTarget.value })} onblur={flush}></textarea></div>
  <div class="narrow"><label for="sc-words">Words</label>
    <input id="sc-words" type="text" inputmode="numeric" value={scene.data.words ?? ''} oninput={wordsTyped} onblur={wordsDone} autocomplete="off" /></div>

  <section aria-labelledby="sc-ideas">
    <h3 id="sc-ideas">Other ways this scene could go</h3>
    {#if ideas.length}
      <ul class="ideas">
        {#each ideas as idea, i (i)}
          <li class="idea" class:kept={idea.kept}>
            <label class="sr" for={`sc-idea-${i}`}>Idea {i + 1}</label>
            <textarea id={`sc-idea-${i}`} rows="2" bind:value={idea.text} oninput={() => saveIdeas()} onblur={() => flush()} bind:this={() => undefined, (el) => { if (i === ideas.length - 1) lastIdea = el; }}></textarea>
            <div class="row"><button class="btn" aria-pressed={idea.kept} onclick={() => keepIdea(i)}>{idea.kept ? 'Kept' : 'Keep this one'}</button><button class="linkbtn" onclick={() => removeIdea(i)}>Remove</button></div>
          </li>
        {/each}
      </ul>
    {/if}
    <button class="btn" onclick={addIdea}>Add an idea</button>
  </section>

  {#if err}<p class="err" role="alert">{err}</p>{/if}
  <div class="row">
    {#if confirmDelete}
      <span>Move this scene to the recycle bin?</span>
      <button class="btn danger" onclick={deleteScene}>Yes, move it</button>
      <button class="btn" onclick={() => (confirmDelete = false)}>Keep it</button>
    {:else}
      <button class="btn" onclick={askHere}>Ask Claude about this scene</button>
      <button class="btn danger" onclick={() => (confirmDelete = true)}>Delete scene…</button>
    {/if}
  </div>
</div>

<style>
  .se { display: grid; gap: 1rem; }
  .grid { display: grid; gap: 0.9rem; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); }
  label { display: block; margin-bottom: 0.3rem; }
  .lbl { margin: 0 0 0.3rem; }
  .evs { list-style: none; margin: 0 0 0.5rem; padding: 0; display: grid; gap: 0.4rem; }
  .evs li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.6rem; align-items: center; border: 1px solid var(--line); border-radius: min(var(--r-card), 1rem); padding: 0.4rem 0.4rem 0.4rem 0.8rem; overflow-wrap: anywhere; }
  .pills { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .pill { overflow-wrap: anywhere; }
  .narrow { max-width: 14rem; }
  .crumb { margin: 0; }
  .crumb .linkbtn { min-height: 44px; text-align: left; white-space: normal; overflow-wrap: anywhere; }
  h3 { font-size: 1.3rem; margin-bottom: 0.5rem; }
  .ideas { list-style: none; margin: 0 0 0.6rem; padding: 0; display: grid; gap: 0.6rem; }
  .idea { border: 1px dashed var(--muted); border-radius: min(var(--r-card), 1rem); padding: 0.6rem 0.8rem; display: grid; gap: 0.5rem; }
  .idea.kept { border-style: solid; border-color: var(--link); }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .err { color: var(--link); font-weight: 600; margin: 0; }
</style>
