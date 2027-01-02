import { YearCalendar } from '@capi/ui'
import type { YearCalendarMark } from '@capi/ui'
import type { AccountType, ImportSummaryDto } from '#/api'
import { coverageLabel, coverageMonths } from '@capi/shared/statements'
import type { CoverageMonth, MonthCoverage } from '@capi/shared/statements'

const MARK: Partial<Record<MonthCoverage, YearCalendarMark>> = {
  full: 'done',
  partial: 'part',
  gap: 'warning',
}

/**
 * An account's last months, up to the one under way (#540, drawn by the
 * common calendar since #1272): ✓ once imported, a half-filled disc in
 * part, « ! » when missing, a grey « – » before the first import.
 */
export function ImportedMonths({
  months,
}: {
  months: readonly CoverageMonth[]
}) {
  return (
    <YearCalendar
      label="Mois importés"
      // Twelve on one line on a computer (the owner, 2026-12-30: four a line
      // left too much room between them).
      className="md:grid-cols-12 md:gap-1.5"
      months={months.map(({ month, coverage }, index) => {
        return {
          month,
          label: coverageLabel({ month, coverage }),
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
