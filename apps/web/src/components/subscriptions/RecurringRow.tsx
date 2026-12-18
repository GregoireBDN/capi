import { cn, Meter } from '@capi/ui'
import {
  BanIcon,
  RefreshCwIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
  UsersIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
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
 * and what changed as icons. `onColor`: on a wallet card, all white;
 * `tint`: a ticket's colour, on its amount and bar.
 */
export function RowBody({
  item,
  today,
  credit,
  max,
  onColor = false,
  tint,
}: {
  item: RecurringItemDto
  today: string
  credit: boolean
  max: number
  onColor?: boolean
  tint?: string
}) {
  return (
    <span className="min-w-0 flex-1 space-y-1">
      {/* The amount stays beside the name, which is cut
          first (the editor shows it whole). */}
      <span className="flex items-baseline gap-x-2">
        <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
        <span
          className="shrink-0 text-right font-semibold whitespace-nowrap tabular-nums"
          // A ticket's amount in its colour, darkened to read on white.
          style={
            tint
              ? { color: `color-mix(in oklab, ${tint} 80%, var(--foreground))` }
              : undefined
          }
        >
          <RowAmount item={item} credit={credit} />
        </span>
      </span>
      <Meter
        data-slot="recurring-bar"
        value={Math.round(item.ownYearlyCostCents / 12)}
        max={max}
        color={
          onColor
            ? 'white'
            : (tint ?? item.categoryColor ?? 'var(--muted-foreground)')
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
 * An item as a bill (« Tickets », the fixed costs under the wallet): a stub
 * in its colour with its initial (or its prepaid ring), a dashed tear line,
 * then the white body with the row. A tap opens the editor.
 */
export function TicketRow({
  item,
  today,
  color,
  onOpen,
  children,
}: {
  item: RecurringItemDto
  today: string
  color: string
  onOpen: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Modifier ${item.name}`}
      data-active={item.active}
      data-look="tickets"
      className="focus-visible:ring-ring/50 rounded-card flex w-full min-w-0 text-left outline-none drop-shadow-[0_6px_8px_rgb(15_23_42/0.10)] focus-visible:ring-[3px] active:scale-[0.99] data-[active=false]:opacity-60 data-[active=false]:grayscale motion-safe:transition-transform"
    >
      <span
        data-slot="ticket-stub"
        className="grid w-[2.75rem] shrink-0 place-items-center rounded-l-[1rem] rounded-r-[0.25rem]"
        style={{ background: walletFill(color) }}
      >
        <WalletAvatar item={item} today={today} />
      </span>
      {/* The tear line: dashes in the page's colour between stub and body. */}
      <span
        aria-hidden="true"
        className="border-background my-1.5 w-0 shrink-0 border-l-2 border-dashed"
      />
      <span className="bg-card flex min-w-0 flex-1 items-center rounded-l-[0.25rem] rounded-r-[1rem] px-3 py-2">
        {children}
      </span>
    </button>
  )
}
