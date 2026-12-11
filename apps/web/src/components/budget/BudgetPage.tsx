import { useRegisterPageAction } from '#/components/app-shell/page-actions'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Skeleton,
  EmptyState,
} from '@capi/ui'
import { useQueries, useQuery } from '@tanstack/react-query'
import {
  BanknoteArrowUpIcon,
  PlusIcon,
  SparklesIcon,
  TargetIcon,
  UsersIcon,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { currentMonth } from '#/lib/calendar'
import { categoriesQuery } from '#/lib/queries'
import { BudgetEditor } from './BudgetEditor'
import type { EditedBudget } from './BudgetEditor'
import { BudgetHistory } from './BudgetHistory'
import { EnvelopeMonthLines } from '#/components/envelopes/EnvelopeMonthLines'
import { BudgetList } from './BudgetList'
import { BudgetSummary } from './BudgetSummary'
import { MonthNavigator } from '#/components/month/MonthNavigator'
import { MonthToolbar } from '#/components/month/MonthToolbar'
import {
  budgetFixedChargesQuery,
  budgetHistoryQuery,
  budgetMonthQuery,
} from './queries'
import { IncomePlanCard } from './IncomePlanCard'
import { IncomeSuggestionsSheet } from './IncomeSuggestionsSheet'
import { SuggestionsSheet } from './SuggestionsSheet'
import { UnbudgetedCard } from './UnbudgetedCard'
import {
  SharedBudgetSection,
  sharedBudgetsShown,
  SharedInvitations,
  sharedBudgetsQuery,
  StartSharedBudgetSheet,
} from '#/components/shared-budget/SharedBudgetSection'
import { sharedMonthQuery } from '#/components/shared-budget/queries'

interface BudgetPageProps {
  /** Month from the URL; the current month when absent. */
  month?: string
  onMonthChange: (month: string | undefined) => void
  /** The shared budget whose sheet is open (#562), from the URL. */
  sharedId?: string
  onSharedChange?: (budgetId: string | undefined) => void
  /**
   * Opens « Ajouter un budget » with « Suivre pendant le mois » ticked, once
   * the month is loaded: the dashboard's « Budgets suivis » sends here when
   * there is no budget to choose yet (owner, 2026-12-11).
   */
  addTracked?: boolean
  onAddTrackedDone?: () => void
}

type EditorState =
  | { open: false }
  | {
      open: true
      kind: 'expense' | 'income'
      budget?: EditedBudget
      categoryId?: string
      tracked?: boolean
    }

function PageSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Chargement">
      <Skeleton className="h-32 w-full rounded-xl" />
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-20 w-full rounded-xl" />
      ))}
    </div>
  )
}

/**
 * Budget answers « Suis-je dans mes objectifs ? » (#434, one question per
 * page): what is left to spend as the big figure, the lines over or near
 * their target, envelopes included. The month's totals and its spending per
 * category as such are Mouvements'.
 *
 * Monthly budget, both sides: the targets per expense category vs
 * the month's spending (transfers never count), overruns flagged, targets
 * edited from the month shown on, suggestions from past spending, then the
 * planned income vs what came in and what the plan leaves to save (#315),
 * and the last months' history.
 */
export function BudgetPage({
  month: monthParam,
  onMonthChange,
  sharedId,
  onSharedChange = () => {},
  addTracked = false,
  onAddTrackedDone = () => {},
}: BudgetPageProps) {
  const today = currentMonth()
  // Without a month in the URL, always the current month, even when the data
  // stops in an earlier one (owner, 2026-12-11): Budget is about this month.
  const month = monthParam ?? today
  const budget = useQuery(budgetMonthQuery(month))
  // Budgets shared with a linked user (#562, « A · Section »): a section
  // each under the user's lines, counted in the big figure.
  const shared = useQuery(sharedBudgetsQuery)
  const sharedBudgets = sharedBudgetsShown(shared.data)
  const sharedMonths = useQueries({
    queries: sharedBudgets.map((b) => sharedMonthQuery(b.id, month)),
  })
    .flatMap((q) => (q.data ? [q.data] : []))
    .filter((data) => data.lines.length > 0)
  // Its categories that fill a shared line are counted there, not here.
  const sharedCategoryIds = new Set(
    sharedMonths.flatMap((data) => data.lines.flatMap((l) => l.categoryIds)),
  )
  const [startOpen, setStartOpen] = useState(false)
  const history = useQuery(budgetHistoryQuery(month))
  const categories = useQuery(categoriesQuery)
  const fixed = useQuery(budgetFixedChargesQuery(month))
  const [editor, setEditor] = useState<EditorState>({ open: false })
  const [suggestOpen, setSuggestOpen] = useState(false)
  const ready = budget.isSuccess && categories.isSuccess
  useEffect(() => {
    if (!addTracked || !ready) return
    setEditor({ open: true, kind: 'expense', tracked: true })
    onAddTrackedDone()
  }, [addTracked, ready, onAddTrackedDone])
  const [prepareOpen, setPrepareOpen] = useState(false)

  const available = useMemo(() => {
    const budgeted = new Set([
      ...(budget.data?.items.map((item) => item.categoryId) ?? []),
      ...(budget.data?.income.items.map((item) => item.categoryId) ?? []),
    ])
    const free = (categories.data ?? [])
      .filter((c) => !c.archivedAt && !budgeted.has(c.id))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
    return {
      expense: free.filter((c) => c.kind === 'expense'),
      income: free.filter((c) => c.kind === 'income'),
    }
  }, [budget.data, categories.data])

  const empty = budget.isSuccess && budget.data.items.length === 0
  // The page's « add » are in its « ⋮ » (#386): a budget line, a planned
  // income.
  const inMenu = useRegisterPageAction(
    budget.isSuccess && !empty
      ? {
          label: 'Ajouter un budget',
          icon: <TargetIcon />,
          primary: true,
          disabled: available.expense.length === 0,
          onSelect: () => setEditor({ open: true, kind: 'expense' }),
        }
      : null,
  )
  // « Préparer » said nothing (owner, 2026-12-11): the verb says what the
  // sheets do, and they live in the « ⋮ » with the page's other actions.
  useRegisterPageAction(
    budget.isSuccess && !empty
      ? {
          label: 'Proposer les objectifs',
          icon: <SparklesIcon />,
          onSelect: () => setSuggestOpen(true),
        }
      : null,
  )
  useRegisterPageAction(
    budget.isSuccess
      ? {
          label: 'Proposer les revenus',
          icon: <SparklesIcon />,
          onSelect: () => setPrepareOpen(true),
        }
      : null,
  )
  useRegisterPageAction(
    budget.isSuccess && available.income.length > 0
      ? {
          label: 'Ajouter un revenu',
          icon: <BanknoteArrowUpIcon />,
          onSelect: () => setEditor({ open: true, kind: 'income' }),
        }
      : null,
  )
  useRegisterPageAction(
    (shared.data?.candidates.length ?? 0) > 0
      ? {
          label: 'Budget commun',
          icon: <UsersIcon />,
          onSelect: () => setStartOpen(true),
        }
      : null,
  )
  // The current month stays out of the URL.
  const go = (target: string) =>
    onMonthChange(target === today ? undefined : target)

  return (
    <div className="@container space-y-6">
      <PageHeader title="Budget" />

      <MonthToolbar
        navigator={<MonthNavigator month={month} onMonthChange={go} />}
        actions={
          budget.isSuccess &&
          !empty &&
          !inMenu && (
            <Button
              iconStart={<PlusIcon />}
              disabled={available.expense.length === 0}
              onClick={() => setEditor({ open: true, kind: 'expense' })}
            >
              Ajouter
            </Button>
          )
        }
      />

      <SharedInvitations
        invitations={(shared.data?.budgets ?? []).filter(
          (b) => b.state === 'invited',
        )}
        onJoined={onSharedChange}
      />
      <StartSharedBudgetSheet
        open={startOpen}
        onOpenChange={setStartOpen}
        candidates={shared.data?.candidates ?? []}
        onCreated={onSharedChange}
      />

      {budget.isPending && <PageSkeleton />}

      {budget.isError && (
        <Alert variant="destructive">
          <AlertTitle>Impossible de charger le budget.</AlertTitle>
          <AlertDescription>
            <Button size="sm" outline onClick={() => void budget.refetch()}>
              Réessayer
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {empty && (
        <EmptyState
          icon={<TargetIcon />}
          title="Pas encore de budget"
          actions={
            <>
              <Button
                size="lg"
                iconStart={<SparklesIcon />}
                onClick={() => setSuggestOpen(true)}
              >
                Proposer mes objectifs
              </Button>
              <Button
                ghost
                size="sm"
                iconStart={<PlusIcon />}
                disabled={available.expense.length === 0}
                onClick={() => setEditor({ open: true, kind: 'expense' })}
              >
                À la main
              </Button>
            </>
          }
        />
      )}

      {/* The page's answer first (#434), its lines under it. */}
      {budget.isSuccess && !empty && (
        <BudgetSummary
          data={budget.data}
          period={budget.data.period}
          shared={sharedMonths}
          onOpenShared={onSharedChange}
        />
      )}

      {budget.isSuccess && !empty && (
        <section aria-labelledby="budget-expenses" className="space-y-3">
          <h2 id="budget-expenses" className="text-base font-semibold">
            Dépenses prévues
          </h2>
          {/* What envelopes paid this month (#430): a line each. */}
          <EnvelopeMonthLines month={month} />
          <BudgetList
            month={month}
            items={budget.data.items.filter(
              (item) => !sharedCategoryIds.has(item.categoryId),
            )}
            fixed={fixed.data}
            onEdit={(item) =>
              setEditor({
                open: true,
                kind: 'expense',
                budget: {
                  categoryId: item.categoryId,
                  name: item.name,
                  color: item.color,
                  icon: item.icon,
                  targetCents: item.targetCents,
                  note: item.note,
                  tracked: item.tracked,
                },
              })
            }
          />
        </section>
      )}

      {sharedBudgets.map((b) => (
        <SharedBudgetSection
          key={b.id}
          budget={b}
          month={month}
          open={b.id === sharedId}
          onOpenChange={(open) => onSharedChange(open ? b.id : undefined)}
        />
      ))}

      {budget.isSuccess && (
        <IncomePlanCard
          month={month}
          income={budget.data.income}
          plan={budget.data.plan}
          onPrepare={() => setPrepareOpen(true)}
          addInPageMenu={inMenu}
          onAdd={
            available.income.length > 0
              ? () => setEditor({ open: true, kind: 'income' })
              : undefined
          }
          onEdit={(line) =>
            setEditor({
              open: true,
              kind: 'income',
              budget: {
                categoryId: line.categoryId,
                name: line.name,
                color: line.color,
                icon: line.icon,
                targetCents: line.plannedCents,
                note: line.note,
                tracked: false,
              },
            })
          }
        />
      )}

      {budget.isSuccess && (
        <UnbudgetedCard
          month={month}
          unbudgeted={budget.data.unbudgeted}
          onAdd={(categoryId) =>
            setEditor({ open: true, kind: 'expense', categoryId })
          }
        />
      )}

      {history.isSuccess && <BudgetHistory history={history.data} />}

      <BudgetEditor
        open={editor.open}
        onOpenChange={(open) => {
          if (!open) setEditor({ open: false })
        }}
        month={month}
        budget={editor.open ? editor.budget : undefined}
        initialCategoryId={editor.open ? editor.categoryId : undefined}
        initialTracked={editor.open && editor.tracked === true}
        kind={editor.open ? editor.kind : 'expense'}
        available={
          editor.open && editor.kind === 'income'
            ? available.income
            : available.expense
        }
      />
      <SuggestionsSheet
        open={suggestOpen}
        onOpenChange={setSuggestOpen}
        month={month}
      />
      <IncomeSuggestionsSheet
        open={prepareOpen}
        onOpenChange={setPrepareOpen}
        month={month}
      />
    </div>
  )
}
