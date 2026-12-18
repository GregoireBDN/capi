import { LoaderCircleIcon } from 'lucide-react'
import type { CryptoPortfolioDto } from '#/api/types.gen'

/** While « Actualiser » or the live step runs: what it reads. */
function busyText(
  data: CryptoPortfolioDto,
  refreshing: boolean,
  live: boolean,
) {
  const syncing = data.accounts.some((account) => account.sync?.syncing)
  if (
    refreshing &&
    data.walletSyncEnabled &&
    data.accounts.some((account) => account.source === 'wallet')
  )
    return 'Lecture des wallets et des cours…'
  return syncing && !live && !refreshing
    ? 'Lecture des wallets…'
    : 'Actualisation des cours…'
}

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
  const syncing = data.accounts.some((account) => account.sync?.syncing)
  return (
    <p role="status" className="text-muted-foreground flex justify-center">
      {(refreshing || live || syncing) && (
        <span className="inline-flex items-center gap-1.5 text-xs">
          <LoaderCircleIcon aria-hidden className="size-3.5 animate-spin" />
          {busyText(data, refreshing, live)}
        </span>
      )}
    </p>
  )
}
