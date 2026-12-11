<script lang="ts">
  import { app } from '../app.svelte';
  import { safeUrl } from '../core/writing';
  import { DOC_LABEL, NEXT_DOC, NOTE_KIND_LABEL, STAGES, TURN_LABEL, caseTitle, docProgress, niceDate, parseDocLines, sortHistory, turnOf, whenText, type DocState, type Turn } from '../core/study';
  import { copyText } from './clipboard';

  let { caseId }: { caseId: string } = $props();
  type Row = { id: string; created_at: string; updated_at?: string; data: Record<string, any> };

  const c = $derived.by(() => { app.tick; return (app.store.list('case') as Row[]).find((r) => r.id === caseId) ?? null; });
  const d = $derived(c?.data ?? {});
  const turn = $derived(turnOf(d));
  const history = $derived.by(() => { app.tick; return sortHistory((app.store.list('casenote') as Row[]).filter((n) => n.data.case === caseId)); });
  const openTasks = $derived.by(() => { app.tick; return (app.store.list('task') as Row[]).filter((t) => t.data.case === caseId && !t.data.done_at); });
  const docs = $derived((d.docs as { t: string; s: DocState; where?: string }[] | undefined) ?? []);
  const prog = $derived(docProgress(docs));
  const refs = $derived((d.refs as { k: string; v: string }[] | undefined) ?? []);
  const site = $derived(safeUrl(d.site));

  let err = $state<string | null>(null);
  /** Save one change. Validation problems are shown in plain words and nothing is lost: the field returns to the stored value. */
  function save(patch: Record<string, unknown>, label: string | null = 'Edit case') {
    try { app.store.update(caseId, patch, label); err = null; }
    catch (e) { err = e instanceof Error ? e.message.replace(/^.*?: /, '') : 'That could not be saved.'; }
  }
  const text = (key: string) => (e: Event) => save({ [key]: (e.currentTarget as HTMLInputElement | HTMLTextAreaElement).value.trim() });
  const date = (key: string) => (e: Event) => save({ [key]: (e.currentTarget as HTMLInputElement).value || null });
  const setTurn = (t: Turn) => save({ turn: t }, 'Change whose turn it is');

  // ---- link to the official site: only a normal web address is kept ----
  function saveSite(e: Event) {
    const v = (e.currentTarget as HTMLInputElement).value.trim();
    if (!v) return save({ site: null });
    const u = safeUrl(v);
    if (!u) { err = 'That doesn’t look like a web address. Try something like example.fr/page.'; return; }
    save({ site: u });
  }

  // ---- reference numbers ----
  function saveRefs(list: { k: string; v: string }[]) { save({ refs: list }, 'Edit reference numbers'); }
  function setRef(i: number, part: 'k' | 'v', value: string) { saveRefs(refs.map((r, j) => (j === i ? { ...r, [part]: value.trim() } : r))); }
  let newRefK = $state(''); let newRefV = $state('');
  function addRef(e: SubmitEvent) {
    e.preventDefault();
    if (!newRefK.trim() && !newRefV.trim()) return;
    saveRefs([...refs, { k: newRefK.trim(), v: newRefV.trim() }]);
    newRefK = ''; newRefV = '';
  }
  async function copyRef(v: string) { app.toast((await copyText(v)) ? 'Copied' : 'Could not copy. Select it and press Ctrl or Cmd + C.'); }

  // ---- documents ----
  const saveDocs = (list: typeof docs) => save({ docs: list }, 'Edit documents');
  const cycleDoc = (i: number) => saveDocs(docs.map((x, j) => (j === i ? { ...x, s: NEXT_DOC[x.s ?? 'not'] } : x)));
  const renameDoc = (i: number, t: string) => { const v = t.trim(); if (!v) return; saveDocs(docs.map((x, j) => (j === i ? { ...x, t: v } : x))); };
  const whereDoc = (i: number, w: string) => saveDocs(docs.map((x, j) => (j === i ? { ...x, where: w.trim() } : x)));
  const dropDoc = (i: number) => saveDocs(docs.filter((_, j) => j !== i));
  let newDoc = $state(''); let bulk = $state(''); let bulkOpen = $state(false);
  function addDoc(e: SubmitEvent) { e.preventDefault(); const t = newDoc.trim(); if (!t) return; saveDocs([...docs, { t, s: 'not' }]); newDoc = ''; }
  function addBulk() {
    const have = new Set(docs.map((x) => x.t.toLowerCase()));
    const add = parseDocLines(bulk).filter((t) => !have.has(t.toLowerCase())).map((t) => ({ t, s: 'not' as DocState }));
    if (!add.length) { err = 'Nothing new to add: those lines are empty or already on the list.'; return; }
    saveDocs([...docs, ...add]); bulk = ''; bulkOpen = false; app.toast(`Added ${add.length}`);
  }

  // ---- history ----
  let kind = $state<'in' | 'out' | 'call'>('in');
  let when = $state('');
  let what = $state('');
  let link = $state('');
  let hErr = $state<string | null>(null);
  let editNote = $state('');
  function addNote(e: SubmitEvent) {
    e.preventDefault();
    const t = what.trim();
    if (!t) { hErr = 'Write what happened first, even in a few words.'; return; }
    let url: string | null = null;
    if (link.trim()) { url = safeUrl(link); if (!url) { hErr = 'That link isn’t a normal web address, so it was not added. Clear it or fix it.'; return; } }
    try { app.store.create('casenote', { case: caseId, kind, date: when || app.todayIso, text: t, link: url }, { label: 'Add to history' }); }
    catch (x) { hErr = x instanceof Error ? x.message.replace(/^.*?: /, '') : 'That could not be saved.'; return; }
    what = ''; link = ''; when = ''; hErr = null;
  }
  function saveNote(id: string, patch: Record<string, unknown>) {
    try { app.store.update(id, patch, 'Edit history'); hErr = null; }
    catch (x) { hErr = x instanceof Error ? x.message.replace(/^.*?: /, '') : 'That could not be saved.'; }
  }
  function removeNote(id: string) { app.store.remove(id); app.toast('Moved to the recycle bin', true); editNote = ''; }

  // ---- put the next step on Today (one real task, never a copy that drifts) ----
  function toToday() {
    const title = String(d.next ?? '').trim();
    if (!title) return;
    if (openTasks.some((t) => t.data.title === title)) { app.toast('That step is already on Today'); return; }
    app.store.create('task', { title, shelf: 'like', tier: 'normal', room: 'study', case: caseId, due: d.next_due ?? null }, { label: 'Put step on Today' });
    app.toast('Added to Today');
  }

  // ---- delete ----
  let confirmDel = $state(false);
  function removeCase() { app.store.remove(caseId); app.toast('Case moved to the recycle bin', true); location.hash = 'study'; }
</script>

{#if !c}
  <p><a href="#study">← The Study</a></p>
  <section class="card"><h2>This case isn’t here</h2><p class="muted">It may be in the recycle bin (Settings → Data), or it was removed on another device.</p></section>
{:else}
  <p class="back"><a href="#study">← The Study</a></p>
  <header class="head">
    <p class="eyebrow">{d.org || 'Case'}{d.stage ? ` · ${d.stage}` : ''}</p>
    <h1>{caseTitle(d)}</h1>
  </header>

  {#if err}<p class="err" role="alert">{err}</p>{/if}

  <section class="card turncard" aria-labelledby="turn-h">
    <h2 id="turn-h">Whose turn is it?</h2>
    <div class="row" role="group" aria-label="Whose turn is it?">
      {#each ['me', 'them', 'done'] as const as t}<button class="pill" aria-pressed={turn === t} onclick={() => setTurn(t)}>{TURN_LABEL[t]}</button>{/each}
    </div>
    <label for="cv-sum">Where things stand, in my words</label>
    <textarea id="cv-sum" rows="3" value={d.summary ?? ''} onchange={text('summary')} placeholder="One or two lines, so you never need to reread everything"></textarea>
  </section>

  <section class="card" aria-labelledby="next-h">
    <h2 id="next-h">Next</h2>
    <label for="cv-next">The next step</label>
    <input id="cv-next" type="text" value={d.next ?? ''} onchange={text('next')} maxlength="500" autocomplete="off" />
    <div class="grid">
      <div>
        <label for="cv-due">{turn === 'them' ? 'Ask again on' : 'Do it by'}</label>
        <input id="cv-due" type="date" value={(turn === 'them' ? d.ask_again : d.next_due) ?? ''} onchange={date(turn === 'them' ? 'ask_again' : 'next_due')} />
        {#if (turn === 'them' ? d.ask_again : d.next_due)}<p class="muted small">{whenText(turn === 'them' ? d.ask_again : d.next_due, app.todayIso)}</p>{/if}
      </div>
      <div>
        <label for="cv-dl">Hard deadline, if there is one</label>
        <input id="cv-dl" type="date" value={d.deadline ?? ''} onchange={date('deadline')} />
        {#if d.deadline}<p class="muted small">{niceDate(d.deadline)} · {whenText(d.deadline, app.todayIso)}</p>{/if}
      </div>
    </div>
    <p class="muted small">Only dates you type or copy from a letter or an official page. Inès never works out a deadline.</p>
    <div class="row">
      <button class="btn" onclick={toToday} disabled={!String(d.next ?? '').trim()}>Put this step on Today</button>
    </div>
    {#if openTasks.length}
      <ul class="plain" aria-label="Steps already on Today">{#each openTasks as t (t.id)}<li>On Today: {t.data.title}</li>{/each}</ul>
    {/if}
  </section>

  <section class="card" aria-labelledby="docs-h">
    <h2 id="docs-h">Documents {#if prog.total}<span class="hint">{prog.sent} of {prog.total} sent{prog.have ? ` · ${prog.have} ready` : ''}</span>{/if}</h2>
    {#if !docs.length}<p class="muted small">No list yet. Copy the list from the official page or from the letter you received, and paste it below.</p>{/if}
    <ul class="docs">
      {#each docs as x, i (i)}
        <li>
          <button class={`state ${x.s ?? 'not'}`} style="grid-area: state" onclick={() => cycleDoc(i)} aria-label={`${x.t}: ${DOC_LABEL[x.s ?? 'not']}. Press to change.`}>{DOC_LABEL[x.s ?? 'not']}</button>
          <div class="docfields" style="grid-area: fields">
            <input type="text" value={x.t} onchange={(e) => renameDoc(i, e.currentTarget.value)} aria-label={`Document ${i + 1} name`} maxlength="300" />
            <input type="text" value={x.where ?? ''} onchange={(e) => whereDoc(i, e.currentTarget.value)} aria-label={`Where ${x.t} is`} placeholder="Where it is (folder, drawer, link…)" maxlength="300" />
          </div>
          <button class="btn small" style="grid-area: remove" onclick={() => dropDoc(i)} aria-label={`Remove ${x.t}`}>Remove</button>
        </li>
      {/each}
    </ul>
    <form class="row" onsubmit={addDoc}>
      <label class="sr" for="cv-newdoc">Add a document</label>
      <input id="cv-newdoc" type="text" bind:value={newDoc} placeholder="Add a document" maxlength="300" autocomplete="off" />
      <button class="btn" type="submit">Add</button>
      <button class="btn" type="button" onclick={() => (bulkOpen = !bulkOpen)} aria-expanded={bulkOpen}>Paste a list</button>
    </form>
    {#if bulkOpen}
      <div class="bulk">
        <label for="cv-bulk">One document per line</label>
        <textarea id="cv-bulk" rows="4" bind:value={bulk}></textarea>
        <div class="row"><button class="btn primary" onclick={addBulk}>Add these</button></div>
      </div>
    {/if}
  </section>

  <section class="card" aria-labelledby="hist-h">
    <h2 id="hist-h">History</h2>
    <form class="hform" onsubmit={addNote} aria-label="Add to history">
      <div class="row" role="group" aria-label="What kind of entry">
        {#each ['in', 'out', 'call'] as const as k}<button type="button" class="pill" aria-pressed={kind === k} onclick={() => (kind = k)}>{NOTE_KIND_LABEL[k]}</button>{/each}
      </div>
      <div class="grid">
        <div><label for="cv-hd">Date</label><input id="cv-hd" type="date" bind:value={when} /><p class="muted small">Today if left empty</p></div>
        <div><label for="cv-hl">Link to the message or file (optional)</label><input id="cv-hl" type="text" bind:value={link} placeholder="https://…" autocomplete="off" /></div>
      </div>
      <label for="cv-ht">What happened</label>
      <textarea id="cv-ht" rows="2" bind:value={what} placeholder="A line is enough: who, what, what they said"></textarea>
      {#if hErr}<p class="err" role="alert">{hErr}</p>{/if}
      <div class="row"><button class="btn primary" type="submit">Add to history</button></div>
    </form>
    {#if !history.length}<p class="muted small">Nothing yet. Add a line each time something is sent, received or said, and you’ll never need to reread every email.</p>{/if}
    <ol class="hist">
      {#each history as n (n.id)}
        {@const u = safeUrl(n.data.link)}
        <li>
          <div class="hhead"><span class="chip">{NOTE_KIND_LABEL[n.data.kind as 'in'] ?? 'Note'}</span> <time datetime={n.data.date}>{niceDate(n.data.date)}</time></div>
          {#if editNote === n.id}
            <label class="sr" for={`en-${n.id}`}>Edit entry</label>
            <textarea id={`en-${n.id}`} rows="2" value={n.data.text} onchange={(e) => saveNote(n.id, { text: e.currentTarget.value.trim() })}></textarea>
            <div class="row"><button class="btn primary" onclick={() => (editNote = '')}>Done</button><button class="btn danger" onclick={() => removeNote(n.id)}>Remove entry</button></div>
          {:else}
            <p class="htext">{n.data.text}</p>
            <div class="row">
              {#if u}<a href={u} target="_blank" rel="noopener noreferrer">Open the link</a>{/if}
              <button class="btn small" onclick={() => (editNote = n.id)} aria-label={`Edit entry from ${niceDate(n.data.date)}`}>Edit</button>
            </div>
          {/if}
        </li>
      {/each}
    </ol>
  </section>

  <section class="card" aria-labelledby="refs-h">
    <h2 id="refs-h">Reference numbers</h2>
    <p class="muted small">Don’t save passwords or full card or bank numbers here. Your data is encrypted in storage but not end-to-end, and backup files are readable text.</p>
    <ul class="refs">
      {#each refs as r, i (i)}
        <li>
          <input type="text" value={r.k} onchange={(e) => setRef(i, 'k', e.currentTarget.value)} aria-label={`Reference ${i + 1} label`} placeholder="Label" maxlength="100" />
          <input type="text" value={r.v} onchange={(e) => setRef(i, 'v', e.currentTarget.value)} aria-label={`Reference ${i + 1} value`} placeholder="Number" maxlength="200" />
          <button class="btn small" onclick={() => copyRef(r.v)} aria-label={`Copy ${r.k || 'reference'}`} disabled={!r.v}>Copy</button>
          <button class="btn small" onclick={() => saveRefs(refs.filter((_, j) => j !== i))} aria-label={`Remove ${r.k || 'reference'}`}>Remove</button>
        </li>
      {/each}
    </ul>
    <form class="row" onsubmit={addRef}>
      <label class="sr" for="cv-rk">Reference label</label><input id="cv-rk" type="text" bind:value={newRefK} placeholder="Label, e.g. case number" maxlength="100" autocomplete="off" />
      <label class="sr" for="cv-rv">Reference value</label><input id="cv-rv" type="text" bind:value={newRefV} placeholder="Number" maxlength="200" autocomplete="off" />
      <button class="btn" type="submit">Add</button>
    </form>
  </section>

  <section class="card" aria-labelledby="who-h">
    <h2 id="who-h">Who to contact and where</h2>
    <label for="cv-contact">Contact details</label>
    <textarea id="cv-contact" rows="3" value={d.contact ?? ''} onchange={text('contact')} placeholder="Names, phone numbers, opening hours, the counter or the address"></textarea>
    <label for="cv-site">Official page for this procedure (optional)</label>
    <input id="cv-site" type="text" value={d.site ?? ''} onchange={saveSite} placeholder="Paste the address of the official page" autocomplete="off" />
    {#if site}<p><a href={site} target="_blank" rel="noopener noreferrer">Open the official page</a></p>{/if}
    <label for="cv-notes">Notes</label>
    <textarea id="cv-notes" rows="4" value={d.notes ?? ''} onchange={text('notes')}></textarea>
  </section>

  <details class="card more">
    <summary>Case details</summary>
    <div class="grid">
      <div><label for="cv-org">Organisation</label><input id="cv-org" type="text" value={d.org ?? ''} onchange={text('org')} maxlength="200" autocomplete="off" /></div>
      <div><label for="cv-sub">What it is about</label><input id="cv-sub" type="text" value={d.subject ?? ''} onchange={text('subject')} maxlength="300" autocomplete="off" /></div>
      <div>
        <label for="cv-stage">Stage, in a word or two</label>
        <input id="cv-stage" type="text" value={d.stage ?? ''} onchange={text('stage')} list="cv-stages" maxlength="80" autocomplete="off" />
        <datalist id="cv-stages">{#each STAGES as s}<option value={s}></option>{/each}</datalist>
      </div>
    </div>
  </details>

  <section class="danger-zone">
    {#if confirmDel}
      <span>Move this case to the recycle bin?</span>
      <button class="btn danger" onclick={removeCase}>Yes, move it</button>
      <button class="btn" onclick={() => (confirmDel = false)}>Keep it</button>
    {:else}
      <button class="btn danger" onclick={() => (confirmDel = true)}>Delete this case…</button>
    {/if}
  </section>
{/if}

<style>
  .back { margin: 0 0 0.4rem; }
  .eyebrow { overflow-wrap: anywhere; }
  .head h1 { margin: 0.2rem 0 1rem; font-family: var(--display); font-weight: 400; font-size: clamp(2rem, 5vw, 3rem); line-height: 1.05; overflow-wrap: anywhere; }
  section.card, details.card { max-width: 52rem; margin-bottom: 1rem; min-width: 0; }
  section.card { display: grid; gap: 0.7rem; }
  details.card .grid { margin-top: 0.7rem; }
  h2 { margin: 0; font-family: var(--display); font-weight: 400; font-size: 1.6rem; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.2rem 0.7rem; }
  .hint { font-family: var(--body); font-size: 0.85rem; color: var(--muted); }
  .small { font-size: 0.85rem; margin: 0.25rem 0 0; }
  .err { color: var(--link); font-weight: 600; margin: 0.4rem 0; max-width: 52rem; }
  label { display: block; margin-bottom: 0.3rem; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  textarea, input[type='text'], input[type='date'] { width: 100%; box-sizing: border-box; max-width: 100%; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .row input[type='text'] { flex: 1 1 12rem; width: auto; }
  .grid { display: grid; gap: 0.9rem; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); }
  .btn.small { min-height: 44px; padding: 0 0.8rem; font-size: 0.88rem; }
  .plain { margin: 0; padding-left: 1.1rem; }
  .docs, .refs, .hist { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.7rem; }
  .docs li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; grid-template-areas: 'state fields remove'; gap: 0.6rem; align-items: start; }
  .docfields { display: grid; gap: 0.4rem; min-width: 0; }
  .state { min-height: 44px; min-width: 6.5rem; padding: 0 0.8rem; border-radius: var(--r-ctl); border: 1px solid var(--muted); background: transparent; color: var(--ink); font-weight: 600; }
  .state.have { border-color: var(--accent); color: var(--link); }
  .state.sent { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
  .refs li { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto auto; gap: 0.5rem; align-items: center; }
  .hform { display: grid; gap: 0.7rem; padding-bottom: 0.8rem; border-bottom: 1px solid var(--line); }
  .hist li { padding-left: 0.9rem; border-left: 3px solid var(--accent); display: grid; gap: 0.3rem; min-width: 0; }
  .hhead { font-size: 0.88rem; color: var(--muted); }
  .htext { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
  .chip { display: inline-block; font-size: 0.78rem; font-weight: 600; padding: 0.1rem 0.6rem; border-radius: 999px; border: 1px solid var(--muted); color: var(--muted); }
  summary { cursor: pointer; font-weight: 600; min-height: 44px; display: flex; align-items: center; }
  .danger-zone { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; margin: 1.4rem 0 3rem; }
  @media (max-width: 560px) {
    .docs li { grid-template-columns: 1fr auto; grid-template-areas: 'state remove' 'fields fields'; }
    .state { justify-self: start; }
    .refs li { grid-template-columns: 1fr 1fr; }
    .refs li input { grid-column: span 2; }
  }
</style>
