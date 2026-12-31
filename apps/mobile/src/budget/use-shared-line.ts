import { QUESTIONS } from '@capi/shared/questions'
import { ask } from '#/lib/ask'
import { useState } from 'react'
import {
  centsToInput,
  parseEurosToCents,
  targetError,
} from '@capi/shared/amounts'
import { planFrom } from '@capi/shared/budget-plan'
import { formatMonth } from '@capi/shared/calendar'
import type { CategoryIcon, SharedLineDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { saveFailure } from '#/lib/session-fetch'
import { toastFailed } from '#/ui/Toast'
import {
  createSharedLine,
  endSharedLine,
  mapSharedLine,
  updateSharedLine,
} from './shared-queries'
import type { LineDraft } from './SharedLineForm'
import { useClosing } from './use-plan'

const draftOf = (line: SharedLineDto | undefined): LineDraft => ({
  name: line?.name ?? '',
  icon: line?.icon ?? 'shopping-cart',
  amount: line ? centsToInput(line.targetCents) : '',
})

const same = (a: LineDraft, b: LineDraft) =>
  a.name === b.name && a.icon === b.icon && a.amount === b.amount

/**
 * A shared line's draft and what its panel does with it: add it, change it
 * or end it from the month shown on; both members read the result.
 */
export function useSharedLine({
  budget,
  month,
  line,
}: {
  budget: string
  month: string
  line: SharedLineDto | undefined
}) {
  const [initial] = useState(() => draftOf(line))
  const [draft, setDraft] = useState(initial)
  const [pressed, setPressed] = useState(false)
  const closing = useClosing(!same(draft, initial))
  const errors = {
    name: draft.name.trim() === '' ? 'Un nom' : null,
    amount: targetError(draft.amount),
  }
  function save() {
    setPressed(true)
    const cents = parseEurosToCents(draft.amount)
    if (errors.name || errors.amount || cents === null) {
      haptic.refused()
      return
    }
    const values = {
      name: draft.name.trim(),
      icon: draft.icon as CategoryIcon,
      targetCents: cents,
      month,
    }
    closing.run(
      (line
        ? updateSharedLine({ lineId: line.id, ...values })
        : createSharedLine({ budgetId: budget, ...values })
      ).then(() => `Ligne à deux · ${values.name}, ${planFrom(month)}`),
    )
  }
  const askEnd = () =>
    line &&
    ask({
      question: QUESTIONS.sharedLine(line.name, formatMonth(month)),
      look: { icon: categoryIcon(line.icon), color: null },
      run: () =>
        closing.run(
          endSharedLine(line.id, month).then(
            () => `Ligne arrêtée · ${line.name}, ${planFrom(month)}`,
          ),
        ),
    })
  return {
    draft,
    change: (change: Partial<LineDraft>) =>
      setDraft((current) => ({ ...current, ...change })),
    errors: pressed ? errors : { name: null, amount: null },
    failure: closing.failure,
    saving: closing.busy,
    save,
    askEnd,
  }
}

/**
 * The user's categories that fill a line and « Montrer mes opérations »:
 * saved on the spot, the panel stays open.
 */
export function useLineMapping(line: SharedLineDto | undefined) {
  const [picked, setPicked] = useState<string[]>(line?.categoryIds ?? [])
  const [busy, setBusy] = useState(false)
  function send(
    categoryIds: string[],
    shareDetail: boolean,
    then?: () => void,
  ) {
    if (!line) return
    setBusy(true)
    mapSharedLine({ lineId: line.id, categoryIds, shareDetail })
      .then(() => {
        haptic.done()
        then?.()
      })
      .catch((why: unknown) => {
        haptic.refused()
        toastFailed(saveFailure(why))
      })
      .finally(() => setBusy(false))
  }
  return {
    picked,
    busy,
    reset: () => setPicked(line?.categoryIds ?? []),
    toggle: (id: string) =>
      setPicked((ids) =>
        ids.includes(id) ? ids.filter((own) => own !== id) : [...ids, id],
      ),
    saveCategories: (then: () => void) =>
      send(picked, line?.shareDetail ?? false, then),
    share: (shareDetail: boolean) => send(line?.categoryIds ?? [], shareDetail),
  }
}
