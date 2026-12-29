import { monthOf, monthWord } from '@capi/shared/calendar'
import { allMinutes } from '@capi/shared/usage-reading'
import type { Tester } from '@capi/shared/usage-reading'
import { useState } from 'react'
import { ShowMore } from '../shell/SeeMore'
import { ChartBlock } from './ChartBlock'
import { DayRows, longest } from './DayRows'
import { dayOrDate, length } from './days'
import { MonthBar } from './MonthBar'
import { FullDay, MonthDays } from './MonthDays'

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
  const more = days.length > SHOWN
  return (
    <ChartBlock
      label={`En ${days.length} jour${days.length > 1 ? 's' : ''}`}
      figure={length(allMinutes(t))}
      legend={more && !all && <ShowMore onClick={() => setAll(true)} />}
    >
      {all && more && <Months tester={t} today={today} />}
      {days.length > 0 && !(all && more) && (
        <DayRows
          label="Temps par jour"
          days={days.slice(0, SHOWN)}
          most={longest(days)}
          today={today}
          nameOf={dayOrDate}
        />
      )}
    </ChartBlock>
  )
}

/** Every date they came, the calendar of « Temps passé » (#1716). */
function Months({ tester, today }: { tester: Tester; today: string }) {
  const [month, setMonth] = useState(monthOf(today))
  const first = tester.days[0].day
  const most = longest(tester.days)
  return (
    <div className="space-y-3">
      <MonthBar
        month={month}
        first={monthOf(first)}
        last={monthOf(today)}
        onMonth={setMonth}
        className="w-full"
      />
      <MonthDays
        label={`Temps passé en ${monthWord(month)}`}
        month={month}
        days={tester.days}
        most={most}
        first={first}
        today={today}
      />
      <FullDay most={most} />
    </div>
  )
}
