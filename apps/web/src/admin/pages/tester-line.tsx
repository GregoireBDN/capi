import { cn } from '@capi/ui'
import { USAGE_BLOCKS } from '@capi/shared/usage'
import { daysBetween, sum } from '@capi/shared/usage-reading'
import type { Need, Tester } from '@capi/shared/usage-reading'
import { Avatar } from '../charts/bead'
import { length } from '../charts/days'
import { STUCK, STUCK_INK } from '../charts/paint'
import { AT_STEP } from '../charts/StepLines'
import type { StepLine } from '../charts/StepRows'
import { agoLabel } from './persons'

/** A few words on a person: what stops them, else how far they got. */
export function wordOf(t: Tester, need: Need, today: string): string {
  if (t.stop) return USAGE_BLOCKS[t.stop.block]
  if (t.step === 0)
    return `Invitation ${agoLabel(daysBetween(t.invitedOn, today))}`
  if (t.refused) return 'Refuse d’être compté'
  if (need === 'gone' && t.lastDay)
    return `Dernière visite ${agoLabel(daysBetween(t.lastDay, today))}`
  return AT_STEP[t.step]
}

/** A tester: a few words, a box a step, their time. */
export function testerLine(
  t: Tester,
  { need, today, onOpen }: { need: Need; today: string; onOpen: () => void },
): StepLine {
  const here = t.step > 0
  const word = wordOf(t, need, today)
  const line = {
    key: t.id,
    lead: <Avatar tester={t} size="lg" off={!here} />,
    name: t.name,
    note: (
      <span
        className={cn(
          'block text-xs leading-snug',
          t.stop ? cn('font-semibold', STUCK_INK) : 'text-muted-foreground',
        )}
      >
        {word}
      </span>
    ),
    onOpen,
  }
  if (!here || t.refused) return { ...line, label: `${t.name}, ${word}` }
  const time = length(sum(t.minutes))
  return {
    ...line,
    label: `${t.name}, étape ${t.step} sur 4, ${word}, ${time}`,
    // The step they are stuck at is orange.
    steps: AT_STEP.slice(1).map((_, step) => {
      if (step < t.step) return { color: 'var(--primary)' }
      return { color: step === t.step && t.stop ? STUCK : null }
    }),
    figure: time,
  }
}
