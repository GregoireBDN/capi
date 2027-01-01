import { COMMON_COINS, TYPED_ACCOUNT_NAME } from '@capi/shared/crypto-add'
import type { CryptoCoin } from '@capi/shared/crypto-add'
import { heldText } from '@capi/shared/holding'
import { coins as coinsText } from '@capi/shared/crypto-format'
import type { CryptoPlace } from '@capi/shared/crypto-places'
import { formatWholeEuros } from '@capi/shared/money'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { ValuedHoldingDto } from '#/api/types.gen'
import { HoldingsList } from '#/components/steps'
import type { Holding } from '#/components/steps'
import type { MoneyBadge } from '#/components/sheets'
import { AssetBadge } from '../AssetBadge'
import { useAssetSearch } from '../AssetPicker'
import { holdingsQuery } from '../queries'
import { OwnPage, useInPanel } from './frame'
import { PlaceMark } from './PlaceMark'

/** What a search shows at once; the rest comes with more letters. */
const SHOWN = 8

function CoinBadge({ symbol }: { symbol: string }) {
  return (
    <AssetBadge symbol={symbol} size="sm" className="size-[44px] text-[12px]" />
  )
}

/** The same on the top edge of a panel's card. */
export const coinBadge = (symbol: string): MoneyBadge => ({
  color: 'var(--card)',
  children: (
    <AssetBadge symbol={symbol} size="sm" className="size-full text-[22px]" />
  ),
})

/** The coins typed in an account; none while it is not made. */
export function useTypedCoins(accountId: string | null) {
  const held = useQuery({
    ...holdingsQuery(accountId ?? ''),
    enabled: accountId !== null,
  })
  const lines = accountId ? (held.data?.holdings ?? []) : []
  return {
    lines: lines.filter(({ origin }) => origin === 'manual'),
    totalCents: held.data?.totals.valueCents ?? 0,
  }
}

/** What is typed finds, or the most common ones while nothing is. */
function useCoinSearch(typed: string) {
  const { query, search } = useAssetSearch(typed)
  const asked = typed.trim()
  if (asked === '')
    return { coins: COMMON_COINS, waiting: false, failed: false }
  const common = COMMON_COINS.filter(({ name, symbol }) =>
    `${symbol} ${name}`.toLowerCase().includes(asked.toLowerCase()),
  )
  return {
    // The common ones answer before the network does, and without it.
    coins: search.data?.slice(0, SHOWN) ?? common,
    waiting: query !== asked || search.isFetching,
    failed: search.isError && common.length === 0,
  }
}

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
  const [typed, setTyped] = useState('')
  const { coins, waiting, failed } = useCoinSearch(typed)
  const name = place?.name ?? 'Tes cryptos'
  const row = ({ id, symbol, name: coinName }: CryptoCoin): Holding => ({
    id,
    badge: <CoinBadge symbol={symbol} />,
    name: coinName,
    detail: symbol.toUpperCase(),
  })
  return (
    <OwnPage
      title={name}
      mark={place && <PlaceMark place={place} />}
      onBack={onBack}
      next={
        lines.length > 0 ? { label: 'Continuer', onSelect: onDone } : undefined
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
        held={lines.map((line) => ({
          ...row({ id: line.assetId, symbol: line.symbol, name: line.name }),
          detail: line.priceEur
            ? heldText(line.quantity, line.priceEur)
            : coinsText(line),
          amount:
            line.valueCents === null
              ? 'Sans prix'
              : formatWholeEuros(line.valueCents),
        }))}
        onOpen={(id) => {
          const line = lines.find(({ assetId }) => assetId === id)
          if (line) onCoin({ id, symbol: line.symbol, name: line.name })
        }}
        search={{
          placeholder:
            lines.length > 0 ? 'En ajouter une autre' : 'Chercher une crypto',
          typed,
          onType: setTyped,
          found: coins.map(row),
          waiting,
          failed,
          onPick: (id) => {
            const coin = coins.find((one) => one.id === id)
            if (coin) onCoin(coin)
          },
        }}
        onBack={inPanel ? undefined : onBack}
        onDone={inPanel ? undefined : onDone}
      />
    </OwnPage>
  )
}
