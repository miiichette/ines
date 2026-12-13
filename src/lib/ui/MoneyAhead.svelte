<script lang="ts">
  import { app } from '../app.svelte';
  import { amountText, balanceNow, dayMonth, euros, forecast, monthKey, parseAmount, plusDays, recentlyDue, settleTxn, shiftMonth, upcoming, type Account, type Coming, type Recurring, type Txn } from '../core/money';
  import { niceDate } from '../core/study';
  import MoneyTabs from './MoneyTabs.svelte';

  type Row<T> = { id: string; created_at: string; updated_at?: string; data: T };
  const txns = $derived.by(() => { app.tick; return app.store.list('txn') as unknown as Row<Txn>[]; });
  const recs = $derived.by(() => { app.tick; return app.store.list('recurring') as unknown as Row<Recurring>[]; });
  const goals = $derived.by(() => { app.tick; return app.store.list('goal') as unknown as { data: { saved?: number } }[]; });
  const account = $derived.by(() => {
    app.tick;
    const all = app.store.list('account') as unknown as Row<Account>[];
    return all.slice().sort((a, b) => ((b.updated_at ?? b.created_at) > (a.updated_at ?? a.created_at) ? 1 : -1))[0] ?? null;
  });
  const balance = $derived(balanceNow(account, txns, app.todayIso));
  const aside = $derived(Math.round(goals.reduce((s, g) => s + (g.data.saved ?? 0), 0) * 100) / 100);

  type Horizon = 'month' | '30' | '90';
  let horizon = $state<Horizon>('month');
  const HORIZONS: [Horizon, string][] = [['month', 'This month'], ['30', '30 days'], ['90', '90 days']];
  const toIso = $derived(horizon === 'month' ? plusDays(`${shiftMonth(monthKey(app.todayIso), 1)}-01`, -1) : plusDays(app.todayIso, horizon === '30' ? 30 : 90));
  const items = $derived(upcoming(recs, txns, app.todayIso, toIso));
  const late = $derived(recentlyDue(recs, txns, app.todayIso));
  const f = $derived(forecast(balance ?? 0, items));
  const running = $derived(new Map(f.steps.map((s) => [`${s.id}-${s.date}`, s.running])));

  // ---- the balance she types ----
  let editing = $state(false);
  let balText = $state('');
  let balDate = $state(app.todayIso);
  let err = $state<string | null>(null);
  function startEdit() { balText = account ? amountText(account.data.balance) : ''; balDate = app.todayIso; editing = true; err = null; }
  function saveBalance(e: SubmitEvent) {
    e.preventDefault();
    const n = parseAmount(balText, true);
    if (n === null || n === undefined) { err = 'Balance: write an amount like 1 200,50. A minus sign is fine.'; return; }
    if (!balDate) { err = 'Choose the date.'; return; }
    try {
      if (account) app.store.update(account.id, { balance: n, as_of: balDate }, 'Set balance');
      else app.store.create('account', { balance: n, as_of: balDate }, { label: 'Set balance' });
      editing = false; err = null;
    } catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  }

  // ---- marking things ----
  function pay(i: Coming) {
    const r = recs.find((x) => x.id === i.id);
    if (!r) return;
    try { app.store.create('txn', settleTxn(r, i.date, app.todayIso) as unknown as Record<string, unknown>, { label: i.kind === 'in' ? 'Mark received' : 'Mark paid' }); app.toast(i.kind === 'in' ? `${i.label} marked received` : `${i.label} marked paid`, true); err = null; }
    catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  }
  function skip(i: Coming) {
    const r = recs.find((x) => x.id === i.id);
    if (!r) return;
    try { app.store.update(r.id, { skips: [...(r.data.skips ?? []), i.date].slice(-240) }, 'Skip once'); app.toast(`${i.label} skipped for ${dayMonth(i.date, app.todayIso)}`, true); err = null; }
    catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  }
  const sign = (k: string) => (k === 'in' ? '+' : '−');
</script>

<MoneyTabs current="ahead" />
{#if err}<p class="err" role="alert">{err}</p>{/if}

<section class="sec" aria-labelledby="ah-bal-h">
  {#if balance === null || editing}
    <h2 id="ah-bal-h">Where you are today</h2>
    <form class="card form" onsubmit={saveBalance} aria-label="Set your balance">
      <div class="two">
        <div class="f"><label for="ah-b">Balance (€)</label><input id="ah-b" type="text" inputmode="decimal" autocomplete="off" bind:value={balText} /></div>
        <div class="f"><label for="ah-d">As of</label><input id="ah-d" type="date" bind:value={balDate} /></div>
      </div>
      <div class="row"><button class="btn primary" type="submit">Save</button>{#if editing}<button class="btn" type="button" onclick={() => { editing = false; err = null; }}>Cancel</button>{/if}</div>
    </form>
  {:else}
    <h2 id="ah-bal-h">Balance today</h2>
    <p class="big" data-testid="balance">{euros(balance)}</p>
    <p class="muted small">Counted from {niceDate(account?.data.as_of)} <button class="linkbtn" onclick={startEdit}>Change</button></p>
  {/if}
</section>

<div class="chips" role="group" aria-label="How far ahead">
  {#each HORIZONS as [id, name] (id)}<button class="pill" aria-pressed={horizon === id} onclick={() => (horizon = id)}>{name}</button>{/each}
</div>

<section class="sec" aria-labelledby="ah-sum-h" data-testid="forecast">
  <h2 id="ah-sum-h">Until {niceDate(toIso)}</h2>
  {#if balance !== null}
    <dl class="rows">
      <div><dt>Essential bills coming</dt><dd>{euros(f.essentialOuts)}</dd></div>
      <div><dt>After the essentials</dt><dd data-testid="after-essentials">{euros(f.afterEssentials)}</dd></div>
      <div><dt>If everything expected arrives</dt><dd data-testid="after-all">{euros(f.afterAll)}</dd></div>
      {#if f.lowest}<div><dt>Lowest point</dt><dd>{euros(f.lowest.amount)} on {dayMonth(f.lowest.date, app.todayIso)}</dd></div>{/if}
      {#if f.belowZero}<div><dt>Below zero from</dt><dd>{niceDate(f.belowZero)}</dd></div>{/if}
      {#if goals.length}<div><dt>Set aside in goals</dt><dd>{euros(aside)}</dd></div>{/if}
    </dl>
  {:else}
    <dl class="rows">
      <div><dt>Coming in</dt><dd>{euros(f.ins)}</dd></div>
      <div><dt>Going out</dt><dd>{euros(f.outs)}</dd></div>
    </dl>
  {/if}
</section>

{#snippet row(i: Coming, showRun: boolean)}
  <li class="item">
    <div class="line">
      <div class="tx"><b>{i.label}</b><span class="muted small">{dayMonth(i.date, app.todayIso)}{i.essential ? ' · Essential' : ''}{showRun && balance !== null ? ` · then ${euros(running.get(`${i.id}-${i.date}`) ?? 0)}` : ''}</span></div>
      <span class="amt" class:in={i.kind === 'in'}>{sign(i.kind)} {euros(i.amount)}</span>
    </div>
    <div class="row">
      <button class="btn" onclick={() => pay(i)}>{i.kind === 'in' ? 'Received' : 'Paid'}</button>
      <button class="linkbtn" onclick={() => skip(i)}>Skip this one</button>
    </div>
  </li>
{/snippet}

{#if late.length}
  <section class="sec" aria-labelledby="ah-late-h">
    <h2 id="ah-late-h">Not marked yet</h2>
    <ul class="list" data-testid="late">{#each late as i (`${i.id}-${i.date}`)}{@render row(i, false)}{/each}</ul>
  </section>
{/if}

<section class="sec" aria-labelledby="ah-list-h">
  <h2 id="ah-list-h">Coming</h2>
  {#if items.length === 0}
    <p class="muted">{recs.length ? 'Nothing expected in this time.' : 'Nothing expected yet. Add your bills and income in Bills.'}</p>
  {:else}
    <ul class="list" data-testid="coming">{#each items as i (`${i.id}-${i.date}`)}{@render row(i, true)}{/each}</ul>
  {/if}
</section>

<style>
  .err { margin: 0 0 0.6rem; font-weight: 600; color: var(--link); }
  .sec { margin-bottom: 1.4rem; }
  .sec h2 { font-size: 1.4rem; margin: 0 0 0.5rem; }
  .big { font-family: var(--display); font-size: clamp(2rem, 7vw, 2.8rem); line-height: 1.1; margin: 0; white-space: nowrap; }
  .small { font-size: 0.9rem; }
  .form { display: grid; gap: 0.8rem; max-width: 36rem; }
  .f { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.25rem; min-width: 0; }
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr)); gap: 0.8rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 1.2rem; }
  .rows { margin: 0; display: grid; gap: 0.5rem; }
  .rows > div { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.2rem 1rem; align-items: baseline; border-bottom: 1px solid var(--line); padding-bottom: 0.4rem; }
  dt { overflow-wrap: anywhere; }
  dd { margin: 0; font-weight: 600; font-variant-numeric: tabular-nums; text-align: right; }
  .list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; }
  .item { border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); padding: 0.6rem 0.9rem; min-width: 0; display: grid; gap: 0.4rem; }
  .line { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.5rem 1rem; align-items: center; }
  .tx { display: grid; gap: 0.1rem; min-width: 0; overflow-wrap: anywhere; }
  .amt { font-variant-numeric: tabular-nums; white-space: nowrap; font-weight: 600; }
  .amt.in { color: var(--link); }
  @media (max-width: 480px) { .rows > div { grid-template-columns: minmax(0, 1fr); } dd { text-align: left; } }
</style>
