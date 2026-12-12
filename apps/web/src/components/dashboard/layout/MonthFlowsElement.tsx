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
 * (transfers excluded) in large beside a piggy bank, then one vivid bar
 * where money in (green, from the left) and money out (orange, from the
 * right) pull against each other, their amounts under it; the figure green, or ink when nothing was kept (never orange, nor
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
 * One bar where money in and money out pull against each other (the owner,
 * 2026-12-12: « les 2 dans la même barre, qui se combattent »): green from
 * the left, orange from the right, meeting where their weights balance
 * (each part's share of in + out), the two amounts under their ends. Each
 * part with something in it shows at least a sliver.
 */
function FlowBars({ income, expense }: { income: number; expense: number }) {
  const total = income + expense
  if (total === 0) return null
  return (
    <>
      <div
        aria-hidden
        data-testid="month-bar"
        className="glass-bar mt-3 flex h-[1.4rem] gap-[3px] overflow-hidden rounded-full p-[3px]"
      >
        {income > 0 && (
          <div
            className="vivid-pill min-w-[0.6rem] rounded-full"
            style={
              {
                width: expense > 0 ? `${(income / total) * 100}%` : '100%',
                '--fill': 'var(--chart-income)',
              } as CSSProperties
            }
          />
        )}
        {expense > 0 && (
          <div
            className="vivid-pill min-w-[0.6rem] flex-1 rounded-full"
            style={
              {
                transformOrigin: 'right',
                '--fill': 'var(--chart-expense)',
              } as CSSProperties
            }
          />
        )}
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 text-sm [&_svg]:size-4 [&_svg]:shrink-0">
        <FlowAmount
          label="Revenus"
          cents={income}
          icon={<ArrowDownLeftIcon aria-hidden className="text-chart-income" />}
        />
        <FlowAmount
          label="Dépenses"
          cents={expense}
          icon={<ArrowUpRightIcon aria-hidden className="text-chart-expense" />}
        />
      </div>
    </>
  )
}

function FlowAmount({
  label,
  cents,
  icon,
}: {
  label: string
  cents: number
  icon: ReactNode
}) {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      {icon}
      <dt className="sr-only">{label}</dt>
      <dd className="font-bold whitespace-nowrap tabular-nums">
        {formatWholeEuros(cents)}
      </dd>
    </div>
  )
}
