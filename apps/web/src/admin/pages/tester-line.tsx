import { cn } from '@capi/ui'
import { USAGE_BLOCKS } from '@capi/shared/usage'
import { allMinutes, daysBetween } from '@capi/shared/usage-reading'
import type { Need, Tester } from '@capi/shared/usage-reading'
import { Avatar } from '../charts/bead'
import { length } from '../charts/days'
import { STUCK_INK } from '../charts/paint'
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

/** A tester: a few words, and all their time beside the longest one's. */
export function testerLine(
  t: Tester,
  {
    need,
    today,
    most,
    onOpen,
  }: { need: Need; today: string; most: number; onOpen: () => void },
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
  const minutes = allMinutes(t)
  const time = length(minutes)
  return {
    ...line,
    label: `${t.name}, ${word}, ${time}`,
    // Minutes are a bar, never boxes: « le 5 minutes, il est encore en step ».
    part: minutes / most,
    figure: time,
  }
}
