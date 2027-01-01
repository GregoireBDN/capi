import { COMMON_COINS } from '@capi/shared/crypto-add'
import type { CryptoCoin } from '@capi/shared/crypto-add'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useSettled } from '../AssetSearch'
import { assetSearchQuery, holdingsQuery } from '../queries'

/** What a search shows at once; the rest comes with more letters. */
const SHOWN = 8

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
function useFound(typed: string) {
  const asked = typed.trim()
  const settled = useSettled(asked)
  const search = useQuery(assetSearchQuery(settled))
  if (asked === '')
    return { coins: COMMON_COINS, waiting: false, failed: false }
  const common = COMMON_COINS.filter(({ name, symbol }) =>
    `${symbol} ${name}`.toLowerCase().includes(asked.toLowerCase()),
  )
  return {
    // The common ones answer before the network does, and without it.
    coins: search.data?.slice(0, SHOWN) ?? common,
    waiting: settled !== asked || search.isFetching,
    failed: search.isError && common.length === 0,
  }
}

/** A coin searched, as `HoldingsList` asks for it. */
export function useCoinSearch(
  placeholder: string,
  onCoin: (coin: CryptoCoin) => void,
) {
  const [typed, setTyped] = useState('')
  const { coins, waiting, failed } = useFound(typed)
  return {
    coins,
    search: {
      placeholder,
      typed,
      onType: setTyped,
      waiting,
      failed,
      onPick: (id: string) => {
        const coin = coins.find((one) => one.id === id)
        if (coin) onCoin(coin)
      },
    },
  }
}
