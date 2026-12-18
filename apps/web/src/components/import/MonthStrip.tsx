import { cn } from '@capi/ui'
import type { CSSProperties } from 'react'
import type { AccountType, ImportSummaryDto } from '#/api'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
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

/** A month's chip: filled in the account's colour when imported (#540). */
function chipStyle(coverage: MonthCoverage, color: string): CSSProperties {
  if (coverage === 'full') {
    return {
      background: `color-mix(in oklch, ${color} 16%, transparent)`,
      color,
    }
  }
  if (coverage === 'partial') {
    return {
      boxShadow: `inset 0 0 0 1px color-mix(in oklch, ${color} 45%, transparent)`,
      color,
    }
  }
  if (coverage === 'gap') {
    return { boxShadow: 'inset 0 0 0 2px var(--chart-warning)' }
  }
  return {}
}

/**
 * An account's last months as a calendar (#540, owner's « A · Mois
 * écrits » in the account's colour, 2026-12-18): three rows of four
 * months written out, filled in the account's colour when imported,
 * outlined when in part, ringed amber when missing, plain before the first
 * import or not yet.
 */
export function MonthStrip({
  months,
  type,
}: {
  months: readonly CoverageMonth[]
  type: AccountType
}) {
  const color = ACCOUNT_TYPE_ICONS[type].color
  return (
    <ol aria-label="Mois importés" className="grid grid-cols-4 gap-1.5">
      {months.map(({ month, coverage }) => (
        <li
          key={month}
          data-coverage={coverage}
          style={chipStyle(coverage, color)}
          className={cn(
            'flex h-9 items-center justify-center rounded-xl text-sm whitespace-nowrap',
            coverage === 'full' || coverage === 'partial'
              ? 'font-medium'
              : coverage === 'gap'
                ? 'font-semibold'
                : 'text-muted-foreground',
          )}
        >
          <span aria-hidden>{shortMonth.format(date(month))}</span>
          <span className="sr-only">
            {monthName.format(date(month))} : {SPOKEN[coverage]}
          </span>
        </li>
      ))}
    </ol>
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
  return (
    <MonthStrip
      months={coverageMonths(group.imports, today)}
      type={group.type}
    />
  )
}
