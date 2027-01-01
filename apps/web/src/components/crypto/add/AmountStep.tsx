import type { CryptoCoin } from '@capi/shared/crypto-add'
import { coinDetail } from '@capi/shared/crypto-amount'
import type { CryptoPlace } from '@capi/shared/crypto-places'
import type { ValuedHoldingDto } from '#/api/types.gen'
import { HoldingAmount, HoldingCard, HoldingField } from '#/components/steps'
import { holdingErrorMessage } from '../errors'
import { CoinBadge } from './CoinsStep'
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
  const addLabel = line ? 'Enregistrer' : 'Ajouter'
  const remove = line && (() => drop.mutate())
  const busy = keep.isPending || drop.isPending
  const card = {
    badge: <CoinBadge symbol={coin.symbol} big />,
    name: coin.name,
    detail: coinDetail(unit, held.asksPrice ? null : amount.priceEur),
    worthCents: amount.totalCents,
    unit,
    value: typed.quantity,
    onChange: (quantity: string) => type({ quantity }),
    failure: failed ? holdingErrorMessage(failed) : null,
  }
  const price = held.asksPrice && (
    <HoldingField
      label={`Prix d’un ${unit}`}
      unit="€"
      placeholder="0,00"
      value={typed.price}
      onChange={(next) => type({ price: next })}
    />
  )
  return (
    <OwnPage
      title={inPanel ? 'Combien tu en as\u00a0?' : coin.name}
      mark={inPanel && place ? <PlaceMark place={place} /> : undefined}
      onBack={onBack}
      next={{
        label: addLabel,
        disabled: !amount.ready,
        busy: keep.isPending,
        onSelect: () => keep.mutate(),
      }}
      other={
        remove && {
          label: 'Retirer',
          busy: drop.isPending,
          onSelect: remove,
        }
      }
    >
      {inPanel ? (
        <form
          className="contents"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            if (amount.ready && !busy) keep.mutate()
          }}
        >
          <HoldingCard {...card}>
            {price}
            <HoldingField
              label="Payé en tout"
              unit="€"
              placeholder="0,00"
              value={typed.paid}
              onChange={(paid) => type({ paid })}
            />
          </HoldingCard>
          {/* The panel's own foot has the keys; « Entrée » still adds it. */}
          <button type="submit" hidden />
        </form>
      ) : (
        <HoldingAmount
          {...card}
          addLabel={addLabel}
          onAdd={() => keep.mutate()}
          onBack={onBack}
          onRemove={remove}
          disabled={!amount.ready}
          busy={busy}
        >
          {price}
        </HoldingAmount>
      )}
    </OwnPage>
  )
}
