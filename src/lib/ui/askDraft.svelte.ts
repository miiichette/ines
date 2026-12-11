// What the owner has filled in on the "Ask Claude" tab, kept in memory only, per project. Switching tabs does not lose it; a full reload
// does, and nothing is written to the browser's storage, because the box can hold pasted passages of her writing.
import { DEFAULT_INCLUDE, type AskInclude, type AskKind } from '../core/ask';

export interface AskDraft {
  kind: AskKind;
  person: string;
  /** undefined: not chosen yet, so use the arc the story has reached. '' means "the whole story, no limit". */
  upTo: string | undefined;
  text: string;
  include: AskInclude;
}

const drafts = new Map<string, AskDraft>();

export function draftFor(projectId: string): AskDraft {
  const have = drafts.get(projectId);
  if (have) return have;
  const fresh = $state<AskDraft>({ kind: 'know', person: '', upTo: undefined, text: '', include: { ...DEFAULT_INCLUDE } });
  drafts.set(projectId, fresh);
  return fresh;
}
