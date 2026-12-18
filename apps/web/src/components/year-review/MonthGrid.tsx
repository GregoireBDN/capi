import { cn } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import type { YearMonthDto } from '#/api/types.gen'
import { formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'

const longName = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  timeZone: 'UTC',
})
const shortName = new Intl.DateTimeFormat('fr-FR', {
  month: 'short',
  timeZone: 'UTC',
})

function monthDate(month: string): Date {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1, 1))
}

const signed = (cents: number) =>
  `${cents >= 0 ? '+' : '−'}${formatWholeEuros(Math.abs(cents))}`

function labelOf(month: YearMonthDto): string {
  const name = longName.format(monthDate(month.month))
  if (month.status === 'empty') return `${name} : pas encore de données`
  const through =
    month.status === 'partial' ? `, jusqu’au ${month.throughDay}` : ''
  const verb = month.savedCents >= 0 ? 'économisé' : 'dépensé en plus'
  return `${name}${through} : ${verb} ${formatWholeEuros(Math.abs(month.savedCents))}`
}

/**
 * « Mois par mois » as a calendar (owner's « B · Calendrier teinté »,
 * 2026-12-18): twelve tiles of one size, four a row (three on the narrowest phones; « toutes les cases la même taille », 16:28), each tinted with what its month
 * kept (the bluer, the more; red when more went out than came in), its
 * name and amount written, each opening its « Bilan du mois ». An empty
 * month is a faded tile with « — », the month still running ringed.
 */
export function MonthGrid({ months }: { months: YearMonthDto[] }) {
  const max = Math.max(1, ...months.map((m) => Math.abs(m.savedCents)))
  return (
    <ol
      aria-label="Économisé par mois"
      className="grid grid-cols-3 gap-2 min-[380px]:grid-cols-4"
    >
      {months.map((month) => (
        <MonthTile key={month.month} month={month} max={max} />
      ))}
    </ol>
  )
}

function MonthTile({ month, max }: { month: YearMonthDto; max: number }) {
  const empty = month.status === 'empty'
  const negative = month.savedCents < 0
  const share = Math.abs(month.savedCents) / max
  // White text once the tint is dark enough to carry it.
  const strong = !empty && share > 0.45
  const tile = cn(
    'flex h-[3.6rem] flex-col justify-between rounded-2xl px-2.5 py-2 shadow-[var(--glass-shadow-sm)] outline-none',
    empty && 'bg-card opacity-60',
    month.status === 'partial' && 'ring-primary/50 ring-2 ring-inset',
  )
  const body = (
    <>
      <span
        className={cn(
          'text-xs capitalize',
          strong ? 'text-white/85' : 'text-muted-foreground',
        )}
      >
        {shortName.format(monthDate(month.month)).replace('.', '')}
      </span>
      <span
        className={cn(
          'text-[0.68rem] leading-none font-bold whitespace-nowrap tabular-nums',
          strong
            ? 'text-white'
            : negative
              ? 'text-destructive'
              : 'text-foreground',
        )}
      >
        {empty ? '—' : signed(month.savedCents)}
      </span>
    </>
  )
  return (
    <li>
      {empty ? (
        <span role="img" aria-label={labelOf(month)} className={tile}>
          {body}
        </span>
      ) : (
        <Link
          to={ROUTES.monthReview}
          search={{ month: month.month }}
          aria-label={labelOf(month)}
          className={cn(
            tile,
            'focus-visible:ring-ring/50 focus-visible:ring-[3px]',
          )}
          style={{
            backgroundColor: `color-mix(in oklab, var(${negative ? '--destructive' : '--chart-savings'}) ${Math.round(12 + share * 88)}%, var(--card))`,
          }}
        >
          {body}
        </Link>
      )}
    </li>
  )
}
