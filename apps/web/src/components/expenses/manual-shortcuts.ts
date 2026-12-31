import type { CategoryDto } from '#/api/types.gen'
import type { CategoryHabit } from '#/components/categories'
import type { manualChoices } from './manual-choices'
import type { useManualFields, useManualFlow } from './manual-editor-state'
import type { useManualLists } from './manual-lists'
import type { Step } from './manual-steps'
import { expenseAmountError } from '@capi/shared/amounts'
import { categorySections, entryKinds } from '@capi/shared/category-sections'

/** Shortcuts under the amount: four lines of two (the rest in the dock). */
const SHORTCUTS_MAX = 8
/** Usual labels among them, so frequent categories still show. */
const HABITS_MAX = 4

/** A usual label with its category, or a category on its own. */
export type ManualShortcut =
  | { habit: CategoryHabit; category: CategoryDto }
  | { habit: null; category: CategoryDto }

/**
 * The shortcuts of the first step (#1231, the owner's « A · Montant +
 * raccourcis »): the usual labels whose category is of the kind, then the
 * kind's categories in their order (the envelopes, the most used, A–Z).
 */
export function manualShortcuts(
  habits: readonly CategoryHabit[],
  categories: readonly CategoryDto[],
): ManualShortcut[] {
  const byId = new Map(categories.map((category) => [category.id, category]))
  const fromHabits = habits
    .flatMap((habit) => {
      const category = habit.categoryId ? byId.get(habit.categoryId) : null
      return category ? [{ habit, category }] : []
    })
    .slice(0, HABITS_MAX)
  const rest = categories
    .slice(0, SHORTCUTS_MAX - fromHabits.length)
    .map((category) => ({ habit: null, category }))
  return [...fromHabits, ...rest]
}

/**
 * Where adding goes from the amount (#1231, the owner's « A · Montant +
 * raccourcis »): the shortcuts under it, a tap on one on to the details
 * once the amount is valid; after the amount, every category unless an
 * envelope or a shortcut already chose one. An edit has none.
 */
export function manualShortcutFlow<TDetour extends string>({
  manual,
  flow,
  lists,
  choices,
  at,
}: {
  manual: ReturnType<typeof useManualFields>
  flow: ReturnType<typeof useManualFlow<TDetour>>
  lists: ReturnType<typeof useManualLists>
  choices: Pick<
    ReturnType<typeof manualChoices>,
    'chooseAccountFor' | 'refileKind'
  >
  at: { editing: boolean; envelope: boolean }
}) {
  const { editing } = at
  const { kind, direction } = manual.fields
  const amountOk = expenseAmountError(manual.fields.amount) === null
  const shown = !editing && kind !== 'transfer'
  const habits = lists.suggestions.data?.items ?? []
  const afterAmount: Step =
    (at.envelope || flow.categoryPicked) && !editing ? 'details' : 'category'

  // Its category (and a habit's label; a category alone drops a habit's).
  function pick({ habit, category }: ManualShortcut) {
    if (habit) manual.setLabel(habit.label)
    else if (habits.some((usual) => usual.label === manual.fields.label))
      manual.setLabel('')
    if (category.kind !== kind) choices.refileKind(category.kind)
    manual.setCategoryId(category.id)
    choices.chooseAccountFor(category.id)
    flow.setCategoryPicked(true)
    if (amountOk) flow.setStep('details')
    else flow.setSubmitted(true)
  }

  // Money in (#1834): an income, or the refund of an expense, all of them.
  const every = shown && direction === 'in'
  const sections = every
    ? categorySections(lists.categories.data ?? [], {
        moneyIn: true,
        kinds: entryKinds(kind, true),
      })
    : []
  const usual = every
    ? manualShortcuts(habits, lists.categories.data ?? [])
    : manualShortcuts(habits, lists.kindCategories)
  const list = shown ? usual.filter(({ habit }) => habit || !every) : []
  return {
    afterAmount,
    /**
     * No shortcut tapped yet: « Suivant » stays, « Choisis une catégorie »
     * turning red as the amount does (the owner, 2026-12-22), instead of
     * opening every category.
     */
    awaited:
      list.length + sections.length > 0 && !at.envelope && !flow.categoryPicked,
    /** The keyboard's ✓ on a valid amount: stays on the shortcuts. */
    moveOn: editing
      ? null
      : () => {
          if (afterAmount === 'details' || !shown) flow.setStep(afterAmount)
        },
    view: {
      list,
      sections,
      pick,
      /** « Toutes les catégories », in the dock. */
      more: () =>
        amountOk ? flow.setStep('category') : flow.setSubmitted(true),
    },
  }
}
