import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { BankConnectionDto, ImportDetailDto } from '#/api'
import { feedsOf } from './connection'
import { bankErrorMessage, bankKeys, readAccount, setFeed } from './queries'

/** The account each bank account feeds, by the bank account's id. */
export type Feeds = Record<string, string | null>

export interface BankReads {
  reads: ImportDetailDto[]
  /** What stopped it, in the user's words; what came before is kept. */
  problem: string | null
}

/** Reads every account `connection` feeds, one after the other. */
async function readBank(
  connection: BankConnectionDto,
  feeds?: Feeds,
): Promise<BankReads> {
  const { id } = connection
  for (const [connectedAccountId, accountId] of Object.entries(feeds ?? {})) {
    await setFeed({ id, connectedAccountId, accountId })
  }
  const fed = feeds
    ? connection.accounts.filter((account) => feeds[account.id])
    : feedsOf(connection)
  const reads: ImportDetailDto[] = []
  for (const account of fed) {
    try {
      const read = await readAccount({ id, connectedAccountId: account.id })
      if (read.state === 'consent_ended') {
        return {
          reads,
          problem: `${connection.bankName} redemande votre accord.`,
        }
      }
      if (read.import) reads.push(read.import)
    } catch (error) {
      // What the accounts before it gave is still to confirm.
      return { reads, problem: bankErrorMessage(error) }
    }
  }
  return { reads, problem: null }
}

/**
 * Every bank in turn (the dashboard's « Importer », #1478): a bank that
 * fails does not lose what the others gave; the first failure is the one
 * told.
 */
export async function readBanks(
  connections: readonly BankConnectionDto[],
): Promise<BankReads> {
  const all: BankReads = { reads: [], problem: null }
  for (const connection of connections) {
    const { reads, problem } = await readBank(connection)
    all.reads.push(...reads)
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
