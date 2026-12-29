import { formatWholeEuros } from '@capi/ui'
import type { HistoryMonthDto } from '#/api/types.gen'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import {
  placeSquares,
  sharePercent as percent,
  SQUARE_NAME_ONLY as NAME_ONLY,
  SQUARE_NO_TEXT as NO_TEXT,
  worthSquares,
} from '@capi/shared/net-worth'
import { squareShades } from '@capi/shared/tones'

/**
 * What the net worth is made of at the month end shown (the owner's
 * « H · Les carrés », #1095: « c'est parfait, c'est ça qu'il faut »): one
 * square per account type, as large as its share, in a shade of its type's
 * colour (#1723), its name and share written in it; six at most, the smallest folded into
 * « Autres », so it stays readable with many accounts. Readers get the
 * list.
 */
export function TypeSquares({ month }: { month: HistoryMonthDto }) {
  const squares = worthSquares(month)
  const total = squares.reduce((sum, square) => sum + square.cents, 0)
  if (total <= 0) return null
  const placed = placeSquares(squares)
  const shades = squareShades(squares)
  return (
    <div
      role="img"
      aria-label={`Répartition : ${squares
        .map(
          (square) =>
            `${square.label} ${formatWholeEuros(square.cents)}, ${percent(square.cents / total)}`,
        )
        .join(' ; ')}`}
      className="@container relative aspect-[3/2] w-full"
    >
      {placed.map((square, at) => {
        const area = (square.w * square.h) / 10_000
        return (
          <span
            key={square.key}
            aria-hidden
            className="absolute p-[2px]"
            style={{
              left: `${square.x}%`,
              top: `${square.y}%`,
              width: `${square.w}%`,
              height: `${square.h}%`,
            }}
          >
            <span
              className="@container flex size-full flex-col overflow-hidden rounded-[14px] px-2.5 py-2 text-white shadow-[inset_0_-4px_0_rgb(0_0_0/0.12)]"
              style={{
                background:
                  square.key === 'others'
                    ? 'var(--chart-other)'
                    : `color-mix(in srgb, ${ACCOUNT_TYPE_ICONS[square.key].color} ${shades[at] * 100}%, black)`,
              }}
            >
              {area >= NO_TEXT && (
                <span className="truncate text-[clamp(0.5rem,15cqi,0.65rem)] leading-tight font-semibold">
                  {square.label}
                </span>
              )}
              {area >= NAME_ONLY && (
                <span className="text-[clamp(0.6rem,20cqi,0.9rem)] leading-tight font-extrabold whitespace-nowrap tabular-nums">
                  {percent(square.cents / total)}
                </span>
              )}
            </span>
          </span>
        )
      })}
    </div>
  )
}
