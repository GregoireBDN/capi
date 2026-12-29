import { monthOf, monthWord } from '@capi/shared/calendar'
import { daysTogether, sum } from '@capi/shared/usage-reading'
import type { Tester } from '@capi/shared/usage-reading'
import { useMonthKeys } from '#/components/month'
import { ChartBlock } from '../charts/ChartBlock'
import { longest } from '../charts/DayRows'
import { length } from '../charts/days'
import { MonthBar } from '../charts/MonthBar'
import { FullDay, MonthDays } from '../charts/MonthDays'
import { ADMIN_PAGES } from '../paths'
import { Page } from './parts'
import { WithFigures } from './WithFigures'

interface Shown {
  /** `2026-12`; none, or one without a day, is the current one. */
  month?: string
  onMonth: (month: string) => void
}

/** The time everyone spent, a month at a time (#1716). */
export function TimePage(shown: Shown) {
  return (
    <Page page={ADMIN_PAGES.time} back={ADMIN_PAGES.home}>
      <WithFigures>
        {({ testers, today }) => (
          <Month people={testers} today={today} {...shown} />
        )}
      </WithFigures>
    </Page>
  )
}

function Month({
  people,
  today,
  month: asked,
  onMonth,
}: Shown & { people: readonly Tester[]; today: string }) {
  const days = daysTogether(people, today)
  const since = days[days.length - 1].day
  const [first, last] = [monthOf(since), monthOf(today)]
  const month = asked && asked >= first && asked <= last ? asked : last
  const go = (next: string) => next >= first && onMonth(next)
  useMonthKeys({ month, max: last, onMonthChange: go })
  const mine = days.filter(({ day }) => monthOf(day) === month)
  const most = longest(days)
  return (
    <ChartBlock
      label={`Ensemble, en ${monthWord(month)}`}
      figure={length(sum(mine.map((day) => day.minutes)))}
      pill={
        <MonthBar
          month={month}
          first={first}
          last={last}
          onMonth={go}
          keys
          className="ml-auto @max-[480px]:mt-2 @max-[480px]:w-full"
        />
      }
      legend={<FullDay most={most} />}
    >
      <MonthDays
        label={`Temps passé en ${monthWord(month)}`}
        month={month}
        days={mine}
        most={most}
        first={since}
        today={today}
      />
    </ChartBlock>
  )
}
