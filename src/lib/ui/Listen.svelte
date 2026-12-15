<script lang="ts">
  import { LANG_TAG, pickVoice, type Lang } from '../core/lang';

  let { text, lang }: { text: string; lang: Lang } = $props();
  let voice = $state<SpeechSynthesisVoice | null>(null);

  // the button exists only when this device says it has a voice for the language
  $effect(() => {
    if (typeof speechSynthesis === 'undefined') return;
    const find = () => { voice = pickVoice(speechSynthesis.getVoices(), lang); };
    find();
    speechSynthesis.addEventListener?.('voiceschanged', find);
    return () => speechSynthesis.removeEventListener?.('voiceschanged', find);
  });
  function say() {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = LANG_TAG[lang];
    if (voice) u.voice = voice;
    speechSynthesis.speak(u);
  }
</script>

{#if voice}<button type="button" class="linkbtn" onclick={say} aria-label={`Listen to ${text}`}>Listen</button>{/if}
