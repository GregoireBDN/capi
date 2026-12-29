import { READING_DAYS, sum } from '@capi/shared/usage-reading'
import type { Tester } from '@capi/shared/usage-reading'
import { ChartBlock } from './ChartBlock'
import { Columns } from './Columns'
import { dayName, dayNumber, length } from './days'

const LAST = READING_DAYS - 1
/** The days written under the columns: the first, one in the middle, today. */
const NAMED = [0, Math.floor(LAST / 2), LAST]

/** One person's fourteen days, a column a day, in their panel. */
export function TesterDays({
  tester: t,
  today,
}: {
  tester: Tester
  today: string
}) {
  const days = t.minutes.filter((n) => n > 0).length
  return (
    <ChartBlock
      label={`${days} jour${days > 1 ? 's' : ''} sur ${READING_DAYS}`}
      figure={length(sum(t.minutes))}
    >
      <div className="bg-card rounded-card px-2 pt-4 pb-3">
        <Columns
          height={84}
          items={t.minutes.map((n, i) => ({
            key: String(i),
            value: n,
            foot: (
              <span className="text-muted-foreground text-[0.6rem] whitespace-nowrap">
                {NAMED.includes(i) ? dayNumber(today, i) : '\u00a0'}
              </span>
            ),
            said: {
              title: dayName(today, i),
              rows: [
                n > 0
                  ? { name: 'Dans Capi', value: length(n) }
                  : { name: 'Pas ouvert' },
              ],
            },
          }))}
        />
      </div>
    </ChartBlock>
  )
}
