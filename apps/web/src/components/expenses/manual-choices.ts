import type { CategoryDto, TransactionKind } from '#/api/types.gen'
import type { CategoryHabit } from '#/components/categories'
import type { useManualFields, useManualFlow } from './manual-editor-state'
import type { useManualLists } from './manual-lists'
import {
  defaultDirection,
  MEAL_VOUCHER_CATEGORY_SLUG,
} from '@capi/shared/manual-entry'

type ManualFieldsState = ReturnType<typeof useManualFields>
type ManualListsState = ReturnType<typeof useManualLists>

/**
 * The meal-voucher card (#298) a category takes at once: its credit goes on
 * it (none for any other category, or without a card).
 */
function voucherFor(
  category: { slug: string } | undefined,
  lists: Pick<ManualListsState, 'cashAccounts'>,
) {
  if (category?.slug !== MEAL_VOUCHER_CATEGORY_SLUG) return undefined
  return lists.cashAccounts.find(
    (account) => account.type === 'meal_voucher' && !account.archivedAt,
  )
}

/** The two ways a kind is chosen: over the categories, or over the amount. */
function manualKinds(manual: ManualFieldsState, lists: ManualListsState) {
  // The sign stays: a bank row's is the bank's, and money in filed in an
  // expense category is a refund (#1834).
  function refileKind(next: TransactionKind) {
    manual.setKind(next)
    // A category of another kind no longer fits.
    manual.setCategoryId((current) =>
      lists.categories.data?.find((category) => category.id === current)
        ?.kind === next
        ? current
        : '',
    )
  }

  /** The switch over the amount, while adding: the kind says the sign. */
  function changeKind(next: TransactionKind) {
    refileKind(next)
    manual.setDirection(defaultDirection(next))
  }

  return { refileKind, changeKind }
}

/**
 * How `ManualTransactionSheet` takes a kind, a category or a usual label:
 * what each fills in, and where it moves on to.
 */
export function manualChoices<TDetour extends string>({
  manual,
  flow,
  lists,
  context,
}: {
  manual: ManualFieldsState
  flow: ReturnType<typeof useManualFlow<TDetour>>
  lists: ManualListsState
  context: {
    editing: boolean
    /** « Classer » (#322): the category is the whole edit, saved at once. */
    fileAtOnce: ((categoryId: string) => void) | null
  }
}) {
  const { editing, fileAtOnce } = context
  const { kind, categoryId } = manual.fields
  const { kindCategories } = lists
  // A new expense needs a category; other kinds may go to the review
  // queue, and an edit may leave its category (« Sans catégorie, à revoir »).
  const allowNoCategory = kind !== 'expense' || editing
  // In every kind: tapping a category may change the kind (#1834).
  const categoryOf = (categoryKey: string) =>
    lists.categories.data?.find((category) => category.id === categoryKey)
  function chooseAccountFor(categoryKey: string) {
    const card = editing ? null : voucherFor(categoryOf(categoryKey), lists)
    if (card) manual.setAccountId(card.id)
  }

  // A usual label fills its category too, and moves on to the details when
  // that leaves a category (or the kind may go without one).
  function pickSuggestion(habit: CategoryHabit) {
    manual.setLabel(habit.label)
    const usual =
      habit.categoryId &&
      kindCategories.some((category) => category.id === habit.categoryId)
        ? habit.categoryId
        : null
    if (usual) {
      manual.setCategoryId(usual)
      chooseAccountFor(usual)
    }
    if (usual || categoryId || allowNoCategory) {
      flow.setCategoryPicked(true)
      flow.setStep('details')
    }
  }

  function chooseCategory(next: string) {
    if (fileAtOnce) return fileAtOnce(next)
    manual.setCategoryId(next)
    chooseAccountFor(next)
    flow.setCategoryPicked(true)
    // Adding moves on; an edit goes back to its options.
    flow.setStep(editing ? 'options' : 'details')
  }

  return {
    allowNoCategory,
    chosenCategory: categoryOf(categoryId),
    chooseAccountFor,
    ...manualKinds(manual, lists),
    pickSuggestion,
    chooseCategory,
  }
}

/**
 * The category said on the recap and the bar: a split's categories
 * (« Courses, Maison »), else the one chosen, else « Sans catégorie »
 * where the kind may go without one.
 */
export function categoryTextOf({
  splits,
  categories,
  chosen,
  allowNoCategory,
}: {
  splits: ReadonlyArray<{ categoryId: string | null }> | null
  categories: readonly CategoryDto[]
  chosen: CategoryDto | undefined
  allowNoCategory: boolean
}): string | null {
  if (splits) {
    const nameOf = (categoryId: string | null) =>
      categories.find((category) => category.id === categoryId)?.name ?? '…'
    return [...new Set(splits.map((part) => nameOf(part.categoryId)))].join(
      ', ',
    )
  }
  return chosen?.name ?? (allowNoCategory ? 'Sans catégorie' : null)
}
