<script lang="ts">
  import { app } from '../app.svelte';
  import { dateFr } from '../core/library';
  import { CARD_NAMES, READING_SPREADS, cardsLine, parseCards, readingLabel, type CardLike } from '../core/stars';
  import { createSaver } from './saver';

  let { id, editing = false }: { id: string; editing?: boolean } = $props();
  type Rec = { id: string; data: Record<string, any> };
  const rec = $derived.by(() => { app.tick; const r = app.store.get(id); return r && !r.deleted_at && r.type === 'reading' ? (r as unknown as Rec) : null; });
  const d = $derived(rec?.data ?? ({} as Record<string, any>));
  const cards = $derived<CardLike[]>(Array.isArray(d.cards) ? d.cards : []);

  let err = $state<string | null>(null);
  let confirmDel = $state(false);
  let newCard = $state('');
  const saver = createSaver();
  const { typed, committed, flushAll } = saver;
  $effect(() => () => flushAll());

  function set(patch: Record<string, unknown>) {
    if (!rec) return;
    try { app.store.update(id, patch, null); err = null; } catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  }
  const text = (key: string, max: number) => (v: string) => set({ [key]: v.slice(0, max) });
  const setCards = (next: CardLike[]) => set({ cards: next });
  function editCard(i: number, patch: Partial<CardLike>) {
    setCards(cards.map((c, k) => {
      if (k !== i) return c;
      const m: CardLike = { ...c, ...patch };
      if (!m.pos) delete m.pos;
      if (!m.reversed) delete m.reversed;
      return m;
    }));
  }
  function nameChanged(i: number, e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const v = el.value.trim();
    if (!v) { el.value = cards[i]?.name ?? ''; return; } // a card always has a name
    editCard(i, { name: v.slice(0, 80) });
  }
  function move(i: number, by: -1 | 1) {
    const j = i + by;
    if (j < 0 || j >= cards.length) return;
    const next = cards.slice();
    [next[i], next[j]] = [next[j]!, next[i]!];
    setCards(next);
  }
  const dropCard = (i: number) => setCards(cards.filter((_, k) => k !== i));
  function addCards(e: SubmitEvent) {
    e.preventDefault();
    const more = parseCards(newCard);
    if (!more.length) return;
    setCards([...cards, ...more].slice(0, 40));
    newCard = '';
  }
  function setDate(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    if (!el.value) { el.value = d.date; return; }
    set({ date: el.value });
  }
  function remove() {
    const name = readingLabel(d);
    flushAll();
    app.store.remove(id);
    confirmDel = false;
    app.toast(`“${name.slice(0, 50)}” moved to the recycle bin`, true);
    location.hash = 'stars';
  }
  function startEdit() { location.hash = `stars/reading/${id}/edit`; }
  function doneEditing() { flushAll(); confirmDel = false; location.hash = `stars/reading/${id}`; }
</script>

<svelte:window onpagehide={flushAll} />

<div class="bar">
  <p class="back"><a href="#stars">← Readings</a></p>
  {#if rec}
    {#if editing}<button class="btn primary" onclick={doneEditing}>Done</button>{:else}<button class="btn" onclick={startEdit}>Edit</button>{/if}
  {/if}
</div>

{#if !rec}
  <p class="muted">This reading is not here any more.</p>
{:else}
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  {#if !editing}
    <header class="rh">
      <time class="muted" datetime={d.date}>{dateFr(d.date)}</time>
      <h1 class="vt">{readingLabel(d)}</h1>
      {#if d.spread || d.deck}<p class="muted by">{[d.spread, d.deck].filter(Boolean).join(' · ')}</p>{/if}
    </header>
    {#if cards.length}
      <ol class="cards" aria-label="Cards">
        {#each cards as c, i (i)}
          <li><span class="n" aria-hidden="true">{i + 1}</span><span class="cn"><b>{c.name}</b>{#if c.reversed} <span class="muted">reversed</span>{/if}{#if c.pos} <span class="muted">· {c.pos}</span>{/if}</span></li>
        {/each}
      </ol>
    {/if}
    {#if d.text?.trim()}<section class="card" aria-labelledby="rp-t"><h2 id="rp-t">Reading</h2><p class="pre">{d.text}</p></section>{/if}
    {#if d.after?.trim()}<section class="card" aria-labelledby="rp-a"><h2 id="rp-a">Afterwards</h2><p class="pre">{d.after}</p></section>{/if}
  {:else}
    <h1 class="vt sm">{readingLabel(d)}</h1>
    <section class="card" aria-label="The reading">
      <div class="two">
        <div class="f"><label for="re-d">Day</label><input id="re-d" type="date" value={d.date} onchange={setDate} /></div>
        <div class="f"><label for="re-s">Spread</label><input id="re-s" type="text" list="re-spreads" maxlength="80" autocomplete="off" value={d.spread ?? ''} oninput={typed('spread', text('spread', 80))} onchange={committed('spread', text('spread', 80))} /></div>
        <div class="f"><label for="re-k">Deck</label><input id="re-k" type="text" maxlength="80" autocomplete="off" value={d.deck ?? ''} oninput={typed('deck', text('deck', 80))} onchange={committed('deck', text('deck', 80))} /></div>
      </div>
      <datalist id="re-spreads">{#each READING_SPREADS as s (s)}<option value={s}></option>{/each}</datalist>
      <div class="f"><label for="re-q">Question</label><input id="re-q" type="text" maxlength="500" autocomplete="off" value={d.question ?? ''} oninput={typed('question', text('question', 500))} onchange={committed('question', text('question', 500))} /></div>
    </section>

    <section class="card" aria-labelledby="re-cards">
      <h2 id="re-cards">Cards</h2>
      {#if cards.length}
        <ol class="cedit">
          {#each cards as c, i (i)}
            <li>
              <span class="n" aria-hidden="true">{i + 1}</span>
              <div class="cfields">
                <div class="f"><label class="sr" for={`rc-n-${i}`}>Card {i + 1}</label><input id={`rc-n-${i}`} type="text" list="re-names" maxlength="80" autocomplete="off" value={c.name} onchange={(e) => nameChanged(i, e)} /></div>
                <div class="prow">
                  <div class="f"><label class="sr" for={`rc-p-${i}`}>Position of card {i + 1}</label><input id={`rc-p-${i}`} type="text" placeholder="Position" maxlength="80" autocomplete="off" value={c.pos ?? ''} onchange={(e) => editCard(i, { pos: e.currentTarget.value.trim().slice(0, 80) })} /></div>
                  <button class="linkbtn" type="button" onclick={() => dropCard(i)}>Remove<span class="sr"> {c.name}</span></button>
                </div>
                <div class="crow">
                  <label class="chk"><input type="checkbox" checked={!!c.reversed} onchange={(e) => editCard(i, { reversed: e.currentTarget.checked || undefined })} /> Reversed</label>
                  <button class="btn sm" type="button" aria-label={`Move ${c.name} up`} disabled={i === 0} onclick={() => move(i, -1)}>↑</button>
                  <button class="btn sm" type="button" aria-label={`Move ${c.name} down`} disabled={i === cards.length - 1} onclick={() => move(i, 1)}>↓</button>
                </div>
              </div>
            </li>
          {/each}
        </ol>
      {/if}
      <form class="addc" onsubmit={addCards}>
        <div class="f"><label for="re-add">Add cards</label><input id="re-add" type="text" list="re-names" maxlength="2000" autocomplete="off" bind:value={newCard} /></div>
        <button class="btn" type="submit">Add</button>
      </form>
      <datalist id="re-names">{#each CARD_NAMES as n (n)}<option value={n}></option>{/each}</datalist>
    </section>

    <section class="card" aria-label="Words">
      <div class="f"><label for="re-t">Reading</label><textarea id="re-t" rows="8" maxlength="8000" value={d.text ?? ''} oninput={typed('text', text('text', 8000))} onchange={committed('text', text('text', 8000))}></textarea></div>
      <div class="f"><label for="re-a">Afterwards</label><textarea id="re-a" rows="4" maxlength="4000" value={d.after ?? ''} oninput={typed('after', text('after', 4000))} onchange={committed('after', text('after', 4000))}></textarea></div>
    </section>

    <div class="del">
      {#if confirmDel}
        <p>Move this reading to the recycle bin?</p>
        <div class="row"><button class="btn danger" onclick={remove}>Yes, move it</button><button class="btn" onclick={() => (confirmDel = false)}>Keep it</button></div>
      {:else}
        <button class="linkbtn" onclick={() => (confirmDel = true)}>Delete this reading</button>
      {/if}
    </div>
  {/if}
{/if}

<style>
  .bar { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 0.8rem; }
  .back { margin: 0; }
  .back a { display: inline-flex; align-items: center; min-height: 44px; }
  .rh { display: grid; gap: 0.2rem; margin-bottom: 1rem; }
  .vt { font-size: clamp(1.6rem, 5vw, 2.4rem); margin: 0; overflow-wrap: anywhere; }
  .vt.sm { font-size: clamp(1.3rem, 4vw, 1.8rem); margin-bottom: 0.8rem; }
  .by { margin: 0; overflow-wrap: anywhere; }
  .err { margin: 0 0 0.6rem; font-weight: 600; color: var(--link); }
  .cards { list-style: none; margin: 0 0 1rem; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.4rem; max-width: 40rem; }
  .cards li { display: grid; grid-template-columns: 2rem minmax(0, 1fr); gap: 0.6rem; align-items: baseline; }
  .n { display: inline-flex; align-items: center; justify-content: center; width: 1.7rem; height: 1.7rem; border-radius: 999px; border: 1px solid var(--muted); font-size: 0.85rem; color: var(--muted); }
  .cn { overflow-wrap: anywhere; }
  .card { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.7rem; min-width: 0; max-width: 52rem; margin-bottom: 1rem; }
  .card h2 { font-size: 1.3rem; margin: 0; }
  .pre { white-space: pre-wrap; overflow-wrap: anywhere; margin: 0; }
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap: 0.7rem; }
  .f { display: grid; gap: 0.25rem; min-width: 0; align-content: start; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
  textarea { width: 100%; }
  .cedit { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.9rem; }
  .cedit li { display: grid; grid-template-columns: 2rem minmax(0, 1fr); gap: 0.6rem; align-items: start; }
  .cedit .n { margin-top: 0.6rem; }
  .cfields { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.4rem; min-width: 0; }
  .prow { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.5rem; align-items: center; }
  .crow { display: flex; flex-wrap: wrap; align-items: center; gap: 0.2rem 0.6rem; }
  .sm { min-height: 44px; min-width: 44px; padding: 0 0.7rem; }
  .chk { display: inline-flex; align-items: center; gap: 0.6rem; min-height: 44px; }
  .chk input { width: 1.25rem; height: 1.25rem; accent-color: var(--accent); }
  .addc { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.6rem; align-items: end; }
  .del { margin-top: 0.5rem; min-width: 0; }
</style>
