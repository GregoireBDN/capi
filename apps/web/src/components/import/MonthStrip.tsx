import { cn } from '@capi/ui'
import type { CoverageMonth, MonthCoverage } from './import-coverage'

const BAR: Record<MonthCoverage, string> = {
  full: 'bg-success',
  partial: 'bg-success/40',
  gap: 'bg-destructive',
  before: 'bg-muted',
  current: 'bg-muted',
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

const shortMonth = new Intl.DateTimeFormat('fr-FR', {
  month: 'short',
  timeZone: 'UTC',
})

/** « mars », « mars et juin »: the months a statement is missing for. */
export function missingMonths(months: readonly CoverageMonth[]): string[] {
  return months
    .filter(({ coverage }) => coverage === 'gap')
    .map(({ month }) =>
      new Intl.DateTimeFormat('fr-FR', {
        month: 'long',
        timeZone: 'UTC',
      }).format(date(month)),
    )
}

/**
 * An account's last months as one bar (#540, owner's « C · Frise de
 * l'année », 2026-12-18): green imported, light green in part, red
 * missing, grey before the first import or not yet; four month names under
 * it, every month spoken.
 */
export function MonthStrip({ months }: { months: readonly CoverageMonth[] }) {
  return (
    <div className="space-y-1">
      <ol
        aria-label="Mois importés"
        className="flex h-3 overflow-hidden rounded-full"
      >
        {months.map(({ month, coverage }) => (
          <li
            key={month}
            data-coverage={coverage}
            className={cn('h-full flex-1', BAR[coverage])}
          >
            <span className="sr-only">
              {monthName.format(date(month))} : {SPOKEN[coverage]}
            </span>
          </li>
        ))}
      </ol>
      <div
        aria-hidden
        className="text-muted-foreground grid text-xs"
        style={{
          gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))`,
        }}
      >
        {months.map(({ month }, index) => (
          <span key={month} className="whitespace-nowrap">
            {index % 3 === 0 ? shortMonth.format(date(month)) : ''}
          </span>
        ))}
      </div>
    </div>
  )
}
