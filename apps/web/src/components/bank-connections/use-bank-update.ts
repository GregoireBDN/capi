import { readBank, readBanks as readAll } from '@capi/shared/bank-connection'
import type { BankApi, BankReads, Feeds } from '@capi/shared/bank-connection'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from '#/lib/toast'
import type { BankConnectionDto, ImportDetailDto } from '#/api'
import {
  bankErrorMessage,
  bankKeys,
  readAccount,
  setFeed,
  statusOf,
} from './queries'

type Reads = BankReads<ImportDetailDto>

const api: BankApi<ImportDetailDto> = { setFeed, readAccount, statusOf }

/** Every bank in turn (the dashboard's « Importer », #1478). */
export const readBanks = (
  connections: readonly BankConnectionDto[],
  /** After each account read: the dashboard's key fills as they come. */
  onRead?: () => void,
): Promise<Reads> => readAll(connections, api, onRead)

/**
 * « Mettre à jour »: reads every account the bank feeds, one after the
 * other, into imports to confirm. `feeds` are saved first (a new bank).
 */
export function useBankUpdate(onReads: (reads: ImportDetailDto[]) => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      connection,
      feeds,
    }: {
      connection: BankConnectionDto
      feeds?: Feeds
    }) => readBank(connection, api, { feeds }),
    onSuccess: ({ reads, problem }) => {
      if (problem) toast.error(problem)
      else if (reads.length === 0) toast.success('Déjà à jour')
      if (reads.length > 0) onReads(reads)
    },
    onError: (error) => toast.error(bankErrorMessage(error)),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: bankKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['imports'] }),
      ]),
  })
}

/** Off to the bank's page, in this window: it comes back to `/import/bank`. */
export function useBankPage<T>(ask: (what: T) => Promise<{ url: string }>) {
  return useMutation({
    mutationFn: ask,
    onSuccess: ({ url }) => window.location.assign(url),
    onError: (error) => toast.error(bankErrorMessage(error)),
  })
}
