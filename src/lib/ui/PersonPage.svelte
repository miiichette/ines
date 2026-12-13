<script lang="ts">
  import { app } from '../app.svelte';
  import { dateFr } from '../core/library';
  import { KIND_LABEL, ageOn, birthdayText, countsFor, dayName, dayText, kindOfMoment, nextOccurrence, parseDay, timeline, upcomingDates, type GiftLike, type MomentKind, type MomentLike, type PersonLike } from '../core/people';
  import { CoverError, shrinkCover } from '../core/image';
  import { niceDate, whenText } from '../core/study';
  import { safeUrl } from '../core/writing';
  import PersonAvatar from './PersonAvatar.svelte';

  let { id, editing = false }: { id: string; editing?: boolean } = $props();

  type Row<T> = { id: string; created_at?: string; data: T & Record<string, any> };
  const rec = $derived.by(() => { app.tick; const r = app.store.get(id); return r && !r.deleted_at && r.type === 'person' ? (r as unknown as Row<PersonLike>) : null; });
  const d = $derived(rec?.data ?? ({} as Record<string, any>));
  const allMoments = $derived.by(() => { app.tick; return app.store.list('moment') as unknown as Row<MomentLike>[]; });
  const allGifts = $derived.by(() => { app.tick; return app.store.list('gift') as unknown as Row<GiftLike>[]; });
  const tl = $derived(timeline(id, allMoments, app.todayIso));
  const gifts = $derived(allGifts.filter((g) => g.data.person === id).sort((a, b) => Number(!!a.data.given) - Number(!!b.data.given)));
  const counts = $derived(countsFor(id, allMoments, allGifts));
  const hasTimeline = $derived(tl.coming.length + tl.before.length > 0);

  let err = $state<string | null>(null);
  function set(patch: Record<string, unknown>, label: string | null = null) {
    if (!rec) return;
    try { app.store.update(id, patch, label); err = null; } catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  }

  // ---- text is saved while she types, and at once when she leaves the box ----
  type Pending = { v: string; run: (v: string) => void; timer: ReturnType<typeof setTimeout> | null };
  const pend = new Map<string, Pending>();
  function flush(key: string) { const p = pend.get(key); if (!p) return; pend.delete(key); if (p.timer) clearTimeout(p.timer); p.run(p.v); }
  function flushAll() { for (const k of [...pend.keys()]) flush(k); }
  const valueOf = (e: Event) => (e.currentTarget as HTMLInputElement | HTMLTextAreaElement).value;
  function typed(key: string, run: (v: string) => void) {
    return (e: Event) => { const old = pend.get(key); if (old?.timer) clearTimeout(old.timer); pend.set(key, { v: valueOf(e), run, timer: setTimeout(() => flush(key), 700) }); };
  }
  function committed(key: string, run: (v: string) => void) {
    return (e: Event) => { const old = pend.get(key); if (old?.timer) clearTimeout(old.timer); pend.set(key, { v: valueOf(e), run, timer: null }); flush(key); };
  }
  $effect(() => () => flushAll());

  const FIELDS = [
    ['now', 'Right now', 1000], ['contact', 'How to reach them', 300], ['favourites', 'Favourite things', 1000], ['hobbies', 'Hobbies and interests', 1000],
    ['places', 'Places they would like to visit', 1000], ['wants', 'Things they want or need', 1000], ['notes', 'Notes', 20000]
  ] as const;
  const field = (name: string, max: number) => (v: string) => set({ [name]: v.slice(0, max) });

  function setName(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const v = el.value.trim();
    if (!v) { el.value = d.name; return; } // a name is never empty
    set({ name: v.slice(0, 120) });
  }
  function setBirthday(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    if (!el.value.trim()) { set({ birthday: null, birth_year: null }); return; }
    const b = parseDay(el.value);
    if (!b) { err = 'Write the birthday like 14/03 or 14/03/1992.'; el.value = dayText(d.birthday, d.birth_year); return; }
    set({ birthday: b.mmdd, birth_year: b.year });
    el.value = dayText(b.mmdd, b.year);
  }

  // ---- important dates ----
  let dLabel = $state('');
  let dDay = $state('');
  function addDate() {
    const label = dLabel.trim();
    if (!label) { err = 'Name the date first, for example “Moving day”.'; return; }
    const day = parseDay(dDay);
    if (!day) { err = 'Write the day like 14/03 or 14/03/1992.'; return; }
    set({ dates: [...(d.dates ?? []), { label: label.slice(0, 60), date: day.mmdd, year: day.year }] }, 'Add a date');
    dLabel = ''; dDay = '';
  }
  function removeDate(i: number) { set({ dates: (d.dates ?? []).filter((_: unknown, j: number) => j !== i) }, 'Remove a date'); }

  // ---- the photo, shrunk here before it is saved ----
  let photoErr = $state<string | null>(null);
  let photoBusy = $state(false);
  async function pickPhoto(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const f = el.files?.[0];
    el.value = '';
    if (!f) return;
    photoBusy = true;
    try { set({ photo: await shrinkCover(f) }, 'Change the photo'); photoErr = null; }
    catch (x) { photoErr = x instanceof CoverError ? x.message : 'That picture could not be used.'; }
    finally { photoBusy = false; }
  }
  function removePhoto() { set({ photo: null }, 'Remove the photo'); }

  // ---- the timeline ----
  let adding = $state(false);
  let mKind = $state<MomentKind>('update');
  let mDate = $state('');
  let mText = $state('');
  let mFollow = $state('');
  let mPhoto = $state<string | null>(null);
  let mErr = $state<string | null>(null);
  let mBusy = $state(false);
  function openAdding() { adding = true; mKind = 'update'; mDate = app.todayIso; mText = ''; mFollow = ''; mPhoto = null; mErr = null; setTimeout(() => document.getElementById('mo-text')?.focus(), 40); }
  async function pickMomentPhoto(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const f = el.files?.[0];
    el.value = '';
    if (!f) return;
    mBusy = true;
    try { mPhoto = await shrinkCover(f); mErr = null; } catch (x) { mErr = x instanceof CoverError ? x.message : 'That picture could not be used.'; }
    finally { mBusy = false; }
  }
  function addMoment(e: SubmitEvent) {
    e.preventDefault();
    const text = mText.trim();
    if (!text) { mErr = 'Write something first.'; return; }
    if (!mDate) { mErr = 'Choose the day first.'; return; }
    const data: Record<string, unknown> = { person: id, kind: mKind, date: mDate, text: text.slice(0, 2000) };
    if (mKind === 'memory' && mPhoto) data.photo = mPhoto;
    if (mKind !== 'memory' && mFollow) data.follow = mFollow;
    try {
      app.store.create('moment', data, { label: 'Add to the timeline' });
      adding = false;
      app.toast('Added to the timeline', true);
    } catch (x) { mErr = x instanceof Error ? x.message : 'This could not be added.'; }
  }
  function setMoment(mid: string, patch: Record<string, unknown>, label: string | null = null) {
    try { app.store.update(mid, patch, label); err = null; } catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  }
  function asked(mid: string) { setMoment(mid, { follow_done: true }, 'Mark as asked'); app.toast('Marked as asked', true); }
  function removeMoment(mid: string) { app.store.remove(mid); app.toast('Removed from the timeline', true); }

  // ---- gift ideas ----
  let gText = $state('');
  let gErr = $state<string | null>(null);
  function addGift(e: SubmitEvent) {
    e.preventDefault();
    const text = gText.trim();
    if (!text) { gErr = 'Write the idea first.'; return; }
    try { app.store.create('gift', { person: id, text: text.slice(0, 300) }, { label: 'Add a gift idea' }); gText = ''; gErr = null; }
    catch (x) { gErr = x instanceof Error ? x.message : 'This could not be added.'; }
  }
  function toggleGiven(gid: string, given: boolean) { try { app.store.update(gid, { given }, given ? 'Mark as given' : 'Mark as not given'); } catch { /* the record is gone */ } }
  function setGift(gid: string, patch: Record<string, unknown>) {
    try { app.store.update(gid, patch, null); gErr = null; } catch (x) { gErr = x instanceof Error ? x.message : 'This could not be saved.'; }
  }
  function removeGift(gid: string) { app.store.remove(gid); app.toast('Gift idea removed', true); }

  // ---- leaving and deleting ----
  let confirmDel = $state(false);
  function del() {
    const name = String(d.name ?? '').slice(0, 60); // read before the record goes, because the page has nothing to show after that
    app.store.remove(id);
    confirmDel = false;
    app.toast(`${name} moved to the recycle bin`, true);
    location.hash = 'people';
  }
  function startEdit() { location.hash = `people/${id}/edit`; }
  function doneEditing() { flushAll(); confirmDel = false; location.hash = `people/${id}`; }

  const soonText = $derived(rec && d.birthday ? birthdayText(d as PersonLike, app.todayIso) : '');
  const age = $derived(d.birthday && d.birth_year ? ageOn(d.birth_year, nextOccurrence(d.birthday, app.todayIso)) : null);
  const birthdaySoon = $derived(!!rec && !!d.birthday && upcomingDates([rec], app.todayIso, 30).some((x) => x.kind === 'birthday'));
  const facts = $derived(FIELDS.filter(([k]) => typeof d[k] === 'string' && d[k].trim()));
</script>

<svelte:window onpagehide={flushAll} />

{#snippet momentRow(m: Row<MomentLike>)}
  {@const kind = kindOfMoment(m.data)}
  <li class="mo" class:memory={kind === 'memory'}>
    {#if editing}
      <div class="medit">
        <div class="row">
          <label class="sr" for={`md-${m.id}`}>Day</label>
          <input id={`md-${m.id}`} type="date" value={m.data.date} onchange={(e) => { const v = e.currentTarget.value; if (v) setMoment(m.id, { date: v }); else e.currentTarget.value = m.data.date; }} />
          <span class="tag">{KIND_LABEL[kind]}</span>
        </div>
        <label class="sr" for={`mt-${m.id}`}>What happened</label>
        <textarea id={`mt-${m.id}`} rows="3" maxlength="2000" value={m.data.text} oninput={typed(`m:${m.id}`, (v) => { if (v.trim()) setMoment(m.id, { text: v.trim().slice(0, 2000) }); })} onchange={committed(`m:${m.id}`, (v) => { if (v.trim()) setMoment(m.id, { text: v.trim().slice(0, 2000) }); })}></textarea>
        {#if kind !== 'memory'}
          <div class="row">
            <label for={`mf-${m.id}`}>Ask about it on</label>
            <input id={`mf-${m.id}`} type="date" value={m.data.follow ?? ''} onchange={(e) => setMoment(m.id, { follow: e.currentTarget.value || null, follow_done: false })} />
            {#if m.data.follow}
              <label class="chk"><input type="checkbox" checked={!!m.data.follow_done} onchange={(e) => setMoment(m.id, { follow_done: e.currentTarget.checked })} /> Asked</label>
            {/if}
          </div>
        {/if}
        <div><button class="linkbtn" onclick={() => removeMoment(m.id)}>Remove from the timeline</button></div>
      </div>
    {:else}
      <div class="mhead"><time datetime={m.data.date}>{dateFr(m.data.date)}</time><span class="tag" class:soft={kind !== 'milestone'}>{KIND_LABEL[kind]}</span></div>
      <p class="mtext">{m.data.text}</p>
      {#if m.data.photo}<img class="polaroid" src={m.data.photo} alt={`Memory: ${m.data.text.slice(0, 80)}`} />{/if}
      {#if m.data.follow && !m.data.follow_done}
        <p class="follow"><span>Ask about it: {niceDate(m.data.follow)}{m.data.follow > app.todayIso ? ` · ${whenText(m.data.follow, app.todayIso)}` : ''}</span> <button class="btn sm" onclick={() => asked(m.id)}>Asked</button></p>
      {:else if m.data.follow}
        <p class="muted small">Asked</p>
      {/if}
    {/if}
  </li>
{/snippet}

<div class="bar">
  <p class="back"><a href="#people">← My People</a></p>
  {#if rec}
    {#if editing}<button class="btn primary" onclick={doneEditing}>Done</button>{:else}<button class="btn" onclick={startEdit}>Edit</button>{/if}
  {/if}
</div>

{#if !rec}
  <p class="muted">This person is not here any more.</p>
{:else}
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  <header class="ph">
    <PersonAvatar photo={d.photo} name={d.name} big />
    <div class="pn">
      <h1 class="vt">{d.name}</h1>
      {#if d.nickname}<p class="by muted">{d.nickname}</p>{/if}
      {#if d.birthday}
        <p class="bd">{dayName(d.birthday)}{d.birth_year ? ` ${d.birth_year}` : ''}{age !== null && !editing ? ` · turning ${age}` : ''}</p>
        {#if soonText && birthdaySoon}<p class="muted small">{soonText}</p>{/if}
      {/if}
    </div>
  </header>

  {#if editing}
    <section class="card form" aria-label="About them">
      <div class="two">
        <div class="f"><label for="pp-name">Name</label><input id="pp-name" type="text" maxlength="120" autocomplete="off" value={d.name} onchange={setName} /></div>
        <div class="f"><label for="pp-nick">Nickname</label><input id="pp-nick" type="text" maxlength="80" autocomplete="off" value={d.nickname ?? ''} onchange={(e) => set({ nickname: e.currentTarget.value.trim().slice(0, 80) })} /></div>
        <div class="f"><label for="pp-bday">Birthday</label><input id="pp-bday" type="text" inputmode="numeric" maxlength="10" placeholder="14/03/1992" autocomplete="off" value={dayText(d.birthday, d.birth_year)} onchange={setBirthday} /></div>
      </div>
      <div class="row">
        <input id="pp-photo" class="file" type="file" accept="image/*" onchange={pickPhoto} />
        <label class="btn" for="pp-photo">{photoBusy ? 'Working…' : d.photo ? 'Change the photo' : 'Choose a photo'}</label>
        {#if d.photo}<button class="linkbtn" onclick={removePhoto}>Remove the photo</button>{/if}
      </div>
      {#if photoErr}<p class="err" role="alert">{photoErr}</p>{/if}
      {#each FIELDS as [k, label, max] (k)}
        <div class="f">
          <label for={`pp-${k}`}>{label}</label>
          <textarea id={`pp-${k}`} rows={k === 'notes' ? 6 : k === 'contact' ? 2 : 3} maxlength={max} value={d[k] ?? ''} oninput={typed(`p:${k}`, field(k, max))} onchange={committed(`p:${k}`, field(k, max))}></textarea>
        </div>
      {/each}
    </section>

    <section class="card" aria-labelledby="pp-dates">
      <h2 id="pp-dates">Other dates</h2>
      {#if d.dates?.length}
        <ul class="plain">
          {#each d.dates as x, i (i)}
            <li class="row"><span class="grow"><b>{x.label}</b> · {dayName(x.date)}{x.year ? ` ${x.year}` : ''}</span><button class="linkbtn" aria-label={`Remove ${x.label}`} onclick={() => removeDate(i)}>Remove</button></li>
          {/each}
        </ul>
      {/if}
      <div class="two">
        <div class="f"><label for="pp-dl">Name</label><input id="pp-dl" type="text" maxlength="60" autocomplete="off" bind:value={dLabel} /></div>
        <div class="f"><label for="pp-dd">Day</label><input id="pp-dd" type="text" inputmode="numeric" maxlength="10" placeholder="14/03" autocomplete="off" bind:value={dDay} /></div>
      </div>
      <div><button class="btn" onclick={addDate}>Add the date</button></div>
    </section>
  {:else}
    {#if facts.length || d.dates?.length}
      <section class="card" aria-label="About them">
        <dl class="facts">
          {#each facts as [k, label] (k)}<dt>{label}</dt><dd class="pre">{d[k]}</dd>{/each}
          {#if d.dates?.length}
            <dt>Other dates</dt>
            <dd>{#each d.dates as x, i (i)}<span class="dl">{x.label}: {dayName(x.date)}{x.year ? ` ${x.year}` : ''}</span>{/each}</dd>
          {/if}
        </dl>
      </section>
    {/if}
  {/if}

  <section class="card tl" aria-labelledby="pp-tl">
    <div class="shead"><h2 id="pp-tl">Timeline</h2>{#if !adding}<button class="btn sm" onclick={openAdding}>Add to the timeline</button>{/if}</div>
    {#if adding}
      <form class="addm" onsubmit={addMoment}>
        <div class="pills" role="group" aria-label="Kind">
          {#each Object.keys(KIND_LABEL) as k (k)}
            <button type="button" class="pill" aria-pressed={mKind === k} onclick={() => (mKind = k as MomentKind)}>{KIND_LABEL[k as MomentKind]}</button>
          {/each}
        </div>
        <div class="f"><label for="mo-date">Day</label><input id="mo-date" type="date" bind:value={mDate} /></div>
        <div class="f"><label for="mo-text">What happened</label><textarea id="mo-text" rows="3" maxlength="2000" bind:value={mText}></textarea></div>
        {#if mKind !== 'memory'}
          <div class="f"><label for="mo-follow">Ask about it on</label><input id="mo-follow" type="date" bind:value={mFollow} /></div>
        {:else}
          <div class="row">
            <input id="mo-photo" class="file" type="file" accept="image/*" onchange={pickMomentPhoto} />
            <label class="btn" for="mo-photo">{mBusy ? 'Working…' : mPhoto ? 'Change the photo' : 'Add a photo'}</label>
            {#if mPhoto}<img class="thumb" src={mPhoto} alt="" /><button type="button" class="linkbtn" onclick={() => (mPhoto = null)}>Remove</button>{/if}
          </div>
        {/if}
        {#if mErr}<p class="err" role="alert">{mErr}</p>{/if}
        <div class="row"><button class="btn primary" type="submit">Add</button><button type="button" class="btn" onclick={() => (adding = false)}>Cancel</button></div>
      </form>
    {/if}
    {#if hasTimeline}
      {#if tl.coming.length}
        <h3>Ahead</h3>
        <ul class="moments" data-testid="timeline-ahead">{#each tl.coming as m (m.id)}{@render momentRow(m)}{/each}</ul>
        {#if tl.before.length}<h3>Earlier</h3>{/if}
      {/if}
      {#if tl.before.length}<ul class="moments" data-testid="timeline-before">{#each tl.before as m (m.id)}{@render momentRow(m)}{/each}</ul>{/if}
    {:else if !adding}
      <p class="muted">Nothing yet.</p>
    {/if}
  </section>

  <section class="card" aria-labelledby="pp-gifts">
    <div class="shead"><h2 id="pp-gifts">Gift ideas</h2>{#if birthdaySoon && soonText}<span class="muted small">{soonText}</span>{/if}</div>
    {#if gifts.length}
      <ul class="plain gifts">
        {#each gifts as g (g.id)}
          <li class="gift">
            {#if editing}
              <div class="gedit">
                <label class="sr" for={`gt-${g.id}`}>Idea</label>
                <input id={`gt-${g.id}`} type="text" maxlength="300" value={g.data.text} onchange={(e) => { const v = e.currentTarget.value.trim(); if (v) setGift(g.id, { text: v.slice(0, 300) }); else e.currentTarget.value = g.data.text; }} />
                <label class="sr" for={`gl-${g.id}`}>Link</label>
                <input id={`gl-${g.id}`} type="text" maxlength="2000" placeholder="Link" value={g.data.link ?? ''} onchange={(e) => setGift(g.id, { link: e.currentTarget.value.trim().slice(0, 2000) })} />
                <button class="linkbtn" aria-label={`Remove: ${g.data.text.slice(0, 40)}`} onclick={() => removeGift(g.id)}>Remove</button>
              </div>
            {:else}
              <label class="chk"><input type="checkbox" checked={!!g.data.given} onchange={(e) => toggleGiven(g.id, e.currentTarget.checked)} /> <span class="gt" class:given={g.data.given}>{g.data.text}</span></label>
              {#if safeUrl(g.data.link)}<a class="small" href={safeUrl(g.data.link)!} target="_blank" rel="noopener noreferrer">Link</a>{/if}
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    <form class="addg" onsubmit={addGift}>
      <label class="sr" for="pp-gnew">New gift idea</label>
      <input id="pp-gnew" type="text" maxlength="300" placeholder="An idea" autocomplete="off" bind:value={gText} />
      <button class="btn" type="submit">Add</button>
    </form>
    {#if gErr}<p class="err" role="alert">{gErr}</p>{/if}
  </section>

  {#if editing}
    <div class="row del">
      {#if confirmDel}
        <button class="btn danger" onclick={del}>Yes, move to the recycle bin{counts.moments || counts.gifts ? ` with ${[counts.moments ? `${counts.moments} moment${counts.moments === 1 ? '' : 's'}` : '', counts.gifts ? `${counts.gifts} gift idea${counts.gifts === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ')}` : ''}</button>
        <button class="btn" onclick={() => (confirmDel = false)}>Keep</button>
      {:else}
        <button class="linkbtn" onclick={() => (confirmDel = true)}>Delete {d.name}…</button>
      {/if}
    </div>
  {/if}
{/if}

<style>
  .bar { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 0.8rem; }
  .back { margin: 0; }
  .back a { display: inline-flex; align-items: center; min-height: 44px; }
  .ph { display: flex; gap: 1.2rem; align-items: center; margin-bottom: 1.1rem; }
  .pn { display: grid; gap: 0.15rem; min-width: 0; }
  .vt { font-size: clamp(1.8rem, 5vw, 2.6rem); margin: 0; overflow-wrap: anywhere; }
  .by { margin: 0; overflow-wrap: anywhere; }
  .bd { margin: 0.2rem 0 0; }
  .small { font-size: 0.9rem; }
  .card { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; min-width: 0; margin-bottom: 1rem; }
  .card h2 { font-size: 1.35rem; margin: 0; }
  .card h3 { font-size: 1rem; margin: 0.4rem 0 0; color: var(--muted); font-weight: 600; }
  .shead { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.4rem 1rem; }
  .f { display: grid; gap: 0.25rem; min-width: 0; align-content: start; }
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap: 0.7rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
  .grow { flex: 1 1 10rem; min-width: 0; overflow-wrap: anywhere; }
  .err { margin: 0; font-weight: 600; color: var(--link); }
  .facts { display: grid; grid-template-columns: minmax(7rem, max-content) minmax(0, 1fr); gap: 0.5rem 1.2rem; margin: 0; }
  .facts dt { color: var(--muted); }
  .facts dd { margin: 0; overflow-wrap: anywhere; }
  .pre { white-space: pre-wrap; }
  .dl { display: block; }
  @media (max-width: 560px) { .facts { grid-template-columns: minmax(0, 1fr); gap: 0.1rem; } .facts dd { margin-bottom: 0.5rem; } }
  .plain { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.3rem; }
  .moments { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.9rem; }
  .mo { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.3rem; padding-left: 0.9rem; border-left: 3px solid var(--line); min-width: 0; }
  .mo.memory { border-left-color: var(--accent); }
  .mhead { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
  .mtext { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
  .tag { display: inline-flex; align-items: center; min-height: 1.7rem; padding: 0 0.7rem; border-radius: var(--r-ctl); background: var(--accent); color: var(--accent-ink); font-size: 0.85rem; font-weight: 500; }
  .tag.soft { background: transparent; color: var(--ink); border: 1px solid var(--muted); }
  .polaroid { width: min(100%, 13rem); height: auto; background: #f4efe4; padding: 0.5rem 0.5rem 1.6rem; border-radius: 3px; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35); justify-self: start; }
  .thumb { width: 3.4rem; height: 3.4rem; object-fit: cover; border-radius: 4px; }
  .follow { margin: 0; display: flex; flex-wrap: wrap; gap: 0.4rem 0.8rem; align-items: center; }
  .medit { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; }
  .addm { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; }
  .addg { display: grid; gap: 0.6rem; grid-template-columns: minmax(0, 1fr) auto; align-items: center; }
  .pills { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .gift { min-height: 44px; display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem 0.9rem; }
  .gedit { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap: 0.5rem; width: 100%; align-items: center; }
  .chk { display: inline-flex; align-items: center; gap: 0.6rem; min-height: 44px; }
  .chk input { width: 1.25rem; height: 1.25rem; accent-color: var(--accent); }
  .gt { overflow-wrap: anywhere; }
  .gt.given { text-decoration: line-through; color: var(--muted); }
  .file { position: absolute; width: 1px; height: 1px; opacity: 0; overflow: hidden; }
  .file:focus-visible + label { outline: var(--focus); }
  label.btn { display: inline-flex; align-items: center; }
  .del { margin-top: 0.5rem; min-width: 0; }
  .del :is(.btn, .linkbtn) { max-width: 100%; white-space: normal; text-align: left; overflow-wrap: anywhere; }
  textarea { width: 100%; }
</style>
