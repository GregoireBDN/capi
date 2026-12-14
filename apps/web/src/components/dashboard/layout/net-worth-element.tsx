import { AnswerFigure, Card, cn, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { DashboardOverviewDto, DashboardWidgetDto } from '#/api/types.gen'
import { formatSignedWholeEuros, formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { dashboardHistoryQuery } from '../queries'
import {
  ElementCard,
  ElementTitle,
  NoAccountLeft,
  pickAccounts,
} from './element-card'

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

/**
 * « 1 an · 3 ans · 10 ans » as words at the top right of the curve's card,
 * the picked one in ink and underlined in the action blue (owner,
 * 2026-12-14, « B · Mots soulignés », larger: the segmented control read
 * poorly).
 */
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
      className="flex justify-end gap-5 text-sm font-semibold"
    >
      {periods.map((period) => (
        <button
          key={period}
          type="button"
          role="radio"
          aria-checked={value === period}
          onClick={() => onChange(period)}
          className={cn(
            'focus-visible:ring-ring relative rounded-sm border-b-2 pb-0.5 whitespace-nowrap outline-none focus-visible:ring-2 pointer-coarse:touch-hitbox',
            value === period
              ? 'text-foreground border-primary'
              : 'text-muted-foreground hover:text-foreground border-transparent',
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
  const h = 80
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
      className="block h-20 w-full overflow-visible"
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
 * « Patrimoine » (#495, the owner's « A »): today's net worth as the card's
 * big figure (#1089) and what it gained over the period under it, the
 * month ends as a curve, and « 1 an · 3 ans · 10 ans » under it, picked on
 * the card (remembered on the device), never a setting. A period the data does not reach is not
 * offered. On chosen accounts « n comptes » goes under the title, never passed off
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
  // On chosen accounts, « n comptes » under the title, smaller and muted
  // (owner, 2026-12-14), never passed off as the whole.
  const subtitle =
    accounts === null
      ? undefined
      : accounts.length === 1
        ? '1 compte'
        : `${accounts.length} comptes`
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
    // No card (owner, 2026-12-14, « A · Sur la page »): the figure and its
    // gain side by side on the page, as on « Le mois » and « Placements »,
    // then only the curve and its periods in a card.
    <section className="min-w-0 space-y-1.5">
      <ElementTitle
        title="Patrimoine"
        subtitle={subtitle}
        to={ROUTES.accounts}
      />
      <div className="px-1 pb-1.5">
        <AnswerFigure
          size="page"
          data-testid="net-worth"
          value={formatWholeEuros(total)}
          aside={
            gain !== null && (
              <span
                data-testid="net-worth-gain"
                className={cn(
                  'text-sm font-semibold whitespace-nowrap tabular-nums',
                  gain >= 0 ? 'text-chart-delta-good' : 'text-chart-delta-bad',
                )}
              >
                {formatSignedWholeEuros(gain)}
              </span>
            )
          }
        />
      </div>
      {/* Only the curve in a card (owner, 2026-12-14). */}
      {history.isPending ? (
        <Skeleton className="h-20 w-full rounded-2xl" />
      ) : (
        values.length > 2 && (
          <Card className="min-w-0 gap-3 px-3 py-3">
            {periods.length > 1 && (
              <PeriodSwitch periods={periods} value={period} onChange={pick} />
            )}
            <WorthCurve values={values} />
          </Card>
        )
      )}
    </section>
  )
}

/* ---------------------------------------------------------------------------
 * Argent dû
 * ------------------------------------------------------------------------- */
