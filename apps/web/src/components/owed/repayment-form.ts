import { useState } from 'react'
import type { TransactionDto } from '#/api/types.gen'
import {
  firstTicks,
  linkedDraft,
  repaymentLines,
  repaymentRoom,
  repaymentState,
  toggledTicks,
} from '@capi/shared/repayment-form'
import type { RepaymentDraft } from '@capi/shared/transaction-draft'
import type { RepaymentChoices } from './repayment-choices'

/** The transfer as saved, what it can repay, and the editor's draft. */
interface Repayment {
  item: Pick<TransactionDto, 'repayments'>
  options: RepaymentChoices
  draft: RepaymentDraft
}

/**
 * The ticks of « Je rembourse » / « On me rembourse » for one person, and
 * what they come to (`@capi/shared/repayment-form`). Only `confirm` changes
 * the editor's draft (#435).
 */
export function useRepaymentForm(repayment: Repayment) {
  const lines = repaymentLines(repayment)
  const [first] = useState(() =>
    firstTicks(repayment, lines, repaymentRoom(repayment, lines)),
  )
  const [ticks, setTicks] = useState(first)
  return {
    lines,
    ticks,
    ...repaymentState(repayment, lines, ticks),
    toggle: (key: string) => setTicks((now) => toggledTicks(now, key)),
    type: (key: string, text: string) =>
      setTicks(({ checked, texts }) => ({
        checked,
        texts: { ...texts, [key]: text },
      })),
    linked: () => linkedDraft(repayment, lines, ticks),
  }
}

export type RepaymentForm = ReturnType<typeof useRepaymentForm>
