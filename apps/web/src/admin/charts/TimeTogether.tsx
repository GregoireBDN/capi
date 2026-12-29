import { daysTogether, sum } from '@capi/shared/usage-reading'
import type { Tester } from '@capi/shared/usage-reading'
import { ADMIN_PATHS } from '../paths'
import { SeeMore } from '../shell/SeeMore'
import { ChartBlock } from './ChartBlock'
import { DayRows } from './DayRows'
import { length } from './days'

const WEEK = 7

/** The time everyone spent in a week, a line a day; the rest on its page. */
export function TimeTogether({
  people,
  today,
}: {
  people: readonly Tester[]
  today: string
}) {
  const all = daysTogether(people, today)
  const days = all.slice(0, WEEK)
  return (
    <ChartBlock
      title="Temps passé"
      end={all.length > WEEK && <SeeMore to={ADMIN_PATHS.time} />}
      label="Ensemble, cette semaine"
      figure={length(sum(days.map((day) => day.minutes)))}
    >
      <DayRows label="Temps passé par jour" days={days} today={today} />
    </ChartBlock>
  )
}
