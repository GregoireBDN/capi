import { AnswerFigure, Card, cn, night } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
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

/** A part of the bar: its word over its amount, never narrower than them. */
function GainPart({
  name,
  amount,
  cents,
  className,
  color,
}: {
  name: string
  amount: string
  cents: number
  className: string
  color?: string
}) {
  return (
    <span
      className={cn(
        'flex min-w-max flex-col justify-center rounded-[8px] px-4 whitespace-nowrap',
        className,
      )}
      style={{ flex: `${Math.max(cents, 1)} 1 0%`, backgroundColor: color }}
    >
      <span className="text-[14px] leading-tight font-semibold opacity-80">
        {name}
      </span>
      <span className="text-[21px] leading-tight font-bold">{amount}</span>
    </span>
  )
}

/**
 * What was put in, pale, then what it gained, in blue, or lost, in night
 * blue, each word over its amount in one tall bar (the owner, 2027-01-02,
 * #2006, over one joined bar, two bars and two pills).
 */
function GainBar({ totals }: { totals: CryptoPortfolioDto['totals'] }) {
  const bar = putAndGained(totals)
  if (bar === null) return null
  return (
    <div
      role="img"
      aria-label={bar.label}
      className="mt-3 flex h-[68px] gap-1 overflow-hidden rounded-[22px] tabular-nums"
    >
      <GainPart
        name={bar.beforeName}
        amount={bar.before}
        cents={bar.keptCents}
        className="bg-primary/25 text-foreground"
      />
      {bar.changeCents > 0 && (
        <GainPart
          name={bar.changeName}
          amount={bar.change}
          cents={bar.changeCents}
          className={
            bar.lost ? 'text-white' : 'bg-primary text-primary-foreground'
          }
          color={bar.lost ? night('var(--primary)') : undefined}
        />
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
