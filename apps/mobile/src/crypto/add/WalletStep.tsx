import { coins as coinsText } from '@capi/shared/crypto-format'
import type { CryptoPlace } from '@capi/shared/crypto-places'
import { syncFailed, syncFailedToast } from '@capi/shared/crypto-wallet-sync'
import { formatWholeEuros } from '@capi/shared/money'
import { useMutation, useQuery } from '@tanstack/react-query'
import { History, Plus } from 'lucide-react-native'
import { useEffect } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Way } from '#/steps/parts'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'
import { cryptoSettingsQuery, holdingsQuery, syncWallet } from '../queries'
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
  const theme = useTheme()
  const { coins, waiting, nothing } = useWalletRead(accountId)
  return (
    <AddPage
      title={waiting ? 'Capi lit…' : 'Capi a lu'}
      mark={<PlaceMark place={place} />}
      onBack={onBack}
      next={{ label: 'Continuer', onPress: onDone }}
    >
      {coins.length > 0 ? (
        <CoinCard coins={coins} />
      ) : (
        <Card
          style={{
            minHeight: 120,
            paddingHorizontal: 20,
            paddingVertical: 16,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {waiting ? (
            <ActivityIndicator size="large" color={theme.primary} />
          ) : (
            <T
              weight={500}
              accessibilityLiveRegion="polite"
              style={{ textAlign: 'center' }}
            >
              {nothing}
            </T>
          )}
        </Card>
      )}
      <View style={{ gap: 8 }}>
        <Way icon={Plus} label="Une autre adresse" onPress={onAddress} />
        {place.guide && (
          <Way
            icon={History}
            label="Ajouter son historique"
            onPress={onHistory}
          />
        )}
      </View>
    </AddPage>
  )
}

/** The wallet's chains read once, then what is there. */
function useWalletRead(accountId: string) {
  const settings = useQuery(cryptoSettingsQuery)
  const held = useQuery(holdingsQuery(accountId))
  const reads = settings.data?.walletSyncEnabled
  const sync = useMutation({ mutationFn: () => syncWallet(accountId) })
  const { mutate } = sync
  useEffect(() => {
    if (reads) mutate()
  }, [reads, mutate])
  return {
    coins: (held.data?.holdings ?? []).map((coin) => ({
      id: coin.id,
      symbol: coin.symbol,
      name: coin.name,
      detail: coinsText(coin),
      amount:
        coin.valueCents === null
          ? 'Sans prix'
          : formatWholeEuros(coin.valueCents),
    })),
    waiting: settings.isPending || (reads && !sync.isSuccess && !sync.isError),
    nothing: nothingWords(reads, sync.data),
  }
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
