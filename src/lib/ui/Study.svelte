<script lang="ts">
  import { app } from '../app.svelte';
  import { ORGS, TURN_LABEL, caseTitle, groupCases, lastContact, niceDate, parseDocLines, turnOf, whenText, type Turn } from '../core/study';
  import CaseView from './CaseView.svelte';

  let { sub = '' }: { sub?: string } = $props();
  type Row = { id: string; created_at: string; updated_at?: string; data: Record<string, any> };

  const caseId = $derived(sub.split('/')[0] ?? '');
  const cases = $derived.by(() => { app.tick; return app.store.list('case') as Row[]; });
  const notes = $derived.by(() => { app.tick; return app.store.list('casenote') as Row[]; });
  const groups = $derived(groupCases(cases));
  const lastOf = (id: string) => lastContact(notes.filter((n) => n.data.case === id));
  const GROUPS: { turn: Turn; title: string; hint: string; empty: string }[] = [
    { turn: 'me', title: 'My move', hint: 'things only I can do', empty: 'Nothing needs you right now.' },
    { turn: 'them', title: 'Waiting on them', hint: 'with the date to ask again', empty: 'Nothing is waiting on anyone.' },
    { turn: 'done', title: 'Resting', hint: 'done or closed, never deleted', empty: 'Nothing closed yet.' }
  ];

  // ---- starting a case: an organisation or a few words is enough ----
  let adding = $state(false);
  let org = $state('');
  let subject = $state('');
  let paste = $state('');
  let err = $state<string | null>(null);
  const pasted = $derived(parseDocLines(paste));
  function start(e: SubmitEvent) {
    e.preventDefault();
    const o = org.trim(), s = subject.trim();
    if (!o && !s) { err = 'Write the organisation, or a few words about it, first. You can add the rest later.'; return; }
    const docs = pasted.map((t) => ({ t, s: 'not' as const }));
    const rec = app.store.create('case', { org: o, subject: s, turn: 'me', ...(docs.length ? { docs } : {}) }, { label: 'Start case' });
    org = ''; subject = ''; paste = ''; err = null; adding = false;
    location.hash = `study/${rec.id}`;
  }
</script>

{#if caseId}
  <CaseView {caseId} />
{:else}
  <header class="head">
    <p class="eyebrow">Study</p>
    <h1>The Study</h1>
    <p class="muted lead">Administrative cases: what needs you, and what you are waiting on someone else for. Dates and document lists are the ones you type or paste from a letter or an official page. Inès never works them out.</p>
  </header>

  <div class="row">
    <button class="btn primary" onclick={() => { adding = !adding; err = null; }} aria-expanded={adding}>{adding ? 'Close' : 'Start a case'}</button>
  </div>

  {#if adding}
    <form class="card addform" onsubmit={start} aria-label="Start a case">
      <p class="muted small">Choose where it is with. This only fills in the organisation. Nothing else is assumed.</p>
      <div class="row" role="group" aria-label="Quick choice of organisation">
        {#each ORGS as o}<button type="button" class="pill" aria-pressed={org === o} onclick={() => (org = org === o ? '' : o)}>{o}</button>{/each}
      </div>
      <div class="grid">
        <div><label for="sc-org">Organisation</label><input id="sc-org" type="text" bind:value={org} maxlength="200" autocomplete="off" /></div>
        <div><label for="sc-sub">What is it about?</label><input id="sc-sub" type="text" bind:value={subject} maxlength="300" placeholder="A few words is enough" autocomplete="off" /></div>
      </div>
      <div>
        <label for="sc-docs">Documents to gather (optional): paste a list, one per line</label>
        <textarea id="sc-docs" rows="4" bind:value={paste} placeholder="Copy the list from the official page or from the letter you received"></textarea>
        {#if pasted.length}<p class="muted small">{pasted.length} {pasted.length === 1 ? 'line' : 'lines'} will become a checklist, all marked “Not yet”.</p>{/if}
      </div>
      {#if err}<p class="err" role="alert">{err}</p>{/if}
      <div class="row"><button class="btn primary" type="submit">Start the case</button><button class="btn" type="button" onclick={() => { adding = false; err = null; }}>Cancel</button></div>
    </form>
  {/if}

  {#if !cases.length && !adding}
    <section class="card empty">
      <h2>No cases yet</h2>
      <p>A case is one administrative procedure: the CAF, the MDPH, France Travail, the taxes, a bank. Start one with just a name. Each case keeps its next step, the date to ask again, the documents, the reference numbers and a short history, so you don’t have to reread every email.</p>
      <p class="muted small">It is also fine to leave this empty. Nothing here is required.</p>
    </section>
  {:else}
    <div class="groups">
      {#each GROUPS as g (g.turn)}
        {@const list = groups[g.turn]}
        <section class="group" aria-labelledby={`g-${g.turn}`}>
          <h2 id={`g-${g.turn}`}>{g.title} <span class="hint">{list.length} · {g.hint}</span></h2>
          {#each list as c (c.id)}
            {@const d = c.data}
            <a class="case" href={`#study/${c.id}`}>
              <span class="org">{d.org || 'No organisation'}{d.stage ? ` · ${d.stage}` : ''}</span>
              <span class="subj">{caseTitle(d)}</span>
              <span class="meta">
                {#if g.turn === 'me'}
                  {#if d.deadline}<span class="chip date">Deadline {niceDate(d.deadline)} · {whenText(d.deadline, app.todayIso)}</span>{/if}
                  {#if d.next}<span>Next: {d.next}{d.next_due ? ` (${whenText(d.next_due, app.todayIso)})` : ''}</span>{:else if !d.deadline}<span>No next step written yet</span>{/if}
                {:else if g.turn === 'them'}
                  {#if d.ask_again}<span class="chip date">{d.ask_again <= app.todayIso ? 'Time to ask again' : `Ask again ${niceDate(d.ask_again)} · ${whenText(d.ask_again, app.todayIso)}`}</span>{:else}<span class="chip">No date to ask again yet</span>{/if}
                  {#if lastOf(c.id)}<span>Last contact {niceDate(lastOf(c.id))}</span>{/if}
                {:else}
                  <span>{d.summary ? String(d.summary).split('\n')[0]!.slice(0, 110) : 'Resting, kept for reference'}</span>
                {/if}
              </span>
            </a>
          {:else}
            <p class="muted small">{g.empty}</p>
          {/each}
        </section>
      {/each}
    </div>
    <p class="muted small foot">Dates are only reminders you set. The Study shows on Today only what is due, and only deadlines in Recovery. Nothing here is ever postponed or changed for you.</p>
  {/if}
{/if}

<style>
  .head h1 { margin: 0.2rem 0 0.4rem; font-family: var(--display); font-weight: 400; font-size: clamp(2rem, 5vw, 3rem); line-height: 1.05; }
  .lead { max-width: 46rem; margin: 0 0 1.2rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; margin-bottom: 1rem; }
  .small { font-size: 0.85rem; }
  .err { color: var(--link); font-weight: 600; margin: 0.4rem 0; }
  label { display: block; margin-bottom: 0.3rem; }
  textarea { width: 100%; box-sizing: border-box; max-width: 100%; }
  .addform { display: grid; gap: 0.9rem; max-width: 52rem; margin-bottom: 1.4rem; }
  .addform .row { margin-bottom: 0; }
  .grid { display: grid; gap: 0.9rem; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); }
  .empty { max-width: 46rem; }
  .empty h2 { margin: 0 0 0.5rem; }
  .groups { display: grid; gap: 1.4rem; grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr)); align-items: start; }
  .group { display: grid; gap: 0.7rem; min-width: 0; }
  .group h2 { margin: 0; font-family: var(--display); font-weight: 400; font-size: 1.7rem; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.2rem 0.7rem; }
  .hint { font-family: var(--body); font-size: 0.85rem; color: var(--muted); }
  .case { display: grid; gap: 0.25rem; padding: 0.8rem 1rem; border-radius: var(--r-card); border: 1px solid var(--line); border-left: 6px solid var(--accent); background: var(--surface); color: var(--ink); text-decoration: none; min-height: 64px; min-width: 0; }
  .case:hover { border-color: var(--accent); }
  .org { font-size: 0.75rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); overflow-wrap: anywhere; }
  .subj { font-family: var(--display); font-size: 1.5rem; line-height: 1.15; overflow-wrap: anywhere; }
  .meta { display: flex; flex-wrap: wrap; gap: 0.3rem 0.6rem; align-items: center; font-size: 0.88rem; color: var(--muted); overflow-wrap: anywhere; }
  .chip { display: inline-block; font-size: 0.78rem; font-weight: 600; padding: 0.1rem 0.6rem; border-radius: 999px; border: 1px solid var(--muted); color: var(--muted); }
  .chip.date { border-color: var(--accent); color: var(--link); }
  .foot { margin-top: 1.4rem; max-width: 46rem; }
</style>
