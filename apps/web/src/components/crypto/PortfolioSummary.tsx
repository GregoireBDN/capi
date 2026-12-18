import { AnswerFigure, cn } from '@capi/ui'
import { TrendingDownIcon, TrendingUpIcon } from 'lucide-react'
import { useId } from 'react'
import type { CryptoPortfolioDto } from '#/api/types.gen'
import { formatSignedWholeEuros, formatWholeEuros } from '#/lib/money'
import { deltaTone } from './portfolio-view'

/**
 * What the coins cost, when it and the result are known: the euros
 * waiting on the exchanges are never « invested » (the owner's « A. Comme
 * un compte », #373).
 */
export function investedCoins(totals: CryptoPortfolioDto['totals']) {
  const coins =
    totals.investedCents === null
      ? null
      : totals.investedCents - totals.fiatCents
  return coins !== null && coins > 0 && totals.gainCents !== null ? coins : null
}

/**
 * Top of the page (#295), « C · Les actifs d'abord » (the owner, #1095:
 * « il y a beaucoup de chiffres »): what every crypto is worth together
 * and one line, what it gained since it was bought. No ring, no 24 h move,
 * no split bar: each asset's card carries its share.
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
  const id = useId()
  const { totals } = data
  const gain = investedCoins(totals) === null ? null : totals.gainCents
  const Trend = gain !== null && gain < 0 ? TrendingDownIcon : TrendingUpIcon
  return (
    <section
      aria-labelledby={id}
      aria-busy={refreshing || live}
      className="min-w-0 px-1"
    >
      <AnswerFigure
        className="space-y-1"
        label={<span id={id}>Valeur de vos cryptos</span>}
        value={formatWholeEuros(totals.valueCents)}
      >
        {gain !== null && (
          <p
            className={cn(
              'inline-flex items-center gap-1 text-sm font-semibold whitespace-nowrap tabular-nums',
              deltaTone(gain),
            )}
          >
            <Trend aria-hidden className="size-[1.1em]" />
            {formatSignedWholeEuros(gain)} depuis l’achat
          </p>
        )}
      </AnswerFigure>
    </section>
  )
}
