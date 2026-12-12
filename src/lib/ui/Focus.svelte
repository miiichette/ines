<script lang="ts">
  import { tick as afterRender } from 'svelte';
  import { backdropClose } from './dialog';
  import StuckPanel from './StuckPanel.svelte';
  import { focus } from './focusState.svelte';
  import { leftWords } from '../core/focus';

  let dlg: HTMLDialogElement;
  $effect(() => {
    if (focus.open && !dlg.open) { dlg.showModal(); void afterRender().then(() => dlg.querySelector<HTMLElement>('[data-primary]')?.focus()); }
    else if (!focus.open && dlg.open) dlg.close();
  });

  const step = $derived(focus.stepIndex);
  const eyebrow = $derived(step != null ? `Now · step ${step + 1} of ${focus.steps.length}` : 'Now');
  const playLabel = $derived(focus.running ? 'Pause' : focus.started ? 'Resume' : 'Start');
  const fresh = $derived(!!focus.run && focus.run.spentMs === 0 && !focus.started);
  const lengthLine = $derived(`${focus.totalMin} min${fresh && focus.guessed ? ', a starting guess' : fresh && focus.learned ? ', your usual time' : ''}`);
  const f = $derived(focus.finished);
</script>

<dialog bind:this={dlg} class="focusdlg" aria-labelledby="fo-h" use:backdropClose onclose={() => focus.hide()}>
  <div class="f">
    <div class="top sticky-head">
      <h2 id="fo-h">Focus</h2>
      <button class="btn" onclick={() => focus.hide()}>Close</button>
    </div>

    {#if f}
      <section class="stack" aria-label="Finished">
        <p class="eyebrow">Done</p>
        <h3 class="what">{f.text}</h3>
        {#if f.took}<p class="muted">It took about {f.took} min. Inès keeps that only to learn your own usual times.</p>{/if}
        {#if f.repeatNote}<p class="muted">{f.repeatNote}</p>{/if}
        {#if f.next}
          <p>Next: <b>{f.next.text}</b></p>
          <div class="row"><button class="btn primary" data-primary onclick={() => focus.startNext()}>Start the next step</button><button class="btn" onclick={() => focus.dismissFinished()}>Not now</button></div>
        {:else if f.askTask}
          <p>No steps left to do. Is the whole task done?</p>
          <div class="row"><button class="btn primary" data-primary onclick={() => focus.finishTask()}>Mark the task done</button><button class="btn" onclick={() => focus.dismissFinished()}>Not yet</button></div>
        {:else}
          <div class="row"><button class="btn primary" data-primary onclick={() => focus.dismissFinished()}>Close</button></div>
        {/if}
      </section>
    {:else if focus.run && focus.task}
      {#if focus.stuck}
        <StuckPanel id={focus.run.taskId} closeLabel="Back to the timer" onclose={() => focus.closeStuck()} onresolved={() => focus.resolvedElsewhere()} />
      {:else}
        <section class="stack mid" aria-label="Countdown">
          <p class="eyebrow">{eyebrow}</p>
          <h3 class="what">{focus.what}</h3>
          {#if step != null}<p class="muted">From “{focus.task.data.title}”</p>{/if}
          <p class="muted">{lengthLine}</p>
          <div class="big" role="timer" aria-live="off" aria-label={leftWords(focus.left)} class:up={focus.up}>{focus.clock}</div>
          <div class="bar" aria-hidden="true"><i style="width:{focus.progress}%"></i></div>
          <div class="row center">
            {#if !focus.up}<button class="btn primary" data-primary onclick={() => focus.playPause()}>{playLabel}</button>{/if}
            <button class="btn" class:primary={focus.up} data-primary={focus.up ? '' : undefined} onclick={() => focus.plusTen()}>Add 10 min</button>
            <button class="btn" onclick={() => focus.done()}>Done</button>
          </div>
          <p class="muted small" role="status">{focus.note}</p>
          <label class="snd"><input type="checkbox" checked={focus.sound} onchange={(e) => focus.setSound(e.currentTarget.checked)} /> Chime when time’s up</label>
          <div class="row center">
            <button class="btn" onclick={() => focus.openStuck()}>I’m stuck</button>
            <button class="linkbtn" onclick={() => focus.stop()}>Stop without saving</button>
          </div>
        </section>
      {/if}
    {:else}
      <p class="muted">Nothing is being timed.</p>
    {/if}
  </div>
</dialog>

{#if focus.run && focus.task && !focus.open}
  <button class="fpill" onclick={() => focus.show()} aria-label={`Back to your focus: ${focus.what}, ${leftWords(focus.left)}${focus.running ? '' : ', paused'}`}>
    <span class="dot" class:on={focus.running} aria-hidden="true"></span>
    <span class="t" aria-hidden="true">{focus.clock}</span>
    <span class="w" aria-hidden="true">{focus.what}</span>
  </button>
{/if}

<style>
  .f { padding: 1.4rem; display: grid; gap: 0.9rem; align-content: start; }
  .top { display: flex; justify-content: space-between; align-items: center; gap: 0.8rem; }
  .stack { display: grid; gap: 0.7rem; }
  .mid { text-align: center; justify-items: center; }
  .what { font-size: 1.7rem; line-height: 1.15; overflow-wrap: anywhere; max-width: 100%; }
  .eyebrow { margin: 0; font-size: 0.8rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
  .big { font-family: var(--display); font-size: clamp(3.6rem, 16vw, 6rem); line-height: 1; font-variant-numeric: tabular-nums; }
  .big.up { color: var(--muted); }
  .bar { width: 100%; height: 10px; border-radius: 999px; background: var(--line); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--accent); }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; }
  .center { justify-content: center; align-items: center; }
  .small { font-size: 0.85rem; min-height: 1.3em; margin: 0; }
  .snd { display: flex; align-items: center; justify-content: center; gap: 0.5rem; min-height: 44px; font-size: 0.95rem; cursor: pointer; }
  .snd input { width: 1.2rem; height: 1.2rem; accent-color: var(--accent); }
  .linkbtn { background: none; border: 0; color: var(--link); text-decoration: underline; text-underline-offset: 3px; min-height: 44px; padding: 0 0.6rem; }

  .fpill {
    position: fixed; left: max(1rem, env(safe-area-inset-left)); bottom: calc(1rem + env(safe-area-inset-bottom)); z-index: 45;
    display: inline-flex; align-items: center; gap: 0.5rem; max-width: min(18rem, calc(100vw - 11.5rem)); min-height: 48px; padding: 0 1rem;
    border-radius: 999px; border: 1px solid var(--line); background: var(--surface); color: var(--ink); box-shadow: 0 8px 28px rgba(0, 0, 0, 0.35);
  }
  .fpill .t { font-variant-numeric: tabular-nums; font-weight: 600; }
  .fpill .w { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; color: var(--muted); }
  .dot { width: 0.6rem; height: 0.6rem; border-radius: 50%; border: 2px solid var(--muted); flex: none; }
  .dot.on { background: var(--accent); border-color: var(--accent); }
</style>
