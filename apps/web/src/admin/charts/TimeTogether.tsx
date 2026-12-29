import { READING_DAYS, sum } from '@capi/shared/usage-reading'
import type { Tester } from '@capi/shared/usage-reading'
import { ChartBlock } from './ChartBlock'
import { Columns } from './Columns'
import { dayName, dayNumber, length, shortDay } from './days'

const LAST = READING_DAYS - 1

/** The time everyone spent, a column a day. */
export function TimeTogether({
  people,
  today,
}: {
  people: readonly Tester[]
  today: string
}) {
  const minutes = Array.from({ length: READING_DAYS }, (_, i) =>
    sum(people.map((t) => t.minutes[i])),
  )
  return (
    <ChartBlock
      title="Temps passé"
      label="Ensemble, en 2 semaines"
      figure={length(sum(minutes))}
    >
      <div className="card-surface rounded-card px-2 pt-4 pb-3 md:px-4">
        <Columns
          height={170}
          items={minutes.map((n, i) => ({
            key: String(i),
            value: n,
            head: n > 0 && (
              <span
                aria-hidden
                className="text-muted-foreground text-xs tabular-nums max-md:hidden"
              >
                {n}
              </span>
            ),
            foot: <Day today={today} at={i} />,
            said: {
              title: dayName(today, i),
              rows: [{ name: 'Temps passé', value: length(n) }],
            },
          }))}
        />
      </div>
    </ChartBlock>
  )
}

/** Every day on a computer, one in two on a phone; the month once. */
function Day({ today, at }: { today: string; at: number }) {
  return (
    <span className="text-muted-foreground whitespace-nowrap">
      <span className={(LAST - at) % 2 === 0 ? undefined : 'max-md:invisible'}>
        {dayNumber(today, at)}
      </span>
      {at === LAST && (
        <span className="max-md:hidden">
          {shortDay(today, at).replace(/^\d+/, '')}
        </span>
      )}
    </span>
  )
}
