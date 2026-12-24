import { cn } from '@capi/ui'
import { TrendingDownIcon, TrendingUpIcon } from 'lucide-react'
import { useId } from 'react'
import type { RecurringItemDto } from '#/api/types.gen'
import { SectionTitle, SeePill } from '#/components/shared'
import { ALL_MONTHS } from '@capi/shared/transaction-search'
import { formatCents } from '@capi/shared/money'
import { ROUTES } from '#/lib/routes'
import { formatDayMonth } from '@capi/shared/recurring'

/** Charges listed: the others are behind « Tout voir ». */
const CHARGES_SHOWN = 4

/**
 * The history of a recurring item at the end of its editor (#279, #1253):
 * its latest charges, one a line. A fixed price says on its line when it
 * changed; a variable amount has a bar of its section's colour instead.
 */
export function RecurringHistory({
  item,
  today,
  color,
}: {
  item: RecurringItemDto
  today: string
  /** Its section's colour. */
  color: string
}) {
  const titleId = useId()
  const charges = item.occurrences.slice(0, CHARGES_SHOWN)
  if (charges.length === 0) return null
  const variable = item.amountType === 'variable'
  const max = Math.max(...charges.map((charge) => charge.amountCents), 1)
  return (
    <section aria-labelledby={titleId}>
      <SectionTitle
        id={titleId}
        title="Historique"
        end={
          <SeePill
            label="Tout voir"
            to={ROUTES.transactions}
            search={{
              month: ALL_MONTHS,
              q: item.searchText,
              account: item.accountId,
            }}
          />
        }
      />
      <ul
        aria-labelledby={titleId}
        className="card-surface rounded-card space-y-3 p-4 text-[16px]"
      >
        {charges.map((charge, index) => (
          <li key={charge.transactionId} className="flex items-center gap-3">
            <span className="min-w-[74px] shrink-0">
              {formatDayMonth(charge.date, today)}
            </span>
            <span className="flex min-w-0 flex-1 justify-end">
              {variable ? (
                <ChargeBar
                  share={charge.amountCents / max}
                  latest={index === 0}
                  color={color}
                />
              ) : (
                <PriceStep
                  item={item}
                  // The charge before it may be past the lines shown.
                  previous={item.occurrences.at(index + 1)}
                  amountCents={charge.amountCents}
                />
              )}
            </span>
            <span className="shrink-0 font-semibold whitespace-nowrap tabular-nums">
              {formatCents(charge.amountCents)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** A variable charge against the largest listed, the latest one strong. */
function ChargeBar({
  share,
  latest,
  color,
}: {
  share: number
  latest: boolean
  color: string
}) {
  return (
    <span aria-hidden className="h-2 w-full">
      <span
        className="block h-full rounded-full"
        style={{
          width: `${Math.round(share * 100)}%`,
          backgroundColor: latest
            ? color
            : `color-mix(in srgb, ${color} 30%, var(--card))`,
        }}
      />
    </span>
  )
}

/** « ↗ +1,50 € » on the charge whose price differs from the one before. */
function PriceStep({
  item,
  previous,
  amountCents,
}: {
  item: RecurringItemDto
  previous: RecurringItemDto['occurrences'][number] | undefined
  amountCents: number
}) {
  const change = previous ? amountCents - previous.amountCents : 0
  if (change === 0) return null
  const Icon = change > 0 ? TrendingUpIcon : TrendingDownIcon
  // Paying more is bad news, being paid more is good news.
  const worse = change > 0 === (item.direction === 'debit')
  return (
    <span
      className={cn(
        'flex items-center gap-1 text-[14px] font-semibold whitespace-nowrap tabular-nums',
        worse ? 'text-destructive' : 'text-success',
      )}
    >
      <Icon aria-hidden className="size-4 shrink-0 max-[359px]:hidden" />
      {change > 0 ? '+' : '−'}
      {formatCents(Math.abs(change))}
    </span>
  )
}
