import { Spinner } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { DownloadIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from '#/lib/toast'
import {
  bankConnectionsQuery,
  bankErrorMessage,
  readBanks,
} from '#/components/bank-connections'
import { importsQuery, useOpenSync } from '#/components/import'
import { feedsOf, readableBanks } from '@capi/shared/bank-connection'
import { currentDay } from '@capi/shared/calendar'
import { formatShortDay } from '@capi/shared/period'
import { isWallet, lastImportDay } from '@capi/shared/sync-all'
import { useModuleOn } from '#/lib/modules'
import { accountsQuery } from '#/lib/queries'
import { readLately, readWallets, rememberRead, rememberedAt } from './sync-all'

/**
 * « Importer » on the dashboard (#1478, the owner's « Grande pastille
 * bleue », 2026-12-26): one key for everything connected, whatever it is,
 * so it names no bank or account, with the day of the last import. Every
 * bank is read into statements to confirm and the wallets on their chains;
 * while it reads, the key fills account after account. Then the steps: each
 * statement on its page, the accounts with nothing new, how the placements
 * moved. The key leaves for an hour after a read that went well, and is
 * never there with nothing connected.
 */
export function SyncCard() {
  const queryClient = useQueryClient()
  const banks = useQuery(bankConnectionsQuery)
  const accounts = useQuery(accountsQuery)
  const imports = useQuery(importsQuery)
  const cryptoOn = useModuleOn('crypto')
  const openSync = useOpenSync()
  // Known after the page is in the browser only: the server has no say.
  const [lately, setLately] = useState(true)
  useEffect(() => setLately(readLately()), [])
  const [done, setDone] = useState(0)

  const today = currentDay()
  const readable = readableBanks(banks.data?.connections ?? [], today)
  const wallets = cryptoOn && (accounts.data ?? []).some(isWallet)
  const total =
    readable.reduce((count, bank) => count + feedsOf(bank).length, 0) +
    Number(wallets)
  const last = lastImportDay(
    rememberedAt(),
    imports.data ?? [],
    accounts.data ?? [],
  )

  const sync = useMutation({
    mutationFn: async () => {
      setDone(0)
      const one = () => setDone((count) => count + 1)
      // A chain that fails never fails this: the Crypto page tells it.
      const chains = wallets
        ? readWallets()
            .catch(() => [])
            .finally(one)
        : []
      const [read, placements] = await Promise.all([
        readBanks(readable, one),
        chains,
      ])
      return { ...read, placements }
    },
    onSuccess: ({ reads, upToDate, placements, problem }) => {
      if (problem) toast.error(problem)
      else {
        rememberRead()
        setLately(true)
      }
      const name = (id: string) =>
        accounts.data?.find((account) => account.id === id)?.name
      const unchanged = upToDate.map(name).filter((n) => n !== undefined)
      if (reads.length + unchanged.length + placements.length > 0) {
        openSync(reads, { unchanged, placements })
      }
    },
    onError: (error) => toast.error(bankErrorMessage(error)),
    // Balances, values and what is to do may all have moved.
    onSettled: () => queryClient.invalidateQueries(),
  })

  if (!sync.isPending && (lately || total === 0)) return null
  return (
    <button
      type="button"
      aria-label={sync.isPending ? 'Import en cours' : 'Importer'}
      aria-busy={sync.isPending}
      onClick={() => !sync.isPending && sync.mutate()}
      className="key-primary key-shadow focus-visible:ring-ring/50 relative flex min-h-14 w-full items-center gap-3 overflow-hidden rounded-full px-5 text-left font-semibold outline-none focus-visible:ring-[3px]"
    >
      {/* Fills as the accounts come, one after the other. */}
      {sync.isPending && (
        <span
          aria-hidden
          className="bg-primary-foreground/20 absolute inset-y-0 left-0 transition-[width] duration-500 ease-out motion-reduce:transition-none"
          style={{ width: `${(Math.max(done, 0.15) / total) * 100}%` }}
        />
      )}
      <span className="relative grid size-5 shrink-0 place-items-center [&_svg]:size-5">
        {sync.isPending ? <Spinner /> : <DownloadIcon aria-hidden />}
      </span>
      <span className="relative flex-1">
        {sync.isPending ? 'Lecture…' : 'Importer'}
      </span>
      <span className="relative text-sm font-normal whitespace-nowrap opacity-80">
        {sync.isPending
          ? `${done} / ${total}`
          : last && formatShortDay(last, today.slice(0, 4))}
      </span>
    </button>
  )
}
