import { useQueries, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { UsersIcon } from 'lucide-react'
import { Card, cn } from '@capi/ui'
import { withModule } from '#/lib/modules'
import { currentMonth } from '#/lib/calendar'
import { formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { DuoBar } from './DuoBar'
import { sharedBudgetsQuery, sharedMonthQuery } from './queries'
import { sharedBudgetsShown } from './SharedBudgetSection'

/**
 * The shared budgets in the dashboard's « Budgets suivis » (#562): one row
 * each, what is left for both and the two-colour bar; a tap opens its tab.
 */
export function SharedBudgetsGlance({
  month = currentMonth(),
}: {
  month?: string
} = {}) {
  const list = useQuery(sharedBudgetsQuery)
  const tabs = sharedBudgetsShown(list.data)
  const months = useQueries({
    queries: tabs.map((tab) => sharedMonthQuery(tab.id, month)),
  })
  if (tabs.length === 0) return null
  return (
    <ul className="space-y-1 px-2 pt-1">
      {tabs.map((tab, index) => {
        const data = months[index]?.data
        if (!data || data.lines.length === 0) return null
        const me = data.members.find((m) => m.member === 'me')!
        const partner = data.members.find((m) => m.member === 'partner')!
        const over = data.totals.remainingCents < 0
        return (
          <li key={tab.id}>
            <Link
              to={ROUTES.budget}
              search={{
                avec: tab.id,
                ...(month === currentMonth() ? {} : { month }),
              }}
              className="hover:bg-muted/50 focus-visible:ring-ring/50 flex min-h-11 items-center gap-2.5 rounded-lg p-2 outline-none focus-visible:ring-[3px]"
            >
              <UsersIcon
                aria-hidden
                className="text-muted-foreground size-5 shrink-0"
              />
              <span className="min-w-0 flex-1 space-y-1">
                <span className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="truncate">Avec {tab.partnerName}</span>
                  <b
                    className={cn(
                      'shrink-0 tabular-nums',
                      over && 'text-chart-delta-bad',
                    )}
                  >
                    {over ? '−' : ''}
                    {formatWholeEuros(Math.abs(data.totals.remainingCents))}
                  </b>
                </span>
                <DuoBar
                  className="h-1.5"
                  meCents={me.spentCents}
                  partnerCents={partner.spentCents}
                  targetCents={data.totals.targetCents}
                />
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * The month review's card (#562): the month's shared budgets, one row each;
 * nothing when the user shares none.
 */
export function SharedBudgetsCard({ month }: { month: string }) {
  const list = useQuery(sharedBudgetsQuery)
  if (sharedBudgetsShown(list.data).length === 0) return null
  return (
    <Card className="min-w-0 gap-1 px-2 pt-3 pb-2">
      <h2 className="px-2 text-sm font-semibold">Budgets communs</h2>
      <SharedBudgetsGlance month={month} />
    </Card>
  )
}

/** `SharedBudgetsGlance` while the shared-budget module is on (#982), for the core screens. */
export const SharedBudgetsGlanceIfOn = withModule(
  'shared-budget',
  SharedBudgetsGlance,
)

/** `SharedBudgetsCard` while the shared-budget module is on (#982), for the core screens. */
export const SharedBudgetsCardIfOn = withModule(
  'shared-budget',
  SharedBudgetsCard,
)
