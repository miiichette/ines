<script lang="ts">
  import { app } from '../app.svelte';
  import { saveTextFile } from '../download';
  import {
    STARTER_IN, STARTER_OUT, amountText, categoryNames, dayMonth, euros, limitName, limitState, monthKey, monthLabel, monthTotals, monthsHistory, parseAmount,
    shiftMonth, shortMonth, txnCsv, txnsInMonth, type Kind, type Limit, type Txn
  } from '../core/money';
  import MoneyAdd from './MoneyAdd.svelte';
  import MoneyBar from './MoneyBar.svelte';
  import MoneyTabs from './MoneyTabs.svelte';

  let { adding = false, addingIncome = false }: { adding?: boolean; addingIncome?: boolean } = $props();
  type TRow = { id: string; created_at?: string; data: Txn };
  type LRow = { id: string; data: Limit };
  const txns = $derived.by(() => { app.tick; return app.store.list('txn') as unknown as TRow[]; });
  const recs = $derived.by(() => { app.tick; return app.store.list('recurring') as unknown as { data: { category?: string; kind: Kind } }[]; });
  const limits = $derived.by(() => { app.tick; return app.store.list('limit') as unknown as LRow[]; });

  let key = $state(monthKey(app.todayIso));
  const m = $derived(monthTotals(txns, key));
  const list = $derived(txnsInMonth(txns, key));
  const history = $derived.by(() => { const h = monthsHistory(txns, key, 6); while (h.length > 1 && h[0]!.in === 0 && h[0]!.out === 0) h.shift(); return h; });
  const maxOut = $derived(Math.max(1, ...history.map((h) => h.out)));
  const topCat = $derived(Math.max(1, ...m.byCategory.map((c) => c.amount)));
  const monthLimits = $derived(limits.filter((l) => (l.data.kind ?? 'month') === 'month'));
  const projectLimits = $derived(limits.filter((l) => l.data.kind === 'project'));
  const outCats = $derived(categoryNames(txns, recs, 'out', STARTER_OUT));
  const inCats = $derived(categoryNames(txns, recs, 'in', STARTER_IN));
  const isNow = $derived(key === monthKey(app.todayIso));

  let err = $state<string | null>(null);
  let openId = $state<string | null>(null);
  let confirmDel = $state<string | null>(null);
  function fail(x: unknown) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  function set(id: string, patch: Record<string, unknown>) { try { app.store.update(id, patch, null); err = null; } catch (x) { fail(x); } }
  function setAmount(t: TRow, e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const n = parseAmount(el.value);
    if (n === null || n === undefined || n <= 0) { err = 'Amount: write an amount like 12,50.'; el.value = amountText(t.data.amount); return; }
    set(t.id, { amount: n });
  }
  function setDate(t: TRow, e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    if (!el.value) { el.value = t.data.date; return; }
    if (el.value > app.todayIso) { err = 'That date has not come yet.'; el.value = t.data.date; return; }
    set(t.id, { date: el.value });
  }
  const setText = (t: TRow, field: string, max: number, e: Event) => set(t.id, { [field]: (e.currentTarget as HTMLInputElement).value.trim().slice(0, max) });
  function del(t: TRow) {
    app.store.remove(t.id);
    confirmDel = null; openId = null;
    app.toast('Moved to the recycle bin', true);
  }

  // ---- limits ----
  let addingLimit = $state(false);
  let lKind = $state<'month' | 'project'>('month');
  let lName = $state('');
  let lAmount = $state('');
  function addLimit(e: SubmitEvent) {
    e.preventDefault();
    const a = parseAmount(lAmount);
    if (a === null || a === undefined || a <= 0) { err = 'Limit: write an amount like 12,50.'; return; }
    if (lKind === 'project' && !lName.trim()) { err = 'Write the project name first.'; return; }
    try {
      app.store.create('limit', { kind: lKind, name: lName.trim().slice(0, 120), amount: a }, { label: 'Add limit' });
      lName = ''; lAmount = ''; addingLimit = false; err = null;
    } catch (x) { fail(x); }
  }
  let confirmLimit = $state<string | null>(null);
  function delLimit(l: LRow) { app.store.remove(l.id); confirmLimit = null; app.toast('Limit moved to the recycle bin', true); }
  function setLimitAmount(l: LRow, e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const n = parseAmount(el.value);
    if (n === null || n === undefined || n <= 0) { err = 'Limit: write an amount like 12,50.'; el.value = amountText(l.data.amount); return; }
    set(l.id, { amount: n });
  }
  const limitLine = (l: Limit, s: ReturnType<typeof limitState>) => `${euros(s.spent)} of ${euros(l.amount)} · ${s.over ? `${euros(-s.left)} over` : `${euros(s.left)} left`}`;

  function exportCsv() {
    saveTextFile(`ines-money-${app.todayIso}.csv`, '﻿' + txnCsv(txns), 'text/csv;charset=utf-8');
    app.toast('Spreadsheet downloaded. It is not encrypted, so keep it somewhere private.');
  }
</script>

<MoneyTabs current="month" />

<div class="top">
  <div class="nav">
    <button class="btn" aria-label="Previous month" onclick={() => (key = shiftMonth(key, -1))}>‹</button>
    <h2 aria-live="polite">{monthLabel(key)}</h2>
    <button class="btn" aria-label="Next month" onclick={() => (key = shiftMonth(key, 1))}>›</button>
    {#if !isNow}<button class="linkbtn" onclick={() => (key = monthKey(app.todayIso))}>This month</button>{/if}
  </div>
  <div class="row">
    <button class="btn primary" onclick={() => (location.hash = 'study/money/add')}>Add an expense</button>
    <button class="btn" onclick={() => (location.hash = 'study/money/add/in')}>Add income</button>
  </div>
</div>

{#if err}<p class="err" role="alert">{err}</p>{/if}

<p class="sum" data-testid="month-sum">
  <span><span class="k">In</span> <b>{euros(m.in)}</b></span>
  <span><span class="k">Out</span> <b>{euros(m.out)}</b></span>
  <span><span class="k">{m.net < 0 ? 'Short by' : 'Left over'}</span> <b>{euros(Math.abs(m.net))}</b></span>
</p>

{#if m.byCategory.length}
  <section class="sec" aria-labelledby="mm-cat-h">
    <h2 id="mm-cat-h">Where it went</h2>
    <ul class="bars" data-testid="where-it-went">
      {#each m.byCategory as c (c.name)}
        <li><span class="nm">{c.name}</span><span class="val">{euros(c.amount)}</span><span class="bar"><MoneyBar ratio={c.amount / topCat} /></span></li>
      {/each}
    </ul>
  </section>
{/if}

<section class="sec" aria-labelledby="mm-lim-h">
  <div class="shead"><h2 id="mm-lim-h">Limits</h2><button class="linkbtn" aria-expanded={addingLimit} onclick={() => (addingLimit = !addingLimit)}>{addingLimit ? 'Close' : 'Add a limit'}</button></div>
  {#if addingLimit}
    <form class="card form" onsubmit={addLimit} aria-label="Add a limit">
      <div class="chips" role="group" aria-label="Kind of limit">
        <button type="button" class="pill" aria-pressed={lKind === 'month'} onclick={() => (lKind = 'month')}>Each month</button>
        <button type="button" class="pill" aria-pressed={lKind === 'project'} onclick={() => (lKind = 'project')}>A project</button>
      </div>
      <div class="two">
        <div class="f"><label for="lim-n">{lKind === 'month' ? 'Category' : 'Project'}</label><input id="lim-n" type="text" maxlength="120" autocomplete="off" list="lim-cats" bind:value={lName} />{#if lKind === 'month'}<datalist id="lim-cats">{#each outCats as c (c)}<option value={c}></option>{/each}</datalist>{/if}</div>
        <div class="f"><label for="lim-a">Limit (€)</label><input id="lim-a" type="text" inputmode="decimal" autocomplete="off" bind:value={lAmount} /></div>
      </div>
      <div class="row"><button class="btn primary" type="submit">Add</button></div>
    </form>
  {/if}
  {#if monthLimits.length || projectLimits.length}
    <ul class="list" data-testid="limits">
      {#each [...monthLimits, ...projectLimits] as l (l.id)}
        {@const s = limitState(l.data, txns, key)}
        <li class="item">
          <div class="line stack">
            <div class="tx"><b>{limitName(l.data)}</b><span class="muted small">{(l.data.kind ?? 'month') === 'project' ? 'Project, all time' : 'Each month'}</span></div>
            <div class="acts"><span class="amt">{limitLine(l.data, s)}</span><button class="linkbtn" aria-expanded={openId === l.id} onclick={() => (openId = openId === l.id ? null : l.id)}>{openId === l.id ? 'Close' : 'Edit'}</button></div>
          </div>
          <span class="bar"><MoneyBar ratio={s.ratio} /></span>
          {#if openId === l.id}
            <div class="edit">
              <div class="f"><label for={`lim-ea-${l.id}`}>Limit (€)</label><input id={`lim-ea-${l.id}`} type="text" inputmode="decimal" autocomplete="off" value={amountText(l.data.amount)} onchange={(e) => setLimitAmount(l, e)} /></div>
              <div class="row">
                {#if confirmLimit === l.id}
                  <button class="btn danger" onclick={() => delLimit(l)}>Yes, move to the recycle bin</button>
                  <button class="btn" onclick={() => (confirmLimit = null)}>Keep</button>
                {:else}
                  <button class="linkbtn" onclick={() => (confirmLimit = l.id)}>Remove this limit…</button>
                {/if}
              </div>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>

<section class="sec" aria-labelledby="mm-list-h">
  <h2 id="mm-list-h">This month</h2>
  {#if list.length === 0}
    <p class="muted">Nothing recorded in {monthLabel(key)}.</p>
  {:else}
    <ul class="list" data-testid="txn-list">
      {#each list as t (t.id)}
        <li class="item">
          <div class="line">
            <div class="tx">
              <b>{t.data.label || t.data.category || (t.data.kind === 'in' ? 'Income' : 'Expense')}</b>
              <span class="muted small">{[dayMonth(t.data.date, app.todayIso), t.data.label ? t.data.category : '', t.data.project, t.data.bill ? 'From Bills' : ''].filter(Boolean).join(' · ')}</span>
            </div>
            <div class="acts"><span class="amt" class:in={t.data.kind === 'in'}>{t.data.kind === 'in' ? '+' : '−'} {euros(t.data.amount)}</span><button class="linkbtn" aria-expanded={openId === t.id} onclick={() => (openId = openId === t.id ? null : t.id)}>{openId === t.id ? 'Close' : 'Edit'}</button></div>
          </div>
          {#if openId === t.id}
            <div class="edit">
              <div class="two">
                <div class="f"><label for={`t-a-${t.id}`}>Amount (€)</label><input id={`t-a-${t.id}`} type="text" inputmode="decimal" autocomplete="off" value={amountText(t.data.amount)} onchange={(e) => setAmount(t, e)} /></div>
                <div class="f"><label for={`t-d-${t.id}`}>Date</label><input id={`t-d-${t.id}`} type="date" value={t.data.date} onchange={(e) => setDate(t, e)} /></div>
                <div class="f"><label for={`t-k-${t.id}`}>Kind</label><select id={`t-k-${t.id}`} value={t.data.kind} onchange={(e) => set(t.id, { kind: e.currentTarget.value })}><option value="out">Expense</option><option value="in">Income</option></select></div>
                <div class="f"><label for={`t-c-${t.id}`}>Category</label><input id={`t-c-${t.id}`} type="text" maxlength="60" autocomplete="off" list={`t-cl-${t.id}`} value={t.data.category ?? ''} onchange={(e) => setText(t, 'category', 60, e)} /><datalist id={`t-cl-${t.id}`}>{#each (t.data.kind === 'in' ? inCats : outCats) as c (c)}<option value={c}></option>{/each}</datalist></div>
              </div>
              <div class="f"><label for={`t-l-${t.id}`}>What was it?</label><input id={`t-l-${t.id}`} type="text" maxlength="200" autocomplete="off" value={t.data.label ?? ''} onchange={(e) => setText(t, 'label', 200, e)} /></div>
              <div class="f"><label for={`t-p-${t.id}`}>Project</label><input id={`t-p-${t.id}`} type="text" maxlength="120" autocomplete="off" value={t.data.project ?? ''} onchange={(e) => setText(t, 'project', 120, e)} /></div>
              <div class="f"><label for={`t-n-${t.id}`}>Note</label><textarea id={`t-n-${t.id}`} rows="2" maxlength="1000" value={t.data.note ?? ''} onchange={(e) => set(t.id, { note: e.currentTarget.value.slice(0, 1000) })}></textarea></div>
              <div class="row del">
                {#if confirmDel === t.id}
                  <button class="btn danger" onclick={() => del(t)}>Yes, move to the recycle bin</button>
                  <button class="btn" onclick={() => (confirmDel = null)}>Keep</button>
                {:else}
                  <button class="linkbtn" onclick={() => (confirmDel = t.id)}>Delete this record…</button>
                {/if}
              </div>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>

{#if txns.length}
  <section class="sec" aria-labelledby="mm-hist-h">
    <h2 id="mm-hist-h">Month by month</h2>
    <ul class="bars" data-testid="history">
      {#each history as h (h.key)}
        <li><span class="nm">{shortMonth(h.key)}{h.key.slice(0, 4) !== key.slice(0, 4) ? ` ${h.key.slice(0, 4)}` : ''}</span><span class="val">{euros(h.out)} out · {euros(h.in)} in</span><span class="bar"><MoneyBar ratio={h.out / maxOut} /></span></li>
      {/each}
    </ul>
    <div class="row"><button class="btn" onclick={exportCsv}>Download as a spreadsheet</button></div>
  </section>
{/if}

<MoneyAdd which="txn" open={adding} startKind={addingIncome ? 'in' : 'out'} />

<style>
  .top { display: grid; gap: 0.7rem; margin-bottom: 0.8rem; }
  .nav { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
  .nav h2 { font-size: 1.6rem; margin: 0; min-width: 0; overflow-wrap: anywhere; }
  .nav .btn { min-width: 44px; padding: 0 0.8rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .err { margin: 0 0 0.6rem; font-weight: 600; color: var(--link); }
  .sum { display: flex; flex-wrap: wrap; gap: 0.3rem 1.6rem; margin: 0 0 1.2rem; }
  .sum span { white-space: nowrap; }
  .sum b { font-family: var(--display); font-weight: 400; font-size: 1.5rem; margin-left: 0.3rem; }
  .k { color: var(--muted); }
  .sec { margin-bottom: 1.4rem; }
  .sec h2 { font-size: 1.4rem; margin: 0 0 0.5rem; }
  .shead { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.4rem 1rem; }
  .bars { list-style: none; margin: 0 0 0.8rem; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.7rem; }
  .bars li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.25rem 1rem; align-items: baseline; }
  .nm { overflow-wrap: anywhere; }
  .val { white-space: nowrap; font-variant-numeric: tabular-nums; text-align: right; }
  .bars .bar { grid-column: 1 / -1; }
  .list { list-style: none; margin: 0.6rem 0 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; }
  .item { border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); padding: 0.6rem 0.9rem; min-width: 0; display: grid; gap: 0.4rem; }
  .line { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.5rem 1rem; align-items: center; }
  .tx { display: grid; gap: 0.1rem; min-width: 0; overflow-wrap: anywhere; }
  .acts { display: flex; align-items: center; gap: 0.4rem; min-width: 0; }
  .amt { font-variant-numeric: tabular-nums; white-space: nowrap; font-weight: 600; }
  .amt.in { color: var(--link); }
  .small { font-size: 0.9rem; }
  .form { display: grid; gap: 0.8rem; margin-top: 0.6rem; max-width: 40rem; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .edit { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.8rem; margin-top: 0.4rem; min-width: 0; }
  .f { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.25rem; min-width: 0; }
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr)); gap: 0.8rem; }
  textarea { width: 100%; box-sizing: border-box; max-width: 100%; }
  .del :is(.btn, .linkbtn) { max-width: 100%; white-space: normal; text-align: left; overflow-wrap: anywhere; }
  @media (max-width: 480px) { .line.stack { grid-template-columns: minmax(0, 1fr); } .line.stack .acts { justify-content: space-between; } }
</style>
