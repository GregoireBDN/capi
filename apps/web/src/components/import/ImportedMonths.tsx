import { YearCalendar } from '@capi/ui'
import type { YearCalendarMark } from '@capi/ui'
import type { AccountType, ImportSummaryDto } from '#/api'
import { coverageLabel, coverageMonths } from '@capi/shared/statements'
import type { CoverageMonth, MonthCoverage } from '@capi/shared/statements'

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
      // Twelve on one line on a computer (the owner, 2026-12-30: four a line
      // left too much room between them).
      className="gap-x-4 md:grid-cols-12 md:gap-x-2"
      months={months.map(({ month, coverage }, index) => {
        const share = RING[coverage]
        return {
          month,
          label: coverageLabel({ month, coverage }),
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
