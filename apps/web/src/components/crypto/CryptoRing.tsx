import { cn, formatSignedPercent } from '@capi/ui'
import { TrendingDownIcon, TrendingUpIcon } from 'lucide-react'
import type { CryptoPortfolioDto } from '#/api/types.gen'
import { formatSignedWholeEuros } from '#/lib/money'
import { deltaTone } from './portfolio-view'
import { shareText, splitParts } from './wallet-assets'

const RADIUS = 15.9
const LENGTH = 2 * Math.PI * RADIUS
/** The gap between two parts, in the ring's units. */
const GAP = 1.4

/**
 * The split by asset as a ring left of the big figure (the owner, #1095:
 * « l'idée de l'anneau », like Réserves' « de côté »): each coin in its own
 * colour, the euros waiting in grey, what they gained since bought inside. Readers get
 * the shares.
 */
export function CryptoRing({ data }: { data: CryptoPortfolioDto }) {
  const parts = [
    ...splitParts(data.assets),
    ...(data.totals.fiatCents > 0
      ? [
          {
            key: 'fiat',
            label: 'Euros',
            valueCents: data.totals.fiatCents,
            color: 'var(--chart-other)',
          },
        ]
      : []),
  ]
  const total = parts.reduce((sum, part) => sum + part.valueCents, 0)
  const gap = parts.length > 1 ? GAP : 0
  let start = 0
  return (
    <div
      role="img"
      aria-label={`Répartition : ${parts
        .map((part) => `${part.label} ${shareText(part.valueCents, total)}`)
        .join(', ')}`}
      className="relative size-[min(6rem,40cqi)] shrink-0"
    >
      <svg
        aria-hidden
        viewBox="0 0 36 36"
        className="size-full -rotate-90"
        fill="none"
        strokeWidth={3.4}
      >
        <circle cx="18" cy="18" r={RADIUS} className="stroke-muted" />
        {total > 0 &&
          parts.map((part) => {
            const length = (part.valueCents / total) * LENGTH
            const dash = Math.max(length - gap, 0.4)
            const offset = -start
            start += length
            return (
              <circle
                key={part.key}
                cx="18"
                cy="18"
                r={RADIUS}
                stroke={part.color}
                strokeDasharray={`${dash} ${LENGTH}`}
                strokeDashoffset={offset}
              />
            )
          })}
      </svg>
      <RingCentre totals={data.totals} />
    </div>
  )
}

/**
 * What the coins gained since bought, inside the ring (the owner's pick,
 * #1095, from the « D · Anneau » mockup): the euros muted, the rate under
 * them in its tone. Nothing when the cost is unknown. The euros waiting on
 * the exchanges are never « invested » (#373).
 */
function RingCentre({ totals }: { totals: CryptoPortfolioDto['totals'] }) {
  const invested =
    totals.investedCents === null
      ? null
      : totals.investedCents - totals.fiatCents
  const gain = totals.gainCents
  if (invested === null || invested <= 0 || gain === null) return null
  const rate = gain / invested
  const Trend = rate < 0 ? TrendingDownIcon : TrendingUpIcon
  return (
    <p className="absolute inset-0 grid place-content-center text-center tabular-nums">
      <span className="sr-only">Depuis l’achat : </span>
      <span className="text-muted-foreground text-[min(0.6rem,4cqi)] leading-tight whitespace-nowrap">
        {formatSignedWholeEuros(gain)}
      </span>
      <span
        className={cn(
          'inline-flex items-center justify-center gap-0.5 text-[min(0.65rem,4.4cqi)] leading-tight font-bold whitespace-nowrap',
          deltaTone(gain),
        )}
      >
        <Trend aria-hidden className="size-[1.1em]" />
        {formatSignedPercent(rate)}
      </span>
    </p>
  )
}
