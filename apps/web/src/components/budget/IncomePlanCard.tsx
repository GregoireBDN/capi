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
import type {
  BudgetIncomeDto,
  BudgetIncomeLineDto,
  BudgetPlanDto,
} from '#/api/types.gen'
import { incomeDay, incomeLineState, receivedShare } from '@capi/shared/budget'
import { formatCents, formatWholeEuros } from '@capi/shared/money'
import { VividBlock } from '#/components/vivid-row'
import { AddPill, SectionTitle } from '#/components/shared'

interface IncomePlanCardProps {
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

/**
 * The end of an income's row: its state as an icon (« le 27 » for one still
 * to come), then the planned amount. The words stay for readers.
 */
function IncomeEnd({ line }: { line: BudgetIncomeLineDto }) {
  const state = incomeLineState(line)
  const StateIcon = TONE_ICONS[state.tone]
  const day = incomeDay(line)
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
 * row opens its form at once (#1265), its operations a key of it.
 */
export function IncomePlanCard({
  income,
  plan,
  onEdit,
  onAdd,
  addInPageMenu = false,
  onPrepare,
}: IncomePlanCardProps) {
  const { items } = income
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
                onOpen={() => onEdit(line)}
                openLabel={`Modifier le revenu prévu ${line.name}`}
              />
            ))}
          </ul>
          <ToSave plan={plan} />
        </>
      )}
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
      className="card-surface flex min-h-11 items-center gap-2.5 rounded-2xl py-3 pr-3.5 pl-2"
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
