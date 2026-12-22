import { cn, SETTING_ROW_CLASS, SettingDisc } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { ChevronRightIcon, ListIcon } from 'lucide-react'
import type { RecurringItemDto } from '#/api/types.gen'
import { ALL_MONTHS } from '#/components/shared'
import { formatCents } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import {
  describeSchedule,
  formatChargeCount,
  formatDayMonth,
  formatRunPeriod,
  formatShortMonth,
} from './format'

/** Bars drawn at most: a year of monthly charges. */
const MAX_BARS = 12

/**
 * The history of a recurring item at the end of its editor (#279, bars for
 * every price since #1253): its latest charges as bars of its section's
 * colour, then its operations a tap away.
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
  const count = formatChargeCount(item, today)
  return (
    <section
      aria-label="Historique"
      className="card-surface rounded-card overflow-hidden pt-4 pb-1.5 text-[15px]"
    >
      <div className="space-y-2 px-4 pb-2">
        {item.amountType === 'variable' && item.occurrences.length > 1 ? (
          <VariableBars item={item} today={today} color={color} />
        ) : (
          <PriceRuns item={item} today={today} color={color} />
        )}
        {count && <p className="text-muted-foreground text-[14px]">{count}</p>}
      </div>
      <Link
        to={ROUTES.transactions}
        search={{
          month: ALL_MONTHS,
          q: item.searchText,
          account: item.accountId,
        }}
        className={cn(SETTING_ROW_CLASS, 'min-h-[56px] text-[16px]')}
      >
        <SettingDisc icon={ListIcon} color="var(--chart-1)" />
        <span className="flex-1 break-normal">Voir les opérations</span>
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-[18px] shrink-0"
        />
      </Link>
    </section>
  )
}

/** One bar of the history, from 0: strong for the current price. */
function Bar({
  amountCents,
  max,
  current,
  color,
}: {
  amountCents: number
  max: number
  current: boolean
  color: string
}) {
  return (
    <span
      aria-hidden="true"
      data-latest={current}
      className="block rounded-t-[6px] rounded-b-[3px]"
      style={{
        height: `${Math.max(8, Math.round((amountCents / max) * 100))}%`,
        backgroundColor: current
          ? color
          : `color-mix(in srgb, ${color} 28%, var(--card))`,
      }}
    />
  )
}

function VariableBars({
  item,
  today,
  color,
}: {
  item: RecurringItemDto
  today: string
  color: string
}) {
  // Oldest first, left to right.
  const charges = [...item.occurrences].reverse()
  const max = Math.max(...charges.map((charge) => charge.amountCents), 1)
  const latest = item.occurrences[0]
  return (
    <>
      <p className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="font-semibold tabular-nums">
          {formatCents(latest.amountCents)} le{' '}
          {formatDayMonth(latest.date, today)}
        </span>
        <span className="text-muted-foreground text-[14px]">dernier</span>
      </p>
      <ol
        aria-label={`${charges.length} derniers prélèvements`}
        className="flex h-[80px] items-end gap-1.5 pt-1"
      >
        {charges.map((charge, index) => (
          <li
            key={charge.transactionId}
            className="flex h-full min-w-0 flex-1 flex-col justify-end"
          >
            <span className="sr-only">
              {formatDayMonth(charge.date, today)} :{' '}
              {formatCents(charge.amountCents)}
            </span>
            <Bar
              amountCents={charge.amountCents}
              max={max}
              current={index === charges.length - 1}
              color={color}
            />
          </li>
        ))}
      </ol>
      <div
        aria-hidden="true"
        className="text-muted-foreground flex gap-1.5 text-[13px]"
      >
        {charges.map((charge) => (
          <span
            key={charge.transactionId}
            className="min-w-0 flex-1 truncate text-center"
          >
            {formatShortMonth(charge.date, today)}
          </span>
        ))}
      </div>
      <p className="text-muted-foreground text-[14px]">
        D’habitude ~ {formatCents(item.typicalAmountCents)}, de{' '}
        {formatCents(item.minAmountCents)} à {formatCents(item.maxAmountCents)},{' '}
        {describeSchedule(item)}
      </p>
    </>
  )
}

/** Every charge of the price runs, oldest first, the latest kept. */
function chargesOf(runs: RecurringItemDto['amountRuns']) {
  return runs
    .flatMap((run, index) =>
      Array.from({ length: run.count }, () => ({
        amountCents: run.amountCents,
        current: index === 0,
      })),
    )
    .slice(0, MAX_BARS)
    .reverse()
}

function PriceRuns({
  item,
  today,
  color,
}: {
  item: RecurringItemDto
  today: string
  color: string
}) {
  const { amountRuns: runs } = item
  if (runs.length === 0) {
    return (
      <p className="tabular-nums">
        {formatCents(item.typicalAmountCents)} {describeSchedule(item)}
      </p>
    )
  }
  const max = Math.max(...runs.map((run) => run.amountCents), 1)
  return (
    <>
      {/* One price all along says nothing in bars. */}
      {runs.length > 1 && (
        <div
          aria-hidden
          data-slot="price-bars"
          className="flex h-[80px] items-end gap-1.5"
        >
          {chargesOf(runs).map((charge, index) => (
            <span
              key={index}
              className="flex h-full min-w-0 flex-1 flex-col justify-end"
            >
              <Bar {...charge} max={max} color={color} />
            </span>
          ))}
        </div>
      )}
      <ol aria-label="Prix successifs" className="space-y-0.5">
        {runs.map((run, index) => (
          <li
            key={`${run.from}:${run.amountCents}`}
            data-current={index === 0}
            className="text-muted-foreground data-[current=true]:text-foreground flex flex-wrap justify-between gap-x-2 data-[current=true]:font-medium"
          >
            <span>{formatRunPeriod(run, today)}</span>
            <span className="ml-auto whitespace-nowrap tabular-nums">
              {formatCents(run.amountCents)}
            </span>
          </li>
        ))}
      </ol>
    </>
  )
}
