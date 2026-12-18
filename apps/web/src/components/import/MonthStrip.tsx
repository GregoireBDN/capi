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

/** One vivid colour for every account (owner, 2026-12-18), amber when missing. */
const SOLID = 'var(--chart-7)'
const mix = (percent: number) =>
  `color-mix(in oklch, ${SOLID} ${percent}%, transparent)`

const CHIP: Record<MonthCoverage, CSSProperties> = {
  full: { background: SOLID, color: 'white' },
  partial: { background: mix(55), color: 'white' },
  gap: {},
  before: {},
  current: { background: mix(22) },
}

const CHIP_CLASS: Record<MonthCoverage, string> = {
  full: 'font-semibold',
  partial: 'font-semibold',
  gap: 'bg-warning text-warning-foreground font-semibold',
  before: 'text-muted-foreground',
  current: 'font-semibold',
}

const LEGEND: { label: string; className?: string; style?: CSSProperties }[] = [
  { label: 'Importé', style: { background: SOLID } },
  { label: 'En partie', style: { background: mix(55) } },
  { label: 'Manquant', className: 'bg-warning' },
  { label: 'En cours', style: { background: mix(22) } },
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
 * écrits », one vivid colour, 2026-12-18): three rows of four months
 * written out, vivid violet when imported, lighter in part, amber when
 * missing, pale violet for the month under way, with a small legend.
 */
export function MonthStrip({ months }: { months: readonly CoverageMonth[] }) {
  return (
    <div className="space-y-2">
      <ol aria-label="Mois importés" className="grid grid-cols-4 gap-1.5">
        {months.map(({ month, coverage }) => (
          <li
            key={month}
            data-coverage={coverage}
            style={CHIP[coverage]}
            className={cn(
              'flex h-9 items-center justify-center rounded-xl text-sm whitespace-nowrap',
              CHIP_CLASS[coverage],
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
