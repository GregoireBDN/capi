import { cn } from '@capi/ui'
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  PiggyBankIcon,
} from 'lucide-react'
import type { CSSProperties } from 'react'
import type { DashboardOverviewDto } from '#/api/types.gen'
import { formatSignedWholeEuros, formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { ElementCard, Quiet } from './elements'

/**
 * « Le mois » (#495 « B. Grand chiffre »; the owner's « B · Barre »,
 * 2026-12-12, « un peu terne » before): what was saved this month
 * (transfers excluded) in large beside a piggy bank, then one vivid bar of
 * the income, cut into what was spent (orange) and what was kept (green),
 * with the two amounts under it; the figure green, or ink when nothing was
 * kept (never orange, nor red: #959). A month that spent all its income or
 * more: the bar all orange, the piggy bank orange. Nothing while the month
 * is empty.
 */
export function MonthFlowsElement({
  overview,
}: {
  overview: DashboardOverviewDto
}) {
  const { current, period } = overview
  const saved = current.netCents
  const income = current.incomeCents
  // Negative cents: shown as an amount spent.
  const expense = Math.abs(current.expenseCents)
  const over = saved < 0
  // The figure is green or ink, never orange; the piggy bank takes the
  // bar's colours: green when something was kept, orange when not.
  const figureTone = saved > 0 ? 'text-chart-delta-good' : 'text-foreground'
  const piggyFill = over ? 'var(--chart-expense)' : 'var(--chart-income)'
  const piggyTone = over ? 'text-chart-expense' : figureTone
  return (
    <ElementCard title="Le mois" to={ROUTES.spending}>
      {period.status === 'empty' ? (
        <Quiet>Pas encore d’opérations</Quiet>
      ) : (
        <dl className="@container px-2 pb-1">
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className={cn(
                'glass-pill grid size-[2.2rem] shrink-0 place-items-center rounded-full [&_svg]:size-5',
                piggyTone,
              )}
              style={{ '--fill': piggyFill } as CSSProperties}
            >
              <PiggyBankIcon />
            </span>
            <dt className="sr-only">Épargne</dt>
            <dd
              data-testid="month-saved"
              className={cn(
                'min-w-0 text-[clamp(1.4rem,11cqi,1.9rem)] leading-tight font-bold whitespace-nowrap tabular-nums',
                figureTone,
              )}
            >
              {formatSignedWholeEuros(saved)}
            </dd>
          </div>
          <FlowBar income={income} expense={expense} />
          <div className="mt-2 flex items-center justify-between gap-3 text-sm [&_svg]:size-4 [&_svg]:shrink-0">
            <div className="flex min-w-0 items-center gap-1.5">
              <ArrowUpRightIcon aria-hidden className="text-chart-expense" />
              <dt className="sr-only">Dépenses</dt>
              <dd className="font-bold whitespace-nowrap tabular-nums">
                {formatWholeEuros(expense)}
              </dd>
            </div>
            <div className="flex min-w-0 items-center gap-1.5">
              <ArrowDownLeftIcon aria-hidden className="text-chart-income" />
              <dt className="sr-only">Revenus</dt>
              <dd className="font-bold whitespace-nowrap tabular-nums">
                {formatWholeEuros(income)}
              </dd>
            </div>
          </div>
        </dl>
      )}
    </ElementCard>
  )
}

/**
 * The bar: the income, the spent part in orange and the kept part in
 * green (always these two colours, the owner's rule). A month that spent
 * all of it or more is all orange. A part shows at least a sliver, so a
 * tiny saving is still seen.
 */
function FlowBar({ income, expense }: { income: number; expense: number }) {
  if (income === 0 && expense === 0) return null
  const kept = Math.max(income - expense, 0)
  const spentShare = kept === 0 ? 100 : (expense / income) * 100
  return (
    <div
      aria-hidden
      data-testid="month-bar"
      className="glass-bar mt-3 flex h-[1.4rem] gap-[3px] overflow-hidden rounded-full p-[3px]"
    >
      {expense > 0 && (
        <div
          className="vivid-pill min-w-[0.6rem] rounded-full"
          style={
            {
              width: `${spentShare}%`,
              '--fill': 'var(--chart-expense)',
            } as CSSProperties
          }
        />
      )}
      {kept > 0 && (
        <div
          className="vivid-pill min-w-[0.6rem] flex-1 rounded-full"
          style={{ '--fill': 'var(--chart-income)' } as CSSProperties}
        />
      )}
    </div>
  )
}
