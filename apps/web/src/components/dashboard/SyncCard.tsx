import { Button, Card, IconDisc } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { DownloadIcon, RefreshCwIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import type { AccountDto } from '#/api'
import {
  bankConnectionsQuery,
  bankErrorMessage,
  bankKeys,
  readableBanks,
  readBanks,
} from '#/components/bank-connections'
import { afterHoldingsChanged, refreshPortfolio } from '#/components/crypto'
import { useOpenReads } from '#/components/import'
import { currentDay } from '@capi/shared/calendar'
import { useModuleOn } from '#/lib/modules'
import { accountsQuery } from '#/lib/queries'
import { readLately, rememberRead } from './sync-all'

/** A crypto account read from its public keys (a Ledger), still open. */
const isWallet = (account: AccountDto) =>
  account.cryptoSource === 'wallet' && !account.archivedAt

/**
 * « Importer » on the dashboard (#1478, the owner's card, 2026-12-26): one
 * key for everything connected, whatever it is, so the card names no bank
 * or account: every bank is read into statements to confirm, and the
 * wallets are read on their chains. Something new at a bank opens its
 * statement's page at once, the others after it; nothing new says « Déjà à
 * jour ». The card leaves for an hour after a read that went well, and is
 * never there with nothing connected.
 */
export function SyncCard() {
  const queryClient = useQueryClient()
  const banks = useQuery(bankConnectionsQuery)
  const accounts = useQuery(accountsQuery)
  const cryptoOn = useModuleOn('crypto')
  const openReads = useOpenReads()
  // Known after the page is in the browser only: the server has no say.
  const [lately, setLately] = useState(true)
  useEffect(() => setLately(readLately()), [])

  const readable = readableBanks(banks.data?.connections ?? [], currentDay())
  const wallets = cryptoOn && (accounts.data ?? []).some(isWallet)

  const sync = useMutation({
    mutationFn: async () => {
      // A chain that fails never fails this: the Crypto page tells it.
      const chains = wallets ? refreshPortfolio().catch(() => null) : null
      const [read] = await Promise.all([readBanks(readable), chains])
      return read
    },
    onSuccess: ({ reads, problem }) => {
      if (problem) toast.error(problem)
      else {
        rememberRead()
        setLately(true)
        if (reads.length === 0) toast.success('Déjà à jour')
      }
      if (reads.length > 0) openReads(reads)
    },
    onError: (error) => toast.error(bankErrorMessage(error)),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: bankKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['imports'] }),
        wallets ? afterHoldingsChanged(queryClient) : null,
      ]),
  })

  if (lately || (readable.length === 0 && !wallets)) return null
  return (
    <Card className="flex-row flex-wrap items-center gap-3 px-4 py-3">
      <IconDisc color="var(--primary)" tone="tint" size="lg">
        <RefreshCwIcon />
      </IconDisc>
      <span className="flex-1 font-semibold whitespace-nowrap">
        Comptes reliés
      </span>
      {/* On a phone the key goes below, as wide as the card. */}
      <Button
        className="shrink-0 max-sm:basis-full"
        iconStart={<DownloadIcon aria-hidden />}
        loading={sync.isPending}
        onClick={() => sync.mutate()}
      >
        Importer
      </Button>
    </Card>
  )
}
