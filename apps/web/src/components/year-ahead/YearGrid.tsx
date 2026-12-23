import { cn } from '@capi/ui'
import type { YearAheadMonth } from '#/components/subscriptions'
import { formatMonth } from '#/lib/calendar'
import { formatWholeEuros } from '#/lib/money'

const shortName = new Intl.DateTimeFormat('fr-FR', {
  month: 'short',
  timeZone: 'UTC',
})

/** `2027-09` → « sept ». */
function shortMonth(month: string): string {
  const [year, number] = month.split('-').map(Number)
  return shortName
    .format(new Date(Date.UTC(year, number - 1, 1)))
    .replace('.', '')
}

/** The lightest and the strongest tint of a charged month, in percent. */
const TINT_MIN = 12
const TINT_MAX = 75

/**
 * The year as a calendar (« A · Calendrier », #1250, the drawing of the
 * year review's « Mois par mois »): twelve tiles of one size, the more
 * orange the heavier the month; a tap shows its charges under the grid. A
 * month without a charge is faded and cannot be chosen.
 */
export function YearGrid({
  months,
  selected,
  onSelect,
}: {
  months: readonly YearAheadMonth[]
  selected: string
  onSelect: (month: string) => void
}) {
  const max = Math.max(1, ...months.map((month) => month.totalCents))
  return (
    <ol
      aria-label="À payer par mois"
      className="grid grid-cols-3 gap-2 min-[380px]:grid-cols-4"
    >
      {months.map(({ month, totalCents }) => {
        const empty = totalCents === 0
        const tint = TINT_MIN + (totalCents / max) * (TINT_MAX - TINT_MIN)
        return (
          <li key={month}>
            <button
              type="button"
              disabled={empty}
              aria-pressed={selected === month}
              aria-label={`${formatMonth(month)} : ${empty ? 'rien' : formatWholeEuros(totalCents)}`}
              onClick={() => onSelect(month)}
              className={cn(
                'focus-visible:ring-ring/50 flex h-[3.6rem] w-full flex-col justify-between rounded-2xl px-2.5 py-2 text-left shadow-[var(--glass-shadow-sm)] outline-none focus-visible:ring-[3px]',
                empty && 'bg-card opacity-60',
                selected === month && 'ring-foreground ring-2',
              )}
              style={
                empty
                  ? undefined
                  : {
                      backgroundColor: `color-mix(in oklab, var(--chart-expense) ${Math.round(tint)}%, var(--card))`,
                    }
              }
            >
              <span
                className={cn(
                  'text-xs capitalize',
                  empty && 'text-muted-foreground',
                )}
              >
                {shortMonth(month)}
              </span>
              <span className="text-[0.75rem] leading-none font-bold whitespace-nowrap tabular-nums">
                {empty ? '—' : formatWholeEuros(totalCents)}
              </span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}
