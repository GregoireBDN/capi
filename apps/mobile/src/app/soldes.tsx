import {
  balanceOnlyAccounts,
  savesBalancesAt,
  TODAY_BALANCE,
  typedBalances,
} from '@capi/shared/account-values'
import { currentDay } from '@capi/shared/calendar'
import { lastBalanceFacts } from '@capi/shared/panel-facts'
import { plural } from '@capi/shared/plural'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { ChevronRight, PiggyBank } from 'lucide-react-native'
import { useState } from 'react'
import { saveSnapshot } from '#/accounts/queries'
import { accountBadge } from '#/amount/account-badge'
import { MoneyForm } from '#/amount/MoneyForm'
import type { AccountDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { accountsQuery, refreshAll } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'
import { toast } from '#/ui/Toast'

/**
 * « Mes soldes » (#775): today's balance of every « Solde seul » account, one
 * at a time in the same panel (the owner's « Un par un », #1635): the account
 * in the middle of the card's edge, the others beside it with a ✓ once typed,
 * « Suivant » then « Enregistrer ». Opened from « À faire » or from
 * Patrimoine.
 */
export default function Balances() {
  const accounts = useQuery(accountsQuery)
  const followed = accounts.data && balanceOnlyAccounts(accounts.data)
  return (
    <Sheet>
      {followed?.length === 0 && (
        <EmptyState icon={PiggyBank} title="Aucun compte en « Solde seul »" />
      )}
      {followed && followed.length > 0 && <Walk accounts={followed} />}
      {!followed && accounts.isError && (
        <LoadError
          error={accounts.error}
          busy={accounts.isFetching}
          onRetry={() => void accounts.refetch()}
        />
      )}
    </Sheet>
  )
}

/**
 * Only the balances typed are saved, each as its account's at the end of
 * today; one that fails leaves the others saved.
 */
function useBalancesSave(today: string) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function save(entries: ReturnType<typeof typedBalances>) {
    if (busy) return
    setBusy(true)
    setError(null)
    const results = await Promise.allSettled(
      entries.map(({ account, cents }) =>
        saveSnapshot(account.id, today, {
          valueCents: cents ?? 0,
          contributionsCents: null,
          note: null,
        }),
      ),
    )
    void refreshAll()
    const failed = results.find((result) => result.status === 'rejected')
    if (failed) {
      haptic.refused()
      setError(saveFailure(failed.reason))
      setBusy(false)
      return
    }
    haptic.done()
    toast({ text: `${plural(results.length, 'solde')} à jour` })
    router.back()
  }
  return { busy, error, save }
}

/** Beside the one asked for, the others: one badge each, ✓ once typed. */
function Walk({ accounts }: { accounts: AccountDto[] }) {
  const theme = useTheme()
  const today = currentDay()
  /** « -12,50 »: an overdraft keeps its sign with its text. */
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [at, setAt] = useState(0)
  const { busy, error, save } = useBalancesSave(today)
  const account = accounts[Math.min(at, accounts.length - 1)]
  const text = typed[account.id] ?? ''
  const out = text.startsWith('-')
  const amount = out ? text.slice(1) : text
  const set = (next: string, negative: boolean) =>
    setTyped((before) => ({
      ...before,
      [account.id]: negative ? `-${next}` : next,
    }))

  const entries = typedBalances(accounts, typed)
  const done = new Set(entries.map((entry) => entry.account.id))
  const saves = savesBalancesAt(accounts, typed, at)
  const walk = {
    badges: accounts.map(({ id, name, type }) => ({
      ...accountBadge(type, theme),
      id,
      name,
      done: done.has(id),
    })),
    current: at,
    onGo: setAt,
  }
  return (
    <MoneyForm
      badge={accountBadge(account.type, theme)}
      walk={accounts.length > 1 ? walk : undefined}
      name={account.name}
      gesture={TODAY_BALANCE}
      facts={lastBalanceFacts(account, today)}
      amount={{
        label: `Solde de ${account.name} aujourd’hui`,
        value: amount,
        onChange: (next) => set(next, out),
        autoFocus: true,
        sign: out ? 'out' : 'in',
        onTurn: (sign) => set(amount, sign === 'out'),
      }}
      refusal={error}
      save={
        saves
          ? {
              busy,
              disabled:
                entries.length === 0 ||
                entries.some(({ cents }) => cents === null),
              onSave: () => void save(entries),
            }
          : {
              // An account passed over keeps its balance.
              icon: ChevronRight,
              label: 'Suivant',
              onSave: () => {
                haptic.key()
                setAt(at + 1)
              },
            }
      }
    />
  )
}
