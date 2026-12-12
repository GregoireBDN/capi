import { cn } from '@capi/ui'
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  PiggyBankIcon,
} from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import type { DashboardOverviewDto } from '#/api/types.gen'
import { formatSignedWholeEuros, formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { ElementCard, Quiet } from './elements'

/**
 * « Le mois » (#495 « B. Grand chiffre »; the owner's « B · Barre »,
 * 2026-12-12, « un peu terne » before): what was saved this month
 * (transfers excluded) in large beside a piggy bank, then money in (green)
 * and money out (orange) as two vivid bars in proportion, each with its
 * amount; the figure green, or ink when nothing was kept (never orange, nor
 * red: #959); the piggy bank orange when nothing was kept. Nothing while
 * the month is empty.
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
          <FlowBars income={income} expense={expense} />
        </dl>
      )}
    </ElementCard>
  )
}

/**
 * Two bars, in proportion to each other (the owner, 2026-12-12: « on doit
 * voir à la fois les entrées et les sorties »): money in in green, money
 * out in orange, the larger one full length, each with its arrow and its
 * amount. A bar with something in it shows at least a sliver.
 */
function FlowBars({ income, expense }: { income: number; expense: number }) {
  const max = Math.max(income, expense)
  if (max === 0) return null
  return (
    <div className="mt-3 flex flex-col gap-2">
      <FlowBar
        label="Revenus"
        cents={income}
        max={max}
        fill="var(--chart-income)"
        icon={<ArrowDownLeftIcon aria-hidden className="text-chart-income" />}
      />
      <FlowBar
        label="Dépenses"
        cents={expense}
        max={max}
        fill="var(--chart-expense)"
        icon={<ArrowUpRightIcon aria-hidden className="text-chart-expense" />}
      />
    </div>
  )
}

function FlowBar({
  label,
  cents,
  max,
  fill,
  icon,
}: {
  label: string
  cents: number
  max: number
  fill: string
  icon: ReactNode
}) {
  return (
    <div className="flex items-center gap-2 text-sm [&_svg]:size-4 [&_svg]:shrink-0">
      {icon}
      <div
        aria-hidden
        data-testid="month-bar"
        className="glass-bar flex h-[1.2rem] min-w-0 flex-1 overflow-hidden rounded-full p-[3px]"
      >
        {cents > 0 && (
          <div
            className="vivid-pill min-w-[0.6rem] rounded-full"
            style={
              {
                width: `${(cents / max) * 100}%`,
                '--fill': fill,
              } as CSSProperties
            }
          />
        )}
      </div>
      <dt className="sr-only">{label}</dt>
      <dd className="min-w-[3.2rem] shrink-0 text-right font-bold whitespace-nowrap tabular-nums">
        {formatWholeEuros(cents)}
      </dd>
    </div>
  )
}
