import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ChevronRightIcon } from 'lucide-react'
import type { YearMonthDto } from '#/api/types.gen'
import { ROUTES } from '#/lib/routes'
import { yearReviewQuery } from './queries'

/**
 * « Toute l’année » on Bilan (owner's « C · Pleine largeur », 2026-12-18):
 * a wide white card opening the year's review: « Année 2026 › », then its
 * twelve months as tall bars across the whole card, their initials under
 * them (no total: the owner, it took the bars' room; « le graphe peut
 * prendre plus de place »). Kept up, spent more down, `month` in full
 * colour. Read from `GET /year-review`, nothing computed here.
 */
export function YearCard({ year, month }: { year: number; month: string }) {
  const review = useQuery({
    ...yearReviewQuery(year),
    placeholderData: undefined,
  })
  return (
    <Link
      to={ROUTES.yearReview}
      search={{ year }}
      aria-label={`Bilan de l’année ${year}`}
      className="glass-card rounded-card focus-visible:ring-ring/50 block px-4 pt-3 pb-2 outline-none focus-visible:ring-[3px]"
    >
      <span className="flex items-center gap-2">
        <span className="text-lg leading-tight font-bold tabular-nums">
          Année {year}
        </span>
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground ms-auto size-5 shrink-0"
        />
      </span>
      {review.data && (
        <>
          <MonthBars months={review.data.months} month={month} />
          <MonthInitials months={review.data.months} month={month} />
        </>
      )}
    </Link>
  )
}

const H = 40

/** Twelve small bars of what each month kept, the shown month solid. */
function MonthBars({
  months,
  month,
}: {
  months: YearMonthDto[]
  month: string
}) {
  const up = Math.max(...months.map((m) => m.savedCents), 0)
  const down = Math.max(...months.map((m) => -m.savedCents), 0)
  const scale = H / Math.max(up + down, 1)
  // The zero line sits where the tallest kept and spent-more bars meet,
  // so a year without a month in the red uses the whole height.
  const zero = up + down === 0 ? H - 2 : up * scale
  return (
    <svg
      aria-hidden
      viewBox={`0 0 120 ${H}`}
      preserveAspectRatio="none"
      className="mt-2 block h-20 w-full overflow-visible"
    >
      {months.map((m, i) => {
        const x = i * 10 + 1.5
        if (m.status === 'empty' || m.savedCents === 0) {
          return (
            <rect
              key={m.month}
              x={x}
              y={zero - 1}
              width="7"
              height="2"
              rx="1"
              className="fill-muted-foreground/30"
            />
          )
        }
        const kept = m.savedCents > 0
        const h = Math.max(Math.abs(m.savedCents) * scale, 2)
        return (
          <rect
            key={m.month}
            x={x}
            y={kept ? zero - h : zero}
            width="7"
            height={h}
            rx="2"
            className={kept ? 'fill-chart-savings' : 'fill-chart-expense'}
            opacity={m.month === month ? 1 : 0.35}
          />
        )
      })}
    </svg>
  )
}

const INITIALS = 'JFMAMJJASOND'

/** The months' initials under the bars, the shown month in ink. */
function MonthInitials({
  months,
  month,
}: {
  months: YearMonthDto[]
  month: string
}) {
  return (
    <span
      aria-hidden
      className="mt-1 grid grid-cols-12 text-center text-[0.6rem]"
    >
      {months.map((m, i) => (
        <span
          key={m.month}
          className={m.month === month ? 'font-bold' : 'text-muted-foreground'}
        >
          {INITIALS[i]}
        </span>
      ))}
    </span>
  )
}
