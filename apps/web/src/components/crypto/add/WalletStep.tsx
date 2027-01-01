import { coins as coinsText } from '@capi/shared/crypto-format'
import { syncFailed, syncFailedToast } from '@capi/shared/crypto-wallet-sync'
import type { CryptoPlace } from '@capi/shared/crypto-places'
import { formatWholeEuros } from '@capi/shared/money'
import { Spinner } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { HistoryIcon, PlusIcon } from 'lucide-react'
import { useEffect } from 'react'
import { Way } from '#/components/steps'
import {
  afterHoldingsChanged,
  cryptoKeys,
  cryptoSettingsQuery,
  holdingsQuery,
  syncWallet,
} from '../queries'
import { CoinCard } from './CoinCard'
import { AddPage } from './frame'
import { PlaceMark } from './PlaceMark'

/**
 * A wallet followed from now on (#1954): what Capi reads at its addresses,
 * then another address, its history when it exports one, or on.
 */
export function WalletStep({
  place,
  accountId,
  onAddress,
  onHistory,
  onDone,
  onBack,
}: {
  place: CryptoPlace
  accountId: string
  onAddress: () => void
  onHistory: () => void
  onDone: () => void
  onBack: () => void
}) {
  const queryClient = useQueryClient()
  const settings = useQuery(cryptoSettingsQuery)
  const held = useQuery(holdingsQuery(accountId))
  const reads = settings.data?.walletSyncEnabled
  const sync = useMutation({
    mutationFn: () => syncWallet(accountId),
    onSuccess: async (result) => {
      queryClient.setQueryData(cryptoKeys.holdings(accountId), result)
      await afterHoldingsChanged(queryClient)
    },
  })
  const { mutate } = sync
  useEffect(() => {
    if (reads) mutate()
  }, [reads, mutate])

  const coins = held.data?.holdings ?? []
  const waiting =
    settings.isPending || (reads && !sync.isSuccess && !sync.isError)
  return (
    <AddPage
      title={waiting ? 'Capi lit…' : 'Capi a lu'}
      mark={<PlaceMark place={place} />}
      onBack={onBack}
      next={{ label: 'Continuer', onSelect: onDone }}
    >
      {coins.length > 0 ? (
        <CoinCard
          label="Ce que Capi a lu"
          coins={coins.map((coin) => ({
            id: coin.id,
            symbol: coin.symbol,
            name: coin.name,
            detail: coinsText(coin),
            amount:
              coin.valueCents === null
                ? 'Sans prix'
                : formatWholeEuros(coin.valueCents),
          }))}
        />
      ) : (
        <div
          aria-live="polite"
          className="card-surface rounded-card grid min-h-[120px] place-items-center px-5 py-4 text-center font-medium text-balance"
        >
          {waiting ? (
            <Spinner className="text-primary size-8" />
          ) : (
            nothingWords(reads, sync.data)
          )}
        </div>
      )}
      <div className="grid gap-2">
        <Way
          icon={<PlusIcon />}
          label="Une autre adresse"
          onSelect={onAddress}
        />
        {place.guide && (
          <Way
            icon={<HistoryIcon />}
            label="Ajouter son historique"
            onSelect={onHistory}
          />
        )}
      </div>
    </AddPage>
  )
}

/** Why no coin is shown. */
function nothingWords(
  reads: boolean | undefined,
  read: Awaited<ReturnType<typeof syncWallet>> | undefined,
): string {
  if (!reads) return 'Adresse gardée. Ici, Capi ne lit pas les wallets.'
  if (!read) return 'Adresse gardée. Capi la lira plus tard.'
  if (syncFailed(read) && read.sync) return syncFailedToast(read.sync)
  return 'Rien à cette adresse pour l’instant'
}
