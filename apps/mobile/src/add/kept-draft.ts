import { isStarted, newDraft } from './draft'
import type { Draft } from './draft'

/** Bumped when a kept draft could no longer be read as it is. */
const VERSION = 1

/** The text the phone keeps of a draft; null when nothing was typed. */
export function draftText(draft: Draft): string | null {
  return isStarted(draft) ? JSON.stringify({ version: VERSION, draft }) : null
}

/**
 * The draft a kept text holds, on today's defaults. Null when there is none,
 * or when it is not one of this version: a draft is never worth a crash.
 */
export function draftOf(text: string | null, today: string): Draft | null {
  if (!text) return null
  try {
    const kept = JSON.parse(text) as { version?: number; draft?: Draft }
    if (kept.version !== VERSION || typeof kept.draft?.amount !== 'string')
      return null
    const draft = { ...newDraft(today), ...kept.draft }
    return isStarted(draft) ? draft : null
  } catch {
    return null
  }
}
