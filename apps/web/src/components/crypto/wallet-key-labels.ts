// Names of a wallet key in the crypto screens: its title, chains and summary.
import type { WalletKeyDto } from '#/api/types.gen'
import { keyScanText } from './CryptoSourceCard'
import {
  CRYPTO_CHAIN_LABELS,
  maskPublicKey,
  publicKeyFormat,
  walletKeyTypeLabel,
} from './sources'
import type { WalletKeyValues } from './WalletKeyFields'

/** « Bitcoin », « Adresse EVM », or the key's own label. */
export function keyTitle(key: WalletKeyDto): string {
  return key.label ?? (key.family === 'bitcoin' ? 'Bitcoin' : 'Adresse EVM')
}

/** The chains a key is read on: « Ethereum, Arbitrum ». */
export function keyChains(key: WalletKeyDto): string {
  return key.chains.map((chain) => CRYPTO_CHAIN_LABELS[chain]).join(', ')
}

/**
 * « zpub6rFR…GutZYs · 4 adresses utilisées »: what its last scan found, the
 * chains of an EVM address, else its address type (never « Bitcoin ·
 * Bitcoin »).
 */
export function keySubtitle(key: WalletKeyDto): string {
  const found =
    keyScanText(key)?.text ??
    (key.family === 'evm' ? keyChains(key) : walletKeyTypeLabel(key))
  return [maskPublicKey(key.publicKey), found].filter(Boolean).join(' · ')
}

/** « Clé Bitcoin », « Adresse EVM · Ethereum, Base ». */
export function keyRecapLabel(
  key: WalletKeyValues,
  index: number,
  count: number,
) {
  const format = publicKeyFormat(key.publicKey)
  const name =
    format.family === 'evm'
      ? `Adresse EVM · ${key.chains.map((chain) => CRYPTO_CHAIN_LABELS[chain]).join(', ')}`
      : format.kind === 'address'
        ? 'Adresse Bitcoin'
        : 'Clé Bitcoin'
  return count > 1 ? `${index + 1}. ${name}` : name
}
