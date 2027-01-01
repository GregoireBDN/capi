import type { CryptoCoin } from '@capi/shared/crypto-add'
import { coinDetail } from '@capi/shared/crypto-amount'
import type { CryptoPlace } from '@capi/shared/crypto-places'
import type { ValuedHoldingDto } from '#/api/types.gen'
import { saveFailure } from '#/lib/session-fetch'
import { HoldingAmount, HoldingCard, HoldingField } from '#/steps/HoldingAmount'
import { Failure } from '#/steps/parts'
import { CoinLogo } from '../CoinLogo'
import { OwnPage, useInPanel } from './frame'
import { PlaceMark } from './PlaceMark'
import { useAmount } from './use-amount'

/**
 * How many of a coin (#1954), on the card of a PEA's titles (#1955): what
 * they are worth, from the day's price, or from the one typed when none is known.
 * Kept at once, in the account made with its first coin.
 */
export function AmountStep({
  coin,
  place,
  line,
  account,
  onDone,
  onBack,
}: {
  coin: CryptoCoin
  place: CryptoPlace | null
  /** What is held of it already, to correct. */
  line: ValuedHoldingDto | undefined
  /** The account it goes to, made when there is none yet. */
  account: () => Promise<string>
  onDone: () => void
  onBack: () => void
}) {
  const inPanel = useInPanel()
  const held = useAmount({ coin, line, account, onDone })
  const { typed, type, amount, keep, drop } = held
  const unit = coin.symbol.toUpperCase()
  const failed = keep.error ?? drop.error
  const failure = failed && saveFailure(failed)
  const remove = line && (() => drop.mutate())
  const add = {
    label: line ? 'Enregistrer' : 'Ajouter',
    disabled: !amount.ready,
    busy: keep.isPending,
    onPress: () => keep.mutate(),
  }
  const card = {
    badge: <CoinLogo symbol={coin.symbol} size={56} />,
    name: coin.name,
    detail: coinDetail(unit, held.asksPrice ? null : amount.priceEur),
    worthCents: amount.totalCents,
    unit,
    value: typed.quantity,
    onChange: (quantity: string) => type({ quantity }),
  }
  const price = held.asksPrice && (
    <HoldingField
      label={`Prix d’un ${unit}`}
      unit="€"
      value={typed.price}
      onChange={(next) => type({ price: next })}
    />
  )
  return (
    <OwnPage
      title={'Combien tu en as\u00a0?'}
      mark={inPanel && place ? <PlaceMark place={place} /> : undefined}
      onBack={onBack}
      next={add}
      other={
        remove && { label: 'Retirer', busy: drop.isPending, onPress: remove }
      }
    >
      {inPanel ? (
        <>
          <HoldingCard {...card} autoFocus={!line}>
            {price}
            <HoldingField
              label="Payé en tout"
              unit="€"
              value={typed.paid}
              onChange={(paid) => type({ paid })}
            />
          </HoldingCard>
          <Failure>{failure}</Failure>
        </>
      ) : (
        <HoldingAmount
          {...card}
          addLabel={add.label}
          onAdd={add.onPress}
          onBack={onBack}
          onRemove={remove}
          disabled={add.disabled}
          busy={keep.isPending || drop.isPending}
          failure={failure}
        >
          {price}
        </HoldingAmount>
      )}
    </OwnPage>
  )
}
