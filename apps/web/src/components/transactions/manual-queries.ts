import type { QueryClient } from '@tanstack/react-query'
import { transactionsControllerUpdateManual } from '#/api'
import type { UpdateManualTransactionDto } from '#/api/types.gen'
import { ApiRequestError, unwrap } from '#/lib/queries'

/** Transactions entered by hand, as the transactions list edits them. */

export function updateManualExpense(
  id: string,
  body: UpdateManualTransactionDto,
) {
  return unwrap(
    transactionsControllerUpdateManual({
      path: { id },
      body,
      throwOnError: false,
    }),
  )
}

/**
 * After an edit made from the transactions list: every figure that depends
 * on transactions is refetched, but the lists are only marked stale so the
 * edited row does not jump or vanish under the user's finger.
 */
export function afterTransactionEdited(queryClient: QueryClient) {
  void queryClient.invalidateQueries({
    queryKey: ['transactions', 'list'],
    refetchType: 'none',
  })
  return Promise.all(
    [
      ['envelopes'],
      ['budgets'],
      ['dashboard'],
      ['transactions', 'summary'],
      ['spending'],
      ['savings'],
      ['forecast'],
    ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  )
}

/** French message for a failed manual expense request. */
export function manualExpenseErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError) || error.status === null) {
    return 'Pas de connexion, réessayez'
  }
  if (error.status === 401) return 'Session expirée, reconnectez-vous'
  if (error.status === 404) return 'Cette opération n’existe plus'
  if (error.status === 400) {
    if (error.apiMessage?.includes('No checking account')) {
      return 'Ajoutez d’abord un compte courant'
    }
    if (error.apiMessage?.includes('future')) {
      return 'La date est dans le futur'
    }
    if (error.apiMessage?.includes('categoryId does not match')) {
      return 'Cette catégorie n’existe plus'
    }
    if (error.apiMessage?.includes('label or a categoryId')) {
      return 'Il manque une catégorie ou un nom'
    }
    if (error.apiMessage?.includes('capped at 25')) {
      return 'Titres-restaurant : 25 € par jour au plus'
    }
    if (error.apiMessage?.includes('split')) {
      return 'Annulez d’abord la répartition'
    }
    return 'Vérifiez le montant, la catégorie et le compte'
  }
  if (
    error.status === 409 &&
    error.apiMessage?.includes('repaid or let go cannot be removed')
  ) {
    return 'Une part est déjà réglée : déliez-la d’abord'
  }
  if (error.status === 429) return 'Trop d’essais, réessayez dans un instant'
  return 'Ça n’a pas marché, réessayez'
}
