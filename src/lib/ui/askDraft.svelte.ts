// What the owner has filled in on the "Ask Claude" tab, kept in memory only, per project. Switching tabs does not lose it; a full reload
// does, and nothing is written to the browser's storage, because the box can hold pasted passages of her writing.
import { DEFAULT_INCLUDE, type AskInclude, type AskKind } from '../core/ask';
import { DEFAULT_SCENE_INCLUDE, type SceneInclude, type SceneKind } from '../core/askscene';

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

export interface SceneDraft {
  scene: string;
  kind: SceneKind;
  /** undefined: not chosen yet, so use the arc the story has reached. '' means "no limit". */
  upTo: string | undefined;
  text: string;
  include: SceneInclude;
}
const sceneDrafts = new Map<string, SceneDraft>();
export function sceneDraftFor(projectId: string): SceneDraft {
  const have = sceneDrafts.get(projectId);
  if (have) return have;
  const fresh = $state<SceneDraft>({ scene: '', kind: 'know', upTo: undefined, text: '', include: { ...DEFAULT_SCENE_INCLUDE } });
  sceneDrafts.set(projectId, fresh);
  return fresh;
}

/** Whether the tab is asking about a character or about a scene. Kept in memory only, like the rest. */
const modes = new Map<string, { mode: 'character' | 'scene' }>();
export function modeFor(projectId: string): { mode: 'character' | 'scene' } {
  const have = modes.get(projectId);
  if (have) return have;
  const fresh = $state<{ mode: 'character' | 'scene' }>({ mode: 'character' });
  modes.set(projectId, fresh);
  return fresh;
}
