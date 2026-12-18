import type { CryptoPortfolioDto } from '#/api/types.gen'
import { shareText, splitParts } from './wallet-assets'

const RADIUS = 15.9
const LENGTH = 2 * Math.PI * RADIUS
/** The gap between two parts, in the ring's units. */
const GAP = 1.4

/**
 * The split by asset as a ring left of the big figure (the owner, #1095:
 * « l'idée de l'anneau », like Réserves' « de côté »): each coin in its own
 * colour, the euros waiting in grey, how many cryptos inside. Readers get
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
  const coins = data.assets.length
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
      <p
        aria-hidden
        className="absolute inset-0 grid place-content-center text-center"
      >
        <span className="text-[min(1.1rem,7cqi)] leading-tight font-bold tabular-nums">
          {coins}
        </span>
        <span className="text-muted-foreground text-[0.6rem] leading-tight">
          {coins > 1 ? 'cryptos' : 'crypto'}
        </span>
      </p>
    </div>
  )
}
