import { Badge, cn } from '@capi/ui'
import {
  BanIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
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
  periodAfter,
  shareText,
} from './format'

interface RecurringListProps {
  title: string
  items: RecurringItemDto[]
  /** The page's biggest monthly cost, so every section's bars compare. */
  maxMonthlyCents?: number
  today: string
  onEdit: (item: RecurringItemDto) => void
}

function NextDate({ item, today }: { item: RecurringItemDto; today: string }) {
  if (!item.active)
    return <>Dernière fois {formatRelativeDay(item.lastSeenDate, today)}</>
  if (!item.nextExpectedDate) return null
  const { endedOn } = item
  if (endedOn !== null && item.nextExpectedDate >= endedOn)
    return item.termMonths ? (
      <>
        Payé jusqu’au {formatDayMonth(item.nextExpectedDate, today)}, pas de
        renouvellement
      </>
    ) : (
      <>Plus de prélèvement attendu</>
    )
  const late = item.nextExpectedDate < today
  if (item.termMonths) {
    // A renewal is years away: its date says more than « dans 412 jours ».
    const soon = Math.abs(daysBetween(today, item.nextExpectedDate)) <= 30
    return (
      <>
        Renouvellement{' '}
        {soon
          ? formatRelativeDay(item.nextExpectedDate, today)
          : `le ${formatDayMonth(item.nextExpectedDate, today)}`}
      </>
    )
  }
  const last =
    endedOn !== null && periodAfter(item, item.nextExpectedDate) >= endedOn
  return (
    <>
      {late ? 'Attendu ' : 'Prochain '}
      {formatRelativeDay(item.nextExpectedDate, today)}
      {last ? ' · dernière échéance' : ''}
    </>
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
      {credit ? '+' : ''}
      {item.amountType === 'variable' && !item.termMonths ? '~ ' : ''}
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
        <h3 id={headingId} className="font-semibold break-normal">
          {title}
        </h3>
        <span className="text-muted-foreground ml-auto shrink-0 text-sm whitespace-nowrap tabular-nums">
          {credit ? '+' : ''}
          {formatCents(Math.round(activeYearly / 12))} / mois
        </span>
      </div>
      <ul className={ROW_LIST}>
        {sorted.map((item) => {
          const priceChange = formatPriceChange(item, today)
          const end = formatEnd(item, today)
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onEdit(item)}
                aria-label={`Modifier ${item.name}`}
                data-active={item.active}
                className={cn(
                  ROW_BUTTON,
                  'flex min-w-0 items-center gap-3 p-3 data-[active=false]:opacity-70',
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
                  <span className="flex flex-wrap justify-between gap-x-2 text-xs">
                    <span className="text-muted-foreground">
                      <NextDate item={item} today={today} />
                    </span>
                    {priceChange && (
                      <span
                        className={cn(
                          'ml-auto flex shrink-0 items-center gap-1 font-medium whitespace-nowrap',
                          (item.priceChangeCents ?? 0) > 0 === !credit
                            ? 'text-warning-foreground dark:text-warning'
                            : 'text-success-foreground dark:text-success',
                        )}
                      >
                        {(item.priceChangeCents ?? 0) > 0 ? (
                          <TrendingUpIcon
                            aria-hidden="true"
                            className="size-3.5"
                          />
                        ) : (
                          <TrendingDownIcon
                            aria-hidden="true"
                            className="size-3.5"
                          />
                        )}
                        {priceChange}
                      </span>
                    )}
                  </span>
                  {item.termMonths && (
                    <span className="text-muted-foreground block text-xs tabular-nums">
                      Prépayé · {formatCents(item.typicalAmountCents)} pour{' '}
                      {item.termMonths} mois
                    </span>
                  )}
                  {item.share && (
                    <span className="text-muted-foreground block text-xs">
                      {shareText(item)}
                    </span>
                  )}
                  {end && (
                    <span className="flex items-center gap-1 text-xs font-medium">
                      <BanIcon aria-hidden="true" className="size-3.5" />
                      {end}
                    </span>
                  )}
                  {(item.chargedAfterEnd || (!item.active && !end)) && (
                    <span className="flex flex-wrap gap-1.5 pt-1">
                      <ChargedAfterEndBadge item={item} today={today} />
                      {!item.active && !end && (
                        <Badge variant="secondary" outline>
                          Inactif
                        </Badge>
                      )}
                    </span>
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
