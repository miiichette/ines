<script lang="ts">
  import { app } from '../app.svelte';
  import { birthdayText, byName, dayName, followUps, matches, parseDay, upcomingDates, type GiftLike, type MomentLike, type PersonLike } from '../core/people';
  import { whenText } from '../core/study';
  import { backdropClose } from './dialog';
  import PersonAvatar from './PersonAvatar.svelte';
  import PersonPage from './PersonPage.svelte';

  let { sub = '' }: { sub?: string } = $props();
  const parts = $derived(sub.split('/'));
  const where = $derived(parts[0] ?? '');

  type Row<T> = { id: string; created_at?: string; data: T & Record<string, any> };
  const people = $derived.by(() => { app.tick; return byName(app.store.list('person') as unknown as Row<PersonLike>[]); });
  const moments = $derived.by(() => { app.tick; return app.store.list('moment') as unknown as Row<MomentLike>[]; });
  const gifts = $derived.by(() => { app.tick; return app.store.list('gift') as unknown as Row<GiftLike>[]; });

  let q = $state('');
  const shown = $derived(people.filter((p) => matches(p.data, q)));
  const soonAll = $derived(upcomingDates(people, app.todayIso, 30));
  const asksAll = $derived(followUps(people, moments, app.todayIso));
  const SHOW = 6;
  /** The dates first, then the days she chose to ask; six lines at most, the rest only counted. */
  const soon = $derived(soonAll.slice(0, SHOW));
  const asks = $derived(asksAll.slice(0, Math.max(0, SHOW - soon.length)));
  const hidden = $derived(soonAll.length + asksAll.length - soon.length - asks.length);
  const ideasFor = (id: string) => gifts.filter((g) => g.data.person === id && !g.data.given).length;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  // ---- adding someone: a small window of its own, like the Library ----
  let dlg = $state<HTMLDialogElement | null>(null);
  let name = $state('');
  let bday = $state('');
  let err = $state<string | null>(null);
  $effect(() => {
    if (!dlg) return;
    if (where === 'add' && !dlg.open) { dlg.showModal(); setTimeout(() => document.getElementById('ppl-name')?.focus(), 40); }
    else if (where !== 'add' && dlg.open) dlg.close();
  });
  function openAdd() { err = null; location.hash = 'people/add'; }
  function onAddClosed() { err = null; name = ''; bday = ''; if (where === 'add') location.hash = 'people'; }
  function add(e: SubmitEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) { err = 'Write a name first.'; return; }
    const data: Record<string, unknown> = { name: n.slice(0, 120) };
    if (bday.trim()) {
      const b = parseDay(bday);
      if (!b) { err = 'Write the birthday like 14/03 or 14/03/1992.'; return; }
      data.birthday = b.mmdd;
      if (b.year) data.birth_year = b.year;
    }
    try {
      const rec = app.store.create('person', data, { label: 'Add someone' });
      name = ''; bday = '';
      location.hash = `people/${rec.id}/edit`; // the page replaces this window, so it is not closed by hand
    } catch (x) { err = x instanceof Error ? x.message : 'This could not be added.'; }
  }
</script>

{#if where && where !== 'add'}
  {#key where}<PersonPage id={where} editing={parts[1] === 'edit'} />{/key}
{:else}
  <header class="head">
    <h1>My People</h1>
    <button class="btn primary" onclick={openAdd}>Add someone</button>
  </header>

  {#if people.length === 0}
    <p class="muted empty">No one here yet.</p>
  {:else}
    {#if soonAll.length || asksAll.length}
      <section class="card soon" aria-labelledby="ppl-soon">
        <h2 id="ppl-soon">Coming up</h2>
        <ul>
          {#each soon as s (s.key)}
            {@const n = s.kind === 'birthday' ? ideasFor(s.personId) : 0}
            <li><a href={`#people/${s.personId}`}><b>{s.name}</b><span class="muted small">{s.label} {whenText(s.date, app.todayIso)}{s.kind === 'birthday' && s.age !== null ? ` · turns ${s.age}` : ''}{n ? ` · ${plural(n, 'gift idea', 'gift ideas')}` : ''}</span></a></li>
          {/each}
          {#each asks as f (f.key)}
            <li><a href={`#people/${f.personId}`}><b>{f.name}</b><span class="muted small">Ask about: {f.text.replace(/\s+/g, ' ').slice(0, 80)}{f.date === app.todayIso ? '' : ` · ${whenText(f.date, app.todayIso)}`}</span></a></li>
          {/each}
        </ul>
        {#if hidden > 0}<p class="muted small">and {hidden} more</p>{/if}
      </section>
    {/if}

    {#if people.length > 5}
      <div class="f search"><label class="sr" for="ppl-q">Search My People</label><input id="ppl-q" type="search" placeholder="Search" autocomplete="off" bind:value={q} /></div>
    {/if}

    {#if shown.length}
      <ul class="grid" data-testid="people-list">
        {#each shown as p (p.id)}
          <li>
            <a class="pcard" href={`#people/${p.id}`}>
              <PersonAvatar photo={p.data.photo} name={p.data.name} />
              <span class="pt">
                <b>{p.data.name}</b>
                {#if p.data.nickname}<span class="muted small">{p.data.nickname}</span>{/if}
                {#if p.data.birthday}<span class="muted small">{birthdayText(p.data, app.todayIso)}</span>{/if}
              </span>
            </a>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="muted empty">Nobody matches.</p>
    {/if}
  {/if}

  <dialog bind:this={dlg} aria-labelledby="ppl-add-h" use:backdropClose onclose={onAddClosed}>
    <form class="dlg" onsubmit={add}>
      <div class="dhead sticky-head"><h2 id="ppl-add-h">Add someone</h2><button type="button" class="btn" onclick={() => dlg?.close()}>Close</button></div>
      <div class="f"><label for="ppl-name">Name</label><input id="ppl-name" type="text" maxlength="120" autocomplete="off" bind:value={name} /></div>
      <div class="f"><label for="ppl-bday">Birthday</label><input id="ppl-bday" type="text" inputmode="numeric" maxlength="10" placeholder="14/03/1992" autocomplete="off" bind:value={bday} /></div>
      {#if err}<p class="err" role="alert">{err}</p>{/if}
      <div><button class="btn primary" type="submit">Add</button></div>
    </form>
  </dialog>
{/if}

<style>
  .head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.4rem 1.2rem; margin-bottom: 1rem; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.2rem); margin: 0.2rem 0; }
  .empty { margin: 1.2rem 0; }
  .soon { margin-bottom: 1.2rem; display: grid; gap: 0.5rem; }
  .soon h2 { font-size: 1.4rem; margin: 0; }
  .soon ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.2rem; }
  .soon a { display: grid; gap: 0.05rem; min-height: 44px; align-content: center; color: inherit; text-decoration: none; overflow-wrap: anywhere; }
  .soon a:focus-visible, .pcard:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; border-radius: 0.3rem; }
  .search { margin-bottom: 1rem; }
  .f { display: grid; gap: 0.25rem; min-width: 0; }
  .grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr)); gap: 0.8rem; }
  .grid li { display: grid; }
  .pcard { box-sizing: border-box; display: flex; align-items: center; gap: 0.8rem; min-height: 5rem; padding: 0.8rem 1rem; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); color: inherit; text-decoration: none; }
  .pcard:hover { border-color: var(--accent); }
  .pt { display: grid; min-width: 0; overflow-wrap: anywhere; }
  .dlg { display: grid; gap: 0.8rem; padding: 1.4rem; }
  .dhead { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
  .dhead h2 { font-size: 1.6rem; margin: 0; }
  .err { margin: 0; font-weight: 600; color: var(--link); }
  .small { font-size: 0.9rem; }
</style>
