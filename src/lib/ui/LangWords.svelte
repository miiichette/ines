<script lang="ts">
  import { app } from '../app.svelte';
  import { LANG_NAME, findWord, isNew, isReady, wordMatches, type Lang, type WordRow } from '../core/lang';
  import { dateFr } from '../core/library';
  import { parseTags } from '../core/stars';
  import { WORD_GROUPS, groupRows, wordGroup } from '../core/langgroups';
  import { addStarterWords, newWordsFor, removableStarter, removeStarterWords } from './langActions';
  import Listen from './Listen.svelte';
  import LangWordAdd from './LangWordAdd.svelte';

  let { lang, adding = false, source = '' }: { lang: Lang; adding?: boolean; source?: string } = $props();
  type Row = WordRow & { created_at: string };
  const all = $derived.by(() => { app.tick; return (app.store.list('word') as unknown as Row[]).filter((w) => w.data.lang === lang); });
  type M = { id: string; data: { title: string }; deleted_at?: string | null };
  const media = $derived.by(() => { app.tick; return (app.store.list('media') as unknown as M[]).slice().sort((a, b) => a.data.title.localeCompare(b.data.title)); });
  const titleOf = (id?: string | null) => { if (!id) return null; const m = app.store.get(id); return m && !m.deleted_at ? { id: m.id, title: String(m.data.title) } : null; };

  let q = $state('');
  let show = $state<'all' | 'ready' | 'paused'>('all');
  let openG = $state<Record<string, boolean>>({});
  let more = $state<Record<string, number>>({});
  const sorted = $derived(all.slice().sort((a, b) => (a.data.starter ? 1 : 0) - (b.data.starter ? 1 : 0) || (a.data.starter ? (a.data.n ?? 0) - (b.data.n ?? 0) : a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0)));
  const list = $derived(sorted.filter((w) => wordMatches(w.data, q) && (show === 'all' || (show === 'ready' ? isReady(w.data, app.todayIso) : w.data.paused === true))));
  // the row being edited stays in the group it was opened in, so changing its tags does not make it vanish under her hands
  let frozen = $state<{ id: string; group: string } | null>(null);
  const groups = $derived(groupRows(list, WORD_GROUPS, (w) => (frozen && frozen.id === w.id ? frozen.group : wordGroup(w.data.tags))));
  /** Let go of the open row; if its tags moved it to another group, open that group so it can be found. */
  function release() {
    if (frozen) {
      const w = all.find((x) => x.id === frozen!.id);
      const now = w ? wordGroup(w.data.tags) : frozen.group;
      if (now !== frozen.group) openG = { ...openG, [now]: true };
    }
    frozen = null;
  }
  function toggleRow(w: Row) {
    if (openId === w.id) { release(); openId = null; return; }
    release();
    openId = w.id;
    frozen = { id: w.id, group: wordGroup(w.data.tags) };
  }
  // searching or filtering shows every group that has a match, open; otherwise only her own words start open
  const searching = $derived(q.trim() !== '' || show !== 'all');
  const isOpen = (id: string) => searching || (openG[id] ?? id === 'mine');
  const allOpen = $derived(groups.every((g) => isOpen(g.id)));
  const limitOf = (id: string) => more[id] ?? 100;
  function toggleAll() { const next: Record<string, boolean> = {}; for (const g of groups) next[g.id] = !allOpen; openG = next; }
  const starterLeft = $derived.by(() => { app.tick; return removableStarter(lang).length; });
  const fresh = $derived.by(() => { app.tick; return newWordsFor(lang).length; });

  let err = $state<string | null>(null);
  let openId = $state<string | null>(null);
  let confirmDel = $state<string | null>(null);
  let confirmStarter = $state(false);

  function set(w: Row, patch: Record<string, unknown>) {
    try { app.store.update(w.id, w.data.starter ? { ...patch, starter: false } : patch, null); err = null; } catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  }
  function setText(w: Row, key: 'text' | 'meaning', e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const v = el.value.trim();
    if (!v) { err = key === 'text' ? 'The word cannot be empty.' : 'The meaning cannot be empty.'; el.value = w.data[key]; return; }
    if (key === 'text') { const other = findWord(all.filter((x) => x.id !== w.id), lang, v); if (other) { err = `“${v.slice(0, 60)}” is already in your ${LANG_NAME[lang]} words.`; el.value = w.data.text; return; } }
    set(w, { [key]: v });
  }
  const setOpt = (w: Row, key: string, max: number) => (e: Event) => { const v = (e.currentTarget as HTMLInputElement).value.trim().slice(0, max); set(w, { [key]: v }); };
  function setTags(w: Row, e: Event) { const tg = parseTags((e.currentTarget as HTMLInputElement).value); set(w, { tags: tg }); }
  function setSource(w: Row, e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const v = el.value.trim();
    if (!v) { set(w, { source: null }); return; }
    const hit = media.find((m) => m.data.title.trim().toLowerCase() === v.toLowerCase());
    if (!hit) { err = 'That title is not in your Library.'; el.value = titleOf(w.data.source)?.title ?? ''; return; }
    set(w, { source: hit.id });
  }
  function del(w: Row) {
    app.store.remove(w.id);
    confirmDel = null; openId = null; frozen = null;
    app.toast(`“${w.data.text.slice(0, 40)}” moved to the recycle bin`, true);
  }
  function status(w: WordRow['data']) {
    if (w.paused) return 'Paused';
    if (isNew(w)) return 'New';
    return isReady(w, app.todayIso) ? 'Ready' : `Back on ${dateFr(w.due!)}`;
  }
</script>

<div class="top">
  <a class="btn primary" href={`#study/languages/${lang}/words/add`}>Add a word</a>
  {#if all.length}
    <div class="find"><label class="sr" for="lw-q">Search the words</label><input id="lw-q" type="search" placeholder="Search" autocomplete="off" bind:value={q} oninput={() => (more = {})} /></div>
    <div class="pills" role="group" aria-label="Show">
      {#each [['all', 'All'], ['ready', 'Ready'], ['paused', 'Paused']] as const as [id, name] (id)}<button class="pill" aria-pressed={show === id} onclick={() => { show = id; more = {}; }}>{name}</button>{/each}
    </div>
  {/if}
</div>
{#if err}<p class="err" role="alert">{err}</p>{/if}

{#if all.length === 0}
  <p class="muted">No {LANG_NAME[lang]} words yet.</p>
  <div class="row"><button class="btn" onclick={() => addStarterWords(lang)}>Add the starter words</button></div>
{:else if list.length === 0}
  <p class="muted">No word matches.</p>
{:else}
  {#if !searching && groups.length > 1}
    <div class="row"><button class="linkbtn" onclick={toggleAll}>{allOpen ? 'Close all' : 'Open all'}</button></div>
  {/if}
  <div class="groups" data-testid="words">
  {#each groups as g (g.id)}
  <section class="grp" aria-labelledby={`wg-${g.id}`}>
    <h2 class="gh" id={`wg-${g.id}`}>
      {#if searching}<span class="gname">{g.name}</span>{' '}<span class="gn">{g.rows.length}</span>
      {:else}<button class="gbtn" aria-expanded={isOpen(g.id)} onclick={() => (openG = { ...openG, [g.id]: !isOpen(g.id) })}><span class="gname">{g.name}</span>{' '}<span class="gn">{g.rows.length}</span><span class="chev" aria-hidden="true"></span></button>{/if}
    </h2>
    {#if isOpen(g.id)}
  <ul class="list">
    {#each g.rows.slice(0, limitOf(g.id)) as w (w.id)}
      {@const src = titleOf(w.data.source)}
      <li class="item">
        <div class="line">
          <div class="tx">
            <span class="w"><b lang={lang}>{w.data.text}</b>{#if w.data.alt}<span class="alt" lang={lang}> {w.data.alt}</span>{/if}</span>
            {#if w.data.reading}<span class="muted small">{w.data.reading}</span>{/if}
            <span>{w.data.meaning}</span>
            <span class="muted small">{[status(w.data), ...(w.data.tags ?? []), w.data.starter ? 'starter' : ''].filter(Boolean).join(' · ')}{#if src}{' · From '}<a href={`#library/item/${src.id}`}>{src.title}</a>{/if}</span>
          </div>
          <div class="acts">
            <Listen text={w.data.text} {lang} />
            <button class="linkbtn" aria-expanded={openId === w.id} onclick={() => toggleRow(w)}>{openId === w.id ? 'Close' : 'Edit'}<span class="sr"> {w.data.text}</span></button>
          </div>
        </div>
        {#if openId === w.id}
          <div class="edit">
            <div class="two">
              <div class="f"><label for={`w-t-${w.id}`}>Word</label><input id={`w-t-${w.id}`} type="text" maxlength="200" autocomplete="off" lang={lang} value={w.data.text} onchange={(e) => setText(w, 'text', e)} /></div>
              <div class="f"><label for={`w-r-${w.id}`}>Reading</label><input id={`w-r-${w.id}`} type="text" maxlength="200" autocomplete="off" value={w.data.reading ?? ''} onchange={setOpt(w, 'reading', 200)} /></div>
            </div>
            <div class="two">
              <div class="f"><label for={`w-a-${w.id}`}>Other writing</label><input id={`w-a-${w.id}`} type="text" maxlength="100" autocomplete="off" lang={lang} value={w.data.alt ?? ''} onchange={setOpt(w, 'alt', 100)} /></div>
              <div class="f"><label for={`w-m-${w.id}`}>Meaning</label><input id={`w-m-${w.id}`} type="text" maxlength="500" autocomplete="off" value={w.data.meaning} onchange={(e) => setText(w, 'meaning', e)} /></div>
            </div>
            <div class="f"><label for={`w-e-${w.id}`}>Example</label><textarea id={`w-e-${w.id}`} rows="2" maxlength="500" value={w.data.example ?? ''} onchange={setOpt(w, 'example', 500)}></textarea></div>
            <div class="f"><label for={`w-em-${w.id}`}>What the example means</label><input id={`w-em-${w.id}`} type="text" maxlength="500" autocomplete="off" value={w.data.example_meaning ?? ''} onchange={setOpt(w, 'example_meaning', 500)} /></div>
            <div class="two">
              <div class="f"><label for={`w-s-${w.id}`}>From the Library</label><input id={`w-s-${w.id}`} type="text" maxlength="200" autocomplete="off" list={`w-ml-${w.id}`} value={src?.title ?? ''} onchange={(e) => setSource(w, e)} /><datalist id={`w-ml-${w.id}`}>{#each media.slice(0, 300) as m (m.id)}<option value={m.data.title}></option>{/each}</datalist></div>
              <div class="f"><label for={`w-g-${w.id}`}>Tags, separated by commas</label><input id={`w-g-${w.id}`} type="text" maxlength="300" autocomplete="off" value={(w.data.tags ?? []).join(', ')} onchange={(e) => setTags(w, e)} /></div>
            </div>
            <div class="f"><label for={`w-n-${w.id}`}>Note</label><textarea id={`w-n-${w.id}`} rows="2" maxlength="2000" value={w.data.note ?? ''} onchange={setOpt(w, 'note', 2000)}></textarea></div>
            <label class="ck"><input type="checkbox" checked={w.data.paused === true} onchange={(e) => set(w, { paused: e.currentTarget.checked })} /> Paused</label>
            <div class="row del">
              {#if confirmDel === w.id}
                <button class="btn danger" onclick={() => del(w)}>Yes, move to the recycle bin</button>
                <button class="btn" onclick={() => (confirmDel = null)}>Keep</button>
              {:else}
                <button class="linkbtn" onclick={() => (confirmDel = w.id)}>Delete {w.data.text}…</button>
              {/if}
            </div>
          </div>
        {/if}
      </li>
    {/each}
  </ul>
  {#if g.rows.length > limitOf(g.id)}
    <p class="muted small">Showing {limitOf(g.id)} of {g.rows.length}</p>
    <button class="btn" onclick={() => (more = { ...more, [g.id]: limitOf(g.id) + 100 })}>Show more</button>
  {/if}
    {/if}
  </section>
  {/each}
  </div>
{/if}

{#if fresh > 0}
  <div class="row foot"><button class="linkbtn" onclick={() => addStarterWords(lang, true)}>Add the {fresh} new starter {fresh === 1 ? 'word' : 'words'}</button></div>
{/if}

{#if starterLeft > 0}
  <div class="row foot">
    {#if confirmStarter}
      <button class="btn danger" onclick={() => { removeStarterWords(lang); confirmStarter = false; }}>Yes, remove {starterLeft} starter {starterLeft === 1 ? 'word' : 'words'}</button>
      <button class="btn" onclick={() => (confirmStarter = false)}>Keep them</button>
    {:else}
      <button class="linkbtn" onclick={() => (confirmStarter = true)}>Remove the {starterLeft} starter {starterLeft === 1 ? 'word' : 'words'} I have not used…</button>
    {/if}
  </div>
{/if}

<LangWordAdd open={adding} {lang} {source} />

<style>
  .top { display: flex; flex-wrap: wrap; gap: 0.6rem 1rem; align-items: center; margin-bottom: 1rem; }
  .find { flex: 1 1 12rem; min-width: 0; }
  .find input { width: 100%; box-sizing: border-box; }
  .pills { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; margin-top: 0.6rem; }
  .foot { margin-top: 1.4rem; }
  .row :global(.linkbtn) { max-width: 100%; white-space: normal; overflow-wrap: anywhere; text-align: left; }
  .err { margin: 0 0 0.6rem; font-weight: 600; color: var(--link); overflow-wrap: anywhere; }
  .small { font-size: 0.9rem; }
  .groups { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.9rem; max-width: 52rem; }
  .grp { min-width: 0; display: grid; gap: 0.6rem; }
  .gh { margin: 0; font-family: var(--body); font-size: 1rem; font-weight: 600; display: flex; flex-wrap: wrap; gap: 0.3rem; align-items: baseline; }
  .gn { color: var(--muted); font-weight: 400; }
  .gbtn { width: 100%; box-sizing: border-box; min-height: 44px; display: flex; align-items: center; gap: 0.5rem; padding: 0.5rem 0.9rem; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); color: inherit; font: inherit; font-weight: 600; text-align: left; cursor: pointer; }
  .gbtn .gname { overflow-wrap: anywhere; }
  .gbtn .gn { margin-right: auto; }
  .chev { flex: none; width: 0.55rem; height: 0.55rem; border-right: 2px solid currentColor; border-bottom: 2px solid currentColor; transform: rotate(45deg) translate(-2px, -2px); }
  .gbtn[aria-expanded='true'] .chev { transform: rotate(225deg) translate(-2px, -2px); }
  .list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; max-width: 52rem; }
  .item { border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); padding: 0.7rem 0.9rem; min-width: 0; display: grid; gap: 0.4rem; }
  .line { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.5rem 1rem; align-items: start; }
  .tx { display: grid; gap: 0.1rem; min-width: 0; overflow-wrap: anywhere; }
  .w b { font-size: 1.35rem; font-weight: 600; }
  .alt { font-size: 1.1rem; color: var(--muted); }
  .acts { display: flex; flex-direction: column; align-items: flex-end; gap: 0.2rem; }
  .edit { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.8rem; margin-top: 0.4rem; min-width: 0; }
  .f { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.25rem; min-width: 0; }
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap: 0.8rem; }
  .ck { display: inline-flex; align-items: center; gap: 0.5rem; min-height: 44px; }
</style>
