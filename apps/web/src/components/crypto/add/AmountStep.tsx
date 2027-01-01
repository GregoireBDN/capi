import type { CryptoCoin } from '@capi/shared/crypto-add'
import { formatPrice, parsePriceInput } from '@capi/shared/crypto-format'
import { holdingDraft } from '@capi/shared/crypto-holding-form'
import type { CryptoPlace } from '@capi/shared/crypto-places'
import { readQuantity, worthCents } from '@capi/shared/holding'
import { formatCents } from '@capi/shared/money'
import { parseAmountToCents } from '@capi/shared/amounts'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import type { ValuedHoldingDto } from '#/api/types.gen'
import { HoldingAmount, HoldingRow } from '#/components/steps'
import { holdingErrorMessage } from '../errors'
import {
  afterHoldingsChanged,
  assetPriceQuery,
  removeHolding,
  saveHolding,
  setManualPrice,
} from '../queries'
import { CoinBadge } from './CoinsStep'
import { OwnPage, useInPanel } from './frame'
import { PlaceMark } from './PlaceMark'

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
  const queryClient = useQueryClient()
  const asked = useQuery(assetPriceQuery(coin.id))
  const [draft] = useState(() => holdingDraft(line))
  const [typed, setTyped] = useState(draft.quantity)
  const [price, setPrice] = useState('')
  const [paid, setPaid] = useState(draft.invested)
  const quantity = readQuantity(typed)
  const known = asked.data?.priceEur ?? line?.priceEur ?? null
  const worth = known ?? parsePriceInput(price)
  const paidCents = paid.trim() === '' ? null : parseAmountToCents(paid)
  const wrongPaid = paid.trim() !== '' && paidCents === null
  const after = async () => {
    await afterHoldingsChanged(queryClient)
    onDone()
  }
  const keep = useMutation({
    mutationFn: async () => {
      if (!quantity) return
      await saveHolding(await account(), line?.id, {
        assetId: coin.id,
        symbol: coin.symbol.toUpperCase(),
        name: coin.name,
        quantity,
        location: line?.location ?? '',
        investedCents: paidCents,
        note: line?.note ?? null,
      })
      if (known === null && worth) await setManualPrice(coin.id, worth)
    },
    onSuccess: after,
  })
  const drop = useMutation({
    mutationFn: async () => {
      if (line) await removeHolding(line.accountId, line.id)
    },
    onSuccess: after,
  })
  const failed = keep.error ?? drop.error
  return (
    <OwnPage
      title={inPanel ? 'Combien tu en as ?' : coin.name}
      mark={inPanel && place ? <PlaceMark place={place} /> : undefined}
      onBack={onBack}
    >
      <HoldingAmount
        title={inPanel ? null : undefined}
        badge={<CoinBadge symbol={coin.symbol} big />}
        name={coin.name}
        unit={coin.symbol.toUpperCase()}
        value={typed}
        onChange={setTyped}
        addLabel={line ? 'Enregistrer' : 'Ajouter'}
        onAdd={() => keep.mutate()}
        onBack={inPanel ? undefined : onBack}
        onRemove={line ? () => drop.mutate() : undefined}
        disabled={!quantity || wrongPaid}
        busy={keep.isPending || drop.isPending}
        failure={failed ? holdingErrorMessage(failed) : null}
      >
        {known === null && !asked.isPending ? (
          <TypedRow
            label={`Prix d’un ${coin.symbol.toUpperCase()}`}
            value={price}
            onChange={setPrice}
          />
        ) : (
          <HoldingRow label={`Un ${coin.symbol.toUpperCase()}`}>
            {known === null ? '…' : formatPrice(known)}
          </HoldingRow>
        )}
        <HoldingRow label="En tout">
          {quantity && worth ? formatCents(worthCents(quantity, worth)) : '—'}
        </HoldingRow>
        {inPanel && (
          <TypedRow label="Payé en tout" value={paid} onChange={setPaid} />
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
