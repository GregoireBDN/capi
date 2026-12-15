import {
  Button,
  Card,
  CardContent,
  CategoryIcon,
  cn,
  EmptyState,
} from '@capi/ui'
import { Link } from '@tanstack/react-router'
import {
  CheckIcon,
  ClockIcon,
  HandCoinsIcon,
  PencilIcon,
  PlusIcon,
  SparklesIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type {
  BudgetIncomeDto,
  BudgetIncomeLineDto,
  BudgetPlanDto,
} from '#/api/types.gen'
import { formatCents, formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { SectionTitle } from './SectionTitle'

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

/** The bar's colour: what came in, in the line's tone. */
const BAR_TONES = {
  good: 'bg-chart-delta-good',
  warning: 'bg-warning',
  muted: 'bg-primary',
} as const

const TONES = {
  good: 'text-chart-delta-good',
  warning: 'text-warning-foreground dark:text-warning',
  muted: 'text-muted-foreground',
} as const

/** Share of the plan that came in, for the bar: 0 to 1. */
function receivedShare(line: {
  plannedCents: number
  receivedCents?: number | null
}): number {
  return line.plannedCents > 0
    ? Math.min((line.receivedCents ?? 0) / line.plannedCents, 1)
    : 0
}

/**
 * « Revenus prévus » (#315): each planned income line with what came in,
 * the totals and the balance of the plan, « À épargner » = planned income −
 * budgeted expenses. Tapping a line opens its income of the month; the
 * pencil edits the planned amount.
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
  const { items, totals } = income
  return (
    <section role="region" aria-label="Revenus prévus" className="space-y-3">
      <SectionTitle
        title="Revenus prévus"
        end={
          items.length > 0 && (
            <span className="text-muted-foreground shrink-0 text-sm font-semibold tabular-nums">
              {formatCents(totals.plannedCents)}
            </span>
          )
        }
      />
      <Card size="sm">
        <CardContent className="space-y-4">
          {items.length === 0 ? (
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
          ) : (
            <>
              <ul
                className="space-y-1"
                aria-label="Revenus prévus par catégorie"
              >
                {items.map((line) => {
                  const state = incomeLineState(line)
                  const StateIcon = TONE_ICONS[state.tone]
                  const received = receivedShare(line)
                  return (
                    <li
                      key={line.categoryId}
                      data-status={line.status}
                      className="flex items-center gap-1 py-1"
                    >
                      <Link
                        to={ROUTES.transactions}
                        search={{
                          month,
                          category: line.categoryId,
                          kind: 'income',
                        }}
                        aria-label={`Revenus ${line.name}`}
                        title={line.note ?? undefined}
                        className="hover:bg-muted/50 focus-visible:ring-ring/50 flex min-w-0 flex-1 items-center gap-2 rounded-lg py-1.5 pr-1 outline-none focus-visible:ring-[3px]"
                      >
                        <CategoryIcon icon={line.icon} color={line.color} />
                        {/* As Abonnements' rows (#684, the owner): the name
                          and the amount, a bar of what came in, one short
                          line. The note is in the editor. */}
                        <span className="min-w-0 flex-1 space-y-1">
                          <span className="flex items-baseline gap-2">
                            <span className="min-w-0 flex-1 truncate text-sm font-medium">
                              {line.name}
                            </span>
                            <span className="shrink-0 text-sm font-semibold whitespace-nowrap tabular-nums">
                              {formatWholeEuros(line.plannedCents)}
                            </span>
                          </span>
                          <span
                            aria-hidden
                            className="bg-muted block h-1.5 overflow-hidden rounded-full"
                          >
                            <span
                              className={cn(
                                'block h-full rounded-full',
                                BAR_TONES[state.tone],
                              )}
                              style={{ width: `${received * 100}%` }}
                            />
                          </span>
                          <span
                            className={cn(
                              'flex min-w-0 items-center gap-1 text-xs',
                              TONES[state.tone],
                            )}
                          >
                            <StateIcon
                              aria-hidden
                              className="size-[0.7rem] shrink-0"
                            />
                            <span className="truncate">{state.text}</span>
                          </span>
                        </span>
                      </Link>
                      <Button
                        variant="secondary"
                        ghost
                        iconOnly
                        aria-label={`Modifier le revenu prévu ${line.name}`}
                        // 36px beside the row (its touch area stays 44px):
                        // the name keeps its room at 320px (#684).
                        className="size-[36px]"
                        onClick={() => onEdit(line)}
                      >
                        <PencilIcon />
                      </Button>
                    </li>
                  )
                })}
              </ul>

              {totals.receivedCents !== null && (
                <p className="text-muted-foreground text-sm">
                  Reçu{' '}
                  <span className="text-foreground font-medium tabular-nums">
                    {formatCents(totals.receivedCents)}
                  </span>{' '}
                  sur {formatCents(totals.plannedCents)} prévus
                  {(totals.unplannedCents ?? 0) > 0 &&
                    ` · hors plan ${formatCents(totals.unplannedCents!)}`}
                </p>
              )}

              <PlanBalance plan={plan} />

              <div className="flex flex-wrap gap-2 *:grow @[672px]:*:grow-0">
                {onAdd && !addInPageMenu && (
                  <Button
                    outline
                    variant="secondary"
                    iconStart={<PlusIcon />}
                    onClick={onAdd}
                  >
                    Ajouter un revenu
                  </Button>
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </section>
  )
}

/**
 * The balance of the plan: planned income − budgeted expenses = what it
 * leaves to save. Rows on a phone, one line of three from `@lg`.
 */
function PlanBalance({ plan }: { plan: BudgetPlanDto }) {
  if (plan.toSaveCents === null) return null
  const short = plan.toSaveCents < 0
  return (
    <dl
      aria-label="Équilibre du budget"
      className="bg-muted/50 grid gap-1 rounded-lg p-3 text-sm @lg:grid-cols-3 @lg:gap-3"
    >
      <PlanFigure
        label="Revenus prévus"
        value={formatCents(plan.plannedIncomeCents)}
      />
      <PlanFigure
        label="Dépenses prévues"
        value={formatCents(plan.budgetedExpensesCents)}
      />
      <PlanFigure
        label={short ? 'Le plan dépense plus' : 'À épargner'}
        value={formatCents(Math.abs(plan.toSaveCents))}
        strong
        bad={short}
      />
    </dl>
  )
}

function PlanFigure({
  label,
  value,
  strong = false,
  bad = false,
}: {
  label: string
  value: string
  strong?: boolean
  bad?: boolean
}) {
  return (
    <div className="flex items-baseline justify-between gap-2 @lg:block">
      <dt className="text-muted-foreground @lg:text-xs">{label}</dt>
      <dd
        className={cn(
          'whitespace-nowrap tabular-nums',
          strong && 'font-semibold',
          bad && 'text-chart-delta-bad',
        )}
      >
        {value}
      </dd>
    </div>
  )
}
