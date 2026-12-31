import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { typedBalances } from '@capi/shared/account-values'
import { currentDay } from '@capi/shared/calendar'
import { plural } from '@capi/shared/plural'
import { toast } from '#/lib/toast'
import { snapshotErrorMessage } from './errors'
import {
  afterAccountsChanged,
  afterSnapshotsChanged,
  saveSnapshot,
} from './queries'

/**
 * Each balance (or value) typed is its account's at the end of today: « Mes
 * soldes », and the balances and investments « À faire » asks for (#1868).
 */
export function useBalancesSave(
  onSaved: () => void,
  what: 'solde' | 'valeur' = 'solde',
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (entries: ReturnType<typeof typedBalances>) => {
      const today = currentDay()
      // Each balance is its own: one that fails leaves the others saved.
      const results = await Promise.allSettled(
        entries.map(({ account, cents }) =>
          saveSnapshot(account.id, today, {
            valueCents: cents!,
            contributionsCents: null,
            note: null,
          }),
        ),
      )
      const failed = results.find(
        (r): r is PromiseRejectedResult => r.status === 'rejected',
      )
      const saved = results.filter((r) => r.status === 'fulfilled').length
      return { saved, failed }
    },
    onSuccess: async ({ saved, failed }) => {
      await Promise.all([
        afterAccountsChanged(queryClient),
        afterSnapshotsChanged(queryClient),
      ])
      if (failed) {
        toast.error(snapshotErrorMessage(failed.reason))
        return
      }
      toast.success(`${plural(saved, what)} à jour`)
      onSaved()
    },
  })
}
