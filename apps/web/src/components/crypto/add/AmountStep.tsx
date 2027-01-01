import type { CryptoCoin } from '@capi/shared/crypto-add'
import { formatPrice } from '@capi/shared/crypto-format'
import type { CryptoPlace } from '@capi/shared/crypto-places'
import { formatCents } from '@capi/shared/money'
import { useId } from 'react'
import type { ValuedHoldingDto } from '#/api/types.gen'
import { HoldingAmount, HoldingRow } from '#/components/steps'
import { holdingErrorMessage } from '../errors'
import { CoinBadge } from './CoinsStep'
import { OwnPage, useInPanel } from './frame'
import { PlaceMark } from './PlaceMark'
import { useAmount } from './use-amount'

/**
 * « Combien tu en as ? » of a coin (#1954): what one is worth and all of
 * them, from the day's price, or from the one typed when none is known.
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
      <HoldingAmount
        keys={!inPanel}
        title={inPanel ? null : undefined}
        badge={<CoinBadge symbol={coin.symbol} big />}
        name={coin.name}
        unit={unit}
        value={typed.quantity}
        onChange={(quantity) => type({ quantity })}
        addLabel={addLabel}
        onAdd={() => keep.mutate()}
        onBack={onBack}
        onRemove={remove}
        disabled={!amount.ready}
        busy={keep.isPending || drop.isPending}
        failure={failed ? holdingErrorMessage(failed) : null}
      >
        {held.asksPrice ? (
          <TypedRow
            label={`Prix d’un ${unit}`}
            value={typed.price}
            onChange={(price) => type({ price })}
          />
        ) : (
          <HoldingRow label={`Un ${unit}`}>
            {amount.priceEur === null ? '…' : formatPrice(amount.priceEur)}
          </HoldingRow>
        )}
        <HoldingRow label="En tout">
          {amount.totalCents === null ? '—' : formatCents(amount.totalCents)}
        </HoldingRow>
        {inPanel && (
          <TypedRow
            label="Payé en tout"
            value={typed.paid}
            onChange={(paid) => type({ paid })}
          />
        )}
      </HoldingAmount>
    </OwnPage>
  )
}

/** A row whose figure is typed, in euros. */
function TypedRow({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <HoldingRow label={label} htmlFor={id}>
      <span className="field-fill inline-flex h-[44px] items-center gap-1 rounded-[14px] px-3">
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          style={{ width: `${Math.max(value.length, 4) + 1}ch` }}
          className="placeholder:text-muted-foreground max-w-[9ch] min-w-0 bg-transparent text-right text-[16px] outline-none"
        />
        <span aria-hidden>€</span>
      </span>
    </HoldingRow>
  )
}
