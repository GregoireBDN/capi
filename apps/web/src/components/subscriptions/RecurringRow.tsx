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
import { shareText } from '@capi/shared/charge-part'
import { nextDate, rowAmount } from '@capi/shared/recurring-page'
import {
  formatChargedAfterEnd,
  formatEnd,
  formatPriceChange,
} from '@capi/shared/recurring'

/**
 * A row's one line under its bar (#545, `nextDate`): an icon for an end or
 * a renewal, the section's colour when the charge is soon.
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
  const next = nextDate(item, today)
  if (!next) return null
  if (next.kind === 'end' || next.kind === 'renewal') {
    const Icon = next.kind === 'end' ? BanIcon : RefreshCwIcon
    return (
      <span className="flex min-w-0 items-center gap-1">
        <Icon aria-hidden="true" className="size-3.5 shrink-0" />
        <span className="min-w-0 truncate">
          {next.kind === 'renewal' && (
            <span className="sr-only">Renouvellement </span>
          )}
          {next.text}
        </span>
      </span>
    )
  }
  // Soon (under 10 days): in the section's colour, so the eye finds it.
  if (next.kind === 'soon') {
    return (
      <span
        data-soon
        className="min-w-0 truncate font-bold"
        style={{ color: soonText(color) }}
      >
        {next.text}
      </span>
    )
  }
  return <span className="min-w-0 truncate">{next.text}</span>
}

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
  const shared = shareText(item)
  if (!priceChange && !showsEnd && !charged && !shared) return null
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
      {shared && (
        <span className="text-muted-foreground flex items-center">
          <UsersIcon aria-hidden="true" />
          <span className="sr-only">{shared}</span>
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

/** A row's amount (`rowAmount`), its period after it when not a month's. */
export function RowAmount({
  item,
  credit,
}: {
  item: RecurringItemDto
  credit: boolean
}) {
  const { amount, unit } = rowAmount(item, credit)
  return (
    <>
      {amount}
      {unit && (
        <span className="text-muted-foreground text-xs font-normal">
          {' '}
          / {unit}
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
