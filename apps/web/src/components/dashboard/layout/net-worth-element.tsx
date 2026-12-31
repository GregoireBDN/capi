import { AnswerFigure, Card, cn, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { DashboardOverviewDto, DashboardWidgetDto } from '#/api/types.gen'
import {
  monthEnds,
  pickAccounts,
  WORTH_MONTHS,
  WORTH_PERIODS,
  worthCurve,
  worthPointLabel,
} from '@capi/shared/dashboard'
import type { WorthPeriod } from '@capi/shared/dashboard'
import { formatSignedWholeEuros, formatWholeEuros } from '@capi/shared/money'
import { ROUTES } from '#/lib/routes'
import { TouchCurve } from '#/components/shared'
import { dashboardHistoryQuery } from '../queries'
import { ElementCard, ElementTitle, NoAccountLeft } from './element-card'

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
 * « 1 an · 3 ans · 10 ans » under the curve's card, on the left (owner,
 * 2026-12-17, #1177), the picked one on a solid blue pill with white text,
 * like the month bar's keys (owner, 2026-12-14, « C · Pastille bleue »;
 * underlined words read poorly).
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
      className="flex gap-1.5 text-sm font-semibold"
    >
      {periods.map((period) => (
        <button
          key={period}
          type="button"
          role="radio"
          aria-checked={value === period}
          onClick={() => onChange(period)}
          className={cn(
            'focus-visible:ring-ring relative rounded-full px-3.5 py-1.5 whitespace-nowrap outline-none focus-visible:ring-2 pointer-coarse:touch-hitbox',
            value === period
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {period === 1 ? '1 an' : `${period} ans`}
        </button>
      ))}
    </div>
  )
}

/**
 * Beside the big figure, always: what the period gained up to the point
 * shown, and that point's date, « Aujourd’hui » until a month end is
 * touched (owner, 2026-12-17).
 */
function WorthAside({ gain, label }: { gain: number | null; label: string }) {
  return (
    <span className="block text-right whitespace-nowrap tabular-nums">
      {gain !== null && (
        <span
          data-testid="net-worth-gain"
          className={cn(
            'block text-sm font-semibold',
            gain >= 0 ? 'text-chart-delta-good' : 'text-chart-delta-bad',
          )}
        >
          {formatSignedWholeEuros(gain)}
        </span>
      )}
      <span
        data-testid="net-worth-date"
        className="text-muted-foreground block text-xs font-medium"
      >
        {label}
      </span>
    </span>
  )
}

/** « 1 compte », « 9 comptes ». */
function countLabel(count: number): string {
  return count === 1 ? '1 compte' : `${count} comptes`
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
  const [active, setActive] = useState<number | null>(null)
  const history = useQuery(dashboardHistoryQuery(WORTH_MONTHS))
  const chosen = widget.accountIds
  const accounts =
    chosen === null ? null : pickAccounts(overview.accounts, chosen)
  // On chosen accounts, « n comptes » under the title, smaller and muted
  // (owner, 2026-12-14), never passed off as the whole.
  const subtitle = accounts === null ? undefined : countLabel(accounts.length)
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
  const ends = monthEnds(history.data?.months ?? [], ids)
  const { periods, period, points } = worthCurve(ends, total, picked)
  const shown = points[active ?? points.length - 1] ?? points.at(-1)!
  const gain = points.length > 1 ? shown.cents - points[0].cents : null
  function pick(next: WorthPeriod) {
    setPicked(next)
    setActive(null)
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
          headName="Patrimoine"
          value={formatWholeEuros(shown.cents)}
          aside={<WorthAside gain={gain} label={worthPointLabel(shown)} />}
        />
      </div>
      {/* Only the curve in a card (owner, 2026-12-14), its periods under it
          on the page (owner, 2026-12-17, #1177 « A · Sous la carte »). */}
      {history.isPending ? (
        <Skeleton className="h-20 w-full rounded-2xl md:h-[268px]" />
      ) : (
        points.length > 2 && (
          <>
            <Card className="min-w-0 px-3 pt-4 pb-3">
              <TouchCurve
                label="Patrimoine en fin de mois"
                testId="net-worth"
                points={points.map((point) => ({
                  cents: point.cents,
                  label: worthPointLabel(point),
                  month: point.month,
                }))}
                active={active}
                onActive={setActive}
              />
            </Card>
            {periods.length > 1 && (
              <div className="px-1 pt-1.5">
                <PeriodSwitch
                  periods={periods}
                  value={period}
                  onChange={pick}
                />
              </div>
            )}
          </>
        )
      )}
    </section>
  )
}

/* ---------------------------------------------------------------------------
 * Argent dû
 * ------------------------------------------------------------------------- */
