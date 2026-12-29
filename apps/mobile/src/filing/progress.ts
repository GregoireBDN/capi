import type { FilingChoice } from '@capi/shared/document-filing'
import { useSyncExternalStore } from 'react'
import { keepProgress, keptProgress } from './shared-files'

/**
 * Where the filing of the documents stands (#1640), kept on the phone beside
 * them: left halfway, « À faire » brings back to the same document with what
 * was said of the others. It holds ids and months, never a name or a label.
 */
export interface Progress {
  /** `arrival`: « Documents importés » is still open; then « Ranger ». */
  stage: 'arrival' | 'filing'
  /** The document shown. */
  at: number
  /** What was said of each, by its key. */
  choices: Record<string, FilingChoice>
}

const START: Progress = { stage: 'arrival', at: 0, choices: {} }

let owner: string | null = null
let progress = START
const listeners = new Set<() => void>()

export const useProgress = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => progress,
  )

function set(next: Progress) {
  progress = next
  listeners.forEach((listener) => listener())
}

/** A text kept by another version, or cut short, starts again. */
function progressOf(text: string | null): Progress {
  if (!text) return START
  try {
    const kept = JSON.parse(text) as Partial<Progress>
    const known = kept.stage === 'arrival' || kept.stage === 'filing'
    return known && kept.choices && Number.isInteger(kept.at)
      ? { ...START, ...kept }
      : START
  } catch {
    return START
  }
}

export function openProgress(userId: string) {
  owner = userId
  set(progressOf(keptProgress(userId)))
}

export function moveProgress(change: Partial<Progress>) {
  set({ ...progress, ...change })
  if (owner !== null) keepProgress(owner, JSON.stringify(progress))
}

/** What was just said of a document. */
export const sayOf = (key: string, choice: FilingChoice) =>
  moveProgress({ choices: { ...progress.choices, [key]: choice } })

/** Every document is filed or removed: the next ones start afresh. */
export const endProgress = () => moveProgress(START)
