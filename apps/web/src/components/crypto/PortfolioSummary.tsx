import { AnswerFigure, Card, cn } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { TrendingDownIcon, TrendingUpIcon } from 'lucide-react'
import { useState } from 'react'
import type { CryptoPortfolioDto } from '#/api/types.gen'
import { dashboardHistoryQuery } from '#/components/dashboard'
import { PillChoice, TouchCurve } from '#/components/shared'
import {
  cryptoCurve,
  cryptoMonthEnds,
  putAndGained,
} from '@capi/shared/crypto-portfolio'
import type { CryptoPeriod } from '@capi/shared/crypto-portfolio'
import { formatSignedWholeEuros, formatWholeEuros } from '@capi/shared/money'

/**
 * What was put in, pale, then what it gained, each amount in its part of one
 * thick bar like `FlowBar` (the owner, 2027-01-02, #2006): a part is never
 * narrower than its amount.
 */
function GainBar({ totals }: { totals: CryptoPortfolioDto['totals'] }) {
  const bar = putAndGained(totals)
  if (bar === null) return null
  const Trend = bar.lost ? TrendingDownIcon : TrendingUpIcon
  const part =
    'flex min-w-max items-center gap-1.5 rounded-full px-3 whitespace-nowrap'
  return (
    <div
      role="img"
      aria-label={bar.label}
      className="mt-3 flex h-11 gap-1 text-sm font-bold tabular-nums"
    >
      <span
        className={cn(part, 'bg-primary/25 text-foreground')}
        style={{ flex: `${Math.max(bar.keptCents, 1)} 1 0%` }}
      >
        {bar.before}
        {bar.whole && (
          <span className="hidden font-medium @min-[330px]:inline">mis</span>
        )}
      </span>
      {bar.changeCents > 0 && (
        <span
          className={cn(
            part,
            'justify-end',
            bar.lost
              ? 'bg-primary/10 text-foreground'
              : 'bg-primary text-primary-foreground',
          )}
          style={{ flex: `${bar.changeCents} 1 0%` }}
        >
          <Trend className="size-4 shrink-0" />
          {bar.change}
        </span>
      )}
    </div>
  )
}

/** While the curve is touched: what the period gained up to that day. */
function TouchedAside({ gain, label }: { gain: number | null; label: string }) {
  return (
    <span className="block text-right whitespace-nowrap tabular-nums">
      {gain !== null && (
        <span className="block text-sm font-semibold">
          {formatSignedWholeEuros(gain)}
        </span>
      )}
      <span className="text-muted-foreground block text-xs font-medium">
        {label}
      </span>
    </span>
  )
}

/**
 * Top of the page (#295), calm since #2006 (the owner, 2027-01-02: the card
 * in the largest coin's colours was too much): the big figure on the page
 * without a label, what was put in and gained as one blue bar, the month
 * ends as a curve in a white card and its periods under it, like the
 * dashboard's « Patrimoine ». Touched, the curve moves the big figure, the
 * date and the period's gain beside it. The crypto accounts' month-end
 * balances come from the dashboard's history, today's value closes the
 * curve: nothing recomputed.
 */
export function PortfolioSummary({
  data,
  refreshing,
  live,
}: {
  data: CryptoPortfolioDto
  refreshing: boolean
  live: boolean
}) {
  const [picked, setPicked] = useState<CryptoPeriod>(12)
  const [active, setActive] = useState<number | null>(null)
  const history = useQuery(dashboardHistoryQuery(25))
  const ends = cryptoMonthEnds(history.data?.months ?? [])
  const { periods, period, points } = cryptoCurve(
    ends,
    data.totals.valueCents,
    picked,
  )
  const shown = points[active ?? points.length - 1] ?? points.at(-1)!
  const gain = points.length > 1 ? shown.cents - points[0].cents : null
  return (
    <section
      aria-label="Valeur de vos cryptos"
      aria-busy={refreshing || live}
      className="min-w-0 space-y-1.5"
    >
      <div className="@container px-1 pb-1.5">
        <AnswerFigure
          headName="Crypto"
          value={formatWholeEuros(shown.cents)}
          aside={
            active === null ? (
              <span />
            ) : (
              <TouchedAside gain={gain} label={shown.label} />
            )
          }
        />
        <GainBar totals={data.totals} />
      </div>
      {points.length > 2 && (
        <Card className="min-w-0 px-3 pt-4 pb-3">
          <TouchCurve
            testId="crypto"
            points={points}
            active={active}
            onActive={setActive}
            label="Valeur de vos cryptos en fin de mois"
          />
        </Card>
      )}
      {points.length > 2 && periods.length > 1 && (
        <PillChoice
          label="Période du graphique"
          value={period}
          options={periods}
          onChange={(next) => {
            setPicked(next)
            setActive(null)
          }}
          className="px-1 pt-1.5"
        />
      )}
    </section>
  )
}
