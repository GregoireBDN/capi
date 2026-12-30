import { formatShortDay } from '@capi/shared/statements'
import { useQuery } from '@tanstack/react-query'
import { TriangleAlertIcon } from 'lucide-react'
import type { ImportSummaryDto } from '#/api'
import { balanceHistoryQuery } from '#/components/account-core'
import { maskAmount } from '@capi/ui/lib/discreet'
import { formatCents } from '@capi/shared/money'
import { plural } from './format'

/** « +42,00 € », « -42,00 € », masked in « Mode discret ». */
function signed(cents: number): string {
  return maskAmount(`${cents > 0 ? '+' : ''}${formatCents(cents)}`)
}

type Group = {
  id: string
  name: string
  imports: readonly ImportSummaryDto[]
}

/** The account's balance gaps over 12 months; nothing before its first import. */
function useGaps(group: Group) {
  const imported = group.imports.some((item) => item.status === 'committed')
  const history = useQuery({
    ...balanceHistoryQuery(group.id),
    enabled: imported,
  })
  return imported && history.data?.to ? history.data.gaps : undefined
}

/**
 * The days between which transactions are missing, and for how much, in
 * amber (#1277, from the account page's old « Imports » screen). Nothing
 * when the balances follow on.
 */
export function BalanceGaps({ group, today }: { group: Group; today: string }) {
  const gaps = useGaps(group)
  if (!gaps || gaps.length === 0) return null
  const year = today.slice(0, 4)
  return (
    <section
      aria-label={`Écarts de solde de ${group.name}`}
      className="bg-warning/10 rounded-control space-y-1 px-3 py-2 text-xs"
    >
      <p className="text-warning-foreground dark:text-warning flex items-center gap-1.5 font-medium [&_svg]:size-3.5 [&_svg]:shrink-0">
        <TriangleAlertIcon aria-hidden />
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
