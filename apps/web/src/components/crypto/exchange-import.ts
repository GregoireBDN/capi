import { exportRefusal } from '@capi/shared/crypto-imports'
import {
  accountCryptoImportsControllerPreview,
  cryptoImportsControllerCommit,
  cryptoImportsControllerRemove,
} from '#/api'
import type { CryptoAssetChoiceDto } from '#/api/types.gen'
import { ApiRequestError, unwrap } from '#/lib/queries'
import type { Asset } from './AssetPicker'

export function previewExport(accountId: string, file: File) {
  return unwrap(
    accountCryptoImportsControllerPreview({
      path: { id: accountId },
      body: { file },
      throwOnError: false,
    }),
  )
}

/** `choices`: the coin picked for each name the file alone knows. */
export function commitExport(importId: string, choices: Record<string, Asset>) {
  const assets = Object.entries(choices).map(
    ([ticker, asset]): CryptoAssetChoiceDto => ({
      ticker,
      assetId: asset.id,
      symbol: asset.symbol.toUpperCase().slice(0, 20),
      name: asset.name.slice(0, 100),
    }),
  )
  return unwrap(
    cryptoImportsControllerCommit({
      path: { id: importId },
      body: assets.length > 0 ? { assets } : {},
      throwOnError: false,
    }),
  )
}

export function discardExport(importId: string) {
  return unwrap(
    cryptoImportsControllerRemove({
      path: { id: importId },
      throwOnError: false,
    }),
  )
}

/** French message for a failed upload, commit or discard. */
export const exchangeImportErrorMessage = (error: unknown): string =>
  exportRefusal(error instanceof ApiRequestError ? error : null)

/** The choices with one more, or one less. */
export function withChoice(
  choices: Record<string, Asset>,
  ticker: string,
  asset: Asset | undefined,
): Record<string, Asset> {
  const { [ticker]: _before, ...others } = choices
  return asset ? { ...others, [ticker]: asset } : others
}
