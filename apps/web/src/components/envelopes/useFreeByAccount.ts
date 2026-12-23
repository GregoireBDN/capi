import { useQueries, useQuery } from '@tanstack/react-query'
import { accountsQuery, isBankAccount } from '#/lib/queries'
import type { AccountChoiceItem } from './AccountChoice'
import { accountEnvelopesQuery } from './queries'

/**
 * The « libre » of each open bank account, for a panel that takes money
 * from one (`AccountChoice`). `ready` once every amount is known.
 */
export function useFreeByAccount(enabled: boolean): {
  accounts: AccountChoiceItem[]
  ready: boolean
} {
  const accounts = useQuery({ ...accountsQuery, enabled })
  const banks = (accounts.data ?? []).filter(
    (a) => isBankAccount(a) && a.archivedAt === null,
  )
  const splits = useQueries({
    queries: banks.map((a) => ({ ...accountEnvelopesQuery(a.id), enabled })),
  })
  return {
    accounts: banks.map((a, i) => ({
      accountId: a.id,
      name: a.name,
      type: a.type,
      cents: Math.max(0, splits[i]?.data?.freeCents ?? 0),
    })),
    ready:
      accounts.data !== undefined && splits.every((s) => s.data !== undefined),
  }
}
