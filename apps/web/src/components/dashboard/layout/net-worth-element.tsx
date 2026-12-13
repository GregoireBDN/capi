import { cn, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { DashboardOverviewDto, DashboardWidgetDto } from '#/api/types.gen'
import { formatSignedWholeEuros, formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { dashboardHistoryQuery } from '../queries'
import { ElementCard, NoAccountLeft, pickAccounts } from './element-card'

const WORTH_PERIODS = [1, 3, 10] as const
type WorthPeriod = (typeof WORTH_PERIODS)[number]
const WORTH_PERIOD_KEY = 'capi.dashboard.netWorthYears'

/** The period last picked on this device; storage may be refused. */
function storedPeriod(): WorthPeriod {
  try {
    const value = Number(localStorage.getItem(WORTH_PERIOD_KEY))
    return (WORTH_PERIODS as readonly number[]).includes(value)
      ? (value as WorthPeriod)
      : 1
  } catch {
    return 1
  }
}

/** « 1 an · 3 ans · 10 ans » as a small segmented control. */
function PeriodSwitch({
  periods,
  value,
  onChange,
}: {
  periods: readonly WorthPeriod[]
  value: WorthPeriod
  onChange: (period: WorthPeriod) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Période"
      className="bg-muted flex rounded-full p-0.5 text-xs font-medium"
    >
      {periods.map((period) => (
        <button
          key={period}
          type="button"
          role="radio"
          aria-checked={value === period}
          onClick={() => onChange(period)}
          className={cn(
            'focus-visible:ring-ring min-h-8 flex-1 rounded-full px-2.5 whitespace-nowrap outline-none focus-visible:ring-2',
            value === period
              ? 'glass-well text-foreground'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {period === 1 ? '1 an' : `${period} ans`}
        </button>
      ))}
    </div>
  )
}

/** The month ends as a line over a soft area. */
function WorthCurve({ values }: { values: number[] }) {
  const w = 300
  const h = 64
  const low = Math.min(...values)
  const high = Math.max(...values)
  const span = high - low || 1
  const x = (i: number) => (i / (values.length - 1)) * w
  const y = (v: number) => h - 4 - ((v - low) / span) * (h - 8)
  const line = values
    .map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
    .join(' ')
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className="block h-16 w-full overflow-visible"
    >
      <path
        d={`${line} L${w},${h} L0,${h} Z`}
        className="fill-primary/10"
        stroke="none"
      />
      <path
        d={line}
        fill="none"
        strokeWidth="2"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        className="stroke-primary"
      />
    </svg>
  )
}

/**
 * « Patrimoine » (#495, the owner's « A »): today's net worth in large and
 * what it gained over the period beside it, the month ends as a curve, and
 * « 1 an · 3 ans · 10 ans » under it, picked on the card (remembered on the
 * device), never a setting. A period the data does not reach is not
 * offered. On chosen accounts it is titled « n comptes », never passed off
 * as the whole, and every figure is those accounts' own.
 */
export function NetWorthElement({
  overview,
  widget,
  onEdit,
}: {
  overview: DashboardOverviewDto
  widget: DashboardWidgetDto
  onEdit?: () => void
}) {
  const [picked, setPicked] = useState<WorthPeriod>(storedPeriod)
  // Ten years of month ends at once: switching is instant.
  const history = useQuery(dashboardHistoryQuery(10 * 12 + 1))
  const chosen = widget.accountIds
  const accounts =
    chosen === null ? null : pickAccounts(overview.accounts, chosen)
  const title =
    accounts === null
      ? 'Patrimoine'
      : `Patrimoine · ${accounts.length === 1 ? '1 compte' : `${accounts.length} comptes`}`
  if (accounts?.length === 0) {
    return (
      <ElementCard title="Patrimoine" to={ROUTES.accounts}>
        <NoAccountLeft onEdit={onEdit} />
      </ElementCard>
    )
  }
  const ids = accounts === null ? null : new Set(accounts.map((a) => a.id))
  const total =
    accounts === null
      ? overview.netWorth.totalCents
      : accounts.reduce((sum, account) => sum + (account.balanceCents ?? 0), 0)
  // Each past month end's value, the months before any balance left out;
  // today's figure closes the curve.
  const ends = (history.data?.months ?? []).slice(0, -1).flatMap((month) => {
    const value =
      ids === null
        ? month.netWorthCents
        : month.accounts.some((account) => ids.has(account.accountId))
          ? month.accounts
              .filter((account) => ids.has(account.accountId))
              .reduce((sum, account) => sum + account.balanceCents, 0)
          : null
    return value === null ? [] : [value]
  })
  // A longer period only once the data goes past the shorter one.
  const periods = WORTH_PERIODS.filter(
    (_, i) => i === 0 || ends.length > WORTH_PERIODS[i - 1] * 12 + 1,
  )
  const period = periods.includes(picked) ? picked : periods.at(-1)!
  const values = [...ends.slice(-period * 12), total]
  const gain = values.length > 1 ? total - values[0] : null
  function pick(next: WorthPeriod) {
    setPicked(next)
    try {
      localStorage.setItem(WORTH_PERIOD_KEY, String(next))
    } catch {
      // Not remembered: the card still switches.
    }
  }
  return (
    <ElementCard title={title} to={ROUTES.accounts}>
      <div className="space-y-3 px-2 pb-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span
            data-testid="net-worth"
            className="text-[2rem] leading-tight font-semibold tracking-tight whitespace-nowrap tabular-nums"
          >
            {formatWholeEuros(total)}
          </span>
          {gain !== null && (
            <span
              data-testid="net-worth-gain"
              className={cn(
                'text-sm font-medium whitespace-nowrap tabular-nums',
                gain >= 0 ? 'text-chart-delta-good' : 'text-chart-delta-bad',
              )}
            >
              {formatSignedWholeEuros(gain)}
            </span>
          )}
        </div>
        {history.isPending ? (
          <Skeleton className="h-16 w-full" />
        ) : (
          values.length > 2 && (
            <>
              <WorthCurve values={values} />
              {periods.length > 1 && (
                <PeriodSwitch
                  periods={periods}
                  value={period}
                  onChange={pick}
                />
              )}
            </>
          )
        )}
      </div>
    </ElementCard>
  )
}

/* ---------------------------------------------------------------------------
 * Argent dû
 * ------------------------------------------------------------------------- */
