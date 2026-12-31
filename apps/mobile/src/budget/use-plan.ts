import { ask } from '#/lib/ask'
import { router } from 'expo-router'
import { useState } from 'react'
import { parseEurosToCents, targetError } from '@capi/shared/amounts'
import { PLAN_WORDS, planDraftOf, planFrom } from '@capi/shared/budget-plan'
import type { PlanKind } from '@capi/shared/budget-plan'
import { formatCents } from '@capi/shared/money'
import type {
  BudgetIncomeLineDto,
  BudgetLineDto,
  CategoryDto,
} from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { saveFailure } from '#/lib/session-fetch'
import { useUnsaved } from '#/ui/Sheet'
import { toast, toastFailed } from '#/ui/Toast'
import type { Draft } from './PlanForm'
import { removeBudget, saveBudget } from './queries'
import type { BudgetSave } from './queries'

/** What the draft holds, to tell whether something was typed. */
const written = ({ category, ...draft }: Draft) =>
  JSON.stringify({ ...draft, category: category?.id })

interface Opened {
  kind: PlanKind
  /** The page's month. */
  month: string
  category: CategoryDto | undefined
  /** The budget in effect, or the planned income. */
  line: BudgetLineDto | undefined
  income: BudgetIncomeLineDto | undefined
  /** A new budget starts « Suivre sur l’accueil » ticked. */
  tracked: boolean
}

/** « Suivre »: the same target and note from the month shown on. */
function useTrack(
  line: BudgetLineDto | undefined,
  month: string,
  onTracked: (tracked: boolean) => void,
) {
  const [busy, setBusy] = useState(false)
  function toggle() {
    if (!line) return
    const next = !line.tracked
    haptic.key()
    setBusy(true)
    saveBudget({
      categoryId: line.categoryId,
      month,
      cents: line.targetCents,
      note: line.note,
      tracked: next,
    })
      .then(() => {
        onTracked(next)
        toast({
          text: next
            ? `Suivi pendant le mois · ${line.name}`
            : `Plus suivi · ${line.name}`,
        })
      })
      .catch((why: unknown) => {
        haptic.refused()
        toastFailed(saveFailure(why))
      })
      .finally(() => setBusy(false))
  }
  return { busy, toggle }
}

/** What « Enregistrer » sends, or null while the draft cannot be saved. */
function saveOf(kind: PlanKind, draft: Draft): BudgetSave | null {
  const cents = parseEurosToCents(draft.amount)
  if (!draft.category || targetError(draft.amount) || cents === null)
    return null
  return {
    categoryId: draft.category.id,
    month: draft.from,
    cents,
    note: draft.note.trim() || null,
    tracked: kind === 'income' ? undefined : draft.tracked,
  }
}

/**
 * A request that ends the panel: once done it closes it and says what was
 * done; refused, the panel stays and says why.
 */
export function useClosing(unsaved: boolean) {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const letGo = useUnsaved(unsaved && !busy)
  function run(request: Promise<string>) {
    setBusy(true)
    setFailure(null)
    request
      .then((text) => {
        haptic.done()
        letGo()
        router.back()
        toast({ text })
      })
      .catch((why: unknown) => {
        haptic.refused()
        setFailure(saveFailure(why))
        setBusy(false)
      })
  }
  return { busy, failure, run }
}

/**
 * The draft of a plan and what its panel does with it: save it or end it
 * from the month chosen on, follow a budget during the month.
 */
export function usePlan({
  kind,
  month,
  category,
  line,
  income,
  tracked,
}: Opened) {
  const words = PLAN_WORDS[kind]
  const [initial, setInitial] = useState<Draft>(() =>
    planDraftOf({
      kind,
      month,
      category,
      amountCents: line?.targetCents ?? income?.plannedCents,
      note: (line ?? income)?.note,
      tracked: line?.tracked ?? tracked,
    }),
  )
  const [draft, setDraft] = useState(initial)
  const [submitted, setSubmitted] = useState(false)
  const change = (next: Partial<Draft>) =>
    setDraft((current) => ({ ...current, ...next }))
  const closing = useClosing(written(draft) !== written(initial))
  const name = draft.category?.name ?? ''
  const from = `${name}, ${planFrom(draft.from)}`

  function save() {
    const sent = saveOf(kind, draft)
    setSubmitted(true)
    if (!sent) return haptic.refused()
    closing.run(
      saveBudget(sent).then(
        (saved) =>
          `${formatCents(saved.monthlyTargetCents)} par mois · ${from}`,
      ),
    )
  }

  const remove = () =>
    closing.run(
      removeBudget(draft.category?.id ?? '', draft.from).then(() =>
        kind === 'income'
          ? `Revenu prévu supprimé · ${from}`
          : `Budget supprimé · ${from}`,
      ),
    )
  const askRemove = () =>
    ask({
      question: words.question(name),
      look: draft.category
        ? {
            icon: categoryIcon(draft.category.icon),
            color: draft.category.color,
          }
        : undefined,
      run: remove,
    })
  const tracking = useTrack(line, month, (next) => {
    setInitial((current) => ({ ...current, tracked: next }))
    change({ tracked: next })
  })

  return {
    draft,
    change,
    /** Said once « Enregistrer » was pressed, not while typing. */
    error: submitted ? targetError(draft.amount) : null,
    failure: closing.failure,
    saving: closing.busy,
    tracking: tracking.busy,
    save,
    askRemove,
    track: tracking.toggle,
  }
}
