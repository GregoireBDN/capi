import { AnswerFigure, EmptyState, ItemRow, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { CalendarRangeIcon } from 'lucide-react'
import { useState } from 'react'
import type { RecurringItemDto } from '#/api/types.gen'
import { PageHeader, PageTile } from '#/components/app-shell'
import { SectionTitle } from '#/components/shared'
import {
  recurringListQuery,
  SECTIONS,
  SubscriptionMark,
  useItemPanels,
} from '#/components/subscriptions'
import { yearAhead } from '@capi/shared/year-ahead'
import type { YearAhead, YearAheadMonth } from '@capi/shared/year-ahead'
import { currentDay, formatMonth } from '@capi/shared/calendar'
import { ModuleGate } from '#/lib/modules'
import { formatWholeEuros } from '@capi/shared/money'
import { ROUTES } from '#/lib/routes'
import { LoadError } from '#/components/errors'
import { SetAsideCard } from './SetAsideCard'
import { DueByMonth } from './DueByMonth'

/**
 * « L'année qui vient » (#1250, the owner's « A · Calendrier »): what the
 * quarterly, yearly and prepaid charges will ask for over the next twelve
 * months, a ring per month, « Mettre de côté » for them under the rings,
 * then the charges of the month tapped. Opened from its card on
 * Abonnements.
 */
export function YearAheadPage({
  month,
}: {
  /** The month shown at first, from a line of Abonnements (#1878). */
  month?: string
} = {}) {
  const today = currentDay()
  const list = useQuery(recurringListQuery)
  const { onEdit, panels } = useItemPanels(today)
  const year = list.data ? yearAhead(list.data, today) : null
  return (
    <div className="@container space-y-6">
      <PageHeader
        title="L’année qui vient"
        back={{ to: ROUTES.subscriptions, label: 'Abonnements' }}
        leading={<PageTile icon={<CalendarRangeIcon />} back />}
      />
      {list.isPending && (
        <div className="space-y-3" aria-busy="true" aria-label="Chargement">
          <Skeleton className="h-20 w-40 rounded-xl" />
          <Skeleton className="h-60 w-full rounded-xl" />
        </div>
      )}
      {list.isError && (
        <LoadError error={list.error} onRetry={() => list.refetch()} />
      )}
      {year &&
        (year.totalCents === 0 ? (
          <EmptyState
            icon={<CalendarRangeIcon />}
            tone="var(--primary)"
            title="Pas de grosse échéance"
          />
        ) : (
          <YearCalendar year={year} month={month} onEdit={onEdit} />
        ))}
      {panels}
    </div>
  )
}

/** `2027-03-27` → « 27 mars »: short, so it stays whole at 320px. */
const dayLabel = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

/** « à payer en 2027 », or up to its last month when it spans two years. */
function periodLabel(months: readonly YearAheadMonth[]): string {
  const first = months[0].month
  const last = months[months.length - 1].month
  return first.slice(0, 4) === last.slice(0, 4)
    ? `à payer en ${last.slice(0, 4)}`
    : `à payer d’ici ${formatMonth(last).toLocaleLowerCase('fr')}`
}

function YearCalendar({
  year,
  month,
  onEdit,
}: {
  year: YearAhead<RecurringItemDto>
  month?: string
  onEdit: (item: RecurringItemDto) => void
}) {
  const [chosen, setChosen] = useState(month)
  const charged = year.months.filter((one) => one.totalCents > 0)
  // The next month with a charge, until another one is tapped.
  const selected = charged.find((one) => one.month === chosen) ?? charged[0]
  return (
    <>
      <AnswerFigure
        className="px-1"
        label={periodLabel(year.months)}
        value={formatWholeEuros(year.totalCents)}
      />
      <DueByMonth
        months={year.months}
        selected={selected.month}
        onSelect={setChosen}
      />
      <ModuleGate id="envelopes">
        <SetAsideCard year={year} />
      </ModuleGate>
      <section aria-labelledby="year-ahead-month" className="space-y-1">
        <SectionTitle
          id="year-ahead-month"
          title={formatMonth(selected.month)}
        />
        <ul className="space-y-2">
          {selected.charges.map(({ item, date, amountCents }) => (
            <li key={`${item.id}-${date}`}>
              <ItemRow
                variant="card"
                leading={
                  <SubscriptionMark
                    name={item.name}
                    icon={item.icon}
                    color={
                      SECTIONS[item.isSubscription ? 'subscription' : 'fixed']
                        .color
                    }
                  />
                }
                title={item.name}
                subtitle={dayLabel.format(new Date(`${date}T00:00:00Z`))}
                amount={formatWholeEuros(amountCents)}
                onClick={() => onEdit(item)}
              />
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
