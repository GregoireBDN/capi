import type { AddCryptoFlow } from './use-add-crypto'
import { AmountStep } from './AmountStep'
import { CoinsStep, useTypedCoins } from './CoinsStep'

/** Coins typed by hand (#1954): the list, then how many of the one chosen. */
export function TypedScreens({ flow }: { flow: AddCryptoFlow }) {
  const { screen, place, accountId, go, back } = flow
  const { lines, totalCents } = useTypedCoins(accountId)
  if (screen.at !== 'amount') {
    return (
      <CoinsStep
        place={place}
        lines={lines}
        totalCents={totalCents}
        onCoin={(coin) => go({ do: 'go', to: { at: 'amount', coin } })}
        onDone={() => go({ do: 'landed', on: { at: 'end' } })}
        onBack={back}
      />
    )
  }
  const { coin } = screen
  return (
    <AmountStep
      key={coin.id}
      coin={coin}
      place={place}
      line={lines.find(({ assetId }) => assetId === coin.id)}
      account={() => flow.account({ cryptoSource: 'manual' })}
      onDone={back}
      onBack={back}
    />
  )
}
