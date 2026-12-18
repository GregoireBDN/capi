import { formatWholeEuros } from '@capi/ui'
import type { HistoryMonthDto } from '#/api/types.gen'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import { breakdownByType } from './net-worth'

/** « 36 % », whole percents. */
const percent = (share: number) =>
  share > 0 && share < 0.01 ? '< 1 %' : `${Math.round(share * 100)} %`

/** Past this many squares, the smallest types share « Autres ». */
const MAX_SQUARES = 6
/** Below this share of the area a square shows no words. */
const NO_TEXT = 0.03
/** Below this share it shows its name only, no percentage. */
const NAME_ONLY = 0.07

interface Square {
  key: string
  label: string
  cents: number
  color: string
}

interface Placed extends Square {
  /** Position and size in % of the whole. */
  x: number
  y: number
  w: number
  h: number
}

/** The types with money, largest first, the smallest folded into « Autres ». */
function squaresOf(month: HistoryMonthDto): Square[] {
  const types = breakdownByType(month, [])
    .filter((type) => type.totalCents > 0)
    .sort((a, b) => b.totalCents - a.totalCents)
    .map((type) => ({
      key: type.type,
      label: type.label,
      cents: type.totalCents,
      color: ACCOUNT_TYPE_ICONS[type.type].color,
    }))
  if (types.length <= MAX_SQUARES) return types
  const kept = types.slice(0, MAX_SQUARES - 1)
  const rest = types.slice(MAX_SQUARES - 1)
  return [
    ...kept,
    {
      key: 'others',
      label: 'Autres',
      cents: rest.reduce((sum, type) => sum + type.cents, 0),
      color: 'var(--chart-other)',
    },
  ]
}

/**
 * Lays the squares out in the box: the list is cut in two halves of about
 * the same weight, the box along its longer side, and again inside each
 * part, so every square is as large as its share.
 */
function place(
  squares: Square[],
  box: { x: number; y: number; w: number; h: number; ratio: number },
): Placed[] {
  if (squares.length === 0) return []
  if (squares.length === 1) return [{ ...squares[0], ...box }]
  const total = squares.reduce((sum, square) => sum + square.cents, 0)
  let cut = 1
  let first = squares[0].cents
  while (cut < squares.length - 1 && first + squares[cut].cents <= total / 2) {
    first += squares[cut].cents
    cut += 1
  }
  const share = first / total
  // `ratio` is the box's width over its height in real units.
  const wide = box.w * box.ratio >= box.h
  if (wide) {
    const w = box.w * share
    return [
      ...place(squares.slice(0, cut), { ...box, w }),
      ...place(squares.slice(cut), { ...box, x: box.x + w, w: box.w - w }),
    ]
  }
  const h = box.h * share
  return [
    ...place(squares.slice(0, cut), { ...box, h }),
    ...place(squares.slice(cut), { ...box, y: box.y + h, h: box.h - h }),
  ]
}

/** The box's width over its height. */
const RATIO = 3 / 2

/**
 * What the net worth is made of at the month end shown (the owner's
 * « H · Les carrés », #1095: « c'est parfait, c'est ça qu'il faut »): one
 * square per account type, as large as its share, in its type's colour,
 * its name and share written in it; six at most, the smallest folded into
 * « Autres », so it stays readable with many accounts. Readers get the
 * list.
 */
export function TypeSquares({ month }: { month: HistoryMonthDto }) {
  const squares = squaresOf(month)
  const total = squares.reduce((sum, square) => sum + square.cents, 0)
  if (total <= 0) return null
  // The box's real ratio: a % of its width is RATIO times a % of its height.
  const placed = place(squares, { x: 0, y: 0, w: 100, h: 100, ratio: RATIO })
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
      {placed.map((square) => {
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
              style={{ background: square.color }}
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
