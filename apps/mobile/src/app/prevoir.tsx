import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { SearchX } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Keyboard, View } from 'react-native'
import { freeCategories, heldByPlan } from '@capi/shared/budget-plan'
import type { PlanKind } from '@capi/shared/budget-plan'
import type { BudgetMonthDto, CategoryDto } from '#/api/types.gen'
import { LinePage } from '#/budget/LinePage'
import { openOperations } from '#/budget/open'
import type { PlanParams } from '#/budget/open'
import { CategoryPage, MonthPage } from '#/budget/Pickers'
import { PlanForm } from '#/budget/PlanForm'
import {
  budgetHistoryQuery,
  budgetMonthQuery,
  useUsual,
} from '#/budget/queries'
import { usePlan } from '#/budget/use-plan'
import { categoriesQuery } from '#/lib/queries'
import { EmptyState } from '#/ui/EmptyState'
import { SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet } from '#/ui/Sheet'

type Page = 'line' | 'category' | 'form' | 'month'

/**
 * A budget or a planned income, one half panel (#1265): a budget opens on
 * its months and its three actions, a planned income on its form, a new one
 * on the categories. Its target, the month it starts and its categories are
 * pages of the same panel, never a panel over it.
 */
export default function PlanPanel() {
  const params = useLocalSearchParams() as unknown as PlanParams
  const kind: PlanKind = params.kind === 'income' ? 'income' : 'expense'
  const budget = useQuery(budgetMonthQuery(params.month))
  const categories = useQuery(categoriesQuery)
  const failed = budget.isError
    ? budget
    : categories.isError
      ? categories
      : null
  const category = categories.data?.find(({ id }) => id === params.category)
  const ready = budget.data && categories.data
  return (
    <Sheet>
      {ready && (category || !params.category) ? (
        <Editor
          kind={kind}
          params={params}
          data={budget.data}
          categories={categories.data}
          category={category}
        />
      ) : ready ? (
        <View style={{ padding: 18, paddingTop: 40 }}>
          <EmptyState icon={SearchX} title="Catégorie introuvable" />
        </View>
      ) : (
        failed && (
          <LoadError
            error={failed.error}
            busy={failed.isFetching}
            onRetry={() => void failed.refetch()}
          />
        )
      )}
    </Sheet>
  )
}

function Editor({
  kind,
  params,
  data,
  categories,
  category,
}: {
  kind: PlanKind
  params: PlanParams
  data: BudgetMonthDto
  categories: readonly CategoryDto[]
  category: CategoryDto | undefined
}) {
  const { month } = params
  const line =
    kind === 'expense'
      ? data.items.find((item) => item.categoryId === category?.id)
      : undefined
  const income =
    kind === 'income'
      ? data.income.items.find((item) => item.categoryId === category?.id)
      : undefined
  const existing = (line ?? income) !== undefined
  // The pages side by side: what a kind of plan opens on comes first.
  const pages: Page[] = line
    ? ['line', 'form', 'month']
    : existing
      ? ['form', 'month']
      : ['category', 'form', 'month']
  const [page, setPage] = useState<Page>(() => {
    if (line) return params.on === 'form' ? 'form' : 'line'
    return category ? 'form' : 'category'
  })
  const plan = usePlan({
    kind,
    month,
    category,
    line,
    income,
    tracked: params.tracked === '1',
  })
  const { draft, change } = plan
  const history = useQuery({
    ...budgetHistoryQuery(month),
    enabled: line !== undefined,
  })
  const usual = useUsual(kind, month, draft.category?.id)
  const go = (next: Page) => {
    Keyboard.dismiss()
    setPage(next)
  }
  const toForm = { label: 'Retour au formulaire', onPress: () => go('form') }
  const operations = (categoryId: string) =>
    openOperations({ month, category: categoryId, kind }, true)

  const shown: Record<Page, ReactNode> = {
    line: line && (
      <LinePage
        item={line}
        months={history.data?.get(line.categoryId)}
        tracking={plan.tracking}
        onTrack={plan.track}
        onExpense={() =>
          router.replace({
            pathname: '/ajouter',
            params: { categoryId: line.categoryId },
          })
        }
        onEdit={() => setPage('form')}
        onOperations={() => operations(line.categoryId)}
      />
    ),
    category: (
      <CategoryPage
        kind={kind}
        categories={freeOf(categories, data)[kind]}
        value={draft.category?.id ?? null}
        back={draft.category ? toForm : undefined}
        onPick={(picked) => {
          change({ category: picked })
          go('form')
        }}
      />
    ),
    form: (
      <PlanForm
        kind={kind}
        draft={draft}
        doneCents={heldByPlan(data, {
          kind,
          categoryId: draft.category?.id,
          from: draft.from,
        })}
        usualCents={usual}
        existing={existing}
        error={plan.error}
        failure={plan.failure}
        back={formBack({ line: line !== undefined, existing, go })}
        onChange={change}
        onMonth={() => go('month')}
        onOperations={income && (() => operations(income.categoryId))}
      />
    ),
    month: (
      <MonthPage
        month={draft.from}
        onBack={toForm.onPress}
        onPick={(from) => {
          change({ from })
          go('form')
        }}
      />
    ),
  }

  return (
    <>
      <PanelPages
        step={pages.indexOf(page)}
        onStep={(step) => setPage(pages[step])}
        locked
      >
        {pages.map((own) => shown[own])}
      </PanelPages>
      {page === 'form' && (
        <SaveDock
          busy={plan.saving}
          disabled={plan.tracking}
          onSave={plan.save}
          onDelete={existing ? plan.askRemove : undefined}
        />
      )}
    </>
  )
}

/** The categories without a plan yet: those a new one can take. */
const freeOf = (categories: readonly CategoryDto[], data: BudgetMonthDto) =>
  freeCategories(categories, [
    ...data.items.map((item) => item.categoryId),
    ...data.income.items.map((item) => item.categoryId),
  ])

/** Where the form's ‹ leads: the budget's months, or a new plan's categories. */
function formBack({
  line,
  existing,
  go,
}: {
  line: boolean
  existing: boolean
  go: (page: Page) => void
}) {
  if (line) return () => go('line')
  return existing ? undefined : () => go('category')
}
