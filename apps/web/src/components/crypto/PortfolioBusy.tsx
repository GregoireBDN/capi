import { LoaderCircleIcon } from 'lucide-react'
import type { CryptoPortfolioDto } from '#/api/types.gen'
import { busyText } from '@capi/shared/crypto-portfolio'

/**
 * Under the assets, only while prices or wallets are being read: a
 * spinner and what it reads (the owner, #1095: the « Cours anciens »
 * warning and « Cours saisis à la main » were noise; an old price shows in
 * its asset's detail, a wallet not read in « Où sont mes cryptos », an
 * asset without a price says so on its card).
 */
export function PortfolioBusy({
  data,
  refreshing,
  live,
}: {
  data: CryptoPortfolioDto
  /** « Actualiser » is running. */
  refreshing: boolean
  /** The live step after the stored values is running (#381). */
  live: boolean
}) {
  const busy = busyText(data, refreshing, live)
  return (
    <p role="status" className="text-muted-foreground flex justify-center">
      {busy !== null && (
        <span className="inline-flex items-center gap-1.5 text-xs">
          <LoaderCircleIcon aria-hidden className="size-3.5 animate-spin" />
          {busy}
        </span>
      )}
    </p>
  )
}
