import { cn } from '@capi/ui'
import type { CoverageMonth, MonthCoverage } from './import-coverage'

const BAR: Record<MonthCoverage, string> = {
  full: 'bg-success',
  partial: 'bg-success/40',
  gap: 'bg-destructive/15 border-destructive/70 border border-dashed',
  before: 'bg-muted',
  current: 'border-muted-foreground/40 border border-dashed',
}

const SPOKEN: Record<MonthCoverage, string> = {
  full: 'importé',
  partial: 'en partie',
  gap: 'manquant',
  before: 'avant le premier import',
  current: 'en cours',
}

const monthName = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

function date(month: string): Date {
  return new Date(`${month}-01T00:00:00Z`)
}

/**
 * An account's last months as bars (#540): green imported, light green in
 * part, dashed red missing. The month's initial under each bar.
 */
export function MonthStrip({
  months,
  highlight,
}: {
  months: readonly CoverageMonth[]
  /** `[from, to]` months (`YYYY-MM`) of the import the card shows. */
  highlight?: [string, string]
}) {
  const lit = (month: string) =>
    highlight !== undefined && month >= highlight[0] && month <= highlight[1]
  return (
    <ol
      aria-label="Mois importés"
      className="grid gap-1"
      style={{
        gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))`,
      }}
    >
      {months.map(({ month, coverage }) => (
        <li
          key={month}
          data-coverage={coverage}
          data-highlight={lit(month) || undefined}
          className="flex flex-col items-center gap-0.5"
        >
          <span
            aria-hidden
            className={cn(
              'h-4 w-full rounded-sm',
              BAR[coverage],
              lit(month) &&
                'ring-primary ring-offset-card ring-2 ring-offset-1',
            )}
          />
          <span
            aria-hidden
            className={cn(
              'text-[0.55rem] leading-none uppercase',
              lit(month)
                ? 'text-primary font-semibold'
                : 'text-muted-foreground',
            )}
          >
            {monthName.format(date(month)).charAt(0)}
          </span>
          <span className="sr-only">
            {monthName.format(date(month))} : {SPOKEN[coverage]}
          </span>
        </li>
      ))}
    </ol>
  )
}
