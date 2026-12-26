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

const PILL =
  'flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap max-[360px]:px-2 max-[360px]:text-[0.62rem] [&_svg]:size-3.5 [&_svg]:shrink-0'

/**
 * The account's state as a pill at the end of the calendar's title (the
 * owner, 2026-12-26), the same as its line on Relevés: in amber the month
 * missing or how many balance gaps `BalanceGaps` lists, else green
 * « Complet ».
 */
export function BalanceStatus({
  group,
  missing,
}: {
  group: Group
  /** The months with nothing between the first import and today, named. */
  missing: readonly string[]
}) {
  const gaps = useGaps(group)
  if (!gaps) return null
  const warning =
    missing.length > 1
      ? `Manque ${missing.length} mois`
      : missing.length === 1
        ? `Manque ${missing[0]}`
        : gaps.length > 0
          ? plural(gaps.length, 'écart', 'écarts')
          : null
  return warning ? (
    <p
      className={`${PILL} bg-warning/15 text-warning-foreground dark:text-warning`}
    >
      <TriangleAlertIcon aria-hidden />
      {warning}
    </p>
  ) : (
    <p
      className={`${PILL} bg-success/15 text-success-foreground dark:text-success`}
    >
      <CheckIcon aria-hidden />
      Complet
    </p>
  )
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
      <p className="text-warning-foreground dark:text-warning font-medium">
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
