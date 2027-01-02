import { TYPED_ACCOUNT_NAME } from '@capi/shared/crypto-add'
import type { CryptoCoin } from '@capi/shared/crypto-add'
import { coins as coinsText } from '@capi/shared/crypto-format'
import type { CryptoPlace } from '@capi/shared/crypto-places'
import { heldText } from '@capi/shared/holding'
import { formatWholeEuros } from '@capi/shared/money'
import type { ValuedHoldingDto } from '#/api/types.gen'
import { HoldingsList } from '#/steps/HoldingsList'
import type { Holding } from '#/steps/HoldingsList'
import { CoinLogo } from '../CoinLogo'
import { OwnPage, useInPanel } from './frame'
import { PlaceMark } from './PlaceMark'
import { useCoinSearch } from './use-coins'

export const coinRow = ({ id, symbol, name }: CryptoCoin): Holding => ({
  id,
  badge: <CoinLogo symbol={symbol} size={44} />,
  name,
  detail: symbol.toUpperCase(),
})

/** A coin already there: how many, and what they are worth. */
const heldRow = (line: ValuedHoldingDto): Holding => ({
  ...coinRow({ id: line.assetId, symbol: line.symbol, name: line.name }),
  detail: line.priceEur
    ? heldText(line.quantity, line.priceEur)
    : coinsText(line),
  amount:
    line.valueCents === null ? 'Sans prix' : formatWholeEuros(line.valueCents),
})

/**
 * Coins typed one after the other in one account (#1954, the list of the
 * PEA's titles, #1955): the total, the search, and those already there.
 */
export function CoinsStep({
  place,
  lines,
  totalCents,
  onCoin,
  onDone,
  onBack,
}: {
  place: CryptoPlace | null
  lines: readonly ValuedHoldingDto[]
  totalCents: number
  onCoin: (coin: CryptoCoin) => void
  onDone: () => void
  onBack: () => void
}) {
  const inPanel = useInPanel()
  const { coins, search } = useCoinSearch(
    lines.length > 0 ? 'En ajouter une autre' : 'Chercher une crypto',
    onCoin,
  )
  return (
    <OwnPage
      title={place?.name ?? 'Tes cryptos'}
      mark={place && <PlaceMark place={place} />}
      onBack={onBack}
      next={
        lines.length > 0 ? { label: 'Continuer', onPress: onDone } : undefined
      }
    >
      <HoldingsList
        title={inPanel ? undefined : 'Tu as quoi ?'}
        note={place?.name}
        total={
          totalCents > 0
            ? {
                label: place?.name ?? TYPED_ACCOUNT_NAME,
                value: formatWholeEuros(totalCents),
              }
            : null
        }
        held={lines.map(heldRow)}
        onOpen={(id) => {
          const line = lines.find(({ assetId }) => assetId === id)
          if (line) onCoin({ id, symbol: line.symbol, name: line.name })
        }}
        search={{ ...search, found: coins.map(coinRow) }}
        onBack={inPanel ? undefined : onBack}
        onDone={inPanel ? undefined : onDone}
      />
    </OwnPage>
  )
}
