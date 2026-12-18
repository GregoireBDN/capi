import { cn, formatWholeEuros } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ChevronRightIcon } from 'lucide-react'
import type { YearMonthDto } from '#/api/types.gen'
import { ROUTES } from '#/lib/routes'
import { yearReviewQuery } from './queries'

/**
 * « Toute l’année » on Bilan (owner's « C · Pleine largeur », 2026-12-18):
 * a wide white card opening the year's review, the year and what it kept,
 * its twelve months as small bars (kept up, spent more down), `month` in
 * full colour. Read from `GET /year-review`, nothing computed here.
 */
export function YearCard({ year, month }: { year: number; month: string }) {
  const review = useQuery({
    ...yearReviewQuery(year),
    placeholderData: undefined,
  })
  const totals = review.data?.totals
  return (
    <Link
      to={ROUTES.yearReview}
      search={{ year }}
      aria-label={`Bilan de l’année ${year}`}
      className="glass-card rounded-card focus-visible:ring-ring/50 flex items-center gap-3 px-4 py-3 outline-none focus-visible:ring-[3px]"
    >
      <span className="min-w-0 flex-1 whitespace-nowrap">
        <span className="block text-lg leading-tight font-bold tabular-nums">
          {year}
        </span>
        <span
          className={cn(
            'block text-xs tabular-nums',
            !totals || totals.savedCents === 0
              ? 'text-muted-foreground'
              : totals.savedCents > 0
                ? 'text-chart-delta-good font-semibold'
                : 'text-chart-delta-bad font-semibold',
          )}
        >
          {totals && totals.savedCents !== 0
            ? `${totals.savedCents > 0 ? '+' : ''}${formatWholeEuros(totals.savedCents)} sur l’année`
            : 'Toute l’année'}
        </span>
      </span>
      {review.data && <MonthBars months={review.data.months} month={month} />}
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground size-5 shrink-0"
      />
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
  const top = Math.max(...months.map((m) => Math.abs(m.savedCents)), 1)
  const zero = H * 0.65
  return (
    <svg
      aria-hidden
      viewBox={`0 0 120 ${H}`}
      width={100}
      height={H}
      className="shrink-0 overflow-visible max-[359px]:hidden"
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
        const up = m.savedCents > 0
        const h = Math.max(
          (Math.abs(m.savedCents) / top) * (up ? zero : H - zero),
          2,
        )
        return (
          <rect
            key={m.month}
            x={x}
            y={up ? zero - h : zero}
            width="7"
            height={h}
            rx="2"
            className={up ? 'fill-chart-savings' : 'fill-chart-expense'}
            opacity={m.month === month ? 1 : 0.35}
          />
        )
      })}
    </svg>
  )
}
