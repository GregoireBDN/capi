import { AnswerFigure, Card, cn } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { CryptoPortfolioDto, DashboardHistoryDto } from '#/api/types.gen'
import { dashboardHistoryQuery } from '#/components/dashboard'
import { PillChoice, TouchCurve } from '#/components/shared'
import type { CurvePoint } from '#/components/shared'
import { formatShortMonth } from '#/lib/calendar'
import { formatSignedWholeEuros, formatWholeEuros } from '#/lib/money'
import { CryptoRing } from './CryptoRing'
import { deltaTone } from './portfolio-view'

const PERIODS = [
  { value: 6, label: '6 mois' },
  { value: 12, label: '1 an' },
  { value: 24, label: '2 ans' },
] as const

type Period = (typeof PERIODS)[number]['value']

/** Each past month end's crypto value, the months without any left out. */
function cryptoMonthEnds(months: DashboardHistoryDto['months']): CurvePoint[] {
  return months.slice(0, -1).flatMap((month) => {
    const crypto = month.accounts.filter((a) => a.type === 'crypto')
    return crypto.length === 0
      ? []
      : [
          {
            cents: crypto.reduce((sum, a) => sum + a.balanceCents, 0),
            label: `Fin ${formatShortMonth(month.month)}`,
          },
        ]
  })
}

/**
 * In place of « Valeur » while the curve is touched: the date shown and
 * what the period gained up to it (nothing moves on the page).
 */
function WorthLine({ gain, label }: { gain: number | null; label: string }) {
  return (
    <span className="whitespace-nowrap tabular-nums">
      {label}
      {gain !== null && (
        <>
          {' · '}
          <span className={cn('font-semibold', deltaTone(gain))}>
            {formatSignedWholeEuros(gain)}
          </span>
        </>
      )}
    </span>
  )
}

/**
 * Top of the page (#295), the split as a ring left of the big figure (the
 * owner's ring, #1095, like Réserves), then like the dashboard's « Patrimoine » (the owner,
 * #1095: « plusieurs chiffres qui se chevauchent »): the value as the big
 * figure, what the period gained and the date beside it, then the month
 * ends as a curve in a card that moves the big figure when touched, its
 * periods as blue pills under it. One figure, one gain, no head on the
 * curve. The crypto accounts' month-end balances come from the dashboard's
 * history, today's value closes the curve: nothing recomputed.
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
  const [picked, setPicked] = useState<Period>(12)
  const [active, setActive] = useState<number | null>(null)
  const history = useQuery(dashboardHistoryQuery(25))
  const ends = cryptoMonthEnds(history.data?.months ?? [])
  // A longer period only once the data goes past the shorter one.
  const periods = PERIODS.filter(
    (_, i) => i === 0 || ends.length > PERIODS[i - 1].value,
  )
  const period = periods.some((p) => p.value === picked)
    ? picked
    : periods.at(-1)!.value
  const points: CurvePoint[] = [
    ...ends.slice(-period),
    { cents: data.totals.valueCents, label: 'Aujourd’hui' },
  ]
  const shown = points[active ?? points.length - 1] ?? points.at(-1)!
  const gain = points.length > 1 ? shown.cents - points[0].cents : null
  return (
    <section
      aria-label="Valeur de vos cryptos"
      aria-busy={refreshing || live}
      className="min-w-0 space-y-1.5"
    >
      <div className="px-1 pb-1.5">
        {/* The ring left (the owner, like Réserves), the figure right,
            the period's gain and the date under it. */}
        <AnswerFigure
          className="space-y-1 [&>div:first-child]:flex-row-reverse [&>div:first-child]:items-center [&>div:first-child]:justify-end [&>div:first-child]:gap-4"
          label={
            active === null ? (
              'Valeur'
            ) : (
              <WorthLine gain={gain} label={shown.label} />
            )
          }
          value={formatWholeEuros(shown.cents)}
          aside={<CryptoRing data={data} />}
        ></AnswerFigure>
      </div>
      {points.length > 2 && (
        <>
          <Card className="min-w-0 px-3 pt-4 pb-3">
            <TouchCurve
              testId="crypto"
              points={points}
              active={active}
              onActive={setActive}
              label="Valeur de vos cryptos en fin de mois"
            />
          </Card>
          {periods.length > 1 && (
            <PillChoice
              label="Période du graphique"
              value={period}
              options={periods}
              onChange={(next) => {
                setPicked(next)
                setActive(null)
              }}
              className="justify-center px-1 pt-1.5"
            />
          )}
        </>
      )}
    </section>
  )
}
