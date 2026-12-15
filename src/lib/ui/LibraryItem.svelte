<script lang="ts">
  import { app } from '../app.svelte';
  import {
    IN_LIST, STATUSES, bump, canTick, dateFr, progressFraction, defaultUnit, ideaText, kindLabel, kindsInUse, linkOf, listIdsOf, normKind, parseCount, parseList, progressLabels, progressText, statusLabel,
    setProgress, statusOf, statusPatch, unitOf, unitSingular, kindOf, type MediaRec, type Status
  } from '../core/library';
  import { safeUrl } from '../core/writing';
  import { CoverError, shrinkCover } from '../core/image';
  import { LANG_NAME, guessLang } from '../core/lang';
  import LibraryCover from './LibraryCover.svelte';

  let { id, editing = false }: { id: string; editing?: boolean } = $props();

  type Rec = MediaRec & { data: Record<string, any> };
  const rec = $derived.by(() => { app.tick; const r = app.store.get(id); return r && !r.deleted_at && r.type === 'media' ? (r as unknown as Rec) : null; });
  const d = $derived(rec?.data ?? ({} as Record<string, any>));
  const kind = $derived(rec ? kindOf(rec) : 'book');
  const unit = $derived(rec ? unitOf(rec) : '');
  const labels = $derived(progressLabels(unit));
  // the block is there when something is counted, or when numbers are already kept
  const counts = $derived(!!unit || d.current != null || d.total != null || d.season != null);
  const allMedia = $derived.by(() => { app.tick; return app.store.list('media') as unknown as Rec[]; });
  const quotes = $derived.by(() => { app.tick; return (app.store.list('quote') as any[]).filter((q) => q.data.media === id).sort((a, b) => (a.created_at < b.created_at ? -1 : 1)); });
  const words = $derived.by(() => { app.tick; return (app.store.list('word') as any[]).filter((w) => w.data.source === id).sort((a, b) => (a.created_at < b.created_at ? -1 : 1)); });
  const wordLang = $derived(guessLang(kind, d.tags, app.langs.last));
  const lists = $derived.by(() => { app.tick; return (app.store.list('medialist') as any[]).sort((a, b) => (a.data.name.toLowerCase() < b.data.name.toLowerCase() ? -1 : 1)); });
  const links = $derived.by(() => { app.tick; return app.store.list('link') as any[]; });
  const onLists = $derived(new Set(listIdsOf(id, links)));
  const ideas = $derived.by(() => {
    app.tick;
    return links
      .filter((l) => l.data.rel === 'inspired-by' && l.data.to === id)
      .map((l) => app.store.get(l.data.from))
      .filter((n): n is NonNullable<typeof n> => !!n && !n.deleted_at);
  });

  // ---- saving a field ----
  function set(patch: Record<string, unknown>, label: string | null = null) {
    if (!rec) return;
    try { app.store.update(id, patch, label); err = null; } catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  }
  let err = $state<string | null>(null);
  const text = (field: string, max: number) => (e: Event) => { const v = (e.currentTarget as HTMLInputElement).value.trim().slice(0, max); set({ [field]: v }); };
  function setTitle(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const v = el.value.trim();
    if (!v) { el.value = d.title; return; } // a title is never empty
    set({ title: v.slice(0, 200) });
  }
  function setKind(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const k = normKind(el.value);
    el.value = kindLabel(k);
    const patch: Record<string, unknown> = { kind: k };
    if (!d.unit || d.unit === defaultUnit(kind)) { const u = defaultUnit(k); patch.unit = u; }
    set(patch);
  }
  function setCount(field: 'current' | 'total' | 'season' | 'year', max: number) {
    return (e: Event) => {
      const el = e.currentTarget as HTMLInputElement;
      const n = parseCount(el.value, max);
      if (el.value.trim() !== '' && n === null) { el.value = d[field] ?? ''; return; }
      // saying which page she is on starts the book, and reaching the end finishes it, the same as counting one more
      if (field === 'current' && n !== null && rec) { const r = setProgress(rec, app.todayIso, n); set(r.patch); el.value = String(r.patch.current); return; }
      set({ [field]: n });
      el.value = n === null ? '' : String(n);
    };
  }
  function setDate(field: 'started' | 'finished') {
    return (e: Event) => { const v = (e.currentTarget as HTMLInputElement).value; set({ [field]: v || null }); };
  }
  function setStatus(s: Status) {
    if (!rec || statusOf(rec) === s) return;
    set(statusPatch(rec, s, app.todayIso), 'Change status');
  }
  function rate(n: number) { set({ rating: d.rating === n ? null : n }, 'Rate'); }
  function more() {
    if (!rec) return;
    const r = bump(rec, app.todayIso);
    app.store.update(id, r.patch, 'One more');
    app.toast(r.finished ? `Finished “${d.title.slice(0, 60)}”` : progressText({ data: { ...d, ...r.patch } } as any), true);
  }
  const link = $derived(safeUrl(d.link));

  // ---- her own cover picture, shrunk here before it is saved ----
  let coverErr = $state<string | null>(null);
  let coverBusy = $state(false);
  async function pickCover(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const f = el.files?.[0];
    el.value = '';
    if (!f) return;
    coverBusy = true;
    try {
      set({ cover: await shrinkCover(f) }, 'Change the cover');
      coverErr = null;
      app.toast('Cover saved', true);
    } catch (x) { coverErr = x instanceof CoverError ? x.message : 'That picture could not be used.'; }
    finally { coverBusy = false; }
  }
  function removeCover() { set({ cover: null }, 'Remove the cover'); app.toast('Cover removed', true); }

  // ---- the review saves while she types ----
  let review = $state('');
  let reviewLoaded = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let touched = false;
  $effect(() => { if (rec && !reviewLoaded) { reviewLoaded = true; review = rec.data.review ?? ''; } });
  function saveReview() {
    timer = null;
    const cur = app.store.get(id);
    if (!cur || cur.deleted_at || (cur.data.review ?? '') === review) return;
    app.store.update(id, { review: review.slice(0, 20000) }, null);
  }
  function typed() { touched = true; if (timer) clearTimeout(timer); timer = setTimeout(saveReview, 600); }
  $effect(() => () => { if (timer) { clearTimeout(timer); timer = null; } if (touched) saveReview(); });

  // ---- quotes ----
  let qText = $state('');
  let qWhere = $state('');
  let qErr = $state<string | null>(null);
  function addQuote(e: SubmitEvent) {
    e.preventDefault();
    const t = qText.trim();
    if (!t) { qErr = 'Write the line first.'; return; }
    app.store.create('quote', { media: id, text: t.slice(0, 2000), ...(qWhere.trim() ? { where: qWhere.trim().slice(0, 100) } : {}) }, { label: 'Add a quote' });
    qText = ''; qWhere = ''; qErr = null;
  }
  function removeQuote(qid: string) { app.store.remove(qid); app.toast('Quote removed', true); }

  // ---- collections ----
  function toggleList(listId: string, on: boolean) {
    if (on) app.store.link(id, listId, IN_LIST);
    else { const l = linkOf(id, listId, links); if (l) app.store.remove(l.id); }
  }

  // ---- a writing idea that points back here ----
  function makeIdea() {
    if (!rec) return;
    const noteId = crypto.randomUUID();
    app.store.transaction('Make a writing idea', {
      create: [
        { type: 'note', id: noteId, data: { text: ideaText(rec), room: 'writing' } },
        { type: 'link', id: crypto.randomUUID(), data: { from: noteId, to: id, rel: 'inspired-by' } }
      ]
    });
    app.openRecordId = noteId;
  }

  let confirmDel = $state(false);
  function del() {
    const name = String(d.title ?? '').slice(0, 60); // read before the record goes, because the page has nothing to show after that
    app.store.remove(id);
    confirmDel = false;
    app.toast(`“${name}” moved to the recycle bin`, true);
    location.hash = 'library';
  }

  const stars = [1, 2, 3, 4, 5];
  const starsText = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);

  // the page opens to read; Edit turns the fields on, and Done saves what is typed and goes back to reading
  function startEdit() { location.hash = `library/item/${id}/edit`; }
  function doneEditing() {
    if (timer) { clearTimeout(timer); saveReview(); }
    confirmDel = false;
    location.hash = `library/item/${id}`;
  }
  const memberLists = $derived(lists.filter((l) => onLists.has(l.id)));
  const frac = $derived(rec ? progressFraction(rec) : null);
  const progress = $derived(rec ? progressText(rec) : '');
  const facts = $derived.by(() => {
    const rows: { k: string; v: string }[] = [];
    if (d.where?.trim()) rows.push({ k: 'Where', v: d.where.trim() });
    if (d.started) rows.push({ k: 'Started', v: dateFr(d.started) });
    if (d.finished) rows.push({ k: 'Finished', v: dateFr(d.finished) });
    if (d.why?.trim()) rows.push({ k: 'Recommended by', v: d.why.trim() });
    if ((d.characters ?? []).length) rows.push({ k: 'Favourite characters', v: (d.characters as string[]).join(', ') });
    return rows;
  });
</script>

<div class="bar">
  <p class="back"><a href="#library">← Library</a></p>
  {#if rec}
    {#if editing}<button class="btn primary" onclick={doneEditing}>Done</button>{:else}<button class="btn" onclick={startEdit}>Edit</button>{/if}
  {/if}
</div>

{#if !rec}
  <p class="muted">This is not in the Library any more.</p>
{:else if !editing}
  <div class="page">
    <aside class="side"><div class="cv"><LibraryCover data={d as any} /></div></aside>
    <div class="main">
      <div class="vhead">
        <h1 class="vt">{d.title}</h1>
        {#if [d.creator?.trim(), d.year, kindLabel(kind)].filter(Boolean).length}
          <p class="muted by">{[d.creator?.trim(), d.year, kindLabel(kind)].filter(Boolean).join(' · ')}</p>
        {/if}
      </div>
      <p class="tags">
        <span class="tag">{statusLabel(kind, statusOf(rec))}</span>
        {#if d.rating}<span class="tag" role="img" aria-label={`Rated ${d.rating} of 5`}>{starsText(d.rating)}</span>{/if}
        {#if d.favourite}<span class="tag">Favourite</span>{/if}
        {#if d.again}<span class="tag">Again</span>{/if}
        {#each d.tags ?? [] as tg (tg)}<span class="tag soft">{tg}</span>{/each}
      </p>
      {#if progress}
        <div class="vprog">
          <span>{progress}</span>
          {#if frac !== null}<span class="bar2" aria-hidden="true"><i style="width:{frac * 100}%"></i></span>{/if}
        </div>
      {/if}
      {#if facts.length || link}
        <dl class="facts">
          {#each facts as f (f.k)}<dt>{f.k}</dt><dd>{f.v}</dd>{/each}
          {#if link}<dt>Link</dt><dd><a href={link} target="_blank" rel="noopener noreferrer">Open the link</a></dd>{/if}
        </dl>
      {/if}
      {#if d.review?.trim()}
        <section class="card" aria-labelledby="v-rh"><h2 id="v-rh">Review</h2><p class="rv">{d.review}</p></section>
      {/if}
      {#if quotes.length}
        <section class="card" aria-labelledby="v-qh">
          <h2 id="v-qh">Quotes</h2>
          <ul class="quotes">
            {#each quotes as q (q.id)}<li><blockquote>{q.data.text}</blockquote>{#if q.data.where}<span class="muted small">{q.data.where}</span>{/if}</li>{/each}
          </ul>
        </section>
      {/if}
      {#if words.length}
        <section class="card" aria-labelledby="v-wh">
          <h2 id="v-wh">Words</h2>
          <ul class="checks">
            {#each words as w (w.id)}<li class="wd"><a href={`#study/languages/${w.data.lang}/words`}><span lang={w.data.lang}>{w.data.text}</span></a> <span class="muted small">{[w.data.reading, w.data.meaning].filter(Boolean).join(' · ')}</span></li>{/each}
          </ul>
        </section>
      {/if}
      <p class="wl"><a href={`#study/languages/${wordLang}/words/add/${id}`}>Save a {LANG_NAME[wordLang]} word from this</a></p>
      {#if memberLists.length}
        <section class="card" aria-labelledby="v-lh">
          <h2 id="v-lh">Collections</h2>
          <p class="tags">{#each memberLists as l (l.id)}<span class="tag soft">{l.data.name}</span>{/each}</p>
        </section>
      {/if}
      {#if ideas.length}
        <section class="card" aria-labelledby="v-ih">
          <h2 id="v-ih">Writing ideas</h2>
          <ul class="checks">
            {#each ideas as n (n.id)}<li><button class="linkbtn" onclick={() => (app.openRecordId = n.id)}>{String(n.data.text).split('\n')[0]!.slice(0, 80) || 'An idea'}</button></li>{/each}
          </ul>
        </section>
      {/if}
    </div>
  </div>
{:else}
  <div class="page">
    <aside class="side">
      <div class="cv"><LibraryCover data={d as any} /></div>
      <div class="pills">
        <input id="li-cover" class="sr" type="file" accept="image/*" onchange={pickCover} />
        <label class="btn sm" for="li-cover">{d.cover ? 'Change cover' : 'Add a cover'}</label>
        {#if d.cover}<button class="btn sm" onclick={removeCover}>Remove cover</button>{/if}
      </div>
      {#if coverBusy}<p class="muted small" role="status">Shrinking the picture…</p>{/if}
      {#if coverErr}<p class="err" role="alert">{coverErr}</p>{/if}
      <div class="pills" role="group" aria-label="Status">
        {#each STATUSES as s (s)}
          <button class="pill" aria-pressed={statusOf(rec) === s} onclick={() => setStatus(s)}>{statusLabel(kind, s)}</button>
        {/each}
      </div>
      <div class="stars" role="group" aria-label="Rating">
        {#each stars as n (n)}
          <button class="star" aria-label={`Rate ${n} of 5`} aria-pressed={d.rating === n} onclick={() => rate(n)}>{d.rating && n <= d.rating ? '★' : '☆'}</button>
        {/each}
      </div>
      <div class="pills">
        <button class="pill" aria-pressed={!!d.favourite} onclick={() => set({ favourite: !d.favourite }, 'Favourite')}>Favourite</button>
        <button class="pill" aria-pressed={!!d.again} onclick={() => set({ again: !d.again }, 'Again')}>Again</button>
      </div>
    </aside>

    <div class="main">
      <label class="sr" for="li-title">Title</label>
      <input id="li-title" class="h" type="text" maxlength="200" value={d.title} onchange={setTitle} />
      {#if err}<p class="err" role="alert">{err}</p>{/if}

      <div class="grid">
        <div class="f"><label for="li-creator">Creator</label><input id="li-creator" type="text" maxlength="200" value={d.creator ?? ''} onchange={text('creator', 200)} /></div>
        <div class="f"><label for="li-year">Year</label><input id="li-year" type="text" inputmode="numeric" maxlength="4" value={d.year ?? ''} onchange={setCount('year', 3000)} /></div>
        <div class="f"><label for="li-kind">Kind</label><input id="li-kind" type="text" maxlength="40" list="li-kinds" value={kindLabel(kind)} onchange={setKind} /><datalist id="li-kinds">{#each kindsInUse(allMedia) as k (k)}<option value={kindLabel(k)}></option>{/each}</datalist></div>
        <div class="f"><label for="li-where">Where</label><input id="li-where" type="text" maxlength="200" value={d.where ?? ''} onchange={text('where', 200)} /></div>
      </div>

      {#if counts}
        <section class="card prog" aria-label="Progress">
          <div class="grid">
            {#if kind === 'anime' || kind === 'tv' || d.season}
              <div class="f"><label for="li-season">Season</label><input id="li-season" type="text" inputmode="numeric" maxlength="4" value={d.season ?? ''} onchange={setCount('season', 1000)} /></div>
            {/if}
            <div class="f"><label for="li-cur">{labels.now}</label><input id="li-cur" type="text" inputmode="numeric" maxlength="7" value={d.current ?? ''} onchange={setCount('current', 1000000)} /></div>
            <div class="f"><label for="li-tot">{labels.total}</label><input id="li-tot" type="text" inputmode="numeric" maxlength="7" value={d.total ?? ''} onchange={setCount('total', 1000000)} /></div>
          </div>
          {#if canTick(unit)}<div><button class="btn sm" aria-label={`One more ${unitSingular(unit)}`} onclick={more}>+1</button></div>{/if}
        </section>
      {/if}

      <div class="grid">
        <div class="f"><label for="li-start">Started</label><input id="li-start" type="date" value={d.started ?? ''} onchange={setDate('started')} /></div>
        <div class="f"><label for="li-fin">Finished</label><input id="li-fin" type="date" value={d.finished ?? ''} onchange={setDate('finished')} /></div>
      </div>

      <div class="grid">
        <div class="f"><label for="li-tags">Tags</label><input id="li-tags" type="text" value={(d.tags ?? []).join(', ')} onchange={(e) => set({ tags: parseList(e.currentTarget.value) })} /></div>
        <div class="f"><label for="li-chars">Favourite characters</label><input id="li-chars" type="text" value={(d.characters ?? []).join(', ')} onchange={(e) => set({ characters: parseList(e.currentTarget.value, 40, 120) })} /></div>
        <div class="f"><label for="li-why">Recommended by</label><input id="li-why" type="text" maxlength="300" value={d.why ?? ''} onchange={text('why', 300)} /></div>
        <div class="f"><label for="li-link">Link</label><input id="li-link" type="text" maxlength="2000" value={d.link ?? ''} onchange={text('link', 2000)} />{#if link}<a class="small" href={link} target="_blank" rel="noopener noreferrer">Open the link</a>{/if}</div>
      </div>

      <div class="f"><label for="li-review">Review</label><textarea id="li-review" rows="7" maxlength="20000" bind:value={review} oninput={typed}></textarea></div>

      <section class="card" aria-labelledby="li-qh">
        <h2 id="li-qh">Quotes</h2>
        {#if quotes.length}
          <ul class="quotes">
            {#each quotes as q (q.id)}
              <li><blockquote>{q.data.text}</blockquote>{#if q.data.where}<span class="muted small">{q.data.where}</span>{/if}<button class="linkbtn" aria-label={`Remove quote: ${q.data.text.slice(0, 40)}`} onclick={() => removeQuote(q.id)}>Remove</button></li>
            {/each}
          </ul>
        {/if}
        <form onsubmit={addQuote} aria-label="Add a quote">
          <label for="li-q">A line to keep</label>
          <textarea id="li-q" rows="2" maxlength="2000" bind:value={qText}></textarea>
          <label for="li-qw">Where in it</label>
          <input id="li-qw" type="text" maxlength="100" bind:value={qWhere} />
          {#if qErr}<p class="err" role="alert">{qErr}</p>{/if}
          <div><button class="btn sm" type="submit">Add the quote</button></div>
        </form>
      </section>

      {#if lists.length}
        <section class="card" aria-labelledby="li-lh">
          <h2 id="li-lh">Collections</h2>
          <ul class="checks">
            {#each lists as l (l.id)}
              <li><label><input type="checkbox" checked={onLists.has(l.id)} onchange={(e) => toggleList(l.id, e.currentTarget.checked)} /> {l.data.name}</label></li>
            {/each}
          </ul>
        </section>
      {/if}

      <section class="card" aria-labelledby="li-ih">
        <h2 id="li-ih">Writing ideas</h2>
        {#if ideas.length}
          <ul class="checks">
            {#each ideas as n (n.id)}<li><button class="linkbtn" onclick={() => (app.openRecordId = n.id)}>{String(n.data.text).split('\n')[0]!.slice(0, 80) || 'An idea'}</button></li>{/each}
          </ul>
        {/if}
        <div><button class="btn sm" onclick={makeIdea}>Make a writing idea</button></div>
      </section>

      <div class="row">
        {#if confirmDel}
          <button class="btn danger" onclick={del}>Yes, move it to the recycle bin</button>
          <button class="btn" onclick={() => (confirmDel = false)}>Keep it</button>
        {:else}
          <button class="linkbtn" onclick={() => (confirmDel = true)}>Delete this…</button>
        {/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .bar { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 0.8rem; }
  .back { margin: 0; }
  .back a { display: inline-flex; align-items: center; min-height: 44px; }
  .page { display: grid; grid-template-columns: minmax(0, 14rem) minmax(0, 1fr); gap: 1.4rem; align-items: start; }
  @media (max-width: 760px) { .page { grid-template-columns: minmax(0, 1fr); } }
  .side { display: grid; gap: 0.8rem; justify-items: start; }
  .cv { width: 9rem; aspect-ratio: 2 / 3; }
  .main { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.9rem; min-width: 0; }
  .h { font-family: var(--display); font-size: clamp(1.6rem, 5vw, 2.2rem); }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: 0.7rem; }
  .f { display: grid; gap: 0.25rem; min-width: 0; align-content: start; }
  .pills { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .stars { display: flex; gap: 0.1rem; }
  .star { min-width: 44px; min-height: 44px; font-size: 1.6rem; line-height: 1; background: transparent; border: 0; color: var(--ink); cursor: pointer; border-radius: 0.4rem; }
  .star:focus-visible { outline: 3px solid var(--accent); outline-offset: 1px; }
  :global(#li-cover:focus-visible + label) { outline: var(--focus); }
  label.btn { display: inline-flex; align-items: center; }
  .prog { display: grid; gap: 0.7rem; }
  .card h2 { font-size: 1.3rem; margin: 0 0 0.5rem; }
  .card { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; min-width: 0; }
  .quotes { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.7rem; }
  .quotes li { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.15rem; justify-items: start; overflow-wrap: anywhere; }
  blockquote { margin: 0; padding-left: 0.8rem; border-left: 3px solid var(--accent); font-style: italic; overflow-wrap: anywhere; white-space: pre-wrap; }
  .checks { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.1rem; }
  .checks li { min-height: 44px; display: flex; align-items: center; }
  .checks label { display: flex; align-items: center; gap: 0.6rem; min-height: 44px; }
  .checks li.wd { flex-wrap: wrap; gap: 0.1rem 0.6rem; overflow-wrap: anywhere; }
  .wl { margin: 0.2rem 0; }
  .wl a { display: inline-flex; align-items: center; min-height: 44px; }
  .checks input { width: 1.25rem; height: 1.25rem; accent-color: var(--accent); }
  form { display: grid; gap: 0.4rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
  .err { margin: 0; font-weight: 600; color: var(--link); }
  .small { font-size: 0.9rem; }
  .vt { font-size: clamp(1.8rem, 5vw, 2.6rem); margin: 0; overflow-wrap: anywhere; }
  .by { margin: 0.2rem 0 0; overflow-wrap: anywhere; }
  .tags { display: flex; flex-wrap: wrap; gap: 0.45rem; margin: 0; }
  .tag { display: inline-flex; align-items: center; min-height: 2.2rem; padding: 0 0.85rem; border-radius: var(--r-ctl); background: var(--accent); color: var(--accent-ink); font-weight: 500; overflow-wrap: anywhere; }
  .tag.soft { background: transparent; color: var(--ink); border: 1px solid var(--muted); }
  .vprog { display: grid; gap: 0.4rem; }
  .bar2 { display: block; height: 0.4rem; border-radius: 1rem; background: var(--line); overflow: hidden; max-width: 28rem; }
  .bar2 i { display: block; height: 100%; background: var(--accent); }
  .facts { display: grid; grid-template-columns: minmax(7rem, max-content) minmax(0, 1fr); gap: 0.45rem 1.2rem; margin: 0; }
  .facts dt { color: var(--muted); }
  .facts dd { margin: 0; overflow-wrap: anywhere; }
  @media (max-width: 560px) { .facts { grid-template-columns: minmax(0, 1fr); gap: 0; } .facts dd { margin-bottom: 0.5rem; } }
  .rv { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.6; }
</style>
