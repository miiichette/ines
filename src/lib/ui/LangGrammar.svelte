<script lang="ts">
  import { app } from '../app.svelte';
  import { LANG_NAME, type Lang } from '../core/lang';
  import { addStarterNotes, newNotesFor } from './langActions';
  import { backdropClose, focusSoon } from './dialog';
  import { NOTE_GROUPS, groupRows, noteGroup } from '../core/langgroups';

  let { lang, adding = false }: { lang: Lang; adding?: boolean } = $props();
  type Row = { id: string; created_at: string; data: { lang: Lang; title: string; rule?: string; examples?: string; note?: string; starter?: boolean; n?: number } };
  const all = $derived.by(() => { app.tick; return (app.store.list('langnote') as unknown as Row[]).filter((n) => n.data.lang === lang); });
  const list = $derived(all.slice().sort((a, b) => (a.data.starter ? 1 : 0) - (b.data.starter ? 1 : 0) || (a.data.starter ? (a.data.n ?? 0) - (b.data.n ?? 0) : a.created_at < b.created_at ? 1 : -1)));
  const back = $derived(`study/languages/${lang}/grammar`);
  // the rule being opened stays in its group, so renaming it does not make it vanish under her hands
  let frozen = $state<{ id: string; group: string } | null>(null);
  const groups = $derived(groupRows(list, NOTE_GROUPS, (n) => (frozen && frozen.id === n.id ? frozen.group : noteGroup(n.data.title))));
  function release() {
    if (frozen) {
      const n = all.find((x) => x.id === frozen!.id);
      const now = n ? noteGroup(n.data.title) : frozen.group;
      if (now !== frozen.group) openG = { ...openG, [now]: true };
    }
    frozen = null;
  }
  function toggleRow(n: Row) {
    if (openId === n.id) { release(); openId = null; } else { release(); openId = n.id; frozen = { id: n.id, group: noteGroup(n.data.title) }; }
    editId = null; confirmDel = null;
  }
  // only her own patterns start open
  let openG = $state<Record<string, boolean>>({});
  const isOpen = (id: string) => openG[id] ?? id === 'mine';
  const allOpen = $derived(groups.every((g) => isOpen(g.id)));
  function toggleAll() { const next: Record<string, boolean> = {}; for (const g of groups) next[g.id] = !allOpen; openG = next; }
  const fresh = $derived.by(() => { app.tick; return newNotesFor(lang).length; });

  let err = $state<string | null>(null);
  let openId = $state<string | null>(null);
  let editId = $state<string | null>(null);
  let confirmDel = $state<string | null>(null);

  function set(n: Row, patch: Record<string, unknown>) {
    try { app.store.update(n.id, n.data.starter ? { ...patch, starter: false } : patch, null); err = null; } catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  }
  function setTitle(n: Row, e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const v = el.value.trim();
    if (!v) { err = 'The title cannot be empty.'; el.value = n.data.title; return; }
    set(n, { title: v.slice(0, 200) });
  }
  const setOpt = (n: Row, key: string, max: number) => (e: Event) => set(n, { [key]: (e.currentTarget as HTMLTextAreaElement).value.trim().slice(0, max) });
  function del(n: Row) {
    app.store.remove(n.id);
    confirmDel = null; editId = null; openId = null; frozen = null;
    app.toast(`“${n.data.title.slice(0, 40)}” moved to the recycle bin`, true);
  }

  // ---- the add window ----
  let dlg = $state<HTMLDialogElement | null>(null);
  let title = $state('');
  let rule = $state('');
  let examples = $state('');
  let addErr = $state<string | null>(null);
  $effect(() => {
    if (!dlg) return;
    if (adding && !dlg.open) { dlg.showModal(); focusSoon('lg-t'); }
    else if (!adding && dlg.open) dlg.close();
  });
  function onclosed() { addErr = null; title = ''; rule = ''; examples = ''; if (adding) location.hash = back; }
  function add(e: SubmitEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) { addErr = 'Write a title first.'; return; }
    const data: Record<string, unknown> = { lang, title: t };
    if (rule.trim()) data.rule = rule.trim();
    if (examples.trim()) data.examples = examples.trim();
    try { app.store.create('langnote', data, { label: 'Add pattern' }); } catch (x) { addErr = x instanceof Error ? x.message : 'This could not be saved.'; return; }
    app.toast(`Added “${t.slice(0, 40)}”`, true);
    dlg?.close();
  }
</script>

<div class="top"><a class="btn primary" href={`#study/languages/${lang}/grammar/add`}>Add a pattern</a></div>
{#if err}<p class="err" role="alert">{err}</p>{/if}

{#if all.length === 0}
  <p class="muted">No {LANG_NAME[lang]} patterns yet.</p>
  <div class="row"><button class="btn" onclick={() => addStarterNotes(lang)}>Add the starter patterns</button></div>
{:else}
  {#if groups.length > 1}
    <div class="row"><button class="linkbtn" onclick={toggleAll}>{allOpen ? 'Close all' : 'Open all'}</button></div>
  {/if}
  <div class="groups" data-testid="patterns">
  {#each groups as g (g.id)}
  <section class="grp" aria-labelledby={`gg-${g.id}`}>
    <h2 class="gh" id={`gg-${g.id}`}>
      <button class="gbtn" aria-expanded={isOpen(g.id)} onclick={() => (openG = { ...openG, [g.id]: !isOpen(g.id) })}><span class="gname">{g.name}</span>{' '}<span class="gn">{g.rows.length}</span><span class="chev" aria-hidden="true"></span></button>
    </h2>
    {#if isOpen(g.id)}
  <ul class="list">
    {#each g.rows as n (n.id)}
      <li class="item">
        <div class="line">
          <h2 class="t">{n.data.title}</h2>
          <button class="linkbtn" aria-expanded={openId === n.id} onclick={() => toggleRow(n)}>{openId === n.id ? 'Close' : 'Open'}<span class="sr"> {n.data.title}</span></button>
        </div>
        {#if openId === n.id}
          {#if editId === n.id}
            <div class="edit">
              <div class="f"><label for={`g-t-${n.id}`}>Title</label><input id={`g-t-${n.id}`} type="text" maxlength="200" autocomplete="off" value={n.data.title} onchange={(e) => setTitle(n, e)} /></div>
              <div class="f"><label for={`g-r-${n.id}`}>The pattern</label><textarea id={`g-r-${n.id}`} rows="3" maxlength="3000" value={n.data.rule ?? ''} onchange={setOpt(n, 'rule', 3000)}></textarea></div>
              <div class="f"><label for={`g-e-${n.id}`}>Examples</label><textarea id={`g-e-${n.id}`} rows="5" maxlength="4000" value={n.data.examples ?? ''} onchange={setOpt(n, 'examples', 4000)}></textarea></div>
              <div class="f"><label for={`g-n-${n.id}`}>Note</label><textarea id={`g-n-${n.id}`} rows="3" maxlength="4000" value={n.data.note ?? ''} onchange={setOpt(n, 'note', 4000)}></textarea></div>
              <div class="row">
                <button class="btn primary" onclick={() => (editId = null)}>Done</button>
                {#if confirmDel === n.id}
                  <button class="btn danger" onclick={() => del(n)}>Yes, move to the recycle bin</button>
                  <button class="btn" onclick={() => (confirmDel = null)}>Keep</button>
                {:else}
                  <button class="linkbtn" onclick={() => (confirmDel = n.id)}>Delete {n.data.title}…</button>
                {/if}
              </div>
            </div>
          {:else}
            <div class="read">
              {#if n.data.rule}<p>{n.data.rule}</p>{/if}
              {#if n.data.examples}<p class="ex">{n.data.examples}</p>{/if}
              {#if n.data.note}<p class="muted">{n.data.note}</p>{/if}
              <div><button class="btn" onclick={() => (editId = n.id)}>Edit</button></div>
            </div>
          {/if}
        {/if}
      </li>
    {/each}
  </ul>
    {/if}
  </section>
  {/each}
  </div>
{/if}

{#if fresh > 0}
  <div class="row foot"><button class="linkbtn" onclick={() => addStarterNotes(lang, true)}>Add the {fresh} new starter {fresh === 1 ? 'pattern' : 'patterns'}</button></div>
{/if}

<dialog bind:this={dlg} aria-labelledby="lg-h" use:backdropClose onclose={onclosed}>
  <form class="dlg" onsubmit={add}>
    <div class="dhead sticky-head"><h2 id="lg-h">Add a pattern</h2><button type="button" class="btn" onclick={() => dlg?.close()}>Close</button></div>
    <div class="f"><label for="lg-t">Title</label><input id="lg-t" type="text" maxlength="200" autocomplete="off" bind:value={title} /></div>
    <div class="f"><label for="lg-r">The pattern</label><textarea id="lg-r" rows="3" maxlength="3000" bind:value={rule}></textarea></div>
    <div class="f"><label for="lg-e">Examples</label><textarea id="lg-e" rows="4" maxlength="4000" bind:value={examples}></textarea></div>
    {#if addErr}<p class="err" role="alert">{addErr}</p>{/if}
    <div><button class="btn primary" type="submit">Add</button></div>
  </form>
</dialog>

<style>
  .top { margin-bottom: 1rem; }
  .foot { margin-top: 1.4rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; margin-top: 0.6rem; }
  .row :global(.linkbtn) { max-width: 100%; white-space: normal; overflow-wrap: anywhere; text-align: left; }
  .err { margin: 0 0 0.6rem; font-weight: 600; color: var(--link); overflow-wrap: anywhere; }
  .groups { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.9rem; max-width: 52rem; }
  .grp { min-width: 0; display: grid; gap: 0.6rem; }
  .gh { margin: 0; font-family: var(--body); font-size: 1rem; font-weight: 600; }
  .gn { color: var(--muted); font-weight: 400; }
  .gbtn { width: 100%; box-sizing: border-box; min-height: 44px; display: flex; align-items: center; gap: 0.5rem; padding: 0.5rem 0.9rem; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); color: inherit; font: inherit; font-weight: 600; text-align: left; cursor: pointer; }
  .gbtn .gname { overflow-wrap: anywhere; }
  .gbtn .gn { margin-right: auto; }
  .chev { flex: none; width: 0.55rem; height: 0.55rem; border-right: 2px solid currentColor; border-bottom: 2px solid currentColor; transform: rotate(45deg) translate(-2px, -2px); }
  .gbtn[aria-expanded='true'] .chev { transform: rotate(225deg) translate(-2px, -2px); }
  .list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; max-width: 52rem; }
  .item { border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); padding: 0.5rem 0.9rem; min-width: 0; display: grid; gap: 0.4rem; }
  .line { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.5rem 1rem; align-items: center; }
  .t { margin: 0; font-size: 1.1rem; font-family: var(--body); font-weight: 600; overflow-wrap: anywhere; }
  .read { display: grid; gap: 0.6rem; padding: 0.2rem 0 0.6rem; }
  .read p { margin: 0; overflow-wrap: anywhere; }
  .ex { white-space: pre-wrap; padding: 0.6rem 0.8rem; border-left: 3px solid var(--accent); background: var(--soft); border-radius: 0 0.5rem 0.5rem 0; }
  .edit { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.8rem; padding-bottom: 0.6rem; min-width: 0; }
  .f { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.25rem; min-width: 0; }
  .dlg { display: grid; gap: 0.8rem; padding: 1.4rem; min-width: 0; }
  .dhead { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
  .dhead h2 { font-size: 1.5rem; margin: 0; }
</style>
