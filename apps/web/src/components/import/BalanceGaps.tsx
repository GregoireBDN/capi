import { formatShortDay } from '@capi/shared/statements'
import { useQuery } from '@tanstack/react-query'
import { CheckIcon, TriangleAlertIcon } from 'lucide-react'
import type { ImportSummaryDto } from '#/api'
import { balanceHistoryQuery } from '#/components/account-core'
import { maskAmount } from '@capi/ui/lib/discreet'
import { formatCents } from '@capi/shared/money'
import { plural } from './format'

/** « +42,00 € », « -42,00 € », masked in « Mode discret ». */
function signed(cents: number): string {
  return maskAmount(`${cents > 0 ? '+' : ''}${formatCents(cents)}`)
}

/**
 * Whether the account's balances follow on over the last 12 months (#1277,
 * from the account page's old « Imports » screen): ✓, or in amber the days
 * between which transactions are missing, and for how much. Nothing before
 * its first import.
 */
export function BalanceGaps({
  group,
  today,
}: {
  group: { id: string; name: string; imports: readonly ImportSummaryDto[] }
  today: string
}) {
  const imported = group.imports.some((item) => item.status === 'committed')
  const history = useQuery({
    ...balanceHistoryQuery(group.id),
    enabled: imported,
  })
  if (!imported || !history.data?.to) return null
  const { gaps } = history.data
  const year = today.slice(0, 4)
  if (gaps.length === 0) {
    return (
      <p className="text-muted-foreground flex items-center gap-1.5 px-1 text-xs">
        <CheckIcon
          aria-hidden
          className="text-success-foreground dark:text-success size-3.5 shrink-0"
        />
        Rien ne manque
      </p>
    )
  }
  return (
    <section
      aria-label={`Écarts de solde de ${group.name}`}
      className="bg-warning/10 rounded-control space-y-1 px-3 py-2 text-xs"
    >
      <p className="text-warning-foreground dark:text-warning flex items-center gap-1.5 font-medium">
        <TriangleAlertIcon aria-hidden className="size-3.5 shrink-0" />
        {plural(gaps.length, 'écart de solde', 'écarts de solde')}
      </p>
      <ul className="space-y-1">
        {gaps.map((gap) => (
          <li
            key={`${gap.fromDate}:${gap.toDate}`}
            className="flex flex-wrap justify-between gap-x-3"
          >
            <span className="text-muted-foreground">
              {formatShortDay(gap.fromDate, year)} –{' '}
              {formatShortDay(gap.toDate, year)}
            </span>
            <span className="font-medium whitespace-nowrap tabular-nums">
              {signed(gap.differenceCents)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
