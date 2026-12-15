import { formatMonthLong, formatMonthShort } from '@capi/ui'
import type { BudgetHistoryCellDto } from '#/api/types.gen'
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

/** « Sept. », a month's short name. */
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
  className = 'h-1.5',
}: {
  cell: BudgetHistoryCellDto
  color: string
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={`bg-muted block overflow-hidden rounded-full ${className}`}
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
 * A budget's months in its sheet (the owner's « E · Grand chiffre, mois en
 * pastilles », 2026-12-15, in place of the page's « Réel vs cible »): what
 * the month shown paid, in big, with its bar; then the 4 months before it,
 * newest first, one white pill each (« B · Blanc + mini barre »): its short
 * name, what was spent or « ↑ 45 € » once over (#959), and a thin bar in the
 * budget's colour.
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
      <div aria-label={describe(now)} role="group" className="space-y-2">
        <p aria-hidden className="flex items-baseline gap-1.5 tabular-nums">
          <b className="text-2xl font-bold tracking-tight">
            {formatWholeEuros(now.spentCents)}
          </b>
          {now.targetCents !== null && (
            <span className="text-muted-foreground text-sm">
              / {formatWholeEuros(now.targetCents)}
            </span>
          )}
        </p>
        <Bar cell={now} color={ink} className="h-2.5" />
      </div>
      {before.length > 0 && (
        <ul className="grid grid-cols-4 gap-1.5">
          {before.map((cell) => (
            <li
              key={cell.month}
              aria-label={describe(cell)}
              data-status={cell.status ?? 'none'}
              className="bg-card shadow-glass-sm flex min-w-0 flex-col items-center gap-1 rounded-xl px-1 pt-2 pb-2.5 dark:bg-[color-mix(in_oklab,var(--foreground)_7%,var(--card))]"
            >
              <span aria-hidden className="text-muted-foreground text-xs">
                {shortName(cell.month)}
              </span>
              <span
                aria-hidden
                className="text-sm font-bold whitespace-nowrap tabular-nums"
              >
                {cell.status === 'over' && cell.targetCents !== null ? (
                  // The overspend with an amber arrow, on the same white pill
                  // (the owner disliked amber pills, 2026-12-15).
                  <>
                    <span className="text-amber-700 dark:text-amber-300">
                      ↑
                    </span>{' '}
                    {formatWholeEuros(cell.spentCents - cell.targetCents)}
                  </>
                ) : (
                  formatWholeEuros(cell.spentCents)
                )}
              </span>
              <Bar cell={cell} color={ink} className="mt-0.5 h-1 w-[70%]" />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
