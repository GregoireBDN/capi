import { YearCalendar } from '@capi/ui'
import type { YearCalendarMark } from '@capi/ui'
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

/** One vivid colour for every account (owner, 2026-12-18). */
const IMPORTED = 'var(--chart-7)'

/** A full ring once imported, half a ring for a month imported in part. */
const RING: Partial<Record<MonthCoverage, number>> = { full: 1, partial: 0.5 }

const MARK: Partial<Record<MonthCoverage, YearCalendarMark>> = {
  full: 'done',
  gap: 'warning',
}

/**
 * An account's last months, up to the one under way (#540, drawn by the
 * common calendar since #1272): a full ring and ✓ once imported, half a
 * ring in part, « ! » when missing, faint before the first import.
 */
export function ImportedMonths({
  months,
}: {
  months: readonly CoverageMonth[]
}) {
  return (
    <YearCalendar
      label="Mois importés"
      className="gap-x-4"
      months={months.map(({ month, coverage }, index) => {
        const share = RING[coverage]
        return {
          month,
          label: `${monthName.format(date(month))} : ${SPOKEN[coverage]}`,
          ring: share ? [{ value: share, color: IMPORTED }] : undefined,
          mark: MARK[coverage],
          empty: coverage === 'before',
          current: index === months.length - 1,
        }
      })}
    />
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
  return <ImportedMonths months={coverageMonths(group.imports, today)} />
}
