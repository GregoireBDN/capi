import { daysTogether, sum } from '@capi/shared/usage-reading'
import type { SharedDay, Tester } from '@capi/shared/usage-reading'
import { DefaultPageBack } from '#/components/app-shell'
import { DayRows, longest } from '../charts/DayRows'
import { ChartBlock } from '../charts/ChartBlock'
import { length, monthOf } from '../charts/days'
import { ADMIN_PAGES } from '../paths'
import { Page, Section } from './parts'
import { WithFigures } from './WithFigures'

const total = (days: readonly SharedDay[]) =>
  length(sum(days.map((day) => day.minutes)))

/** Every day since the first tester came, the last one first (#1683). */
export function TimePage() {
  return (
    <DefaultPageBack
      back={{ label: ADMIN_PAGES.home.label, to: ADMIN_PAGES.home.to }}
    >
      <Page page={ADMIN_PAGES.time}>
        <WithFigures>
          {({ testers, today }) => <Months people={testers} today={today} />}
        </WithFigures>
      </Page>
    </DefaultPageBack>
  )
}

function Months({
  people,
  today,
}: {
  people: readonly Tester[]
  today: string
}) {
  const days = daysTogether(people, today)
  const months = [...new Set(days.map(({ day }) => monthOf(day)))]
  return (
    <div className="space-y-8">
      <ChartBlock
        label={`Ensemble, en ${days.length} jour${days.length > 1 ? 's' : ''}`}
        figure={total(days)}
      />
      {months.map((month) => {
        const mine = days.filter(({ day }) => monthOf(day) === month)
        return (
          <Section
            key={month}
            title={month.charAt(0).toUpperCase() + month.slice(1)}
            end={<span className="text-sm">{total(mine)}</span>}
          >
            <DayRows
              label={`Temps passé en ${month}`}
              days={mine}
              most={longest(days)}
              today={today}
            />
          </Section>
        )
      })}
    </div>
  )
}
