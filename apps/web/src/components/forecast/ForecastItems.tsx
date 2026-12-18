import { Amount, IconDisc, ItemRow } from '@capi/ui'
import { ShoppingCartIcon } from 'lucide-react'
import type { ForecastDto, ForecastItemDto } from '#/api/types.gen'
import { SectionTitle } from '#/components/shared'
import {
  formatRelativeDay,
  formatShortDay,
  RecurringCategoryIcon,
} from '#/components/subscriptions'
import { formatSignedWholeEuros, formatWholeEuros } from '#/lib/money'

function ItemCard({ item }: { item: ForecastItemDto }) {
  const late = item.expectedDate !== item.date
  return (
    <li>
      <ItemRow
        variant="card"
        // The disc gives its room to the name on the narrowest phones.
        leading={
          <span className="flex max-[360px]:hidden">
            <RecurringCategoryIcon item={item} />
          </span>
        }
        title={item.name}
        // Its date has passed: still awaited, not imported yet (the date says it).
        subtitle={
          late ? `Prévu le ${formatShortDay(item.expectedDate)}` : undefined
        }
        amount={
          <Amount
            cents={item.amountCents}
            whole
            approximate={item.amountType === 'variable'}
          />
        }
      />
    </li>
  )
}

function Totals({ forecast }: { forecast: ForecastDto }) {
  const charges =
    forecast.expectedDebitsCents + (forecast.estimate?.totalCents ?? 0)
  return (
    <p className="text-muted-foreground px-1 text-sm font-semibold tabular-nums">
      <span className="sr-only">À payer </span>
      {formatSignedWholeEuros(charges)}
      {' · '}
      <span className="sr-only">À recevoir </span>
      {formatSignedWholeEuros(forecast.expectedCreditsCents)}
    </p>
  )
}

/**
 * The expected recurring items until month end, by day (typical amounts,
 * `~` for variable ones), then the day-to-day spending estimate. E: the
 * title on the page, each day's date above its items, one card per item
 * (no timeline line).
 */
export function ForecastItems({ forecast }: { forecast: ForecastDto }) {
  const { items, estimate, today } = forecast
  const days = new Map<string, ForecastItemDto[]>()
  for (const item of items) {
    days.set(item.date, [...(days.get(item.date) ?? []), item])
  }

  return (
    <section aria-labelledby="forecast-items-title" className="space-y-1.5">
      <SectionTitle id="forecast-items-title" title="D’ici la fin du mois" />
      {/* What is still to pay and to receive, under the title so it never
          cuts it at 320px. */}
      <Totals forecast={forecast} />
      {items.length > 0 && (
        <ol aria-label="Opérations attendues" className="space-y-3">
          {[...days].map(([date, entries]) => (
            <li key={date} className="space-y-1.5">
              <h3 className="px-1 text-sm font-semibold first-letter:uppercase">
                {formatShortDay(date)}
                <span className="text-muted-foreground font-normal">
                  {' '}
                  · {formatRelativeDay(date, today)}
                </span>
              </h3>
              <ul className="space-y-2">
                {entries.map((item) => (
                  <ItemCard
                    key={`${item.recurringItemId}-${item.expectedDate}`}
                    item={item}
                  />
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
      {estimate && estimate.days > 0 && (
        <ItemRow
          variant="card"
          className={items.length > 0 ? 'mt-3' : undefined}
          leading={
            <IconDisc size="md" className="max-[360px]:hidden">
              <ShoppingCartIcon />
            </IconDisc>
          }
          title="Au quotidien"
          // The estimate's base in a few words; the dates for readers.
          subtitle={
            <span
              title={`D’après vos dépenses du ${formatShortDay(estimate.basedOnFrom)} au ${formatShortDay(estimate.basedOnTo)}`}
            >
              ~ {formatWholeEuros(estimate.dailyCents)} par jour
            </span>
          }
          amount={<Amount cents={estimate.totalCents} whole approximate />}
        />
      )}
    </section>
  )
}
