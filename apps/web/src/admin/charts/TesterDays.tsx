import { READING_DAYS, sum } from '@capi/shared/usage-reading'
import type { Tester } from '@capi/shared/usage-reading'
import { ChartBlock } from './ChartBlock'
import { DayRows, lastDays } from './DayRows'
import { length } from './days'

/** Past this many days, the panel would be all bars. */
const SHOWN = 5

/** One person's time in their panel: the last days they came. */
export function TesterDays({
  tester: t,
  today,
}: {
  tester: Tester
  today: string
}) {
  const came = lastDays([t], READING_DAYS).filter((day) => day.minutes > 0)
  const rest = came.length - SHOWN
  return (
    <ChartBlock
      label={`${came.length} jour${came.length > 1 ? 's' : ''} sur ${READING_DAYS}`}
      figure={length(sum(t.minutes))}
      legend={
        rest > 0 && (
          <p className="text-muted-foreground text-xs">
            et {rest} autre{rest > 1 ? 's' : ''} jour{rest > 1 ? 's' : ''}
          </p>
        )
      }
    >
      {came.length > 0 && (
        <DayRows
          label="Temps par jour"
          days={came.slice(0, SHOWN)}
          today={today}
        />
      )}
    </ChartBlock>
  )
}
