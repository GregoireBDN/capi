import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { BankConnectionDto, ImportDetailDto } from '#/api'
import { feedsOf } from './connection'
import { bankErrorMessage, bankKeys, readAccount, setFeed } from './queries'

/** The account each bank account feeds, by the bank account's id. */
export type Feeds = Record<string, string | null>

export interface BankReads {
  reads: ImportDetailDto[]
  /** The accounts read that had nothing new, by their Capi id. */
  upToDate: string[]
  /** What stopped it, in the user's words; what came before is kept. */
  problem: string | null
}

/** Reads every account `connection` feeds, one after the other. */
async function readBank(
  connection: BankConnectionDto,
  feeds?: Feeds,
  onRead?: () => void,
): Promise<BankReads> {
  const { id } = connection
  for (const [connectedAccountId, accountId] of Object.entries(feeds ?? {})) {
    await setFeed({ id, connectedAccountId, accountId })
  }
  const fed = feeds
    ? connection.accounts.filter((account) => feeds[account.id])
    : feedsOf(connection)
  const reads: ImportDetailDto[] = []
  const upToDate: string[] = []
  for (const account of fed) {
    try {
      const read = await readAccount({ id, connectedAccountId: account.id })
      if (read.state === 'consent_ended') {
        return {
          reads,
          upToDate,
          problem: `${connection.bankName} redemande votre accord.`,
        }
      }
      if (read.import) reads.push(read.import)
      else if (account.accountId) upToDate.push(account.accountId)
      onRead?.()
    } catch (error) {
      // What the accounts before it gave is still to confirm.
      return { reads, upToDate, problem: bankErrorMessage(error) }
    }
  }
  return { reads, upToDate, problem: null }
}

/**
 * Every bank in turn (the dashboard's « Importer », #1478): a bank that
 * fails does not lose what the others gave; the first failure is the one
 * told.
 */
export async function readBanks(
  connections: readonly BankConnectionDto[],
  /** After each account read: the dashboard's key fills as they come. */
  onRead?: () => void,
): Promise<BankReads> {
  const all: BankReads = { reads: [], upToDate: [], problem: null }
  for (const connection of connections) {
    const { reads, upToDate, problem } = await readBank(
      connection,
      undefined,
      onRead,
    )
    all.reads.push(...reads)
    all.upToDate.push(...upToDate)
    all.problem ??= problem
  }
  return all
}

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
    }) => readBank(connection, feeds),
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
