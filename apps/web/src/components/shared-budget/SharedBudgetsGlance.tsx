import { useQueries, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { UsersIcon } from 'lucide-react'
import { cn, Meter } from '@capi/ui'
import { SectionTitle } from '#/components/shared'
import { LeftAmount, OverPill } from '#/components/vivid-row'
import { withModule } from '#/lib/modules'
import { currentMonth } from '@capi/shared/calendar'
import { formatWholeEuros } from '@capi/shared/money'
import { ROUTES } from '#/lib/routes'
import { DuoBar } from './DuoBar'
import {
  sharedBudgetSearch,
  sharedBudgetsQuery,
  sharedMonthQuery,
} from './queries'
import { sharedBudgetsShown } from '@capi/shared/shared-budgets'

/**
 * The shared budgets in the dashboard's « Budgets suivis » (#562): one row
 * each, what is left for both and the two-colour bar; a tap opens its tab.
 */
export function SharedBudgetsGlance({
  month = currentMonth(),
  vivid = false,
}: {
  month?: string
  /**
   * The dashboard's look (owner, 2026-12-14): a card of its own like the
   * tracked budgets (« B · Teinte vive »), filled as far as what is left.
   */
  vivid?: boolean
} = {}) {
  const list = useQuery(sharedBudgetsQuery)
  const tabs = sharedBudgetsShown(list.data)
  const months = useQueries({
    queries: tabs.map((tab) => sharedMonthQuery(tab.id, month)),
  })
  if (tabs.length === 0) return null
  return (
    <ul className={vivid ? 'space-y-2' : 'space-y-1 px-2 pt-1'}>
      {tabs.map((tab, index) => {
        const data = months[index]?.data
        if (!data || data.lines.length === 0) return null
        const me = data.members.find((m) => m.member === 'me')!
        const partner = data.members.find((m) => m.member === 'partner')!
        const over = data.totals.remainingCents < 0
        const search = sharedBudgetSearch(month)
        if (vivid) {
          return (
            <li key={tab.id}>
              <VividRow
                budgetId={tab.id}
                name={`Avec ${tab.partnerName}`}
                remainingCents={data.totals.remainingCents}
                targetCents={data.totals.targetCents}
                search={search}
              />
            </li>
          )
        }
        return (
          <li key={tab.id}>
            <Link
              to={ROUTES.sharedBudget}
              params={{ budgetId: tab.id }}
              search={search}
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

/** One shared budget as the dashboard's filled row. */
function VividRow({
  budgetId,
  name,
  remainingCents,
  targetCents,
  search,
}: {
  budgetId: string
  name: string
  remainingCents: number
  targetCents: number
  search: { month?: string }
}) {
  const over = remainingCents < 0
  const left = targetCents > 0 ? Math.max(remainingCents, 0) / targetCents : 0
  return (
    <Link
      to={ROUTES.sharedBudget}
      params={{ budgetId }}
      search={search}
      className="card-surface focus-visible:ring-ring/50 relative isolate flex min-h-11 items-center gap-2 overflow-hidden rounded-2xl py-3 pr-3 pl-2 text-sm outline-none focus-visible:ring-[3px] transition-transform duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100"
    >
      <Meter
        variant="backdrop"
        className="-z-10"
        value={over ? 1 : left}
        max={1}
        color={over ? 'var(--chart-over)' : 'var(--chart-7)'}
        // A tick where 80 % is spent: the fill is what is left (#1090).
        mark={over ? undefined : 0.2}
      />
      <span className="bg-card text-chart-7 grid size-[32px] shrink-0 place-items-center rounded-full">
        <UsersIcon aria-hidden className="size-4" />
      </span>
      <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
      <span className="shrink-0 font-bold whitespace-nowrap tabular-nums">
        {/* « reste » for screen readers only (#1090); over, the amber
            pill of Budget. */}
        {over ? (
          <OverPill amount={formatWholeEuros(-remainingCents)} />
        ) : (
          <LeftAmount>{formatWholeEuros(remainingCents)}</LeftAmount>
        )}
      </span>
    </Link>
  )
}

/**
 * The month review's section (#562): the month's shared budgets, one card
 * each like the dashboard's, the title on the page above them (E, #1094);
 * nothing when the user shares none.
 */
function SharedBudgetsCard({ month }: { month: string }) {
  const list = useQuery(sharedBudgetsQuery)
  if (sharedBudgetsShown(list.data).length === 0) return null
  return (
    <section aria-labelledby="shared-budgets-title" className="space-y-1.5">
      <SectionTitle id="shared-budgets-title" title="Budgets communs" />
      <SharedBudgetsGlance month={month} vivid />
    </section>
  )
}

/** `SharedBudgetsGlance` while the shared-budget module is on (#982), for the core screens. */
export const SharedBudgetsGlanceIfOn = withModule<
  NonNullable<Parameters<typeof SharedBudgetsGlance>[0]>
>('shared-budget', SharedBudgetsGlance)

/** `SharedBudgetsCard` while the shared-budget module is on (#982), for the core screens. */
export const SharedBudgetsCardIfOn = withModule(
  'shared-budget',
  SharedBudgetsCard,
)
