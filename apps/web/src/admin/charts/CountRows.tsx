import { IconDisc } from '@capi/ui'
import type { LucideIcon } from 'lucide-react'
import { StepRows } from './StepRows'
import { peopleSteps } from './steps'
import { Of } from './verdict'

/** A page or a gesture, and how many people: never who. */
export interface Counted {
  name: string
  people: number
  icon: LucideIcon
}

/** The pages opened, the gestures made: a line each. */
export function CountRows({
  rows,
  base,
}: {
  rows: readonly Counted[]
  base: number
}) {
  return (
    <StepRows
      lines={rows.map(({ name, people, icon: Icon }) => ({
        key: name,
        label: name,
        lead: (
          <IconDisc color="var(--primary)" tone="tint" size="lg">
            <Icon />
          </IconDisc>
        ),
        name,
        steps: peopleSteps(people, base),
        figure: <Of n={people} of={base} />,
      }))}
    />
  )
}
