import { Button, Card, CardContent, cn, EmptyState, IconDisc } from '@capi/ui'
import {
  CheckIcon,
  ClockIcon,
  HandCoinsIcon,
  PiggyBankIcon,
  PlusIcon,
  SparklesIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { useState } from 'react'
import type {
  BudgetIncomeDto,
  BudgetIncomeLineDto,
  BudgetPlanDto,
} from '#/api/types.gen'
import { formatCents, formatWholeEuros } from '#/lib/money'
import { VividBlock } from '#/components/vivid-row'
import { BudgetLineSheet } from './BudgetLineSheet'
import { AddPill, SectionTitle } from '#/components/shared'

interface IncomePlanCardProps {
  month: string
  income: BudgetIncomeDto
  plan: BudgetPlanDto
  onEdit: (line: BudgetIncomeLineDto) => void
  onAdd?: () => void
  /**
   * « Prévoir un revenu » is in the page's « ⋮ » (#386): the filled card
   * leaves it out (its empty state keeps it).
   */
  addInPageMenu?: boolean
  onPrepare: () => void
}

const shortDay = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

/** `2026-11-27` → « 27 nov. », read in UTC so no time zone shifts it. */
function formatShortDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return shortDay.format(new Date(Date.UTC(year, month - 1, day)))
}

/**
 * Where a line stands, in a few words, and whether it calls for attention:
 * what came in against the plan for a month that is over, against what was
 * due by the data's last day for a partial one, nothing for an empty one.
 * One short line under the row's bar (#684, the owner: the row carries the
 * minimum, as Abonnements' rows do); the bar says how much came in.
 */
export function incomeLineState(line: BudgetIncomeLineDto): {
  text: string
  tone: 'good' | 'warning' | 'muted'
} {
  const received = line.receivedCents ?? 0
  switch (line.status) {
    case 'received':
      return { text: 'Reçu', tone: 'good' }
    case 'short':
      return {
        text: `Manque ${formatCents(
          (line.expectedByNowCents ?? line.plannedCents) - received,
        )}`,
        tone: 'warning',
      }
    case 'missing':
      return { text: 'Pas reçu', tone: 'warning' }
    case 'so_far':
      return { text: `${formatCents(received)} reçus`, tone: 'muted' }
    case 'pending':
      if (line.expectedOn) {
        return {
          text: `Attendu le ${formatShortDay(line.expectedOn)}`,
          tone: 'muted',
        }
      }
      return {
        text:
          line.receivedCents === null
            ? 'Rien d’importé'
            : `${formatCents(received)} reçus`,
        tone: 'muted',
      }
  }
}

const TONE_ICONS = {
  good: CheckIcon,
  warning: TriangleAlertIcon,
  muted: ClockIcon,
} as const

const TONES = {
  good: 'text-chart-delta-good',
  warning: 'text-warning-foreground dark:text-warning',
  muted: 'text-muted-foreground',
} as const

/** Share of the plan that came in, for the fill: 0 to 1. */
function receivedShare(line: {
  plannedCents: number
  receivedCents?: number | null
}): number {
  return line.plannedCents > 0
    ? Math.min((line.receivedCents ?? 0) / line.plannedCents, 1)
    : 0
}

/**
 * The end of an income's row: its state as an icon (« le 27 » for one still
 * to come), then the planned amount. The words stay for readers.
 */
function IncomeEnd({ line }: { line: BudgetIncomeLineDto }) {
  const state = incomeLineState(line)
  const StateIcon = TONE_ICONS[state.tone]
  const day =
    line.status === 'pending' && line.expectedOn
      ? `le ${Number(line.expectedOn.slice(8, 10))}`
      : null
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={cn(
          'inline-flex items-center gap-0.5 text-xs',
          TONES[state.tone],
        )}
      >
        <StateIcon aria-hidden className="size-3.5 shrink-0" />
        {day && (
          <span aria-hidden className="max-[360px]:hidden">
            {day}
          </span>
        )}
        <span className="sr-only">{state.text}</span>
      </span>
      <b className="font-bold">{formatWholeEuros(line.plannedCents)}</b>
    </span>
  )
}

/**
 * « Revenus prévus » (#315) in E (the owner's « C · Rangées + ligne À
 * épargner », 2026-12-15): each planned income as a row like Dépenses
 * prévues, filled with its colour as far as what came in, its state an icon
 * at the end; then « À épargner » (planned income − budgeted expenses). A
 * row opens its actions: change the plan, see the month's income.
 */
export function IncomePlanCard({
  month,
  income,
  plan,
  onEdit,
  onAdd,
  addInPageMenu = false,
  onPrepare,
}: IncomePlanCardProps) {
  const { items } = income
  const [opened, setOpened] = useState<BudgetIncomeLineDto | null>(null)
  return (
    <section role="region" aria-label="Revenus prévus" className="space-y-3">
      <SectionTitle
        title="Revenus prévus"
        end={
          items.length > 0 &&
          onAdd &&
          !addInPageMenu && (
            <AddPill label="Ajouter un revenu" onClick={onAdd} />
          )
        }
      />
      {items.length === 0 ? (
        <Card size="sm">
          <CardContent>
            <EmptyState
              variant="inline"
              icon={<HandCoinsIcon />}
              tone="var(--chart-6)"
              title="Pas encore de revenu"
              actions={
                <>
                  <Button iconStart={<SparklesIcon />} onClick={onPrepare}>
                    Proposer mes revenus
                  </Button>
                  {onAdd && (
                    <Button
                      ghost
                      size="sm"
                      iconStart={<PlusIcon />}
                      onClick={onAdd}
                    >
                      À la main
                    </Button>
                  )}
                </>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <>
          <ul className="space-y-2" aria-label="Revenus prévus par catégorie">
            {items.map((line) => (
              <VividBlock
                key={line.categoryId}
                data-status={line.status}
                name={line.name}
                icon={line.icon}
                color={line.color}
                share={receivedShare(line)}
                end={<IncomeEnd line={line} />}
                meter={{
                  label: `Reçu sur ${line.name}`,
                  now: Math.max(line.receivedCents ?? 0, 0),
                  max: line.plannedCents,
                  text: `${formatCents(line.receivedCents ?? 0)} reçus sur ${formatCents(line.plannedCents)}`,
                }}
                onOpen={() => setOpened(line)}
                openLabel={`${line.name}, actions`}
              />
            ))}
          </ul>
          <ToSave plan={plan} />
        </>
      )}
      <BudgetLineSheet
        month={month}
        kind="income"
        item={opened}
        onOpenChange={(open) => {
          if (!open) setOpened(null)
        }}
        onEdit={onEdit}
      />
    </section>
  )
}

/**
 * « À épargner »: planned income − budgeted expenses, one white row under
 * the incomes; « Le plan dépense plus » when it is negative (amber, #959).
 */
function ToSave({ plan }: { plan: BudgetPlanDto }) {
  if (plan.toSaveCents === null) return null
  const short = plan.toSaveCents < 0
  return (
    <div
      aria-label="Équilibre du budget"
      className="glass-card flex min-h-11 items-center gap-2.5 rounded-2xl py-3 pr-3.5 pl-2"
    >
      <IconDisc color={short ? 'var(--chart-over)' : 'var(--chart-6)'}>
        <PiggyBankIcon aria-hidden />
      </IconDisc>
      <span className="min-w-0 flex-1 truncate text-sm font-semibold">
        {short ? 'Le plan dépense plus' : 'À épargner'}
      </span>
      <b
        className={cn(
          'shrink-0 text-sm font-bold whitespace-nowrap tabular-nums',
          short && 'text-amber-800 dark:text-amber-200',
        )}
      >
        {formatWholeEuros(Math.abs(plan.toSaveCents))}
      </b>
    </div>
  )
}
