import { queryOptions } from '@tanstack/react-query'
import {
  accountCryptoImportsControllerPreview,
  assetPriceControllerPrice,
  cryptoImportsControllerCommit,
  cryptoImportsControllerRemove,
} from '#/api'
import type { CryptoCoin } from '@capi/shared/crypto-add'
import { asForm, filePart } from '#/lib/pick-files'
import type { PickedFile } from '#/lib/pick-files'
import { dataOf } from '#/lib/queries'

const PRICE_KEPT_MS = 60_000

/** What one coin is worth, before any is held (#1954). */
export const assetPriceQuery = (assetId: string) =>
  queryOptions({
    queryKey: ['crypto', 'price', assetId],
    queryFn: () =>
      dataOf(assetPriceControllerPrice<true>({ path: { assetId } })),
    staleTime: PRICE_KEPT_MS,
  })

/** A platform's or a wallet's file read for an account: nothing written. */
export const previewExport = (accountId: string, file: PickedFile) =>
  dataOf(
    accountCryptoImportsControllerPreview<true>({
      path: { id: accountId },
      body: { file: filePart(file) },
      bodySerializer: asForm,
    }),
  )

/** `choices`: the coin picked for each name the file alone knows. */
export const commitExport = (
  importId: string,
  choices: Record<string, CryptoCoin>,
) => {
  const assets = Object.entries(choices).map(([ticker, coin]) => ({
    ticker,
    assetId: coin.id,
    symbol: coin.symbol.toUpperCase().slice(0, 20),
    name: coin.name.slice(0, 100),
  }))
  return dataOf(
    cryptoImportsControllerCommit<true>({
      path: { id: importId },
      body: assets.length > 0 ? { assets } : {},
    }),
  )
}

/** A file read and not added: dropped. */
export const discardExport = (importId: string) =>
  cryptoImportsControllerRemove<true>({ path: { id: importId } })
