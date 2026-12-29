import type { QueryClient } from '@tanstack/react-query'
import { toast } from '#/lib/toast'
import type { TransactionDto } from '#/api/types.gen'
import { formatCents } from '@capi/shared/money'
import { shortDay } from './format'
import {
  afterOwedChanged,
  owedErrorMessage,
  removeReceivable,
  UNDO_TOAST_MS,
} from './queries'

/** What the toast speaks of. */
interface Saved {
  queryClient: QueryClient
  /** The debt's transaction; null for « Chaque mois » (#1027). */
  transaction: TransactionDto | null
  name: string
  mine: number
  /** « Chaque mois » from next month on (#1036): its first day. */
  later?: string | undefined
}

/**
 * The toast once « Quelqu’un a payé pour moi » is saved (#359), with
 * « Annuler ». Nothing to offset: the refund counts it at once (#1230).
 * « Chaque mois » says so: Capi writes the debts, stopped from their page.
 */
export function announceDebt(saved: Saved): void {
  const { queryClient, transaction, name, mine, later } = saved
  if (transaction === null) {
    toast.success(
      later
        ? `${formatCents(mine)} par mois à ${name}, dès le ${shortDay(later)}`
        : `${formatCents(mine)} par mois à ${name}`,
    )
    return
  }
  const debt = transaction.shares.find((s) => s.direction === 'i_owe')
  let undone = false
  const undo = () => {
    if (undone || !debt) return
    undone = true
    void removeReceivable(debt.id)
      .then(() => afterOwedChanged(queryClient))
      .catch((error: unknown) => toast.error(owedErrorMessage(error)))
  }
  toast.success(
    `Vous devez ${formatCents(mine)} à ${name}`,
    debt && {
      duration: UNDO_TOAST_MS,
      action: { label: 'Annuler', onClick: undo },
    },
  )
}
