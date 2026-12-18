import { AnswerFigure, cn, formatSignedPercent, RingFigure } from '@capi/ui'
import {
  CircleDashedIcon,
  TrendingDownIcon,
  TrendingUpIcon,
} from 'lucide-react'
import { useId } from 'react'
import type { CryptoPortfolioDto } from '#/api/types.gen'
import { todayInParis } from '#/components/dates'
import {
  formatCents,
  formatSignedWholeEuros,
  formatWholeEuros,
} from '#/lib/money'
import { PortfolioChips, StatusChip } from './PortfolioChips'
import { deltaTone } from './portfolio-view'
import { splitParts } from './wallet-assets'
import { HoldingsSplit } from './WalletAccount'

function SignedCents({ cents }: { cents: number }) {
  return (
    <span className={cn('whitespace-nowrap tabular-nums', deltaTone(cents))}>
      {cents > 0 ? '+' : ''}
      {formatCents(cents)}
    </span>
  )
}

/**
 * The value as the page's big figure, the result's rate as a ring beside
 * it (as on Investissements, « C · Anneau »), the result and the day's move
 * in one coloured line under it.
 */
function ValueFigure({
  id,
  totals,
  invested,
}: {
  id: string
  totals: CryptoPortfolioDto['totals']
  /** What the coins cost, when it and the result are known. */
  invested: number | null
}) {
  const gain = invested === null ? null : totals.gainCents
  const rate = gain === null || invested === null ? null : gain / invested
  const tone =
    rate === null || rate === 0 ? 'neutral' : rate > 0 ? 'good' : 'bad'
  const Trend = rate !== null && rate < 0 ? TrendingDownIcon : TrendingUpIcon
  return (
    <AnswerFigure
      label={<span id={id}>Valeur de vos cryptos</span>}
      value={formatWholeEuros(totals.valueCents)}
      aside={
        rate !== null && (
          <RingFigure
            value={Math.min(Math.abs(rate), 1)}
            label={formatSignedPercent(rate)}
            name="Résultat"
            tone={tone}
          />
        )
      }
    >
      {(gain !== null || totals.change24hCents !== null) && (
        <p className="-mt-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm">
          {gain !== null && (
            <span
              className={cn(
                'inline-flex items-center gap-1 font-semibold whitespace-nowrap tabular-nums',
                deltaTone(gain),
              )}
            >
              <Trend aria-hidden className="size-[1.1em]" />
              <span className="sr-only">Résultat </span>
              {formatSignedWholeEuros(gain)}
            </span>
          )}
          {totals.change24hCents !== null && (
            <span className="whitespace-nowrap">
              <SignedCents cents={totals.change24hCents} />{' '}
              <span className="text-muted-foreground">sur 24 h</span>
            </span>
          )}
        </p>
      )}
    </AnswerFigure>
  )
}

/**
 * What the coins cost and what was sold this year, side by side as two
 * small figures (no grey tiles, no sentence: #1095); else why the result is
 * missing, in a pill.
 */
function PaidIn({
  data,
  invested,
  now,
}: {
  data: CryptoPortfolioDto
  invested: number | null
  now: Date
}) {
  const { totals } = data
  if (invested === null) {
    return data.assets.some((asset) => asset.valueCents !== null) ? (
      <StatusChip
        icon={<CircleDashedIcon />}
        short="Prix de revient inconnu"
        sentence="Le prix de revient de vos cryptos n’est pas encore connu : précisez d’où elles viennent sur la page de chaque compte."
      />
    ) : null
  }
  const year = todayInParis(now).slice(0, 4)
  return (
    <dl className="grid grid-cols-2 gap-2">
      <div className="min-w-0">
        <dt className="text-muted-foreground text-[0.75rem]">Investi</dt>
        <dd className="text-sm font-semibold whitespace-nowrap tabular-nums">
          {formatWholeEuros(invested)}
        </dd>
      </div>
      {totals.realised.count > 0 && (
        <div className="min-w-0">
          <dt className="text-muted-foreground text-[0.75rem]">
            Réalisé en {year}
          </dt>
          <dd
            className={cn(
              'text-sm font-semibold whitespace-nowrap tabular-nums',
              deltaTone(totals.realised.yearCents),
            )}
          >
            {formatSignedWholeEuros(totals.realised.yearCents)}
          </dd>
        </div>
      )}
    </dl>
  )
}

/**
 * Top of the page (#295), on the page in E (#1095): what every crypto is
 * worth together, its result and how much it moved over 24 hours, the
 * split by asset as the one bar, what was paid in, how fresh it is.
 */
export function PortfolioSummary({
  data,
  refreshing,
  live,
  now,
}: {
  data: CryptoPortfolioDto
  refreshing: boolean
  live: boolean
  now: Date
}) {
  const id = useId()
  const { totals } = data
  // The euros waiting on the exchanges are a part of the split, never of
  // « Investi » (the owner's « A. Comme un compte », #373): what the coins
  // cost, what they are worth, what they gained.
  const parts = [
    ...splitParts(data.assets),
    ...(totals.fiatCents > 0
      ? [
          {
            key: 'fiat',
            label: 'Euros',
            valueCents: totals.fiatCents,
            color: 'var(--chart-other)',
          },
        ]
      : []),
  ]
  const splitTotal = parts.reduce((sum, part) => sum + part.valueCents, 0)
  const coins =
    totals.investedCents === null
      ? null
      : totals.investedCents - totals.fiatCents
  const invested =
    coins !== null && coins > 0 && totals.gainCents !== null ? coins : null
  return (
    <section
      aria-labelledby={id}
      aria-busy={refreshing || live}
      className="min-w-0 space-y-4 px-1"
    >
      <ValueFigure id={id} totals={totals} invested={invested} />
      {parts.length > 1 && splitTotal > 0 && (
        <HoldingsSplit parts={parts} totalCents={splitTotal} />
      )}
      <PaidIn data={data} invested={invested} now={now} />
      <PortfolioChips
        data={data}
        refreshing={refreshing}
        live={live}
        now={now}
      />
    </section>
  )
}
