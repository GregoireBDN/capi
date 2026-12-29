import { allMinutes } from '@capi/shared/usage-reading'
import type { Tester } from '@capi/shared/usage-reading'
import { useState } from 'react'
import { ShowMore } from '../shell/SeeMore'
import { ChartBlock } from './ChartBlock'
import { DayRows, longest } from './DayRows'
import { dayOrDate, length } from './days'

/** Past this many days, the panel would be all bars. */
const SHOWN = 5

/** One person's time in their panel: the last days they came, then all. */
export function TesterDays({
  tester: t,
  today,
}: {
  tester: Tester
  today: string
}) {
  const [all, setAll] = useState(false)
  const days = [...t.days].reverse()
  const hidden = !all && days.length > SHOWN
  return (
    <ChartBlock
      label={`En ${days.length} jour${days.length > 1 ? 's' : ''}`}
      figure={length(allMinutes(t))}
      legend={hidden && <ShowMore onClick={() => setAll(true)} />}
    >
      {days.length > 0 && (
        <DayRows
          label="Temps par jour"
          days={hidden ? days.slice(0, SHOWN) : days}
          most={longest(days)}
          today={today}
          nameOf={dayOrDate}
        />
      )}
    </ChartBlock>
  )
}
