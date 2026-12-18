import { cn } from '@capi/ui'
import type { CSSProperties } from 'react'
import type { AccountType, ImportSummaryDto } from '#/api'
import { coverageMonths } from './import-coverage'
import type { CoverageMonth, MonthCoverage } from './import-coverage'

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

const CHIP: Record<MonthCoverage, string> = {
  full: 'bg-success/20 text-success-foreground dark:text-success font-medium',
  partial: 'text-success-foreground dark:text-success font-medium',
  gap: 'bg-warning text-warning-foreground font-semibold',
  before: 'text-muted-foreground',
  current: 'bg-muted text-muted-foreground',
}

/** Half imported, half to come: the month is coloured from the left. */
const HALF: CSSProperties = {
  background:
    'linear-gradient(90deg, color-mix(in oklch, var(--success) 20%, transparent) 50%, var(--muted) 50%)',
}

const LEGEND: { label: string; className?: string; style?: CSSProperties }[] = [
  { label: 'Importé', className: 'bg-success/40' },
  {
    label: 'En partie',
    style: {
      background:
        'linear-gradient(90deg, color-mix(in oklch, var(--success) 40%, transparent) 50%, var(--muted) 50%)',
    },
  },
  { label: 'Manquant', className: 'bg-warning' },
  { label: 'En cours', className: 'bg-muted' },
]

/** What the colours say, under the calendar. */
function MonthLegend() {
  return (
    <ul
      aria-hidden
      className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs"
    >
      {LEGEND.map(({ label, className, style }) => (
        <li key={label} className="flex items-center gap-1.5">
          <span
            className={cn('size-2.5 rounded-full', className)}
            style={style}
          />
          {label}
        </li>
      ))}
    </ul>
  )
}

/**
 * An account's last months as a calendar (#540, owner's « A · Mois
 * écrits », colours « Feux », 2026-12-18): three rows of four months
 * written out, green when imported, half green in part, amber when
 * missing, grey for the month under way, with a small legend; no outline.
 */
export function MonthStrip({ months }: { months: readonly CoverageMonth[] }) {
  return (
    <div className="space-y-2">
      <ol aria-label="Mois importés" className="grid grid-cols-4 gap-1.5">
        {months.map(({ month, coverage }) => (
          <li
            key={month}
            data-coverage={coverage}
            style={coverage === 'partial' ? HALF : undefined}
            className={cn(
              'flex h-9 items-center justify-center rounded-xl text-sm whitespace-nowrap',
              CHIP[coverage],
            )}
          >
            <span aria-hidden>{shortMonth.format(date(month))}</span>
            <span className="sr-only">
              {monthName.format(date(month))} : {SPOKEN[coverage]}
            </span>
          </li>
        ))}
      </ol>
      <MonthLegend />
    </div>
  )
}

/** An account's months up to `today`, from its imports. */
export function AccountMonths({
  group,
  today,
}: {
  group: { imports: readonly ImportSummaryDto[]; type: AccountType }
  today: string
}) {
  return <MonthStrip months={coverageMonths(group.imports, today)} />
}
