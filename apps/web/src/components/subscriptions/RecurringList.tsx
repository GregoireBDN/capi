import { Badge, cn } from '@capi/ui'
import {
  BanIcon,
  RefreshCwIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
  UsersIcon,
} from 'lucide-react'
import type { RecurringItemDto } from '#/api/types.gen'
import { RecurringAvatar } from './RecurringAvatar'
import { formatCents } from '#/lib/money'
import { ROW_BUTTON, ROW_LIST } from '#/lib/row-list'
import {
  CADENCE_UNITS,
  daysBetween,
  formatChargedAfterEnd,
  formatDayMonth,
  formatEnd,
  formatPriceChange,
  formatRelativeDay,
  shareText,
} from './format'

interface RecurringListProps {
  title: string
  /** The section's colour (#767), a disc before its title. */
  color?: string
  items: RecurringItemDto[]
  /** The page's biggest monthly cost, so every section's bars compare. */
  maxMonthlyCents?: number
  today: string
  onEdit: (item: RecurringItemDto) => void
}

/**
 * A row's one line under its bar (#545: the details are in the editor): when
 * the next charge comes, a prepaid plan's renewal date, an end that comes
 * first, or when an inactive series was last seen.
 */
function NextDate({ item, today }: { item: RecurringItemDto; today: string }) {
  if (!item.active)
    return <>Inactif · {formatRelativeDay(item.lastSeenDate, today)}</>
  const next = item.nextExpectedDate
  const { endedOn } = item
  if (endedOn !== null && (next === null || next >= endedOn)) {
    return (
      <span className="inline-flex items-center gap-1">
        <BanIcon aria-hidden="true" className="size-3.5" />
        fin le {formatDayMonth(endedOn, today)}
      </span>
    )
  }
  if (!next) return null
  if (item.termMonths) {
    return (
      <span className="inline-flex items-center gap-1">
        <RefreshCwIcon aria-hidden="true" className="size-3.5" />
        <span className="sr-only">Renouvellement </span>
        {Math.abs(daysBetween(today, next)) <= 30
          ? formatRelativeDay(next, today)
          : formatDayMonth(next, today)}
      </span>
    )
  }
  return <>{formatRelativeDay(next, today)}</>
}

/**
 * What changed, as icons at the end of a row's line (#545), each named for
 * screen readers; the editor says it in words.
 */
function RowSignals({
  item,
  today,
  credit,
}: {
  item: RecurringItemDto
  today: string
  credit: boolean
}) {
  const priceChange = formatPriceChange(item, today)
  const end = formatEnd(item, today)
  const showsEnd =
    end !== null &&
    item.active &&
    item.nextExpectedDate !== null &&
    item.nextExpectedDate < item.endedOn!
  const charged = formatChargedAfterEnd(item, today)
  if (!priceChange && !showsEnd && !charged && !item.share) return null
  const up = (item.priceChangeCents ?? 0) > 0
  return (
    <span className="ml-auto flex shrink-0 items-center gap-1.5 [&_svg]:size-3.5">
      {priceChange && (
        <span
          className={cn(
            'flex items-center',
            up === !credit
              ? 'text-warning-foreground dark:text-warning'
              : 'text-success-foreground dark:text-success',
          )}
        >
          {up ? (
            <TrendingUpIcon aria-hidden="true" />
          ) : (
            <TrendingDownIcon aria-hidden="true" />
          )}
          <span className="sr-only">{priceChange}</span>
        </span>
      )}
      {item.share && (
        <span className="text-muted-foreground flex items-center">
          <UsersIcon aria-hidden="true" />
          <span className="sr-only">{shareText(item)}</span>
        </span>
      )}
      {showsEnd && (
        <span className="text-foreground flex items-center">
          <BanIcon aria-hidden="true" />
          <span className="sr-only">{end}</span>
        </span>
      )}
      {charged && (
        <span className="text-warning-foreground dark:text-warning flex items-center">
          <TriangleAlertIcon aria-hidden="true" />
          <span className="sr-only">{charged}</span>
        </span>
      )}
    </span>
  )
}

/** Warning badge of a charge booked on or after the end date. */
export function ChargedAfterEndBadge({
  item,
  today,
}: {
  item: RecurringItemDto
  today: string
}) {
  const label = formatChargedAfterEnd(item, today)
  if (!label) return null
  return (
    <Badge
      variant="warning"
      outline
      // Long: wraps on narrow phones rather than being clipped.
      className="h-auto min-h-5 max-w-full shrink rounded-lg py-0.5 text-left whitespace-normal"
    >
      <TriangleAlertIcon aria-hidden="true" />
      {label}
    </Badge>
  )
}

/**
 * A row's amount: a month's when the item is monthly or prepaid (its
 * monthly equivalent), otherwise its period's with the period after it
 * (« 48,00 € / an »); « ~ » for a variable amount.
 */
export function RowAmount({
  item,
  credit,
}: {
  item: RecurringItemDto
  credit: boolean
}) {
  const monthly = item.termMonths !== null || item.cadence === 'monthly'
  const cents = item.termMonths
    ? item.monthlyEquivalentCents
    : item.typicalAmountCents
  return (
    <>
      {item.amountType === 'variable' && !item.termMonths ? '~ ' : ''}
      {credit ? '+' : ''}
      {formatCents(cents)}
      {!monthly && (
        <span className="text-muted-foreground text-xs font-normal">
          {' '}
          / {CADENCE_UNITS[item.cadence]}
        </span>
      )}
    </>
  )
}

/** What a row's bar measures: the owner's part of a month (#359). */
export function monthlyShare(item: RecurringItemDto) {
  return Math.round(item.ownYearlyCostCents / 12)
}

/**
 * One group of confirmed items (#545, the owner's « A · Barres »), the
 * biggest first. Each row: the item's monogram (a ring for a prepaid plan),
 * its name and amount per period, a bar of its monthly cost against the
 * page's biggest one (`maxMonthlyCents`), and under it the next date and
 * what changed (price, end, a charge after the end). Tapping a row opens
 * the editor.
 */
export function RecurringList({
  title,
  color,
  items,
  today,
  onEdit,
  maxMonthlyCents,
}: RecurringListProps) {
  if (items.length === 0) return null
  const headingId = `recurring-${title.replace(/\W+/g, '-').toLowerCase()}`
  const credit = items[0].direction === 'credit'
  const activeYearly = items
    .filter((item) => item.active && !item.ended)
    // The owner's part of an item shared with a contact (#359).
    .reduce((sum, item) => sum + item.ownYearlyCostCents, 0)
  const sorted = [...items].sort(
    (a, b) =>
      monthlyShare(b) - monthlyShare(a) || a.name.localeCompare(b.name, 'fr'),
  )
  const max = Math.max(maxMonthlyCents ?? 0, ...sorted.map(monthlyShare), 1)
  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <h3
          id={headingId}
          className="flex items-center gap-2 font-semibold break-normal"
        >
          {color && (
            <span
              aria-hidden="true"
              className="size-3 shrink-0 rounded-full"
              style={{ backgroundColor: color }}
            />
          )}
          {title}
        </h3>
        <span className="text-muted-foreground ml-auto shrink-0 text-sm whitespace-nowrap tabular-nums">
          {credit ? '+' : ''}
          {formatCents(Math.round(activeYearly / 12))}
          <span className="sr-only"> par mois</span>
        </span>
      </div>
      <ul className={ROW_LIST}>
        {sorted.map((item) => {
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onEdit(item)}
                aria-label={`Modifier ${item.name}`}
                data-active={item.active}
                className={cn(
                  ROW_BUTTON,
                  'flex min-w-0 items-center gap-3 px-3 py-2 data-[active=false]:opacity-60',
                )}
              >
                <RecurringAvatar item={item} today={today} />
                <span className="min-w-0 flex-1 space-y-1">
                  {/* The amount stays beside the name, which is cut
                      first (the editor shows it whole). */}
                  <span className="flex items-baseline gap-x-2">
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {item.name}
                    </span>
                    <span className="shrink-0 text-right font-semibold whitespace-nowrap tabular-nums">
                      <RowAmount item={item} credit={credit} />
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="bg-muted block h-1.5 overflow-hidden rounded-full"
                  >
                    <span
                      data-slot="recurring-bar"
                      className="block h-full min-w-1.5 rounded-full"
                      style={{
                        width: `${(monthlyShare(item) / max) * 100}%`,
                        backgroundColor:
                          item.categoryColor ?? 'var(--muted-foreground)',
                      }}
                    />
                  </span>
                  <span className="text-muted-foreground flex items-center gap-2 text-xs">
                    <span className="min-w-0 truncate">
                      <NextDate item={item} today={today} />
                    </span>
                    <RowSignals item={item} today={today} credit={credit} />
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
