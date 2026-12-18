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
import { formatCents } from '#/lib/money'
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
import { WalletAvatar } from './RecurringAvatar'
import { walletFill } from './wallet'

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
 * its monthly cost against the page's biggest (`max`), then its next date
 * and what changed as icons. `onColor`: on a wallet card, all white.
 */
export function RowBody({
  item,
  today,
  credit,
  max,
  onColor = false,
}: {
  item: RecurringItemDto
  today: string
  credit: boolean
  max: number
  onColor?: boolean
}) {
  return (
    <span className="min-w-0 flex-1 space-y-1">
      {/* The amount stays beside the name, which is cut
          first (the editor shows it whole). */}
      <span className="flex items-baseline gap-x-2">
        <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
        <span className="shrink-0 text-right font-semibold whitespace-nowrap tabular-nums">
          <RowAmount item={item} credit={credit} />
        </span>
      </span>
      <Meter
        data-slot="recurring-bar"
        value={Math.round(item.ownYearlyCostCents / 12)}
        max={max}
        color={
          onColor ? 'white' : (item.categoryColor ?? 'var(--muted-foreground)')
        }
        track={onColor ? 'tint' : undefined}
        minFill="0.375rem"
      />
      <span
        className={cn(
          'flex items-center gap-2 text-xs',
          onColor ? 'text-white/85' : 'text-muted-foreground',
        )}
      >
        <span className="min-w-0 truncate">
          <NextDate item={item} today={today} />
        </span>
        <RowSignals item={item} today={today} credit={credit} />
      </span>
    </span>
  )
}

/**
 * An item as a tile of its colour (« B · Mosaïque », the fixed costs under
 * the wallet): its name, its amount large, a white bar of its monthly cost
 * against the page's biggest, then its next date and signals. The biggest
 * (`lead`) spans the grid with a bigger amount. A tap opens the editor.
 */
export function MosaicTile({
  item,
  today,
  credit,
  max,
  color,
  lead,
  onOpen,
}: {
  item: RecurringItemDto
  today: string
  credit: boolean
  max: number
  color: string
  lead: boolean
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Modifier ${item.name}`}
      data-active={item.active}
      data-look="mosaic"
      style={{ background: walletFill(color) }}
      className={cn(
        'focus-visible:ring-ring/50 relative flex h-full w-full min-w-0 flex-col justify-between gap-2 overflow-hidden rounded-[1.125rem] p-3 text-left text-white shadow-[0_10px_20px_-14px_rgb(0_0_0/0.6)] outline-none focus-visible:ring-[3px] active:scale-[0.99] data-[active=false]:opacity-60 data-[active=false]:grayscale motion-safe:transition-transform [&_span]:text-inherit!',
        lead && 'min-h-[5.5rem]',
      )}
    >
      {lead && (
        // The lead tile's sheen, like the « Prochain » card.
        <span
          aria-hidden="true"
          className="absolute -top-8 -right-8 size-32 rounded-full bg-white/12"
        />
      )}
      {/* Name only: a prepaid plan says ↻ on its date line, and a ring
          left too little room for the name at 320px. */}
      <span className="relative flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-[0.75rem] font-semibold">
          {item.name}
        </span>
      </span>
      <span className="relative block space-y-1">
        <span
          className={cn(
            'block font-bold whitespace-nowrap tabular-nums',
            lead
              ? 'font-figure text-[1.75rem] leading-none'
              : 'text-[0.875rem]',
          )}
        >
          <RowAmount item={item} credit={credit} />
        </span>
        <Meter
          data-slot="recurring-bar"
          value={Math.round(item.ownYearlyCostCents / 12)}
          max={max}
          color="white"
          track="tint"
          minFill="0.375rem"
        />
        <span className="flex items-center gap-2 text-[0.625rem] text-white/85">
          <span className="min-w-0 truncate">
            <NextDate item={item} today={today} />
          </span>
          <RowSignals item={item} today={today} credit={credit} />
        </span>
      </span>
    </button>
  )
}
