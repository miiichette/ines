<script lang="ts">
  import { untrack } from 'svelte';
  import { app } from '../app.svelte';
  import { dateFr } from '../core/library';
  import { BODIES, SIGNS, SIGN_GLYPH, aspectsBetween, buildChart, chartInput, degText, glyphOf, hasGlyph, lonFrom, offsetText, orbText, possessive, signOf, type ChartFields } from '../core/stars';
  import type { ChartResult } from '../core/sky';
  import { BODY_ABOUT, aspectLine, bigThree, chartPrompt, ordinal, placementLine } from '../core/astrology';
  import { copyText } from './clipboard';
  import { createSaver } from './saver';
  import { loadSky } from './skyLoader';
  import ChartFields_ from './ChartFields.svelte';
  import ChartWheel from './ChartWheel.svelte';

  let { id, editing = false }: { id: string; editing?: boolean } = $props();
  type Rec = { id: string; data: Record<string, any> };
  const rec = $derived.by(() => { app.tick; const r = app.store.get(id); return r && !r.deleted_at && r.type === 'chart' ? (r as unknown as Rec) : null; });
  const d = $derived(rec?.data ?? ({} as Record<string, any>));
  const person = $derived.by(() => { app.tick; const p = d.person ? app.store.get(d.person) : null; return p && !p.deleted_at && p.type === 'person' ? (p as unknown as Rec) : null; });
  const mineRec = $derived.by(() => { app.tick; return (app.store.list('chart') as unknown as Rec[]).find((c) => c.id !== id && c.data.mine) ?? null; });

  // ---- the sky: worked out in the browser each time, never stored ----
  let result = $state<ChartResult | null>(null);
  let mineResult = $state<ChartResult | null>(null);
  const inputKey = $derived(JSON.stringify(chartInput(d)));
  const mineKey = $derived(mineRec ? JSON.stringify(chartInput(mineRec.data)) : '');
  $effect(() => {
    const key = inputKey;
    let dead = false;
    if (!rec) return;
    loadSky().then((sky) => { if (!dead) result = sky.calculate(JSON.parse(key)); }).catch(() => { if (!dead) result = { ok: false, error: 'The sky calculation could not be loaded. Check your connection and reload.' }; });
    return () => { dead = true; };
  });
  $effect(() => {
    const key = mineKey;
    let dead = false;
    if (!key) { mineResult = null; return; }
    loadSky().then((sky) => { if (!dead) mineResult = sky.calculate(JSON.parse(key)); }).catch(() => { if (!dead) mineResult = null; });
    return () => { dead = true; };
  });
  const ok = $derived(result && result.ok ? result : null);
  const planets = $derived(ok ? ok.points.filter((p) => (BODIES as readonly string[]).includes(p.body)) : []);
  const between = $derived.by(() => {
    if (!ok || !mineResult || !mineResult.ok || d.mine) return [];
    const mineP = mineResult.points.filter((p) => (BODIES as readonly string[]).includes(p.body)).map((p) => ({ body: p.body, lon: p.lon }));
    return aspectsBetween(mineP, planets.map((p) => ({ body: p.body, lon: p.lon })));
  });
  const BETWEEN_MAX = 30;
  const big = $derived(ok ? bigThree(ok.points) : []);
  async function copyPrompt() {
    if (!ok) return;
    const done = await copyText(chartPrompt(ok.points, ok.aspects, ok.timeKnown, ok.hasAngles));
    app.toast(done ? 'Prompt copied. It has no name and no birth details.' : 'Could not copy. Select the text and press Ctrl or Cmd + C.');
  }

  // ---- saving ----
  let err = $state<string | null>(null);
  let confirmDel = $state(false);
  const { typed, committed, flushAll } = createSaver();
  $effect(() => () => flushAll());
  function set(patch: Record<string, unknown>) {
    if (!rec) return;
    try { app.store.update(id, patch, null); err = null; } catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  }
  const text = (key: string, max: number) => (v: string) => set({ [key]: v.slice(0, max) });

  // the birth details: kept in boxes while she edits, saved as soon as they are all valid
  const fieldsOf = (): ChartFields => ({
    name: d.name ?? '', person: d.person ?? '', mine: !!d.mine, born: d.born ?? '', time: d.time ?? '', tz: d.tz ?? 'Europe/Paris', place: d.place ?? '',
    coords: d.lat != null && d.lon != null ? `${String(d.lat).replace('.', ',')} ; ${String(d.lon).replace('.', ',')}` : ''
  });
  let f = $state<ChartFields>(untrack(() => fieldsOf()));
  function detailsChanged() {
    const r = buildChart(f);
    if (!r.ok) { err = r.error; return; }
    if (r.data.mine) for (const c of app.store.list('chart') as unknown as Rec[]) if (c.id !== id && c.data.mine) app.store.update(c.id, { mine: false }, null);
    set(r.data as unknown as Record<string, unknown>);
  }

  // ---- points typed by hand ----
  const manual = $derived<{ body: string; lon: number }[]>(Array.isArray(d.manual) ? d.manual : []);
  let mBody = $state('');
  let mSign = $state(0);
  let mDeg = $state('');
  let mMin = $state('');
  let mErr = $state<string | null>(null);
  const POINT_HINTS = ['Ascendant', 'Midheaven', 'Chiron', 'North Node', 'South Node', 'Lilith', 'Part of Fortune', 'Moon', 'Sun'];
  function addPoint(e: SubmitEvent) {
    e.preventDefault();
    const body = mBody.trim();
    const deg = Number(mDeg.replace(',', '.'));
    const min = mMin.trim() === '' ? 0 : Number(mMin.replace(',', '.'));
    if (!body) { mErr = 'Write the name of the point first.'; return; }
    if (!Number.isInteger(deg) || deg < 0 || deg > 29) { mErr = 'The degree is a whole number from 0 to 29.'; return; }
    if (!Number.isFinite(min) || min < 0 || min > 59) { mErr = 'The minutes are from 0 to 59.'; return; }
    const lon = lonFrom(mSign, deg, min);
    set({ manual: [...manual.filter((m) => m.body.toLowerCase() !== body.toLowerCase()), { body: body.slice(0, 40), lon }].slice(0, 30) });
    mBody = ''; mDeg = ''; mMin = ''; mErr = null;
  }
  const dropPoint = (b: string) => set({ manual: manual.filter((m) => m.body !== b) });

  function remove() {
    const name = d.name;
    flushAll();
    app.store.remove(id);
    confirmDel = false;
    app.toast(`${name} moved to the recycle bin`, true);
    location.hash = 'stars/charts';
  }
  function startEdit() { f = fieldsOf(); location.hash = `stars/chart/${id}/edit`; }
  function doneEditing() { flushAll(); confirmDel = false; location.hash = `stars/chart/${id}`; }

  const wheelLabel = $derived(ok ? `Chart wheel for ${d.name}. The table below lists every placement.` : 'Chart wheel');
  const bornLine = $derived([`Born ${dateFr(d.born)}`, d.time ? `at ${d.time}` : 'time not known', d.place].filter(Boolean).join(' · '));
</script>

<svelte:window onpagehide={flushAll} />

<div class="bar">
  <p class="back"><a href="#stars/charts">← Charts</a></p>
  {#if rec}
    {#if editing}<button class="btn primary" onclick={doneEditing}>Done</button>{:else}<button class="btn" onclick={startEdit}>Edit</button>{/if}
  {/if}
</div>

{#if !rec}
  <p class="muted">This chart is not here any more.</p>
{:else}
  {#if err}<p class="err" role="alert">{err}</p>{/if}

  {#if !editing}
    <header class="ch">
      <h1 class="vt">{d.name}{#if d.mine} <span class="tag">Mine</span>{/if}</h1>
      <p class="muted by">{bornLine}</p>
      {#if person}<p class="by"><a href={`#people/${person.id}`}>{person.data.name} in My People</a></p>{/if}
    </header>

    {#if !result}
      <p class="muted" role="status">Working it out…</p>
    {:else if !result.ok}
      <p class="err" role="alert">{result.error}</p>
    {:else if ok}
      <p class="muted small">Worked out for {dateFr(d.born)} {ok.utc.toISOString().slice(11, 16)} UTC ({d.tz.replace(/_/g, ' ')}, {offsetText(ok.offsetMin)}).</p>
      {#if !ok.timeKnown}<p class="note" role="status">The birth time is not known, so this is worked out for noon: the Moon’s place is approximate and there are no houses.</p>{/if}
      {#if ok.twice}<p class="note" role="status">That clock time happened twice that night. The first one was used.</p>{/if}
      {#if ok.timeKnown && !ok.hasAngles}<p class="note" role="status">Add the birthplace’s latitude and longitude for the Ascendant and the houses.</p>{/if}

      <details class="card fold">
        <summary>How to read this</summary>
        <ul class="how">
          <li><b>Planets</b> are the <i>what</i>: parts of you, such as your feelings (the Moon) or your drive (Mars).</li>
          <li><b>Signs</b> are the <i>how</i>: the style a planet shows up in.</li>
          <li><b>Houses</b> are the <i>where</i>: the part of life it plays out in. They need a birth time and place.</li>
          <li><b>Aspects</b> are how two planets get along: a conjunction blends them, a sextile supports, a square pulls against, a trine eases, an opposition balances.</li>
          <li>Start with the <b>Sun</b>, the <b>Moon</b> and the <b>Rising</b> sign. R means a planet seems to move backwards, traditionally read as turned inward. These are symbols for reflection, not predictions.</li>
        </ul>
      </details>

      <ChartWheel points={ok.points.map((p) => ({ body: p.body, lon: p.lon }))} asc={ok.asc} aspects={ok.aspects} label={wheelLabel} />

      {#if big.length}
        <section class="card" aria-labelledby="cp-big">
          <h2 id="cp-big">Start here</h2>
          <ul class="big">
            {#each big as b (b.body)}
              <li><span class="bhead"><span class="g" aria-hidden="true">{glyphOf(b.body)}</span> <b>{b.label} in {b.sign}</b> <span class="muted nw">{b.deg}</span></span><span>{b.text}</span></li>
            {/each}
          </ul>
        </section>
      {/if}

      <section class="card tbl" aria-labelledby="cp-pl">
        <h2 id="cp-pl">Placements</h2>
        <table>
          <thead><tr><th scope="col">Point</th><th scope="col">Sign</th><th scope="col">Degree</th>{#if ok.hasAngles}<th scope="col">House</th>{/if}</tr></thead>
          <tbody>
            {#each ok.points as p (p.body)}
              {@const t = degText(p.lon)}
              <tr>
                <th scope="row">{#if hasGlyph(p.body)}<span class="g" aria-hidden="true">{glyphOf(p.body)}</span> {/if}{p.body}{#if p.hand}<span class="hand muted">by hand</span>{/if}</th>
                <td class="nw"><span class="g sg" aria-hidden="true">{SIGN_GLYPH[t.sign]}</span> {SIGNS[t.sign]}</td>
                <td class="nw">{t.text}{#if p.retro} <abbr title="Moving backwards">R</abbr>{/if}</td>
                {#if ok.hasAngles}<td>{p.house ?? ''}</td>{/if}
              </tr>
            {/each}
          </tbody>
        </table>
        {#if ok.points.some((p) => p.retro)}<p class="muted small">R: moving backwards. Houses count whole signs from the Ascendant’s sign.</p>{:else if ok.hasAngles}<p class="muted small">Houses count whole signs from the Ascendant’s sign.</p>{/if}
      </section>

      <details class="card fold">
        <summary>What each placement means <span class="muted">({ok.points.length})</span></summary>
        <ul class="mean">
          {#each ok.points as p (p.body)}
            {@const t = degText(p.lon)}
            <li>
              <b><span class="g" aria-hidden="true">{glyphOf(p.body)}</span> {p.body} in {SIGNS[t.sign]}{p.house ? `, ${ordinal(p.house)} house` : ''}</b>
              {#if BODY_ABOUT[p.body]}<span class="muted small">{p.body}: {BODY_ABOUT[p.body]}.</span>{/if}
              <span>{placementLine(p.body, p.lon, p.house)}</span>
            </li>
          {/each}
        </ul>
      </details>

      {#if ok.aspects.length}
        <details class="card fold">
          <summary>Aspects <span class="muted">({ok.aspects.length})</span></summary>
          <ul class="alist">
            {#each ok.aspects as a (a.a + a.b)}
              <li><span class="g" aria-hidden="true">{glyphOf(a.a)}</span> {a.a} <b>{a.name.toLowerCase()}</b> <span class="g" aria-hidden="true">{glyphOf(a.b)}</span> {a.b} <span class="muted nw">{orbText(a.orb)}</span>{#if aspectLine(a.a, a.b, a.id)}<span class="mline muted small">{aspectLine(a.a, a.b, a.id)}</span>{/if}</li>
            {/each}
          </ul>
        </details>
      {/if}

      <div class="cprompt"><button class="btn" type="button" onclick={copyPrompt}>Copy a prompt for Claude</button></div>

      {#if between.length}
        <details class="card fold">
          <summary>Between your chart and {possessive(d.name)} <span class="muted">({between.length})</span></summary>
          <ul class="alist">
            {#each between.slice(0, BETWEEN_MAX) as a (a.a + a.b)}
              <li>Your <span class="g" aria-hidden="true">{glyphOf(a.a)}</span> {a.a} <b>{a.name.toLowerCase()}</b> {possessive(d.name)} <span class="g" aria-hidden="true">{glyphOf(a.b)}</span> {a.b} <span class="muted nw">{orbText(a.orb)}</span></li>
            {/each}
          </ul>
          {#if between.length > BETWEEN_MAX}<p class="muted small">Showing {BETWEEN_MAX} of {between.length}, the closest first.</p>{/if}
        </details>
      {/if}
    {/if}

    {#if d.notes?.trim()}<section class="card" aria-labelledby="cp-n"><h2 id="cp-n">Notes</h2><p class="pre">{d.notes}</p></section>{/if}
    {#if d.synastry?.trim()}<section class="card" aria-labelledby="cp-s"><h2 id="cp-s">Between us</h2><p class="pre">{d.synastry}</p></section>{/if}
  {:else}
    <h1 class="vt sm">{d.name}</h1>
    <section class="card" aria-label="Birth details">
      <ChartFields_ bind:f prefix="ce" onchange={detailsChanged} />
    </section>

    <section class="card" aria-labelledby="cp-hand">
      <h2 id="cp-hand">Points by hand</h2>
      {#if manual.length}
        <ul class="mlist">
          {#each manual as m (m.body)}
            {@const t = degText(m.lon)}
            <li><span class="nm">{m.body}</span> <span>{SIGNS[t.sign]} {t.text}</span> <button class="linkbtn" type="button" onclick={() => dropPoint(m.body)}>Remove<span class="sr"> {m.body}</span></button></li>
          {/each}
        </ul>
      {/if}
      {#if mErr}<p class="err" role="alert">{mErr}</p>{/if}
      <form class="madd" onsubmit={addPoint}>
        <div class="f"><label for="mp-b">Point</label><input id="mp-b" type="text" list="mp-hints" maxlength="40" autocomplete="off" bind:value={mBody} /></div>
        <div class="f"><label for="mp-s">Sign</label><select id="mp-s" bind:value={mSign}>{#each SIGNS as s, i (s)}<option value={i}>{s}</option>{/each}</select></div>
        <div class="f"><label for="mp-d">Degree</label><input id="mp-d" type="text" inputmode="numeric" maxlength="2" autocomplete="off" bind:value={mDeg} /></div>
        <div class="f"><label for="mp-m">Minutes</label><input id="mp-m" type="text" inputmode="numeric" maxlength="2" autocomplete="off" bind:value={mMin} /></div>
        <button class="btn" type="submit">Add</button>
      </form>
      <datalist id="mp-hints">{#each POINT_HINTS as h (h)}<option value={h}></option>{/each}</datalist>
    </section>

    <section class="card" aria-label="Notes">
      <div class="f"><label for="cp-nt">Notes</label><textarea id="cp-nt" rows="6" maxlength="8000" value={d.notes ?? ''} oninput={typed('notes', text('notes', 8000))} onchange={committed('notes', text('notes', 8000))}></textarea></div>
      {#if !d.mine}<div class="f"><label for="cp-sy">Between us</label><textarea id="cp-sy" rows="6" maxlength="8000" value={d.synastry ?? ''} oninput={typed('synastry', text('synastry', 8000))} onchange={committed('synastry', text('synastry', 8000))}></textarea></div>{/if}
    </section>

    <div class="del">
      {#if confirmDel}
        <p>Move {d.name}’s chart to the recycle bin?</p>
        <div class="row"><button class="btn danger" onclick={remove}>Yes, move it</button><button class="btn" onclick={() => (confirmDel = false)}>Keep it</button></div>
      {:else}
        <button class="linkbtn" onclick={() => (confirmDel = true)}>Delete this chart</button>
      {/if}
    </div>
  {/if}
{/if}

<style>
  .bar { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 0.8rem; }
  .back { margin: 0; }
  .back a { display: inline-flex; align-items: center; min-height: 44px; }
  .ch { display: grid; gap: 0.2rem; margin-bottom: 0.8rem; }
  .vt { font-size: clamp(1.6rem, 5vw, 2.4rem); margin: 0; overflow-wrap: anywhere; }
  .vt.sm { font-size: clamp(1.3rem, 4vw, 1.8rem); margin-bottom: 0.8rem; }
  .by { margin: 0; overflow-wrap: anywhere; }
  .small { font-size: 0.9rem; }
  .err { margin: 0 0 0.6rem; font-weight: 600; color: var(--link); }
  .note { margin: 0.2rem 0 0.8rem; max-width: 40rem; }
  .hand { margin-left: 0.5rem; font-size: 0.85rem; }
  .tag { display: inline-flex; align-items: center; min-height: 1.6rem; margin-left: 0.5rem; padding: 0 0.7rem; border-radius: var(--r-ctl); background: var(--accent); color: var(--accent-ink); font-size: 0.85rem; font-weight: 500; vertical-align: 0.15em; }
  .card { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.7rem; min-width: 0; max-width: 52rem; margin-top: 1rem; }
  .card h2 { font-size: 1.3rem; margin: 0; }
  .pre { white-space: pre-wrap; overflow-wrap: anywhere; margin: 0; }
  .f { display: grid; gap: 0.25rem; min-width: 0; align-content: start; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
  textarea { width: 100%; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 0.45rem 0.4rem; border-bottom: 1px solid var(--line); vertical-align: baseline; overflow-wrap: anywhere; }
  @media (max-width: 480px) { table { font-size: 0.95rem; } th, td { padding: 0.45rem 0.25rem; } .sg { display: none; } }
  thead th { font-size: 0.85rem; color: var(--muted); font-weight: 600; }
  tbody th { font-weight: 500; }
  .g { display: inline-block; min-width: 1.2em; text-align: center; }
  .nw { white-space: nowrap; }
  abbr { text-decoration: none; font-weight: 700; }
  .fold summary { cursor: pointer; font-weight: 600; min-height: 44px; display: flex; align-items: center; gap: 0.4rem; list-style: none; }
  .fold summary::-webkit-details-marker { display: none; }
  .fold summary::before { content: '▸'; display: inline-block; width: 1em; }
  .fold[open] summary::before { content: '▾'; }
  .alist { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.35rem; }
  .alist li { overflow-wrap: anywhere; }
  .mline { display: block; margin-top: 0.1rem; }
  .how, .big, .mean { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.7rem; }
  .big li, .mean li { overflow-wrap: anywhere; display: grid; gap: 0.15rem; min-width: 0; }
  .how li { overflow-wrap: anywhere; min-width: 0; line-height: 1.5; }
  .bhead { display: flex; flex-wrap: wrap; gap: 0.3rem; align-items: baseline; }
  .cprompt { margin-top: 1rem; max-width: 52rem; }
  .mlist { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.2rem; }
  .mlist li { display: flex; flex-wrap: wrap; align-items: center; gap: 0.2rem 0.8rem; }
  .nm { font-weight: 600; overflow-wrap: anywhere; }
  .madd { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.5rem), 1fr)); gap: 0.6rem; align-items: end; }
  .del { margin-top: 1rem; min-width: 0; }
</style>
