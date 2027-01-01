import type { ReactNode } from 'react'
import { AssetBadge } from '../AssetBadge'

/** A coin and how many, in a white card of them. */
export interface CoinLine {
  id: string
  symbol: string
  name: string
  detail: string
  amount?: string
}

/** The coins Capi read, or all those that are there. */
export function CoinCard({
  label,
  coins,
  children,
}: {
  label: string
  coins: readonly CoinLine[]
  /** At the end of the card. */
  children?: ReactNode
}) {
  return (
    <ul aria-label={label} className="card-surface rounded-card p-1.5">
      {coins.map((coin) => (
        <li
          key={coin.id}
          className="flex min-h-[54px] min-w-0 items-center gap-3 px-2 py-1 text-[17px]"
        >
          <AssetBadge
            symbol={coin.symbol}
            size="sm"
            className="size-[40px] text-[12px]"
          />
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 leading-tight font-semibold">
              {coin.name}
            </span>
            <span className="text-muted-foreground block truncate text-[15px] tabular-nums">
              {coin.detail}
            </span>
          </span>
          {coin.amount && (
            <span className="shrink-0 font-semibold tabular-nums">
              {coin.amount}
            </span>
          )}
        </li>
      ))}
      {children}
    </ul>
  )
}
