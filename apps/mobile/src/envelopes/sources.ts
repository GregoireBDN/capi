import { useQueries, useQuery } from '@tanstack/react-query'
import type { MoneySource } from '@capi/shared/envelopes'
import type { AccountType, EnvelopeDetailDto } from '#/api/types.gen'
import { accountsQuery } from '#/lib/queries'
import { accountEnvelopesQuery } from './queries'

/** An account money is taken from, with what its row shows. */
export interface Source extends MoneySource {
  name: string
  /** Unknown while the accounts load. */
  type?: AccountType
}

/**
 * Where « Ajouter » can take money: the « libre » of each open checking or
 * savings account. `ready` once every amount is known.
 */
export function useFree(enabled: boolean): {
  sources: Source[]
  ready: boolean
} {
  const accounts = useQuery({ ...accountsQuery, enabled })
  const banks = (accounts.data ?? []).filter(
    (account) =>
      (account.type === 'checking' || account.type === 'savings') &&
      account.archivedAt === null,
  )
  const splits = useQueries({
    queries: banks.map((account) => ({
      ...accountEnvelopesQuery(account.id),
      enabled,
    })),
  })
  return {
    sources: banks.map((account, index) => ({
      accountId: account.id,
      name: account.name,
      type: account.type,
      cents: Math.max(0, splits[index]?.data?.freeCents ?? 0),
    })),
    ready:
      accounts.data !== undefined &&
      splits.every((split) => split.data !== undefined),
  }
}

/** Where « Retirer » can take money back: the accounts holding the envelope's. */
export function useHeld(envelope: EnvelopeDetailDto): Source[] {
  const accounts = useQuery(accountsQuery)
  return envelope.accounts
    .filter((account) => account.amountCents > 0)
    .map((account) => ({
      accountId: account.accountId,
      name: account.accountName,
      type: accounts.data?.find(({ id }) => id === account.accountId)?.type,
      cents: account.amountCents,
    }))
}
