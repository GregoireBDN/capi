import { formatMonthLong, formatMonthShort } from '@capi/ui'
import type { BudgetHistoryCellDto } from '#/api/types.gen'
import { OverPill } from '#/components/vivid-row'
import { formatCents, formatWholeEuros } from '#/lib/money'

/** The months before the current one that the sheet shows. */
const BEFORE = 4

/** « juillet 2026 : 420 € sur 450 €, dépassé », for readers. */
function describe(cell: BudgetHistoryCellDto): string {
  const target =
    cell.targetCents === null
      ? ', sans budget'
      : ` sur ${formatCents(cell.targetCents)}`
  const over = cell.status === 'over' ? ', dépassé' : ''
  return `${formatMonthLong(cell.month)} : ${formatCents(cell.spentCents)}${target}${over}`
}

/** « Novembre »: the month alone, capitalised. */
function monthName(month: string): string {
  const word = formatMonthLong(month).split(' ')[0]
  return word.charAt(0).toUpperCase() + word.slice(1)
}

/** « Sept. », for the narrowest phones. */
function shortName(month: string): string {
  const word = formatMonthShort(month).split(' ')[0]
  return word.charAt(0).toUpperCase() + word.slice(1)
}

/** How far the target was used, 0 to 1, for a bar. */
function used(cell: BudgetHistoryCellDto): number {
  if (cell.targetCents === null || cell.targetCents <= 0) return 0
  return Math.min(Math.max(cell.spentCents, 0) / cell.targetCents, 1)
}

function Bar({
  cell,
  color,
  className,
}: {
  cell: BudgetHistoryCellDto
  color: string
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={`bg-muted block h-1.5 overflow-hidden rounded-full ${className ?? ''}`}
    >
      <span
        className="block h-full rounded-full"
        style={{
          width: `${used(cell) * 100}%`,
          background: cell.status === 'over' ? 'var(--chart-over)' : color,
        }}
      />
    </span>
  )
}

/**
 * A budget's months in its sheet (the owner's « B · Ce mois, puis un mois
 * par ligne », 2026-12-15, in place of the page's « Réel vs cible »): the
 * month shown in big with its bar, then « Avant », one line per earlier
 * month: its name, a bar in the category's colour, what was spent or the
 * amber « ↑ 45 € » once over (#959).
 */
export function LineMonths({
  months,
  color,
}: {
  months: readonly BudgetHistoryCellDto[]
  color: string | null
}) {
  if (months.length === 0) return null
  const ink = color ?? 'var(--primary)'
  const now = months[months.length - 1]
  const before = months
    .slice(0, -1)
    .filter((cell) => cell.targetCents !== null)
    .slice(-BEFORE)
    .reverse()
  return (
    <section aria-label="Derniers mois" className="space-y-3 px-4">
      <div aria-label={describe(now)} role="group" className="space-y-1.5">
        <p className="flex items-baseline justify-between gap-3">
          <span className="text-muted-foreground text-sm">
            {monthName(now.month)}
          </span>
          <span className="whitespace-nowrap tabular-nums">
            <b className="text-lg font-bold">
              {formatWholeEuros(now.spentCents)}
            </b>
            {now.targetCents !== null && (
              <span className="text-muted-foreground text-sm">
                {' '}
                / {formatWholeEuros(now.targetCents)}
              </span>
            )}
          </span>
        </p>
        <Bar cell={now} color={ink} />
      </div>
      {before.length > 0 && (
        <div className="space-y-1">
          <h3 className="text-sm font-bold">Avant</h3>
          <ul>
            {before.map((cell) => (
              <li
                key={cell.month}
                aria-label={describe(cell)}
                data-status={cell.status ?? 'none'}
                className="flex min-h-9 items-center gap-3 text-sm"
              >
                <span aria-hidden className="w-[4.5rem] shrink-0 truncate">
                  <span className="max-[360px]:hidden">
                    {monthName(cell.month)}
                  </span>
                  <span className="min-[361px]:hidden">
                    {shortName(cell.month)}
                  </span>
                </span>
                <Bar cell={cell} color={ink} className="flex-1" />
                <span
                  aria-hidden
                  className="shrink-0 text-right font-bold whitespace-nowrap tabular-nums"
                >
                  {cell.status === 'over' && cell.targetCents !== null ? (
                    <OverPill
                      amount={formatWholeEuros(
                        cell.spentCents - cell.targetCents,
                      )}
                    />
                  ) : (
                    formatWholeEuros(cell.spentCents)
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
