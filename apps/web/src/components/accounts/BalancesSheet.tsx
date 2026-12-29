import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronRightIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import type { AccountDto } from '#/api/types.gen'
import {
  savesBalancesAt,
  TODAY_BALANCE,
  typedBalances,
} from '@capi/shared/account-values'
import { accountBadge } from '#/components/shared'
import { MoneySheet } from '#/components/sheets'
import { lastBalanceFacts } from '@capi/shared/panel-facts'
import { plural } from '@capi/shared/plural'
import { currentDay } from '@capi/shared/calendar'
import {
  snapshotErrorMessage,
  afterAccountsChanged,
  afterSnapshotsChanged,
  saveSnapshot,
} from '#/components/account-core'

type Typed = Readonly<Record<string, string | undefined>>

/** Each balance typed is its account's at the end of today. */
function useBalancesSave(today: string, onSaved: () => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (entries: ReturnType<typeof typedBalances>) => {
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
      toast.success(`${plural(saved, 'solde')} à jour`)
      onSaved()
    },
  })
}

/**
 * « Mes soldes » (#775): today's balance of every « Solde seul » account, one
 * at a time in the same panel (the owner's « Un par un », #1635): the account
 * in the middle of the card's edge, the others beside it with a ✓ once typed,
 * « Suivant » then « Enregistrer ». Only the balances typed are saved. Opened
 * from « À faire » once a month, or from Patrimoine.
 */
export function BalancesSheet({
  open,
  onOpenChange,
  accounts,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The « Solde seul » accounts (`balanceOnlyAccounts`). */
  accounts: readonly AccountDto[]
}) {
  const today = currentDay()
  const [typed, setTyped] = useState<Typed>({})
  const [at, setAt] = useState(0)
  const [opened, setOpened] = useState(open)
  // Fresh at every opening, on the first account.
  if (opened !== open) {
    setOpened(open)
    if (open) {
      setTyped({})
      setAt(0)
    }
  }
  const save = useBalancesSave(today, () => onOpenChange(false))
  const account = accounts.at(Math.min(at, accounts.length - 1))
  if (!account) return null

  const entries = typedBalances(accounts, typed)
  const done = new Set(entries.map((entry) => entry.account.id))
  const wrong = new Set(
    entries.filter(({ cents }) => cents === null).map((e) => e.account.id),
  )
  const saves = savesBalancesAt(accounts, typed, at)
  return (
    <MoneySheet
      open={open}
      onClose={() => onOpenChange(false)}
      title="Mes soldes"
      description="Le solde de chaque compte, tel que votre banque l’affiche."
      badge={accountBadge(account.type)}
      walk={
        accounts.length > 1
          ? {
              badges: accounts.map(({ id, name, type }) => ({
                ...accountBadge(type),
                id,
                name,
                done: done.has(id),
              })),
              current: at,
              onGo: setAt,
            }
          : undefined
      }
      name={account.name}
      gesture={TODAY_BALANCE}
      facts={lastBalanceFacts(account, today)}
      amount={{
        kind: 'signed',
        label: `Solde de ${account.name} aujourd’hui`,
        value: typed[account.id] ?? '',
        onChange: (text) =>
          setTyped((before) => ({ ...before, [account.id]: text })),
        error: wrong.has(account.id)
          ? 'Montant invalide (ex. 12 345,67)'
          : undefined,
      }}
      main={saves ? undefined : { icon: ChevronRightIcon, label: 'Suivant' }}
      // An account passed over keeps its balance: « Suivant » always goes on.
      disabled={saves && (entries.length === 0 || wrong.size > 0)}
      loading={save.isPending}
      unsaved={entries.length > 0}
      onSubmit={() => (saves ? save.mutate(entries) : setAt(at + 1))}
    />
  )
}
