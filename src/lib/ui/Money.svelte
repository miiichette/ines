<script lang="ts">
  import MoneyMonth from './MoneyMonth.svelte';
  import MoneyAhead from './MoneyAhead.svelte';
  import MoneyBills from './MoneyBills.svelte';
  import MoneyGoals from './MoneyGoals.svelte';

  let { sub = '' }: { sub?: string } = $props();
  const parts = $derived(sub.split('/'));
  const where = $derived(parts[0] ?? '');
  /** study/money/add[/in]: a window to add an expense or income. study/money/bills/add, study/money/goals/add[/debt]. */
  const second = $derived(parts[1] ?? '');
</script>

{#if where === 'ahead'}
  <MoneyAhead />
{:else if where === 'bills'}
  <MoneyBills adding={second === 'add'} />
{:else if where === 'goals'}
  <MoneyGoals adding={second === 'add'} addingDebt={second === 'add' && parts[2] === 'debt'} />
{:else}
  <MoneyMonth adding={where === 'add'} addingIncome={where === 'add' && second === 'in'} />
{/if}
