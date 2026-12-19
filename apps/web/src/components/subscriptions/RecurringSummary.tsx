import { AnswerFigure } from '@capi/ui'
import type { RecurringItemDto } from '#/api/types.gen'
import { formatCents, formatWholeEuros } from '#/lib/money'
import { formatDayMonth, upcomingDebits } from './format'
import type { RecurringGroups } from './format'

export interface RecurringPart {
  key: 'subscriptions' | 'fixed' | 'variable'
  count: number
  yearlyCents: number
  /** Yearly / 12, rounded: what the section header shows. */
  monthlyCents: number
}

/** Items still counted: active and not cancelled as of today. */
export function countedItems(items: readonly RecurringItemDto[]) {
  return items.filter((item) => item.active && !item.ended)
}

/**
 * The page's own split of the recurring debits: subscriptions, other fixed
 * costs, variable costs. The parts do not overlap (a subscription is never
 * counted again as a fixed cost) and each one's monthly amount is its
 * section header's, so they add up to the total shown above them. Empty
 * parts are left out.
 */
function recurringParts(groups: RecurringGroups): RecurringPart[] {
  return (['subscriptions', 'fixed', 'variable'] as const)
    .map((key) => {
      const items = countedItems(groups[key])
      // The owner's part of an item shared with a contact (#359).
      const yearlyCents = items.reduce(
        (sum, item) => sum + item.ownYearlyCostCents,
        0,
      )
      return {
        key,
        count: items.length,
        yearlyCents,
        monthlyCents: Math.round(yearlyCents / 12),
      }
    })
    .filter((part) => part.count > 0)
}

/**
 * The page's answer (#545): what the recurring debits
 * cost each month, the sum of its sections' headers, and what that makes
 * in a year, and the date of the next debit (« A · Une carte par section »:
 * no card of its own). Each section's amount is on its band. Recurring
 * incomes have their own section. Hidden while no debit is counted (no block of 0,00 €).
 */
export function RecurringSummary({
  groups,
  today,
}: {
  groups: RecurringGroups
  today: string
}) {
  const parts = recurringParts(groups)
  if (parts.length === 0) return null
  const next = upcomingDebits(
    [...groups.subscriptions, ...groups.fixed, ...groups.variable],
    today,
  ).at(0)
  const monthlyCents = parts.reduce((sum, part) => sum + part.monthlyCents, 0)
  const yearlyCents = parts.reduce((sum, part) => sum + part.yearlyCents, 0)
  return (
    <AnswerFigure label="Chaque mois" value={formatCents(monthlyCents)}>
      <p className="text-muted-foreground text-[0.75rem]">
        <span className="text-foreground font-semibold tabular-nums">
          {formatWholeEuros(yearlyCents)}
        </span>{' '}
        par an
        {next !== undefined && (
          <>
            {' · prochain '}
            <span className="text-foreground font-semibold">
              {formatDayMonth(next.date, today)}
            </span>
          </>
        )}
      </p>
    </AnswerFigure>
  )
}
