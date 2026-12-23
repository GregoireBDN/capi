import { cn, formatSignedPercent } from '@capi/ui'
import { TrendingDownIcon, TrendingUpIcon } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import type { CryptoPortfolioDto } from '#/api/types.gen'
import { formatSignedWholeEuros } from '@capi/shared/money'
import { isHexColor } from './asset-colors'
import { CoinLogo } from './CoinLogo'
import { shareText, splitParts } from './wallet-assets'
import type { SplitPart } from './wallet-assets'

/** The split bar's parts, white, each one paler than the larger before it. */
const PART_OPACITY = [1, 0.7, 0.45, 0.3, 0.2, 0.15]
/** Logos stacked at the card's corner, the largest parts first. */
const STACKED_LOGOS = 3

function heroParts(data: CryptoPortfolioDto): SplitPart[] {
  return [
    ...splitParts(data.assets),
    ...(data.totals.fiatCents > 0
      ? [
          {
            key: 'fiat',
            label: '€',
            valueCents: data.totals.fiatCents,
            color: 'var(--chart-other)',
          },
        ]
      : []),
  ]
}

const partName = (part: SplitPart) =>
  part.label === '€' ? 'Euros' : part.label

/**
 * The card's colour: the largest coin's own (BTC orange), lighter at the
 * top left, deeper at the bottom right; the app's blue when it has none.
 */
function cardStyle(color: string | undefined): CSSProperties {
  const base =
    color !== undefined && isHexColor(color) ? color : 'var(--primary)'
  return {
    background: `linear-gradient(140deg, color-mix(in oklab, ${base} 78%, white) 0%, ${base} 45%, color-mix(in oklab, ${base} 78%, black) 100%)`,
    boxShadow: `0 18px 36px -18px ${base}`,
  }
}

/** The split as a white bar and its shares written under it. */
function SplitLine({ parts }: { parts: SplitPart[] }) {
  const total = parts.reduce((sum, part) => sum + part.valueCents, 0)
  if (total <= 0) return null
  return (
    <div
      role="img"
      aria-label={`Répartition : ${parts
        .map((part) => `${partName(part)} ${shareText(part.valueCents, total)}`)
        .join(', ')}`}
      className="space-y-1.5"
    >
      <div aria-hidden className="flex gap-1">
        {parts.map((part, i) => (
          <span
            key={part.key}
            className="h-2.5 min-w-2.5 rounded-full bg-white"
            style={{
              flexGrow: part.valueCents,
              flexBasis: 0,
              opacity: PART_OPACITY[i] ?? PART_OPACITY.at(-1),
            }}
          />
        ))}
      </div>
      <p
        aria-hidden
        className="flex flex-wrap gap-x-3 text-[0.6rem] font-semibold tabular-nums opacity-90"
      >
        {parts.map((part) => (
          <span key={part.key} className="whitespace-nowrap">
            {part.label} {shareText(part.valueCents, total)}
          </span>
        ))}
      </p>
    </div>
  )
}

/** The largest coins' logos, overlapping, at the card's top right. */
function LogoStack({ parts }: { parts: SplitPart[] }) {
  return (
    <div aria-hidden className="flex shrink-0 items-center pt-1">
      {parts.slice(0, STACKED_LOGOS).map((part, i) => (
        <CoinLogo
          key={part.key}
          symbol={part.label}
          color={part.color}
          className={cn(
            'relative size-[38px] ring-white',
            i > 0 && '-ml-[8px]',
          )}
          style={{ zIndex: STACKED_LOGOS - i }}
        />
      ))}
    </div>
  )
}

/**
 * The top of the Crypto page as a card in the largest coin's colours (the
 * owner's « L · Carte orange », #1095: « plus visuel », « plus Pepsi »):
 * the big figure and what it gained since bought, the coins' logos at the
 * corner, the split as a white bar, then the curve across the card's foot,
 * drawn in white. Everything in it is white on the colour.
 */
export function CryptoHero({
  data,
  figure,
  chip,
  curve,
}: {
  data: CryptoPortfolioDto
  /** The label and the big figure, with what sits under it. */
  figure: ReactNode
  /** Under the figure, across the card: what the coins gained. */
  chip: ReactNode
  /** The touchable curve, or nothing when there are too few month ends. */
  curve: ReactNode
}) {
  const parts = heroParts(data)
  return (
    <div
      className="@container overflow-hidden rounded-[28px] px-4 pt-4 text-white [--foreground:#fff] [--muted-foreground:rgb(255_255_255/0.85)]"
      style={cardStyle(parts[0]?.color)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">{figure}</div>
        {parts.length > 0 && <LogoStack parts={parts} />}
      </div>
      {chip && <div className="mt-2">{chip}</div>}
      <div className="mt-4 pb-4">
        <SplitLine parts={parts} />
      </div>
      {curve && (
        // The shared curve in white: its colours are the theme's, set here.
        <div className="-mx-4 [--card:transparent] [--primary:#fff] [--ring:#fff]">
          {curve}
        </div>
      )}
    </div>
  )
}

/**
 * What the coins gained since bought, as a white chip under the big
 * figure: the euros and the rate. Nothing when the cost is unknown. The
 * euros waiting on the exchanges are never « invested » (#373).
 */
export function SinceBoughtChip({
  totals,
}: {
  totals: CryptoPortfolioDto['totals']
}) {
  const invested =
    totals.investedCents === null
      ? null
      : totals.investedCents - totals.fiatCents
  const gain = totals.gainCents
  if (invested === null || invested <= 0 || gain === null) return null
  const rate = gain / invested
  const Trend = rate < 0 ? TrendingDownIcon : TrendingUpIcon
  return (
    <p className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[0.65rem] leading-none font-bold whitespace-nowrap tabular-nums">
      <span className="sr-only">Depuis l’achat : </span>
      <Trend aria-hidden className="size-[1.1em]" />
      {formatSignedWholeEuros(gain)}
      <span className="font-semibold opacity-80">
        · {formatSignedPercent(rate)}
      </span>
    </p>
  )
}
