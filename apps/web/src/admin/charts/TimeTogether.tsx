import { READING_DAYS, sum } from '@capi/shared/usage-reading'
import type { Tester } from '@capi/shared/usage-reading'
import { useState } from 'react'
import { PillChoice } from '#/components/shared'
import { ChartBlock } from './ChartBlock'
import { DayRows, lastDays, whoCame } from './DayRows'
import { length } from './days'

const WEEK = 7
const PERIODS = [
  { value: WEEK, label: '1 semaine' },
  { value: READING_DAYS, label: '2 semaines' },
]

/** The time everyone spent, a line a day: a week, then two if asked. */
export function TimeTogether({
  people,
  today,
}: {
  people: readonly Tester[]
  today: string
}) {
  const [period, setPeriod] = useState(WEEK)
  const days = lastDays(people, period)
  return (
    <ChartBlock
      title="Temps passé"
      label={`Ensemble, en ${period === WEEK ? '1 semaine' : '2 semaines'}`}
      figure={length(sum(days.map((day) => day.minutes)))}
      legend={
        <PillChoice
          label="Période"
          value={period}
          options={PERIODS}
          onChange={setPeriod}
        />
      }
    >
      <DayRows
        label="Temps passé par jour"
        days={days}
        today={today}
        who={(day) => whoCame(people, day.at)}
      />
    </ChartBlock>
  )
}
