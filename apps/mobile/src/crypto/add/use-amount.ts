import type { CryptoCoin } from '@capi/shared/crypto-add'
import { coinLine, readCoinAmount } from '@capi/shared/crypto-amount'
import { holdingDraft } from '@capi/shared/crypto-holding-form'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { ValuedHoldingDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import {
  afterCostChanged,
  removeHolding,
  saveHolding,
  setManualPrice,
} from '../queries'
import { assetPriceQuery } from './queries'

/** What is typed of a coin, read, kept or taken off. */
export function useAmount({
  coin,
  line,
  account,
  onDone,
}: {
  coin: CryptoCoin
  /** What is held of it already, to correct. */
  line: ValuedHoldingDto | undefined
  /** The account it goes to, made when there is none yet. */
  account: () => Promise<string>
  onDone: () => void
}) {
  const asked = useQuery(assetPriceQuery(coin.id))
  const [typed, setTyped] = useState(() => {
    const draft = holdingDraft(line)
    return { quantity: draft.quantity, price: '', paid: draft.invested }
  })
  const known = asked.data?.priceEur ?? line?.priceEur ?? null
  const amount = readCoinAmount(typed, known)
  const after = {
    onSuccess: async () => {
      haptic.done()
      await afterCostChanged()
      onDone()
    },
    onError: haptic.refused,
  }
  const keep = useMutation({
    mutationFn: async () => {
      const { quantity, typedPriceEur } = amount
      if (!quantity) return
      const body = { ...coinLine(coin, amount, line), quantity }
      await saveHolding(await account(), line?.id, body)
      if (typedPriceEur) await setManualPrice(coin.id, typedPriceEur)
    },
    ...after,
  })
  const drop = useMutation({
    mutationFn: async () => {
      if (line) await removeHolding(line.accountId, line.id)
    },
    ...after,
  })
  return {
    typed,
    type: (part: Partial<typeof typed>) =>
      setTyped((before) => ({ ...before, ...part })),
    amount,
    /** No price is known, and none is being read. */
    asksPrice: known === null && !asked.isPending,
    keep,
    drop,
  }
}
