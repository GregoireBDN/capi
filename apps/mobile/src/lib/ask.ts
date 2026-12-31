import type { GlyphName } from '@capi/shared/phosphor.gen'
import type { Question } from '@capi/shared/questions'
import type { LucideIcon } from 'lucide-react-native'
import { Keyboard } from 'react-native'
import { haptic } from './haptics'

/** The thing's own icon and colour, when it has some (a category). */
export interface AskedLook {
  icon: LucideIcon
  /** null: the neutral grey. */
  color: string | null
}

/** A thing whose content moves somewhere before it goes (a category). */
export interface AskedMove {
  from: AskedLook & { name: string }
  count: number
  /** The place chosen; null: to choose, the red key waits. */
  to: (AskedLook & { name: string }) | null
  /** What VoiceOver says of the disc that chooses. */
  label: string
  /** The window leaves; ask again once chosen. */
  onChoose: () => void
}

/** What goes off with it (a module's parts), its icons in the window's place. */
export interface AskedTaken {
  /** Said to VoiceOver before them. */
  label: string
  parts: { glyph: GlyphName; name: string }[]
}

export interface Asked {
  /** Its words (`QUESTIONS` of `@capi/shared/questions`), never written here. */
  question: Question
  /** Over its subject's own icon and colour. */
  look?: AskedLook
  move?: AskedMove
  taken?: AskedTaken
  /** Nothing can be done yet: the question says why. */
  disabled?: boolean
  run: () => void
}

let asked: Asked | null = null
const listeners = new Set<() => void>()

function show(next: Asked | null) {
  asked = next
  listeners.forEach((listener) => listener())
}

/**
 * The question before something goes (#1875, the owner's « Au centre »): the
 * window of `ui/AskWindow.tsx`, over the page and its panel.
 */
export function ask(next: Asked) {
  haptic.key()
  // It would lie over the window's keys.
  Keyboard.dismiss()
  show(next)
}

/** Closes the window without an answer. */
export const forgetAsked = () => show(null)

/** What `AskWindow` draws. */
export const askedStore = {
  subscribe: (listener: () => void) => {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  },
  read: () => asked,
}
