import {
  transactionEditControllerSave,
  transactionsControllerSplit,
} from '#/api'
import type {
  SaveTransactionEditDto,
  SplitPartDto,
  TransactionDto,
} from '#/api/types.gen'
import { manualExpenseErrorMessage } from './manual-queries'
import { owedErrorMessage } from '#/components/owed'
import { recurringErrorMessage } from '#/components/subscriptions'
import { ApiRequestError, unwrap } from '#/lib/queries'

/**
 * Saves every change of the transaction editor at once (#435): applied in
 * one database transaction, all or nothing.
 */
export function saveTransactionEdit(
  id: string,
  body: SaveTransactionEditDto,
): Promise<TransactionDto> {
  return unwrap(
    transactionEditControllerSave({ path: { id }, body, throwOnError: false }),
  )
}

/** Refusals of money owed, said by `owedErrorMessage`. */
const OWED_MESSAGES =
  /exceed the expense|exceeds the transfer|exceeds what is left|repaid or let go|less than what was repaid|Already (let go|repaid)|repayment/i

/** French message for a refused save of the editor (the API's are English). */
export function transactionEditErrorMessage(error: unknown): string {
  const message = error instanceof ApiRequestError ? error.apiMessage : null
  if (message) {
    if (message.includes('must still cover')) {
      return 'Le montant doit rester au moins ce qui est partagé ou lié dessus.'
    }
    if (OWED_MESSAGES.test(message)) return owedErrorMessage(error)
    if (/prepaid/i.test(message)) return recurringErrorMessage(error)
    if (/parts|sum exactly/i.test(message)) {
      return 'La répartition doit faire exactement le montant de l’opération.'
    }
  }
  if (error instanceof ApiRequestError && error.status === 409) {
    return owedErrorMessage(error)
  }
  return manualExpenseErrorMessage(error)
}

/** Splits a transaction between categories (parts summing to its amount). */
export function splitTransaction(
  id: string,
  parts: readonly Pick<SplitPartDto, 'categoryId' | 'amountCents'>[],
): Promise<TransactionDto> {
  return unwrap(
    transactionsControllerSplit({
      path: { id },
      body: {
        parts: parts.map(({ categoryId, amountCents }) => ({
          categoryId,
          amountCents,
        })),
      },
      throwOnError: false,
    }),
  )
}
