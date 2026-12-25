import { Amount, IconDisc, ItemRow } from '@capi/ui'
import { ShoppingCartIcon } from 'lucide-react'
import type { ForecastDto, ForecastItemDto } from '#/api/types.gen'
import { SectionTitle } from '#/components/shared'
import { RecurringCategoryIcon } from '#/components/subscriptions'
import {
  estimateWords,
  itemKey,
  itemsByDay,
  lateNote,
} from '@capi/shared/forecast'

function ItemCard({ item }: { item: ForecastItemDto }) {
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
        subtitle={lateNote(item) ?? undefined}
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

/**
 * The expected recurring items until month end, by day (typical amounts,
 * `~` for variable ones), then the day-to-day spending estimate. E: the
 * title on the page, each day's date above its items, one card per item
 * (no timeline line).
 */
export function ForecastItems({ forecast }: { forecast: ForecastDto }) {
  const { items } = forecast
  const estimate = estimateWords(forecast.estimate)

  return (
    <section aria-labelledby="forecast-items-title" className="space-y-1.5">
      <SectionTitle id="forecast-items-title" title="D’ici la fin du mois" />
      {items.length > 0 && (
        <ol aria-label="Opérations attendues" className="space-y-3">
          {itemsByDay(forecast).map((day) => (
            <li key={day.date} className="space-y-1.5">
              <h3 className="px-1 text-sm font-semibold first-letter:uppercase">
                {day.day}
                <span className="text-muted-foreground font-normal">
                  {' '}
                  · {day.relative}
                </span>
              </h3>
              <ul className="space-y-2">
                {day.items.map((item) => (
                  <ItemCard key={itemKey(item)} item={item} />
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
      {estimate && (
        <ItemRow
          variant="card"
          className={items.length > 0 ? 'mt-3' : undefined}
          leading={
            <IconDisc size="md" className="max-[360px]:hidden">
              <ShoppingCartIcon />
            </IconDisc>
          }
          title={estimate.title}
          // The estimate's base in a few words; the dates for readers.
          subtitle={<span title={estimate.basedOn}>{estimate.note}</span>}
          amount={<Amount cents={estimate.totalCents} whole approximate />}
        />
      )}
    </section>
  )
}
