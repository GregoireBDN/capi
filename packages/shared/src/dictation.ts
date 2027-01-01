/**
 * A question said aloud (#1710 on a computer, #1678 in the app): what the
 * two apps do with what their device heard. The sound never leaves it.
 */
import { ASSISTANT_QUESTION_MAX } from './ask-capi'

/** The only language asked of a device. */
export const SPOKEN = 'fr-FR'

/** The words of the microphone key. */
export const MIC = { start: 'Parler', stop: 'Arrêter d’écouter' } as const

/** Nothing was said, or the user left: nothing to tell them. */
const QUIET = new Set(['no-speech', 'aborted'])

export const isQuiet = (error: string): boolean => QUIET.has(error)

/** What the field holds: what was typed first, then every stretch heard. */
export const wordsAfter = (before: string, heard: readonly string[]): string =>
  [before, ...heard]
    .map((words) => words.trim())
    .filter(Boolean)
    .join(' ')
    .slice(0, ASSISTANT_QUESTION_MAX)
