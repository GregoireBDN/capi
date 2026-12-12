import type { QueryClient } from '@tanstack/react-query'
import { transactionsControllerUpdateManual } from '#/api'
import type {
  CreateManualTransactionDto,
  TransactionDto,
  UpdateManualTransactionDto,
} from '#/api/types.gen'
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
 * Every field of a transaction entered by hand, as sent to create it again
 * (undo of a deletion) or to put it back as it was (undo of an edit).
 */
export function manualBody(
  item: TransactionDto,
): CreateManualTransactionDto & UpdateManualTransactionDto {
  return {
    amountCents: Math.abs(item.amountCents),
    direction: item.amountCents > 0 ? 'in' : 'out',
    kind: item.kind,
    categoryId: item.categoryId,
    bookingDate: item.bookingDate,
    label: item.rawLabel,
    accountId: item.accountId ?? undefined,
    isOneOff: item.isOneOff,
    note: item.note,
  }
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
    return 'Connexion impossible. Vérifiez votre réseau et réessayez.'
  }
  if (error.status === 401) return 'Votre session a expiré. Reconnectez-vous.'
  if (error.status === 404) return 'Cette opération n’existe plus.'
  if (error.status === 400) {
    if (error.apiMessage?.includes('No checking account')) {
      return 'Ajoutez d’abord un compte courant.'
    }
    if (error.apiMessage?.includes('future')) {
      return 'La date ne peut pas être dans le futur.'
    }
    if (error.apiMessage?.includes('categoryId does not match')) {
      return 'Cette catégorie n’existe plus : rechargez la page et choisissez-en une autre.'
    }
    if (error.apiMessage?.includes('label or a categoryId')) {
      return 'Choisissez une catégorie ou indiquez un libellé.'
    }
    if (error.apiMessage?.includes('capped at 25')) {
      return 'Plafond des titres-restaurant atteint : 25 € par jour, paiements déjà saisis ce jour-là compris.'
    }
    if (error.apiMessage?.includes('split')) {
      return 'L’opération est répartie : annulez la répartition avant de changer son montant.'
    }
    return 'Opération invalide : vérifiez le montant, la catégorie et le compte.'
  }
  if (
    error.status === 409 &&
    error.apiMessage?.includes('repaid or let go cannot be removed')
  ) {
    return 'Une part de cette dépense est déjà remboursée ou abandonnée : déliez d’abord ses remboursements, ou réclamez-la à nouveau, avant de la supprimer.'
  }
  if (error.status === 429)
    return 'Trop de requêtes. Réessayez dans un instant.'
  return 'Une erreur est survenue. Réessayez.'
}
