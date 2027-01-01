import { coins as coinsText } from '@capi/shared/crypto-format'
import { formatWholeEuros } from '@capi/shared/money'
import { useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react-native'
import { ActivityIndicator } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Total } from '#/steps/HoldingsList'
import { useInk } from '#/steps/ink'
import { T } from '#/ui/T'
import { portfolioQuery } from '../queries'
import { CoinCard } from './CoinCard'
import { AddPage, useInPanel } from './frame'

/** As many as a phone shows without scrolling far. */
const SHOWN = 6

/**
 * What is there, all places together (#1954): the total, each coin, then
 * « Ailleurs » for another place, as many times as one has some.
 */
export function EndStep({
  doneLabel,
  onElsewhere,
  onDone,
}: {
  /** « Terminé », or « Continuer » in the first steps. */
  doneLabel: string
  onElsewhere: () => void
  onDone: () => void
}) {
  const theme = useTheme()
  const ink = useInk()
  const inPanel = useInPanel()
  const { data } = useQuery(portfolioQuery)
  const assets = data?.assets ?? []
  const more = assets.length - SHOWN
  // No price yet: no « 0 € », which would read as worth nothing.
  const total = data?.totals.valueCents ?? 0
  return (
    <AddPage
      title={inPanel || (data && total === 0) ? 'C’est ajouté' : ''}
      next={{ label: doneLabel, onPress: onDone }}
      other={{ label: 'Ailleurs', icon: Plus, onPress: onElsewhere }}
    >
      {!data && <ActivityIndicator size="large" color={ink.soft} />}
      {total > 0 && (
        <Total label="Tes cryptos" value={formatWholeEuros(total)} />
      )}
      {assets.length > 0 && (
        <CoinCard
          coins={assets.slice(0, SHOWN).map((asset) => ({
            id: asset.assetId,
            symbol: asset.symbol,
            name: asset.name,
            detail: coinsText(asset),
            amount:
              asset.valueCents === null
                ? 'Sans prix'
                : formatWholeEuros(asset.valueCents),
          }))}
        >
          {more > 0 && (
            <T
              size={16}
              color={theme.muted}
              style={{ textAlign: 'center', paddingVertical: 8 }}
            >
              {`et ${more} ${more > 1 ? 'autres' : 'autre'}`}
            </T>
          )}
        </CoinCard>
      )}
    </AddPage>
  )
}
