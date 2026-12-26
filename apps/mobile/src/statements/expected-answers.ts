import type { ExpectedDecision } from '@capi/shared/import-preview'
import { Ban, CalendarCheck, Clock, Trash2 } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { Tone } from '#/lib/theme'

/**
 * The three answers to a subscription's charge the statement lacks (#661):
 * the key's word and icon in its half panel, then what its row says and
 * shows once chosen (`rowIcon` when the row's differs from the key's).
 */
export const EXPECTED_ANSWERS: readonly {
  value: ExpectedDecision
  label: string
  icon: LucideIcon
  tone: Tone
  row: string
  rowIcon?: LucideIcon
}[] = [
  {
    value: 'end',
    label: 'Résilier',
    icon: Ban,
    tone: 'destructive',
    row: 'Résilié',
  },
  {
    value: 'keep',
    label: 'Plus tard',
    icon: Clock,
    tone: 'primary',
    row: 'Pas prélevé',
    rowIcon: CalendarCheck,
  },
  {
    value: 'delete',
    label: 'Supprimer',
    icon: Trash2,
    tone: 'muted',
    row: 'Supprimé',
  },
]

export const expectedAnswer = (value: ExpectedDecision) =>
  EXPECTED_ANSWERS.find((answer) => answer.value === value)!
