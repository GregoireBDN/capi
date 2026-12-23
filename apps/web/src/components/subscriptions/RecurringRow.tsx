import { cn, Meter } from '@capi/ui'
import {
  BanIcon,
  RefreshCwIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
  UsersIcon,
} from 'lucide-react'
import type { RecurringItemDto } from '#/api/types.gen'
import { formatCents } from '@capi/shared/money'
import { daysBetween } from '@capi/shared/days'
import {
  CADENCE_UNITS,
  formatChargedAfterEnd,
  formatDayMonth,
  formatEnd,
  formatPriceChange,
  formatRelativeDay,
  shareText,
} from './format'

/**
 * A row's one line under its bar (#545: the details are in the editor): when
 * the next charge comes, a prepaid plan's renewal date, an end that comes
 * first, or when an inactive series was last seen.
 */
function NextDate({
  item,
  today,
  color,
}: {
  item: RecurringItemDto
  today: string
  color: string
}) {
  if (!item.active)
    return (
      <span className="min-w-0 truncate">
        Inactif · {formatRelativeDay(item.lastSeenDate, today)}
      </span>
    )
  const next = item.nextExpectedDate
  const { endedOn } = item
  if (endedOn !== null && (next === null || next >= endedOn)) {
    return (
      <span className="flex min-w-0 items-center gap-1">
        <BanIcon aria-hidden="true" className="size-3.5 shrink-0" />
        <span className="min-w-0 truncate">
          fin le {formatDayMonth(endedOn, today)}
        </span>
      </span>
    )
  }
  if (!next) return null
  if (item.termMonths) {
    return (
      <span className="flex min-w-0 items-center gap-1">
        <RefreshCwIcon aria-hidden="true" className="size-3.5 shrink-0" />
        <span className="min-w-0 truncate">
          <span className="sr-only">Renouvellement </span>
          {Math.abs(daysBetween(today, next)) <= 30
            ? formatRelativeDay(next, today)
            : formatDayMonth(next, today)}
        </span>
      </span>
    )
  }
  const days = daysBetween(today, next)
  // Soon (under 10 days): in the section's colour, so the eye finds it.
  if (days >= 0 && days < SOON_DAYS) {
    return (
      <span
        data-soon
        className="min-w-0 truncate font-bold"
        style={{ color: soonText(color) }}
      >
        {formatRelativeDay(next, today)}
      </span>
    )
  }
  return (
    <span className="min-w-0 truncate">{formatRelativeDay(next, today)}</span>
  )
}

/** A next charge this close is drawn in its section's colour. */
const SOON_DAYS = 10

/** The section's colour, a little darker so it reads as text. */
function soonText(color: string) {
  return `color-mix(in oklab, ${color} 80%, var(--foreground))`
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

/**
 * What a confirmed item's row says (#545): its name and amount, a bar of
 * its monthly cost against the page's biggest (`max`) in its section's
 * `color`, then its next date (in that colour when it is soon) and what
 * changed as icons.
 */
export function RowBody({
  item,
  today,
  credit,
  max,
  color,
}: {
  item: RecurringItemDto
  today: string
  credit: boolean
  max: number
  color: string
}) {
  return (
    <span className="min-w-0 flex-1 space-y-1">
      {/* The name alone on its line, so it stays whole beside the
          chevron (2026-12-19); the amount leads the line under the bar,
          like the rows of « À traiter ». */}
      <span className="block truncate font-medium">{item.name}</span>
      <Meter
        data-slot="recurring-bar"
        value={Math.round(item.ownYearlyCostCents / 12)}
        max={max}
        color={color}
        minFill="0.375rem"
      />
      <span className="text-muted-foreground flex items-center gap-2 text-xs">
        {/* The amount stays whole; only the date gives way, with an
            ellipsis of its own (a 320px phone, #668). */}
        <span className="flex min-w-0 items-center">
          <span
            className="text-foreground shrink-0 font-semibold whitespace-nowrap tabular-nums"
            style={credit ? { color: soonText(color) } : undefined}
          >
            <RowAmount item={item} credit={credit} />
          </span>
          <span className="shrink-0 whitespace-pre"> · </span>
          <NextDate item={item} today={today} color={color} />
        </span>
        <RowSignals item={item} today={today} credit={credit} />
      </span>
    </span>
  )
}
