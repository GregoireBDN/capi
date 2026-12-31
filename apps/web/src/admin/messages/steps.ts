import type { AnnouncementKind } from '@capi/shared/announcements'
import type { MessageStep } from '../paths'

/** The three parts of the bar; « Mon message » has two questions in one. */
export const PARTS = [
  { step: 'what', name: 'Message' },
  { step: 'who', name: 'Personnes' },
  { step: 'when', name: 'Quand' },
] as const satisfies readonly { step: MessageStep; name: string }[]

export const partOf = (step: MessageStep): number =>
  step === 'words' ? 0 : PARTS.findIndex((part) => part.step === step)

/** The question before; none before the first. */
export function stepBefore(
  step: MessageStep,
  kind: AnnouncementKind,
): MessageStep | null {
  if (step === 'what') return null
  if (step === 'when') return 'who'
  return step === 'who' && kind === 'text' ? 'words' : 'what'
}
