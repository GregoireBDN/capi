import { AnswerFigure, IconDisc, Legend, SplitBar } from '@capi/ui'
import type { RecurringItemDto } from '#/api/types.gen'
import { formatCents, formatWholeEuros } from '#/lib/money'
import type { RecurringGroups } from './format'
import { formatDayMonth, upcomingDebits } from './format'
import { NO_CATEGORY } from '#/components/categories'
import { SECTION_COLORS } from './SectionTiles'

export interface RecurringPart {
  key: 'subscriptions' | 'fixed' | 'variable'
  count: number
  yearlyCents: number
  /** Yearly / 12, rounded: what the section header shows. */
  monthlyCents: number
}

/** The section of each part of the total (#767). */
const PART_SECTIONS = {
  subscriptions: 'subscription',
  fixed: 'fixed',
  variable: 'variable',
} as const

/** Each part's name in the bar's legend: the sections' titles, short. */
const PART_LABELS = {
  subscriptions: 'Abonnements',
  fixed: 'Fixes',
  variable: 'Variables',
} as const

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
export function recurringParts(groups: RecurringGroups): RecurringPart[] {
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
 * The page's answer (#545, the owner's « A · Barres »): what the recurring
 * debits cost each month, the sum of its sections' headers, then the debits
 * expected over the next 30 days as a strip of monograms and dates (a
 * cancelled item stops before its end date). Recurring incomes have their
 * own section. Hidden while no debit is counted (no block of 0,00 €).
 */
export function RecurringSummary({
  groups,
  items,
  today,
}: {
  groups: RecurringGroups
  items: readonly RecurringItemDto[]
  today: string
}) {
  const parts = recurringParts(groups)
  if (parts.length === 0) return null
  const monthlyCents = parts.reduce((sum, part) => sum + part.monthlyCents, 0)
  const upcoming = upcomingDebits(items, today)

  return (
    <AnswerFigure label="Chaque mois" value={formatCents(monthlyCents)}>
      {parts.length > 1 && (
        // The three parts in their colours (#767), like the sections below,
        // named under the bar (E: every bar has its legend, #1096).
        <div className="space-y-2">
          <SplitBar
            parts={parts.map((part) => ({
              key: part.key,
              value: part.monthlyCents,
              color: SECTION_COLORS[PART_SECTIONS[part.key]],
            }))}
          />
          <Legend
            className="gap-x-4"
            items={parts.map((part) => ({
              key: part.key,
              label: PART_LABELS[part.key],
              color: SECTION_COLORS[PART_SECTIONS[part.key]],
              amount: formatWholeEuros(part.monthlyCents),
            }))}
          />
        </div>
      )}
      {upcoming.length > 0 && (
        // Scrolls inside the card, never the page (320px). `relative` keeps
        // each item's `sr-only` text inside the scroller: positioned against
        // the card, it widened the page (586px at 320px, #684).
        <ol
          aria-label="Prochains prélèvements"
          className="relative -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
        >
          {upcoming.map(({ key, date, item, last }) => (
            <li
              key={key}
              // A white chip on the page (E: no grey wells, #1096).
              className="glass-card flex shrink-0 flex-col items-center gap-1 rounded-xl px-2 py-1.5"
            >
              <IconDisc
                color={item.categoryColor ?? NO_CATEGORY}
                monogram={item.name}
                size="sm"
              />
              <span className="text-muted-foreground text-xs whitespace-nowrap tabular-nums">
                {/* The year is never needed within 30 days. */}
                {formatDayMonth(date, date)}
              </span>
              <span className="sr-only">
                {item.name}
                {last ? ' · dernière échéance' : ''} ·{' '}
                {item.amountType === 'variable' ? 'environ ' : ''}
                {formatCents(item.typicalAmountCents)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </AnswerFigure>
  )
}
